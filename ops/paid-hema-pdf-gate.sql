-- Release only after the intake bridge excludes PAYMENT_DRAFT and QA passes.
-- No data backfill: previously exported RSVP rows require individual reconciliation.
-- Applies to positive intent for paid HEMA; free events and other event types are unchanged.
BEGIN;
CREATE OR REPLACE FUNCTION public.imperion_classify_paid_hema_submission()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $gate$
DECLARE
  requires_pdf boolean;
  proof_path text;
  proof_hash text;
  proof_bucket text;
BEGIN
  SELECT (e.category = 'HEMA Training' AND e.community = 'Družina Moravy' AND e.price_czk > 0)
    INTO requires_pdf FROM public.imperion_rsvp_events e WHERE e.event_id = NEW.event_id;
  IF NEW.rsvp_status <> 'YES' OR NOT coalesce(requires_pdf,false) THEN
    RETURN NEW;
  END IF;

  -- Retained historical proof must not be revalidated after the retention worker
  -- deletes the storage object. New drafts, new registrations and first proof are gated.
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status <> 'PAYMENT_DRAFT' AND OLD.payment_evidence_status IN ('PROOF_RECEIVED','BANK_VERIFIED')
       AND OLD.payment_evidence_received_at IS NOT NULL THEN
      RETURN NEW;
    END IF;
  END IF;

  IF NEW.payment_evidence_status NOT IN ('PROOF_RECEIVED','BANK_VERIFIED') THEN
    NEW.status := 'PAYMENT_DRAFT';
    RETURN NEW;
  END IF;

  proof_path := NEW.payment_pdf_path;
  proof_hash := NEW.payment_pdf_sha256;
  proof_bucket := CASE NEW.data_controller
    WHEN 'Aliaksei Chareshneu (OSVČ)' THEN 'imperion-academy-payment-proofs'
    WHEN 'Družina Moravy, z. s.' THEN 'imperion-training-payment-proofs'
    ELSE NULL END;

  -- One approved cart has a single private PDF; members share that evidence
  -- without copying the file or reusing its hash in separate registrations.
  IF proof_path IS NULL AND NEW.cart_id IS NOT NULL THEN
    SELECT c.payment_pdf_path,c.payment_pdf_sha256 INTO proof_path,proof_hash
      FROM public.imperion_rsvp_carts c
      WHERE c.id=NEW.cart_id AND c.controller=NEW.data_controller
        AND c.payment_evidence_status IN ('PROOF_RECEIVED','BANK_VERIFIED')
        AND c.payment_evidence_received_at IS NOT NULL;
  END IF;

  -- Only a stored document with server-recorded evidence may promote a draft.
  -- This is not bank settlement or admission confirmation.
  IF NEW.payment_evidence_received_at IS NULL OR proof_bucket IS NULL
     OR proof_path IS NULL OR proof_hash IS NULL
     OR proof_path !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}/[0-9a-f-]{36}[.]pdf$'
     OR proof_hash !~ '^[a-f0-9]{64}$'
     OR NOT EXISTS (SELECT 1 FROM storage.objects o
                      WHERE o.bucket_id=proof_bucket AND o.name=proof_path) THEN
    RAISE EXCEPTION 'paid_hema_pdf_required' USING ERRCODE='23514';
  END IF;
  IF NEW.status='PAYMENT_DRAFT' THEN NEW.status := 'RECEIVED_UNCONFIRMED'; END IF;
  RETURN NEW;
END;
$gate$;
REVOKE ALL ON FUNCTION public.imperion_classify_paid_hema_submission() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.imperion_classify_paid_hema_submission() TO service_role;
DROP TRIGGER IF EXISTS imperion_paid_hema_pdf_gate ON public.imperion_rsvp_submissions;
CREATE TRIGGER imperion_paid_hema_pdf_gate
BEFORE INSERT OR UPDATE OF event_id,rsvp_status,status,payment_evidence_status,payment_pdf_path,
  payment_pdf_sha256,payment_evidence_received_at,cart_id
ON public.imperion_rsvp_submissions FOR EACH ROW
EXECUTE FUNCTION public.imperion_classify_paid_hema_submission();
COMMIT;

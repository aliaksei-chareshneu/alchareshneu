-- Release only after the intake bridge excludes PAYMENT_DRAFT and QA passes.
-- No data backfill: previously exported RSVP rows require individual reconciliation.
-- Applies to positive intent for every paid event; free events and MAYBE/NO are unchanged.
BEGIN;
CREATE OR REPLACE FUNCTION public.imperion_classify_paid_event_submission()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $gate$
DECLARE
  requires_pdf boolean;
  proof_path text;
  proof_hash text;
  proof_bucket text;
BEGIN
  SELECT (e.price_czk > 0)
    INTO requires_pdf FROM public.imperion_rsvp_events e WHERE e.event_id = NEW.event_id;
  IF NEW.rsvp_status <> 'YES' OR NOT coalesce(requires_pdf,false) THEN
    RETURN NEW;
  END IF;

  -- Retained historical proof must not be revalidated after the retention worker
  -- deletes the storage object. New drafts, new registrations and first proof are gated.
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status <> 'PAYMENT_DRAFT' AND OLD.payment_evidence_status IN ('PROOF_RECEIVED','BANK_VERIFIED')
       AND OLD.payment_evidence_received_at IS NOT NULL
       AND NEW.payment_evidence_status IN ('PROOF_RECEIVED','BANK_VERIFIED')
       AND NEW.event_id=OLD.event_id AND NEW.data_controller=OLD.data_controller
       AND NEW.cart_id IS NOT DISTINCT FROM OLD.cart_id
       AND NEW.payment_pdf_sha256 IS NOT DISTINCT FROM OLD.payment_pdf_sha256
       AND (NEW.payment_pdf_path IS NOT DISTINCT FROM OLD.payment_pdf_path OR NEW.payment_pdf_path IS NULL)
       AND NEW.payment_evidence_received_at IS NOT DISTINCT FROM OLD.payment_evidence_received_at THEN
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
    RAISE EXCEPTION 'paid_event_pdf_required' USING ERRCODE='23514';
  END IF;
  IF NEW.status='PAYMENT_DRAFT' THEN NEW.status := 'RECEIVED_UNCONFIRMED'; END IF;
  RETURN NEW;
END;
$gate$;
REVOKE ALL ON FUNCTION public.imperion_classify_paid_event_submission() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.imperion_classify_paid_event_submission() TO service_role;
DROP TRIGGER IF EXISTS imperion_paid_event_pdf_gate ON public.imperion_rsvp_submissions;
CREATE TRIGGER imperion_paid_event_pdf_gate
BEFORE INSERT OR UPDATE OF event_id,rsvp_status,status,payment_evidence_status,payment_pdf_path,
  payment_pdf_sha256,payment_evidence_received_at,cart_id,data_controller
ON public.imperion_rsvp_submissions FOR EACH ROW
EXECUTE FUNCTION public.imperion_classify_paid_event_submission();
-- Return the authoritative row classification from the existing atomic cart RPC.
CREATE OR REPLACE FUNCTION public.imperion_rsvp_cart_create(p_cart jsonb, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  item jsonb;
  ev public.imperion_rsvp_events%ROWTYPE;
  v_id uuid;
  v_controller text := NULL;
  v_expiry timestamptz := NULL;
  v_count int;
  v_total int := 0;
  v_references jsonb := '[]'::jsonb;
  v_row_id uuid;
  v_row_status text;
  v_email text := p_cart->>'email';
  v_first text := p_cart->>'first';
  v_last text := p_cart->>'last';
  v_age text := p_cart->>'age';
  v_guardian text := nullif(p_cart->>'guardianName','');
  v_guardian_phone text := nullif(p_cart->>'guardianPhone','');
  v_photo text := CASE WHEN p_cart->>'photo'='YES' AND p_cart->>'age'='adult' THEN 'YES' ELSE 'NO' END;
  v_updates boolean := p_cart->>'futureUpdates'='true' AND p_cart->>'age'='adult';
  v_lang text := p_cart->>'language';
  v_rsvp text := p_cart->>'rsvp';
BEGIN
  -- Extra backstop; this RPC is called only with the private service-role key.
  IF coalesce(current_setting('request.jwt.claim.role', true),'') <> 'service_role' THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  IF jsonb_typeof(p_items) <> 'array' THEN RAISE EXCEPTION 'invalid_items'; END IF;
  v_count := jsonb_array_length(p_items);
  IF v_count < 1 OR v_count > 8 THEN RAISE EXCEPTION 'invalid_cart_size'; END IF;
  IF v_rsvp NOT IN ('YES','MAYBE','NO') OR v_age NOT IN ('adult','under18')
    OR v_lang NOT IN ('cs','en','ru','uk') OR
    length(v_first) NOT BETWEEN 2 AND 80 OR length(v_last) NOT BETWEEN 2 AND 80 OR
    length(v_email) NOT BETWEEN 5 AND 254 OR
    length(p_cart->>'phone') NOT BETWEEN 7 AND 35 OR
    (v_age='under18' AND (length(coalesce(v_guardian,'')) < 3 OR length(coalesce(v_guardian_phone,'')) < 7))
    OR (p_cart->>'cartTokenHash') !~ '^[0-9a-f]{64}$'
    OR (p_cart->>'paymentVariableSymbol') !~ '^[1-9][0-9]{9}$'
  THEN RAISE EXCEPTION 'invalid_cart_fields'; END IF;
  IF (SELECT count(DISTINCT x->>'eventId') FROM jsonb_array_elements(p_items) x) <> v_count
  THEN RAISE EXCEPTION 'duplicate_cart_items'; END IF;

  -- Validate ALL items before a single insert; unique-index conflict aborts the whole transaction.
  FOR item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    IF (item->>'eventId') !~ '^[A-Za-z0-9-]{2,100}$' OR
       (item->>'resumeTokenHash') !~ '^[0-9a-f]{64}$' OR
       (item->>'statusTokenHash') !~ '^[0-9a-f]{64}$' OR
       (item->>'variableSymbol') !~ '^[1-9][0-9]{9}$' OR
       (item->>'tier') NOT IN ('STANDARD','SENIOR','STARTER4')
    THEN RAISE EXCEPTION 'invalid_item'; END IF;
    SELECT * INTO ev FROM public.imperion_rsvp_events
      WHERE event_id=item->>'eventId' AND public_listing=true AND is_open=true
      AND source_active=true AND price_verified=true AND end_time_verified=true
      AND registration_mode='FORM' AND begins_at>now();
    IF NOT FOUND THEN RAISE EXCEPTION 'event_not_available'; END IF;
    IF ev.contact_activity AND ev.rules_url !~ '/druzina/(safety|rules)/'
    THEN RAISE EXCEPTION 'event_not_available'; END IF;
    IF ev.category <> 'HEMA Training' AND item->>'tier' <> 'STANDARD'
    THEN RAISE EXCEPTION 'invalid_item_tier'; END IF;
    -- Starter 4 requests are persisted, but a safe server quote still requires 4 matching dates and individual approval.
    IF EXISTS(SELECT 1 FROM public.imperion_rsvp_submissions s
      WHERE s.event_id=ev.event_id AND lower(s.email)=v_email
      AND lower(s.first_name)=lower(v_first) AND lower(s.last_name)=lower(v_last))
    THEN RAISE EXCEPTION 'already_registered'; END IF;
    IF v_controller IS NULL THEN v_controller := ev.data_controller;
    ELSIF v_controller <> ev.data_controller THEN v_controller := 'MIXED'; END IF;
    v_expiry := greatest(coalesce(v_expiry,ev.ends_at),ev.ends_at);
  END LOOP;
  -- Retain only as long as the latest event's existing 90-day RSVP window.
  v_expiry := v_expiry + interval '90 days';
  INSERT INTO public.imperion_rsvp_carts
    (first_name,last_name,email,controller,resume_token_hash,payment_variable_symbol,retention_until)
  VALUES (v_first,v_last,v_email,v_controller,p_cart->>'cartTokenHash',p_cart->>'paymentVariableSymbol',v_expiry)
  RETURNING id INTO v_id;
  FOR item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    SELECT * INTO ev FROM public.imperion_rsvp_events WHERE event_id=item->>'eventId';
    INSERT INTO public.imperion_rsvp_submissions
      (cart_id,event_id,first_name,last_name,email,phone,age_group,guardian_name,guardian_phone,
       rsvp_status,safety_acknowledged,safety_version,photo_choice,marketing_requested,
       data_controller,language,retention_until,discovery_source,utm_source,utm_medium,utm_campaign,
       training_requested_tier,payment_variable_symbol,payment_resume_token_hash,
       payment_status_token_hash,payment_resume_token_issued_at)
    VALUES
      (v_id,ev.event_id,v_first,v_last,v_email,p_cart->>'phone',v_age,v_guardian,v_guardian_phone,
       v_rsvp,true,'2026-10-25-v1',CASE WHEN v_controller='MIXED' THEN 'NO' ELSE v_photo END,
       CASE WHEN v_controller='MIXED' THEN false ELSE v_updates END,
       ev.data_controller,v_lang,ev.ends_at + interval '90 days',
       nullif(p_cart->>'discoverySource',''),nullif(p_cart->>'utmSource',''),
       nullif(p_cart->>'utmMedium',''),nullif(p_cart->>'utmCampaign',''),
       item->>'tier',item->>'variableSymbol',item->>'resumeTokenHash',
       item->>'statusTokenHash',now())
    RETURNING id,status INTO v_row_id,v_row_status;
    v_references := v_references || jsonb_build_array(jsonb_build_object('eventId',ev.event_id,'reference',v_row_id,'registrationStatus',v_row_status));
  END LOOP;
  RETURN jsonb_build_object('cartId',v_id,'references',v_references,'controller',v_controller);
END;
$function$
;
REVOKE ALL ON FUNCTION public.imperion_rsvp_cart_create(jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.imperion_rsvp_cart_create(jsonb,jsonb) TO service_role;

COMMIT;

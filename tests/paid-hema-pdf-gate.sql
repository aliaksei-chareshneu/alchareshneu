\set ON_ERROR_STOP on
-- Run ONLY against a newly created isolated PostgreSQL test database.
DO $$ BEGIN
 IF current_database() <> 'hema_pdf_gate_test' THEN RAISE EXCEPTION 'Isolated test DB required'; END IF;
END $$;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA storage;
CREATE TABLE storage.objects(bucket_id text,name text,PRIMARY KEY(bucket_id,name));
CREATE TABLE public.imperion_rsvp_events(
 event_id text PRIMARY KEY, category text, community text, price_czk integer, data_controller text,
 public_listing boolean DEFAULT true,is_open boolean DEFAULT true,source_active boolean DEFAULT true,
 price_verified boolean DEFAULT true,end_time_verified boolean DEFAULT true,registration_mode text DEFAULT 'FORM',
 begins_at timestamptz DEFAULT now()+interval '1 day',ends_at timestamptz DEFAULT now()+interval '2 days',
 contact_activity boolean DEFAULT false,rules_url text DEFAULT '');
CREATE TABLE public.imperion_rsvp_carts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),first_name text,last_name text,email text,controller text,
 resume_token_hash text,payment_variable_symbol text,retention_until timestamptz,
 payment_evidence_status text DEFAULT 'NOT_REQUIRED',payment_evidence_received_at timestamptz,
 payment_pdf_path text,payment_pdf_sha256 text);
CREATE TABLE public.imperion_rsvp_submissions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),cart_id uuid REFERENCES public.imperion_rsvp_carts(id),
 event_id text REFERENCES public.imperion_rsvp_events(event_id),first_name text,last_name text,email text,phone text,
 age_group text,guardian_name text,guardian_phone text,rsvp_status text,safety_acknowledged boolean,
 safety_version text,photo_choice text,marketing_requested boolean,data_controller text,language text,
 retention_until timestamptz,discovery_source text,utm_source text,utm_medium text,utm_campaign text,
 training_requested_tier text,payment_variable_symbol text,payment_resume_token_hash text,
 payment_status_token_hash text,payment_resume_token_issued_at timestamptz,
 status text NOT NULL DEFAULT 'RECEIVED_UNCONFIRMED',payment_evidence_status text DEFAULT 'NOT_REQUIRED',
 payment_evidence_received_at timestamptz,payment_pdf_path text,payment_pdf_sha256 text,bank_verified_at timestamptz,
 crm_synced_at timestamptz, UNIQUE(event_id,email,first_name,last_name));
\i ops/paid-hema-pdf-gate.sql
INSERT INTO public.imperion_rsvp_events(event_id,category,community,price_czk,data_controller)
 VALUES ('HEMA-QA','HEMA Training','Družina Moravy',240,'Aliaksei Chareshneu (OSVČ)'),
 ('HEMA-QA-2','HEMA Training','Družina Moravy',240,'Aliaksei Chareshneu (OSVČ)'),
 ('HEMA-FREE','HEMA Training','Družina Moravy',0,'Aliaksei Chareshneu (OSVČ)'),
 ('OTHER-QA','Hike','BrnoWalkers',240,'Aliaksei Chareshneu (OSVČ)'),
 ('WALK-QA','Guided Walk','BrnoWalkers',190,'Aliaksei Chareshneu (OSVČ)'),
 ('WORKSHOP-QA','Workshop','Other',600,'Aliaksei Chareshneu (OSVČ)'),
 ('QUEST-QA','Children''s Quest','Družina Moravy',350,'Družina Moravy, z. s.'),
 ('TOUR-QA','Tour','BrnoWalkers',200,'Aliaksei Chareshneu (OSVČ)'),
 ('FREE-WALK-QA','Hike','BrnoWalkers',0,'Aliaksei Chareshneu (OSVČ)'),
 ('FUTURE-TYPE-QA','Future category','Other',1,'Družina Moravy, z. s.');
DO $test$
DECLARE rid uuid; cid uuid; rs text; outcome jsonb; ev record; ep text; idx int:=0; p text:='2030-01-01/11111111-1111-4111-8111-111111111111.pdf';
        cartp text:='2030-01-01/22222222-2222-4222-8222-222222222222.pdf';
BEGIN
 INSERT INTO public.imperion_rsvp_submissions(event_id,rsvp_status,data_controller)
 VALUES ('HEMA-QA','YES','Aliaksei Chareshneu (OSVČ)') RETURNING id,status INTO rid,rs;
 IF rs <> 'PAYMENT_DRAFT' THEN RAISE EXCEPTION 'No-PDF insert bypass'; END IF;
 UPDATE public.imperion_rsvp_submissions SET status='RECEIVED_UNCONFIRMED' WHERE id=rid RETURNING status INTO rs;
 IF rs <> 'PAYMENT_DRAFT' THEN RAISE EXCEPTION 'Direct status bypass'; END IF;
 BEGIN
  UPDATE public.imperion_rsvp_submissions SET payment_evidence_status='PROOF_RECEIVED',payment_evidence_received_at=now(),
    payment_pdf_path=p,payment_pdf_sha256=repeat('a',64) WHERE id=rid;
  RAISE EXCEPTION 'Missing stored PDF was accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO storage.objects VALUES ('imperion-training-payment-proofs',p);
 BEGIN
  UPDATE public.imperion_rsvp_submissions SET payment_evidence_status='PROOF_RECEIVED',payment_evidence_received_at=now(),
    payment_pdf_path=p,payment_pdf_sha256=repeat('a',64) WHERE id=rid;
  RAISE EXCEPTION 'Wrong legal seller bucket accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO storage.objects VALUES ('imperion-academy-payment-proofs',p);
 UPDATE public.imperion_rsvp_submissions SET payment_evidence_status='PROOF_RECEIVED',payment_evidence_received_at=now(),
   payment_pdf_path=p,payment_pdf_sha256=repeat('a',64) WHERE id=rid RETURNING status INTO rs;
 IF rs <> 'RECEIVED_UNCONFIRMED' THEN RAISE EXCEPTION 'Stored PDF did not complete registration'; END IF;
 IF EXISTS(SELECT 1 FROM public.imperion_rsvp_submissions WHERE id=rid AND bank_verified_at IS NOT NULL)
   THEN RAISE EXCEPTION 'PDF became bank verification'; END IF;
 INSERT INTO public.imperion_rsvp_submissions(event_id,rsvp_status,data_controller)
 VALUES ('HEMA-FREE','YES','Aliaksei Chareshneu (OSVČ)') RETURNING status INTO rs;
 IF rs <> 'RECEIVED_UNCONFIRMED' THEN RAISE EXCEPTION 'Free HEMA incorrectly blocked'; END IF;
 -- Price, not category or controller, controls the gate. Every category below
 -- must fail without a PDF and promote only with a stored same-seller receipt.
 FOR ev IN SELECT * FROM public.imperion_rsvp_events WHERE event_id IN
  ('OTHER-QA','WALK-QA','WORKSHOP-QA','QUEST-QA','TOUR-QA','FUTURE-TYPE-QA')
 LOOP
  idx:=idx+1; ep:='2030-01-01/'||gen_random_uuid()::text||'.pdf';
  INSERT INTO public.imperion_rsvp_submissions(event_id,rsvp_status,data_controller)
   VALUES (ev.event_id,'YES',ev.data_controller) RETURNING id,status INTO rid,rs;
  IF rs <> 'PAYMENT_DRAFT' THEN RAISE EXCEPTION 'Paid category bypass: %',ev.category; END IF;
  BEGIN
   UPDATE public.imperion_rsvp_submissions SET payment_evidence_status='PROOF_RECEIVED',
    payment_evidence_received_at=now(),payment_pdf_path=ep,payment_pdf_sha256=lpad(idx::text,64,'b') WHERE id=rid;
   RAISE EXCEPTION 'Missing proof accepted: %',ev.category;
  EXCEPTION WHEN check_violation THEN NULL; END;
  INSERT INTO storage.objects VALUES (CASE ev.data_controller WHEN 'Aliaksei Chareshneu (OSVČ)'
   THEN 'imperion-academy-payment-proofs' ELSE 'imperion-training-payment-proofs' END,ep);
  UPDATE public.imperion_rsvp_submissions SET payment_evidence_status='PROOF_RECEIVED',
   payment_evidence_received_at=now(),payment_pdf_path=ep,payment_pdf_sha256=lpad(idx::text,64,'b')
   WHERE id=rid RETURNING status INTO rs;
  IF rs <> 'RECEIVED_UNCONFIRMED' THEN RAISE EXCEPTION 'Valid proof rejected: %',ev.category; END IF;
  IF EXISTS(SELECT 1 FROM public.imperion_rsvp_submissions WHERE id=rid AND bank_verified_at IS NOT NULL)
   THEN RAISE EXCEPTION 'PDF became bank settlement'; END IF;
  RAISE NOTICE 'PASS paid category %, no PDF / missing storage / valid private PDF / bank flag',ev.category;
 END LOOP;
 INSERT INTO public.imperion_rsvp_submissions(event_id,rsvp_status,data_controller)
 VALUES ('FREE-WALK-QA','YES','Aliaksei Chareshneu (OSVČ)') RETURNING status INTO rs;
 IF rs <> 'RECEIVED_UNCONFIRMED' THEN RAISE EXCEPTION 'Free walk incorrectly blocked'; END IF;
 INSERT INTO public.imperion_rsvp_submissions(event_id,rsvp_status,data_controller)
 VALUES ('HEMA-QA','MAYBE','Aliaksei Chareshneu (OSVČ)') RETURNING status INTO rs;
 IF rs <> 'RECEIVED_UNCONFIRMED' THEN RAISE EXCEPTION 'Maybe intent incorrectly blocked'; END IF;
 PERFORM set_config('request.jwt.claim.role','service_role',true);
 SELECT public.imperion_rsvp_cart_create(
  jsonb_build_object('first','Synthetic','last','QA','email','fixture@example.test','phone','+420123456789',
   'age','adult','language','en','rsvp','YES','cartTokenHash',repeat('b',64),'paymentVariableSymbol','1234567890',
   'photo','NO','futureUpdates',false),
  jsonb_build_array(
   jsonb_build_object('eventId','HEMA-QA','tier','STANDARD','resumeTokenHash',repeat('c',64),'statusTokenHash',repeat('c',64),'variableSymbol','1234567891'),
   jsonb_build_object('eventId','WALK-QA','tier','STANDARD','resumeTokenHash',repeat('d',64),'statusTokenHash',repeat('d',64),'variableSymbol','1234567892')
  )) INTO outcome;
 cid:=(outcome->>'cartId')::uuid;
 IF jsonb_array_length(outcome->'references')<>2 OR
    EXISTS(SELECT 1 FROM jsonb_array_elements(outcome->'references') r WHERE r->>'registrationStatus'<>'PAYMENT_DRAFT')
   THEN RAISE EXCEPTION 'Cart response failed draft gate'; END IF;
 IF (SELECT count(*) FROM public.imperion_rsvp_submissions WHERE cart_id=cid AND status<>'PAYMENT_DRAFT')<>0
   THEN RAISE EXCEPTION 'Cart row bypass'; END IF;
 -- The existing atomic proof RPC records the cart PDF first, then its member evidence.
 BEGIN
  UPDATE public.imperion_rsvp_submissions SET payment_evidence_status='PROOF_RECEIVED',
    payment_evidence_received_at=now() WHERE cart_id=cid;
  RAISE EXCEPTION 'Cart member without stored cart PDF accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO storage.objects VALUES ('imperion-academy-payment-proofs',cartp);
 UPDATE public.imperion_rsvp_carts SET payment_evidence_status='PROOF_RECEIVED',
   payment_evidence_received_at=now(),payment_pdf_path=cartp,payment_pdf_sha256=repeat('e',64) WHERE id=cid;
 UPDATE public.imperion_rsvp_submissions SET payment_evidence_status='PROOF_RECEIVED',
   payment_evidence_received_at=now() WHERE cart_id=cid;
 IF (SELECT count(*) FROM public.imperion_rsvp_submissions WHERE cart_id=cid
       AND status='RECEIVED_UNCONFIRMED' AND bank_verified_at IS NULL)<>2
   THEN RAISE EXCEPTION 'Cart proof did not complete both items'; END IF;
 RAISE NOTICE 'PASS: no-PDF, direct status, absent object, wrong bucket, stored PDF, bank flag, free HEMA, free walk, six other paid categories, maybe, mixed-category atomic cart, cart without proof, cart promotion';
END;
$test$;

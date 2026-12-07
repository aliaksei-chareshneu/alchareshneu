-- Isolated PostgreSQL fixture only. This file must never be run against production.
\set ON_ERROR_STOP on
DO $$ BEGIN
 IF current_database()<>'druzina_member_test' THEN RAISE EXCEPTION 'fixture-only database guard'; END IF;
END $$;
BEGIN;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
-- Minimal fixture for the provider's JSON claim helper. Do not set legacy per-claim GUCs.
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
 AS $jwt$ SELECT nullif(current_setting('request.jwt.claims', true), '')::jsonb $jwt$;
CREATE SCHEMA cron;
CREATE SCHEMA private;
CREATE FUNCTION cron.schedule(text,text,text) RETURNS int LANGUAGE sql AS 'SELECT 1';
CREATE SCHEMA storage;
CREATE TABLE storage.buckets(id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);

\ir ../supabase/migrations/20261025_imperion_rsvp.sql
\ir ../supabase/migrations/20261025_imperion_catalog_feed.sql
\ir ../supabase/migrations/20261025_rsvp_catalog_modes.sql
\ir ../supabase/migrations/20261109_druzina_training_payments.sql
\ir ../supabase/migrations/20261109_druzina_restore_individual_rates.sql
\ir ../supabase/migrations/20261116_druzina_fio_auto_reconcile.sql
\ir ../supabase/migrations/20261119_unified_osvc_paid_events.sql
\ir ../supabase/migrations/20261122_osvc_hema_raiffeisen_consent.sql
ALTER TABLE public.imperion_rsvp_submissions
 ADD COLUMN discovery_source text, ADD COLUMN utm_source text,
 ADD COLUMN utm_medium text, ADD COLUMN utm_campaign text;
\ir ../supabase/migrations/20261123_imperion_multi_event_cart.sql
\ir ../supabase/migrations/20261124_cart_single_and_starter4.sql

INSERT INTO public.imperion_rsvp_events
 (event_id,title,community,category,begins_at,ends_at,venue,price_czk,
  data_controller,rules_url,is_open,registration_mode)
VALUES
 ('FIX-HEMA-1','Synthetic free HEMA','Družina Moravy','HEMA Training',now()+interval '1 day',now()+interval '25 hr','Fixture',0,
  'Družina Moravy, z. s.','https://aliaksei-chareshneu.github.io/alchareshneu/druzina/rules/',true,'FORM'),
 ('FIX-HEMA-2','Synthetic paid HEMA','Družina Moravy','HEMA Training',now()+interval '2 day',now()+interval '49 hr','Fixture',240,
  'Aliaksei Chareshneu (OSVČ)','https://aliaksei-chareshneu.github.io/alchareshneu/druzina/rules/',true,'FORM'),
 ('FIX-WALK-1','Synthetic hike','BrnoWalkers','Hike',now()+interval '1 day',now()+interval '25 hr','Fixture',0,
  'Družina Moravy, z. s.','https://aliaksei-chareshneu.github.io/alchareshneu/register/safety/',true,'FORM');

INSERT INTO public.imperion_rsvp_submissions
 (id,event_id,first_name,last_name,email,phone,age_group,rsvp_status,safety_acknowledged,safety_version,photo_choice,data_controller,language,retention_until,payment_status_token_hash)
 VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','FIX-HEMA-2','Old','Fixture','old@example.test','+420777123456','adult','YES',true,'fixture',
  'NO','Aliaksei Chareshneu (OSVČ)','en',now()+interval '30 day',repeat('c',64));
\ir ../supabase/migrations/20261206083000_druzina_member_account.sql
-- Re-apply to verify the additive schema can be reloaded safely.
\ir ../supabase/migrations/20261206083000_druzina_member_account.sql

INSERT INTO auth.users VALUES ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM imperion_rsvp_submissions WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
                AND member_user_id IS NULL AND member_attended_at IS NULL
                AND payment_status_token_hash=repeat('c',64) AND data_controller='Aliaksei Chareshneu (OSVČ)')
  THEN RAISE EXCEPTION 'legacy_row_changed'; END IF;
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.imperion_rsvp_submissions'::regclass)
  THEN RAISE EXCEPTION 'rls_off'; END IF;
 IF has_table_privilege('authenticated','public.imperion_rsvp_submissions','SELECT,INSERT,UPDATE')
   OR has_table_privilege('anon','public.imperion_rsvp_submissions','SELECT,INSERT,UPDATE')
   OR has_function_privilege('authenticated','public.imperion_rsvp_cart_create(jsonb,jsonb)','EXECUTE')
   OR has_function_privilege('anon','public.imperion_rsvp_cart_create(jsonb,jsonb)','EXECUTE')
   OR NOT has_function_privilege('service_role','public.imperion_rsvp_cart_create(jsonb,jsonb)','EXECUTE')
   THEN RAISE EXCEPTION 'unexpected_role_access'; END IF;
END $$;
\echo PASS migration replay, preserved legacy, denied anonymous/authenticated table and RPC privileges

SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claims','{"role":"authenticated"}',true);
DO $gate$ BEGIN
 BEGIN
  PERFORM public.imperion_rsvp_cart_create('{}'::jsonb,'[]'::jsonb);
  RAISE EXCEPTION 'missing_role_gate';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'not_authorized' THEN RAISE; END IF;
 END;
END $gate$;
\echo PASS non-service request claims cannot use the cart RPC
SELECT set_config('request.jwt.claims','{"role":"service_role"}',true);
DO $$
DECLARE
 v_key uuid:='11111111-1111-4111-8111-111111111111';
 v_base jsonb:=jsonb_build_object('first','Test','last','Fixture','email','test@example.test',
   'phone','+420777123456','age','adult','photo','NO','futureUpdates',false,'language','en','rsvp','YES',
   'paymentVariableSymbol','1000000001','cartTokenHash',repeat('a',64),'memberGate',true);
 v_free jsonb:=jsonb_build_object('eventId','FIX-HEMA-1','tier','STANDARD',
   'resumeTokenHash',repeat('d',64),'statusTokenHash',repeat('d',64),'variableSymbol','2000000001');
 v_paid jsonb:=jsonb_build_object('eventId','FIX-HEMA-2','tier','STANDARD',
   'resumeTokenHash',repeat('e',64),'statusTokenHash',repeat('e',64),'variableSymbol','2000000002');
 v_walk jsonb:=jsonb_build_object('eventId','FIX-WALK-1','tier','STANDARD',
   'resumeTokenHash',repeat('f',64),'statusTokenHash',repeat('f',64),'variableSymbol','2000000003');
 v_result jsonb;
BEGIN
 BEGIN
  PERFORM public.imperion_rsvp_cart_create(v_base,jsonb_build_array(v_free));
  RAISE EXCEPTION 'missing_ownership_gate';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'training_account_required' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.imperion_rsvp_cart_create(v_base||jsonb_build_object('memberUserId',v_key),jsonb_build_array(v_walk,v_paid));
  RAISE EXCEPTION 'missing_paid_pdf_gate';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'payment_pdf_required' THEN RAISE; END IF;
 END;
 IF (SELECT count(*) FROM public.imperion_rsvp_carts)<>0 THEN RAISE EXCEPTION 'partial_cart_persisted'; END IF;
 v_result:=public.imperion_rsvp_cart_create(v_base||jsonb_build_object('memberUserId',v_key),jsonb_build_array(v_free,v_walk));
 IF jsonb_array_length(v_result->'references')<>2 THEN RAISE EXCEPTION 'unexpected_cart_receipt'; END IF;
 IF (SELECT count(*) FROM public.imperion_rsvp_submissions WHERE member_user_id=v_key AND event_id='FIX-HEMA-1')<>1
   OR (SELECT count(*) FROM public.imperion_rsvp_submissions WHERE member_user_id IS NULL AND event_id='FIX-WALK-1')<>1
   THEN RAISE EXCEPTION 'cross_scope_link_error'; END IF;
 BEGIN
  PERFORM public.imperion_rsvp_cart_create(v_base||jsonb_build_object('memberUserId',v_key),jsonb_build_array(v_free));
  RAISE EXCEPTION 'missing_dedup';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'already_registered' THEN RAISE; END IF;
 END;
END $$;
RESET ROLE;
\echo PASS real cart atomicity, non-paid HEMA ownership gate, paid HEMA no-PDF route denied, legal scope and idempotence

DELETE FROM auth.users WHERE id='11111111-1111-4111-8111-111111111111';
DO $$ BEGIN
 IF (SELECT count(*) FROM public.imperion_rsvp_submissions WHERE event_id='FIX-HEMA-1' AND member_user_id IS NULL)<>1
   THEN RAISE EXCEPTION 'auth_deletion_erased_booking_or_left_link'; END IF;
END $$;
\echo PASS account deletion preserves original RSVP and clears private linkage
ROLLBACK;

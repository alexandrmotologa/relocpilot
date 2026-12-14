-- Isolated schema and tables for RelocPilot on shared or dedicated Supabase Postgres.
-- Run once in Supabase SQL Editor or via migration, then configure:
--   SUPABASE_URL, SUPABASE_API_KEY, RELOCPILOT_SERVER_DB_SECRET

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE SCHEMA IF NOT EXISTS relocpilot_internal;
REVOKE ALL ON SCHEMA relocpilot_internal FROM PUBLIC;
GRANT USAGE ON SCHEMA relocpilot_internal TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS relocpilot_internal.app_config (
  key text PRIMARY KEY,
  secret_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE relocpilot_internal.app_config FROM PUBLIC, anon, authenticated;
ALTER TABLE relocpilot_internal.app_config ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION relocpilot_internal.verify_server_secret()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  provided text;
  expected_hash text;
BEGIN
  provided := coalesce(current_setting('request.headers', true)::jsonb ->> 'x-relocpilot-server-secret', '');
  IF provided = '' THEN
    RETURN false;
  END IF;
  SELECT secret_hash INTO expected_hash
  FROM relocpilot_internal.app_config
  WHERE key = 'server_secret'
  LIMIT 1;
  IF expected_hash IS NULL THEN
    RETURN false;
  END IF;
  RETURN encode(extensions.digest(convert_to(provided, 'UTF8'), 'sha256'), 'hex') = expected_hash;
END;
$$;

REVOKE ALL ON FUNCTION relocpilot_internal.verify_server_secret() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION relocpilot_internal.verify_server_secret() TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.relocpilot_workspaces (
  id text PRIMARY KEY,
  version int NOT NULL DEFAULT 1,
  active_case_id text NOT NULL,
  active_wfa_id text NOT NULL,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  corridors jsonb NOT NULL DEFAULT '[]'::jsonb,
  stays jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.relocpilot_cases (
  workspace_id text NOT NULL REFERENCES public.relocpilot_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  employee_name text NOT NULL,
  role_title text NOT NULL,
  corridor_id text NOT NULL,
  origin_country text NOT NULL,
  destination_country text NOT NULL,
  nationality text NOT NULL,
  has_dependents boolean NOT NULL DEFAULT false,
  passport_expiry_date text NOT NULL,
  target_start_date text NOT NULL,
  criminal_check_issued_date text,
  milestone_signoffs jsonb NOT NULL DEFAULT '{}'::jsonb,
  hr_signoff jsonb,
  legal_signoff jsonb,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.relocpilot_wfa_requests (
  workspace_id text NOT NULL REFERENCES public.relocpilot_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  employee_id text NOT NULL,
  employee_name text NOT NULL,
  role_title text NOT NULL,
  jurisdiction_code text NOT NULL,
  city text NOT NULL,
  start_date text NOT NULL,
  end_date text NOT NULL,
  has_contract_signing_authority boolean NOT NULL DEFAULT false,
  company_has_local_entity boolean NOT NULL DEFAULT false,
  raw_prompt text NOT NULL DEFAULT '',
  parser_source text NOT NULL DEFAULT 'manual',
  decision jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.relocpilot_audit_log (
  workspace_id text NOT NULL REFERENCES public.relocpilot_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  timestamp timestamptz NOT NULL,
  actor text NOT NULL,
  action text NOT NULL,
  target_id text,
  detail text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.relocpilot_outbox (
  workspace_id text NOT NULL REFERENCES public.relocpilot_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  channel text NOT NULL,
  recipient text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  created_at timestamptz NOT NULL,
  dispatched_at timestamptz,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.relocpilot_rate_limits (
  bucket_key text PRIMARY KEY,
  hits int NOT NULL DEFAULT 0,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.relocpilot_workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relocpilot_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relocpilot_wfa_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relocpilot_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relocpilot_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relocpilot_rate_limits ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.relocpilot_workspaces TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.relocpilot_cases TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.relocpilot_wfa_requests TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.relocpilot_audit_log TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.relocpilot_outbox TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.relocpilot_rate_limits TO anon, authenticated, service_role;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'relocpilot_workspaces',
    'relocpilot_cases',
    'relocpilot_wfa_requests',
    'relocpilot_audit_log',
    'relocpilot_outbox',
    'relocpilot_rate_limits'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS relocpilot_secret_policy ON public.%I;', tbl);
    EXECUTE format(
      'CREATE POLICY relocpilot_secret_policy ON public.%I FOR ALL USING (relocpilot_internal.verify_server_secret()) WITH CHECK (relocpilot_internal.verify_server_secret());',
      tbl
    );
  END LOOP;
END $$;

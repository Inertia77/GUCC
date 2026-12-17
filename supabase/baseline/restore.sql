\set ON_ERROR_STOP on
BEGIN;
DO $guard$
BEGIN
  IF current_database() <> 'gucc_rehearsal' OR
     current_setting('gucc.isolated_test',true) IS DISTINCT FROM 'yes' OR
     inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'Only the isolated local GUCC rehearsal is allowed';
  END IF;
END
$guard$;
DO $empty$
BEGIN
  IF EXISTS (SELECT FROM pg_namespace WHERE nspname IN ('auth','gucc_private','gucc_backup'))
     OR EXISTS (SELECT FROM pg_class WHERE relnamespace='public'::regnamespace)
     OR EXISTS (SELECT FROM pg_proc WHERE pronamespace='public'::regnamespace)
     OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')) THEN
    RAISE EXCEPTION 'A fresh PostgreSQL 17 database is required';
  END IF;
END
$empty$;
-- Stand-ins for managed platform objects. No external authentication system.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, created_at timestamptz DEFAULT now());
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA auth TO authenticated,anon,service_role;
SET LOCAL search_path=public,extensions;
CREATE SCHEMA gucc_private;
\ir tables.sql
SET LOCAL check_function_bodies=off;
\ir functions.sql
SET LOCAL check_function_bodies=on;
\ir relations.sql
-- Compile again with every dependency present.
\ir functions.sql
\ir access.sql
COMMIT;

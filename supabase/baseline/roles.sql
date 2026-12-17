\set ON_ERROR_STOP on
DO $guard$
BEGIN
  IF current_database() <> 'gucc_rehearsal' OR
     current_setting('gucc.isolated_test',true) IS DISTINCT FROM 'yes' OR
     inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'Only the isolated local GUCC rehearsal is allowed';
  END IF;
END
$guard$;
BEGIN;
-- Fabricated, transaction-scoped principals. No calls to Auth.
INSERT INTO auth.users(id,email) VALUES
 ('10000000-0000-4000-8000-000000000001','owner@example.invalid'),
 ('10000000-0000-4000-8000-000000000002','other@example.invalid');
INSERT INTO public.app_users(user_id,email)
 SELECT id,email FROM auth.users WHERE email='owner@example.invalid';
INSERT INTO public.creator_projects(project_id,owner_user_id,name)
 SELECT 'test-scope',user_id,'Scope fixture' FROM public.app_users;
INSERT INTO public.creator_video_workspaces(project_id,video_id,owner_user_id,title)
 SELECT 'test-scope','test-video',user_id,'Fixture' FROM public.app_users;
INSERT INTO public.creator_deliverable_versions(project_id,video_id,owner_user_id,deliverable_key,revision,record)
 SELECT 'test-scope','test-video',user_id,'script',1,'{}'::jsonb FROM public.app_users;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
DO $owner$
BEGIN
 IF (SELECT count(user_id) FROM public.app_users)<>1 OR
    (SELECT count(*) FROM public.creator_deliverable_versions)<>1 THEN
   RAISE EXCEPTION 'Owner cannot see its fixture';
 END IF;
 IF has_column_privilege('public.app_users','email','SELECT') OR
    has_function_privilege('public.register_app_owner(text)','EXECUTE') THEN
   RAISE EXCEPTION 'Client role has administrative grants';
 END IF;
END
$owner$;
SET LOCAL request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
DO $other$
BEGIN
 IF EXISTS(SELECT user_id FROM public.app_users) OR
    EXISTS(SELECT FROM public.creator_deliverable_versions) THEN
   RAISE EXCEPTION 'Non-owner could see another user';
 END IF;
END
$other$;
SET LOCAL ROLE anon;
SET LOCAL request.jwt.claim.sub='';
DO $anonymous$
BEGIN
 IF has_any_column_privilege('public.app_users','SELECT') OR
    has_any_column_privilege('public.creator_deliverable_versions','SELECT') OR
    has_function_privilege('public.register_app_owner(text)','EXECUTE') THEN
   RAISE EXCEPTION 'Anonymous access unexpected';
 END IF;
END
$anonymous$;
ROLLBACK;
DO $cleanup$
BEGIN
 IF EXISTS(SELECT FROM auth.users) OR EXISTS(SELECT FROM public.creator_deliverable_versions) THEN
   RAISE EXCEPTION 'Fixture rollback failed';
 END IF;
END
$cleanup$;
\echo Owner, non-owner, anonymous and rollback assertions passed

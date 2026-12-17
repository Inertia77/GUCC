DO $guard$
BEGIN
  IF current_database() <> 'gucc_rehearsal' OR
     current_setting('gucc.isolated_test',true) IS DISTINCT FROM 'yes' OR
     inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'Only the isolated local GUCC rehearsal is allowed';
  END IF;
END
$guard$;

CREATE OR REPLACE FUNCTION gucc_private.aura_discovery_action(p_action text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_owner uuid:=auth.uid();
 v_id uuid;
 v_content text;
 v_created timestamptz;
 v_row gucc_private.aura_discoveries%rowtype;
begin
 if v_owner is null or not exists(select 1 from public.app_users where user_id=v_owner and is_active=true) then
  raise exception 'GUCC authorization required' using errcode='42501';
 end if;
 if p_action='list' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',id,'text',content,'createdAt',created_at,'deletedAt',deleted_at) order by created_at desc,id) from gucc_private.aura_discoveries where owner_id=v_owner),'[]'::jsonb);
 end if;
 v_id:=(p_payload->>'id')::uuid;
 if v_id is null then raise exception 'Discovery id required'; end if;
 if p_action='save' then
  v_content:=btrim(coalesce(p_payload->>'text',''));
  v_created:=(p_payload->>'createdAt')::timestamptz;
  if char_length(v_content) not between 1 and 2000 or v_created is null then raise exception 'Discovery content or date invalid'; end if;
  insert into gucc_private.aura_discoveries(owner_id,id,content,created_at) values(v_owner,v_id,v_content,v_created) on conflict(owner_id,id) do nothing;
  select * into v_row from gucc_private.aura_discoveries where owner_id=v_owner and id=v_id;
  if v_row.deleted_at is null and (v_row.content<>v_content or v_row.created_at<>v_created) then raise exception 'Discovery id conflict'; end if;
 elsif p_action='delete' then
  update gucc_private.aura_discoveries set content='',deleted_at=coalesce(deleted_at,now()) where owner_id=v_owner and id=v_id returning * into v_row;
  if not found then raise exception 'Discovery not found' using errcode='P0002'; end if;
 else raise exception 'Unsupported discovery action';
 end if;
 return jsonb_build_object('id',v_row.id,'text',v_row.content,'createdAt',v_row.created_at,'deletedAt',v_row.deleted_at);
end $function$;

CREATE OR REPLACE FUNCTION gucc_private.character_verifications()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(jsonb_build_object('character_id',cp.character_id,'updated_at',cp.updated_at,
   'verified_at',case when v.progress_updated_at=cp.updated_at and (v.research_status,v.build_status)=(cp.research_status,cp.build_status) then v.verified_at end,
   'source',case when v.progress_updated_at=cp.updated_at and (v.research_status,v.build_status)=(cp.research_status,cp.build_status) then v.source end)),'[]'::jsonb)
 from public.character_progress cp left join gucc_private.character_status_verifications v using(character_id)
 where auth.uid() is not null and exists(select 1 from public.app_users where user_id=auth.uid() and is_active);
$function$;

CREATE OR REPLACE FUNCTION gucc_private.creator_os_owns_publish_project(p_project_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select auth.uid() is not null
    and exists (select 1 from public.app_users where user_id=auth.uid() and is_active)
    and exists (select 1 from public.creator_projects where project_id=p_project_id and owner_user_id=auth.uid());
$function$;

CREATE OR REPLACE FUNCTION gucc_private.creator_os_save_publish_draft(p_project_id text, p_video_id text, p_draft jsonb, p_expected_revision bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_row public.creator_os_publish_drafts;
begin
  if v_uid is null or not exists (select 1 from public.app_users where user_id = v_uid and is_active) then
    raise exception 'OWNER_ACCESS_REQUIRED' using errcode = '42501';
  end if;
  -- Canonical project ownership is checked under RLS. The root lock serializes
  -- first insert and update races without modifying the root or its revision.
  perform 1 from public.creator_projects where project_id = p_project_id and owner_user_id = v_uid for update;
  if not found then raise exception 'PROJECT_NOT_AVAILABLE' using errcode = '42501'; end if;
  if p_expected_revision is null or p_expected_revision < 0
    or coalesce(jsonb_typeof(p_draft), '') <> 'object'
    or p_draft->'project'->>'creatorProjectId' is distinct from p_project_id
    or p_draft->'project'->>'videoId' is distinct from p_video_id
    or p_draft->>'schemaVersion' is distinct from 'gucc-publish-console-1'
    or length(coalesce(p_video_id, '')) not between 1 and 200
    or octet_length(p_draft::text) > 2097152 then
    raise exception 'INVALID_PUBLISH_DRAFT' using errcode = '22023';
  end if;
  if not exists(select 1 from public.creator_video_workspaces where project_id=p_project_id and video_id=p_video_id and owner_user_id=v_uid) then
    raise exception 'VIDEO_NOT_AVAILABLE' using errcode='42501';
  end if;
  select * into v_row from public.creator_os_publish_drafts
    where owner_user_id = v_uid and project_id = p_project_id and video_id = p_video_id for update;
  if coalesce(v_row.revision, 0) <> p_expected_revision then
    return jsonb_build_object('conflict', true, 'current', to_jsonb(v_row));
  end if;
  if v_row.revision is null then
    insert into public.creator_os_publish_drafts(owner_user_id, project_id, video_id, draft_data)
      values (v_uid, p_project_id, p_video_id, p_draft) returning * into v_row;
  else
    update public.creator_os_publish_drafts set draft_data = p_draft, revision = revision + 1, updated_at = now()
      where owner_user_id = v_uid and project_id = p_project_id and video_id = p_video_id returning * into v_row;
  end if;
  return jsonb_build_object('conflict', false, 'current', to_jsonb(v_row));
end;
$function$;

CREATE OR REPLACE FUNCTION gucc_private.creator_publication_history(p_project_id text, p_video_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF NOT gucc_private.creator_workspace_owns_project(p_project_id,auth.uid()) THEN
   RAISE EXCEPTION 'OWNER_ACCESS_REQUIRED' USING ERRCODE='42501';
 END IF;
 RETURN COALESCE((SELECT jsonb_agg((to_jsonb(p)-'owner_user_id')||jsonb_build_object(
   'manual_review_snapshots',COALESCE((SELECT jsonb_agg(r.report ORDER BY r.metrics_captured_through DESC,r.performance_report_id)
     FROM public.creator_performance_reports r
     WHERE r.publication_id=p.publication_id AND r.project_id=p.project_id
       AND r.owner_user_id=auth.uid() AND r.report_key LIKE 'MANUAL:'||p.publication_id||':%'),'[]'::jsonb))
   ORDER BY p.created_at DESC,p.publication_id DESC)
 FROM public.creator_publications p
 WHERE p.project_id=p_project_id AND p.video_id=p_video_id AND p.owner_user_id=auth.uid()),'[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION gucc_private.creator_record_performance(p_project_id text, p_video_id text, p_publication_id uuid, p_snapshot jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); publication public.creator_publications; result public.creator_performance_reports; captured timestamptz;
begin
 if not gucc_private.creator_workspace_owns_project(p_project_id,uid) then raise exception 'OWNER_ACCESS_REQUIRED' using errcode='42501';end if;
 select * into publication from public.creator_publications where publication_id=p_publication_id and project_id=p_project_id and video_id=p_video_id and owner_user_id=uid and status='PUBLISHED' for update;
 if not found then raise exception 'PUBLISHED_RECORD_REQUIRED' using errcode='42501';end if;
 if jsonb_typeof(p_snapshot) is distinct from 'object' or length(coalesce(p_snapshot->>'id','')) not between 1 and 150 or octet_length(p_snapshot::text)>262144 then raise exception 'INVALID_METRIC_SNAPSHOT';end if;
 captured:=(p_snapshot->>'capturedAt')::timestamptz;
 if captured is null or captured>now()+interval '5 minutes' then raise exception 'VALID_CAPTURE_TIME_REQUIRED';end if;
 select * into result from public.creator_performance_reports where project_id=p_project_id and owner_user_id=uid and report_key='MANUAL:'||p_publication_id||':'||(p_snapshot->>'id');
 if found then
  if result.report is distinct from p_snapshot then raise exception 'METRIC_HISTORY_IMMUTABLE';end if;
  return to_jsonb(result);
 end if;
 insert into public.creator_performance_reports(project_id,owner_user_id,report_key,variant_id,publication_id,window_start,window_end,metrics_captured_through,report)
 values(p_project_id,uid,'MANUAL:'||p_publication_id||':'||(p_snapshot->>'id'),publication.variant_id,p_publication_id,captured,captured,captured,p_snapshot) returning * into result;
 return to_jsonb(result);
end $function$;

CREATE OR REPLACE FUNCTION gucc_private.creator_record_publication(p_project_id text, p_video_id text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 uid uuid:=auth.uid(); key text:=p_payload->>'platform'; platform_name text; platform uuid;
 vid uuid; channel uuid; presentation uuid; package uuid; result public.creator_publications;
 prior public.creator_publications; request_id uuid:=(p_payload->>'requestId')::uuid;
 outcome text:=p_payload->>'status'; data jsonb:=p_payload->'fields';
 link text:=nullif(btrim(p_payload->>'postUrl'),''); post text:=nullif(btrim(p_payload->>'postId'),'');
 previous_context text:=current_setting('app.creator_manual_record',true);
begin
 if uid is null or not exists(select 1 from public.app_users where user_id=uid and is_active) then raise exception 'OWNER_ACCESS_REQUIRED' using errcode='42501';end if;
 perform 1 from public.creator_video_workspaces v join public.creator_projects p using(project_id)
 where v.project_id=p_project_id and v.video_id=p_video_id and v.owner_user_id=uid and p.owner_user_id=uid for update of v;
 if not found then raise exception 'VIDEO_NOT_AVAILABLE' using errcode='42501';end if;
 platform_name:=case key when 'bilibili' then 'B站' when 'douyin' then '抖音' when 'xiaohongshu' then '小红书' when 'wechat' then 'WeChat' when 'youtube' then 'YouTube' when 'tiktok' then 'TikTok' end;
 if platform_name is null or request_id is null or outcome is null or outcome not in ('READY_TO_PUBLISH','PUBLISHED','FAILED')
 or p_payload->>'humanConfirmed' is distinct from 'true' or jsonb_typeof(data) is distinct from 'object'
 or octet_length(p_payload::text)>524288 then raise exception 'INVALID_MANUAL_PUBLICATION' using errcode='22023';end if;
 if link is not null and link !~ '^https://[^[:space:]]+$' then raise exception 'HTTPS_POST_URL_REQUIRED';end if;
 if outcome='PUBLISHED' and link is null and post is null then raise exception 'POST_URL_OR_ID_REQUIRED';end if;
 select * into result from public.creator_publications where owner_user_id=uid and metadata->>'recordSource'='external_manual' and metadata->>'requestId'=request_id::text;
 if found then
  if result.project_id<>p_project_id or result.video_id<>p_video_id or result.metadata->'requestPayload' is distinct from p_payload then raise exception 'REQUEST_ID_REUSED';end if;
  return to_jsonb(result);
 end if;
 select * into prior from public.creator_publications where project_id=p_project_id and video_id=p_video_id and owner_user_id=uid and metadata->>'platformKey'=key order by created_at desc,publication_id desc limit 1;
 if coalesce(p_payload->>'previousPublicationId','')<>coalesce(prior.publication_id::text,'') then raise exception 'PUBLICATION_REVISION_CONFLICT' using errcode='40001';end if;
 select id into platform from public.platforms where name=platform_name;
 if platform is null then raise exception 'PLATFORM_NOT_REGISTERED';end if;
 insert into public.creator_variants(project_id,owner_user_id,variant_key,label,video_id,metadata)
 values(p_project_id,uid,'VIDEO:'||p_video_id,p_video_id,p_video_id,jsonb_build_object('source','manual_console'))
 on conflict(project_id,owner_user_id,variant_key) do nothing;
 select variant_id into vid from public.creator_variants where project_id=p_project_id and owner_user_id=uid and variant_key='VIDEO:'||p_video_id and video_id=p_video_id;
 if vid is null then raise exception 'VARIANT_IDENTITY_CONFLICT';end if;
 insert into public.creator_channels(owner_user_id,platform_id,channel_key,name,primary_language)
 values(uid,platform,'manual:'||key,platform_name,case when key in ('youtube','tiktok') then 'zh-Hant' else 'zh-Hans' end)
 on conflict(owner_user_id,channel_key) do nothing;
 select channel_id into channel from public.creator_channels where owner_user_id=uid and channel_key='manual:'||key and platform_id=platform;
 if channel is null then raise exception 'CHANNEL_IDENTITY_CONFLICT';end if;
 -- Each event receives a fresh field snapshot. No approved package is overwritten.
 insert into public.creator_platform_presentations(project_id,owner_user_id,variant_id,platform_id,title,description,platform_metadata)
 values(p_project_id,uid,vid,platform,coalesce(data->>'title',''),coalesce(data->>'description',data->>'caption',data->>'body',''),data)
 on conflict(variant_id,platform_id) do update set title=excluded.title,description=excluded.description,platform_metadata=excluded.platform_metadata returning presentation_id into presentation;
 insert into public.creator_publish_packages(project_id,owner_user_id,package_key,variant_id,presentation_id,channel_id,video_id,package_manifest,metadata)
 values(p_project_id,uid,'MANUAL:'||request_id,vid,presentation,channel,p_video_id,data,jsonb_build_object('recordSource','external_manual','mediaVerified',false)) returning publish_package_id into package;
 perform set_config('app.creator_manual_record',uid::text,true);
 insert into public.creator_publications(project_id,owner_user_id,variant_id,channel_id,video_id,status,post_url,post_id,published_at,failure_reason,publish_package_id,publish_package_snapshot,
 final_publish_confirmed_at,final_publish_confirmed_by,publication_mode,retry_of_publication_id,repost_of_publication_id,metadata)
 values(p_project_id,uid,vid,channel,p_video_id,outcome,link,post,(p_payload->>'publishedAt')::timestamptz,p_payload->>'note',package,data,
 case when outcome='PUBLISHED' then now() end,case when outcome='PUBLISHED' then uid end,
 case when prior.status='FAILED' then 'RETRY' when prior.status='PUBLISHED' and prior.post_url is distinct from link then 'REPOST' else 'INITIAL' end,
 case when prior.status='FAILED' then prior.publication_id end,
 case when prior.status='PUBLISHED' and prior.post_url is distinct from link then prior.publication_id end,
 jsonb_build_object('recordSource','external_manual','platformKey',key,'requestId',request_id,'requestPayload',p_payload,'supersedesPublicationId',prior.publication_id,'humanConfirmed',true)) returning * into result;
 perform set_config('app.creator_manual_record',coalesce(previous_context,''),true);
 return to_jsonb(result);
end $function$;

CREATE OR REPLACE FUNCTION gucc_private.creator_workspace_owns_project(p_project_id text, p_owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select auth.uid() is not null and auth.uid()=p_owner and exists(select 1 from public.app_users where user_id=auth.uid() and is_active) and exists(select 1 from public.creator_projects where project_id=p_project_id and owner_user_id=auth.uid()); $function$;

CREATE OR REPLACE FUNCTION gucc_private.creator_workspace_publication_receipts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare e record; prior jsonb;
begin
 for e in select key,value from jsonb_each(coalesce(new.draft_data->'execution','{}')) loop
  prior=case when tg_op='UPDATE' then old.draft_data->'execution'->e.key else '{}'::jsonb end;
  if e.value->>'status'='已发布' and coalesce(e.value->>'postUrl','')~'^https://[^ /]+' and e.value is distinct from prior then
   insert into public.creator_project_events(project_id,owner_user_id,event_type,state,detail)
   values(new.project_id,new.owner_user_id,'VIDEO_PUBLICATION_RECORDED','PUBLISHED',jsonb_build_object('videoId',new.video_id,'platform',e.key,'postUrl',e.value->>'postUrl','postId',e.value->>'postId','source','human_publish_console','draftRevision',new.revision));
  end if;
 end loop;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION gucc_private.creator_workspace_register_video(p_project_id text, p_video_id text, p_title text, p_expected_revision bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); s public.creator_os_workspace_snapshots; v public.creator_video_workspaces;
begin
 if uid is null or not exists(select 1 from public.app_users where user_id=uid and is_active) then raise exception 'OWNER_ACCESS_REQUIRED' using errcode='42501';end if;
 perform 1 from public.creator_projects where project_id=p_project_id and owner_user_id=uid for update;
 if not found then raise exception 'PROJECT_NOT_AVAILABLE' using errcode='42501';end if;
 select * into s from public.creator_os_workspace_snapshots where project_id=p_project_id and owner_user_id=uid for update;
 select * into v from public.creator_video_workspaces where project_id=p_project_id and video_id=p_video_id and owner_user_id=uid;
 if found then
  if v.title is distinct from btrim(p_title) then raise exception 'VIDEO_ID_ALREADY_EXISTS';end if;
  return jsonb_build_object('video',to_jsonb(v),'snapshot',to_jsonb(s));
 end if;
 if p_expected_revision is null or coalesce(s.revision,0)<>p_expected_revision then raise exception 'PROJECT_REVISION_CONFLICT' using errcode='40001';end if;
 if p_video_id is null or p_video_id!~'^[A-Za-z][A-Za-z0-9_.-]{0,119}$' or length(btrim(coalesce(p_title,''))) not between 1 and 240 then raise exception 'INVALID_VIDEO';end if;
 insert into public.creator_video_workspaces(project_id,video_id,owner_user_id,title) values(p_project_id,p_video_id,uid,btrim(p_title)) returning * into v;
 if s.project_id is not null then
  update public.creator_os_workspace_snapshots set project_data=jsonb_set(project_data,'{videos}',coalesce(project_data->'videos','[]')||jsonb_build_array(jsonb_build_object('videoId',p_video_id,'branch',p_video_id,'name',btrim(p_title)))),revision=revision+1,updated_at=now()
   where project_id=p_project_id and owner_user_id=uid returning * into s;
 end if;
 return jsonb_build_object('video',to_jsonb(v),'snapshot',to_jsonb(s));
end $function$;

CREATE OR REPLACE FUNCTION gucc_private.creator_workspace_save_deliverable(p_project_id text, p_video_id text, p_key text, p_status text, p_evidence jsonb, p_note text, p_expected_revision bigint)
 RETURNS creator_deliverable_records
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.creator_deliverable_records; uid uuid:=auth.uid(); a jsonb;
begin
 if uid is null or not exists(select 1 from public.app_users where user_id=uid and is_active) then
  raise exception 'OWNER_ACCESS_REQUIRED' using errcode='42501'; end if;
 perform 1 from public.creator_video_workspaces v join public.creator_projects p using(project_id)
  where v.project_id=p_project_id and v.video_id=p_video_id and v.owner_user_id=uid and p.owner_user_id=uid for update of v;
 if not found then raise exception 'VIDEO_NOT_AVAILABLE' using errcode='42501'; end if;
 if p_expected_revision is null or p_expected_revision<0 or p_key is null or p_key not in ('script','subtitle','visual','sound','cover','publish')
  or p_status is null or p_status not in ('not_started','in_progress','review','confirmed','blocked')
  or coalesce(jsonb_typeof(p_evidence),'')<>'object' or octet_length(p_evidence::text)>2097152 then
  raise exception 'INVALID_DELIVERABLE' using errcode='22023'; end if;
 select * into r from public.creator_deliverable_records where project_id=p_project_id and video_id=p_video_id and deliverable_key=p_key;
 if nullif(p_evidence->>'requestId','') is not null and r.evidence->>'requestId'=p_evidence->>'requestId' then return r; end if;
 if coalesce(r.revision,0)<>p_expected_revision then raise exception 'DELIVERABLE_REVISION_CONFLICT: refresh and reconcile your retained draft' using errcode='40001'; end if;
 if r.evidence->>'locked'='true' and not (p_status='review' and p_evidence->>'locked'='false' and p_evidence->>'humanReopened'='true' and length(btrim(coalesce(p_note,'')))>0) then
  raise exception 'DELIVERABLE_LOCKED: explicitly reopen before changing' using errcode='42501'; end if;
 -- Manual status confirmation records human judgment, never a claim of observed bytes.
 -- Legacy file-backed callers keep their existing validation.
 if p_status='confirmed' then
  if p_evidence->>'humanConfirmed' is distinct from 'true' then
   raise exception 'CONFIRM_REQUIRES_HUMAN_REVIEW'; end if;
  if not (coalesce(p_evidence->>'confirmationMethod','')='manual' and coalesce(p_evidence->>'confirmationSource','')='human_ui') then
  if coalesce(jsonb_array_length(p_evidence->'artifacts'),0)=0 then
   raise exception 'CONFIRM_REQUIRES_OBSERVED_FILE_AND_HUMAN_REVIEW'; end if;
  for a in select value from jsonb_array_elements(p_evidence->'artifacts') loop
   if coalesce(a->>'observation','') not in ('browser_file','generated_bytes') or coalesce((a->>'sizeBytes')::bigint,0)<=0
    or coalesce(a->>'sha256','')!~'^[a-f0-9]{64}$' or coalesce(a->>'fileName','')='' or (a->>'fileName')~'[/\\]' then
    raise exception 'INVALID_FILE_OBSERVATION'; end if;
  end loop;
  if p_key='subtitle' and (coalesce((p_evidence->'recording'->>'sizeBytes')::bigint,0)<=0 or p_evidence->>'subtitleTimingReviewed' is distinct from 'true') then
   raise exception 'SUBTITLE_REQUIRES_REAL_RECORDING_AND_TIMING_REVIEW'; end if;
  end if;
  if p_evidence->>'locked' is distinct from 'true' then raise exception 'CONFIRMED_OUTPUT_MUST_BE_LOCKED'; end if;
 end if;
 insert into public.creator_deliverable_records(project_id,video_id,deliverable_key,owner_user_id,status,evidence,review_note,reviewed_at,revision)
 values(p_project_id,p_video_id,p_key,uid,p_status,p_evidence,left(coalesce(p_note,''),2000),case when p_status='confirmed' then now() end,coalesce(r.revision,0)+1)
 on conflict(project_id,video_id,deliverable_key) do update set status=excluded.status,evidence=excluded.evidence,review_note=excluded.review_note,
 reviewed_at=excluded.reviewed_at,revision=excluded.revision,updated_at=now() returning * into r;
 for a in select value from jsonb_array_elements(coalesce(p_evidence->'artifacts','[]')) loop
  if coalesce(a->>'observation','') in ('browser_file','generated_bytes') and coalesce(a->>'sha256','')~'^[a-f0-9]{64}$' and coalesce((a->>'sizeBytes')::bigint,0)>0 then
   insert into public.creator_project_files(project_id,owner_user_id,file_key,relative_path,filename,mime_type,size_bytes,checksum,kind,status,storage_provider,artifact_scope_type,artifact_scope_id,metadata)
   values(p_project_id,uid,'VIDEO:'||p_video_id||':'||p_key||':'||(a->>'sha256'),'',a->>'fileName',a->>'mimeType',(a->>'sizeBytes')::bigint,a->>'sha256',p_key,'Ready','local','project',p_project_id,
    jsonb_build_object('videoId',p_video_id,'deliverableKey',p_key,'observation',a,'availability','local_only','qualityConfirmed',p_status='confirmed')) on conflict do nothing;
  end if;
 end loop;
 return r;
end $function$;

CREATE OR REPLACE FUNCTION gucc_private.creator_workspace_snapshot_videos()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v jsonb; merged jsonb; old_title text; new_title text;
BEGIN
 FOR v IN SELECT value FROM jsonb_array_elements(coalesce(new.project_data->'videos','[]')) LOOP
  IF coalesce(v->>'videoId','')='' OR length(v->>'videoId')>120 THEN RAISE EXCEPTION 'INVALID_VIDEO_ID'; END IF;
  INSERT INTO public.creator_video_workspaces(project_id,video_id,owner_user_id,title,legacy_branch)
   VALUES(new.project_id,v->>'videoId',new.owner_user_id,left(coalesce(nullif(v->>'name',''),nullif(v->>'title',''),v->>'videoId'),240),coalesce(v->>'branch',v->>'videoId')) ON CONFLICT DO NOTHING;
  IF TG_OP='UPDATE' THEN
   old_title:=NULL;
   SELECT nullif(btrim(coalesce(nullif(x->>'name',''),x->>'title','')),'') INTO old_title
    FROM jsonb_array_elements(coalesce(old.project_data->'videos','[]')) x
    WHERE x->>'videoId'=v->>'videoId' LIMIT 1;
   new_title:=nullif(btrim(coalesce(nullif(v->>'name',''),v->>'title','')),'');
   -- Do not silently reconcile legacy mismatches or overwrite a canonical title on an unchanged snapshot.
   IF old_title IS NOT NULL AND new_title IS NOT NULL AND new_title IS DISTINCT FROM old_title
      AND EXISTS (
        SELECT 1 FROM jsonb_array_elements(coalesce(new.project_data->'history','[]')) h
        WHERE h->>'action'='VIDEO_TITLE_EDITED' AND h->>'videoId'=v->>'videoId'
          AND h->>'name'=new_title AND nullif(h->>'requestId','') IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(old.project_data->'history','[]')) prev WHERE prev->>'requestId'=h->>'requestId')
      ) THEN
    IF length(new_title)>240 THEN RAISE EXCEPTION 'INVALID_VIDEO_TITLE' USING ERRCODE='22023'; END IF;
    UPDATE public.creator_video_workspaces
    SET title=new_title
    WHERE project_id=new.project_id AND video_id=v->>'videoId' AND owner_user_id=new.owner_user_id
      AND title IS DISTINCT FROM new_title;
   END IF;
  END IF;
 END LOOP;
 SELECT coalesce(jsonb_agg(coalesce((SELECT x FROM jsonb_array_elements(coalesce(new.project_data->'videos','[]')) x WHERE x->>'videoId'=w.video_id LIMIT 1),
  jsonb_build_object('videoId',w.video_id,'branch',coalesce(w.legacy_branch,w.video_id),'name',w.title)) ORDER BY w.created_at,w.video_id),'[]') INTO merged
  FROM public.creator_video_workspaces w WHERE w.project_id=new.project_id AND w.owner_user_id=new.owner_user_id;
 new.project_data=jsonb_set(new.project_data,'{videos}',merged);
 RETURN new;
END $function$;

CREATE OR REPLACE FUNCTION gucc_private.creator_workspace_version_history()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 insert into public.creator_deliverable_versions(project_id,video_id,deliverable_key,revision,owner_user_id,record)
 values(new.project_id,new.video_id,new.deliverable_key,new.revision,new.owner_user_id,to_jsonb(new));
 return new;
end $function$;

CREATE OR REPLACE FUNCTION gucc_private.nexus_research_reference(p_action text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_owner uuid:=auth.uid(); v_char uuid; v_type text:=coalesce(p_payload->>'entity_type','character'); v_game uuid; v_name text; v_project public.creator_projects%rowtype; v_snapshot public.creator_os_workspace_snapshots%rowtype; v_resource public.resources%rowtype; v_key text; v_id uuid; v_pid text; v_rid uuid; v_rev bigint; v_discovery gucc_private.aura_discoveries%rowtype;
begin
 if v_owner is null or not exists(select 1 from public.app_users u where u.user_id=v_owner and u.is_active and u.role='owner') then raise exception 'OWNER_REQUIRED' using errcode='42501'; end if;
 if p_action='project_sources' then
  v_pid:=p_payload->>'project_id';
  if not exists(select 1 from public.creator_projects p where p.project_id=v_pid and p.owner_user_id=v_owner) then raise exception 'PROJECT_NOT_FOUND'; end if;
  return jsonb_build_object('sources',coalesce((select jsonb_agg(jsonb_build_object('id',s.research_source_id,'key',s.source_key,'kind',s.source_kind,'title',s.metadata->>'title','url',s.source_url,'character_id',s.metadata->>'character_id','character_name',s.metadata->>'character_name','entity_type',coalesce(s.metadata->>'entity_type','character'),'entity_id',coalesce(s.metadata->>'entity_id',s.metadata->>'character_id'),'entity_name',coalesce(s.metadata->>'entity_name',s.metadata->>'character_name'),'discovery_text',s.metadata->>'discovery_text','revalidation_required',s.revalidation_required) order by s.created_at desc) from public.creator_research_sources s where s.project_id=v_pid and s.owner_user_id=v_owner and s.metadata->>'origin' in ('nexus_character_reference','nexus_entity_reference','nexus_discovery_reference')),'[]'::jsonb));
 end if;
 if v_type='discovery' then
  if coalesce(p_payload->>'entity_id','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then raise exception 'INVALID_DISCOVERY'; end if;
  v_char:=(p_payload->>'entity_id')::uuid;
  select * into v_discovery from gucc_private.aura_discoveries where owner_id=v_owner and id=v_char and deleted_at is null for share;
  if not found then raise exception 'DISCOVERY_NOT_FOUND'; end if;
  if p_action='options' then
   return jsonb_build_object('entity',jsonb_build_object('id',v_char,'type','discovery','name','个人灵感','text',v_discovery.content),
    'projects',coalesce((select jsonb_agg(jsonb_build_object('id',p.project_id,'name',p.name,'revision',s.revision) order by s.updated_at desc)
    from public.creator_projects p join public.creator_os_workspace_snapshots s using(project_id,owner_user_id)
    where p.owner_user_id=v_owner and public.creator_os_lifecycle(s.project_data)='active' and p.archived_at is null and p.evidence_locked_at is null and p.master_script_locked_at is null and p.locks='{}'::jsonb and s.project_data->'locks'='{"audio":false,"final":false,"script":false,"publish":false,"timeline":false}'::jsonb),'[]'::jsonb),
    'resources',jsonb_build_array(jsonb_build_object('id',v_char,'title','原始灵感（个人观察，非事实证据）','authority','personal','type','discovery','url',null)));
  end if;
  if p_action<>'attach' then raise exception 'INVALID_ACTION';end if;
  if p_payload->>'resource_id' is distinct from v_char::text or coalesce(p_payload->>'expected_revision','') !~ '^[1-9][0-9]{0,17}$' then raise exception 'INVALID_REFERENCE'; end if;
  v_pid:=p_payload->>'project_id';v_rev:=(p_payload->>'expected_revision')::bigint;
  select * into v_project from public.creator_projects p where p.project_id=v_pid and p.owner_user_id=v_owner for update;
  if not found or v_project.archived_at is not null or v_project.evidence_locked_at is not null or v_project.master_script_locked_at is not null or v_project.locks is distinct from '{}'::jsonb then raise exception 'PROJECT_NOT_ELIGIBLE';end if;
  select * into v_snapshot from public.creator_os_workspace_snapshots s where s.project_id=v_pid and s.owner_user_id=v_owner for update;
  if not found or public.creator_os_lifecycle(v_snapshot.project_data)<>'active' or v_snapshot.project_data->'locks' is distinct from '{"audio":false,"final":false,"script":false,"publish":false,"timeline":false}'::jsonb then raise exception 'PROJECT_LOCKED_OR_INACTIVE';end if;
  if v_snapshot.revision<>v_rev then raise exception 'PROJECT_REVISION_CONFLICT';end if;
  v_key:='nexus:discovery:'||v_char::text||':'||v_char::text;
  insert into public.creator_research_sources(project_id,owner_user_id,source_key,source_kind,source_url,source_updated_at,revalidation_required,metadata)
  values(v_pid,v_owner,v_key,'reference',null,v_discovery.created_at,true,jsonb_build_object('origin','nexus_discovery_reference','entity_type','discovery','entity_id',v_char,'entity_name','个人灵感','title','原始灵感','discovery_text',v_discovery.content,'source_authority','personal','discovery_created_at',v_discovery.created_at))
  on conflict(project_id,owner_user_id,source_key) do nothing returning research_source_id into v_id;
  if v_id is null then select research_source_id into v_id from public.creator_research_sources where project_id=v_pid and owner_user_id=v_owner and source_key=v_key;end if;
  return jsonb_build_object('id',v_id,'key',v_key,'project_id',v_pid,'revalidation_required',true);
 end if;
 if v_type not in ('character','party','mechanism','version') then raise exception 'INVALID_ENTITY_TYPE'; end if;
 if coalesce(p_payload->>'entity_id',p_payload->>'character_id','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then raise exception 'INVALID_ENTITY'; end if;
 v_char:=coalesce(p_payload->>'entity_id',p_payload->>'character_id')::uuid;
 select e.game_id,e.name into v_game,v_name from (
 select 'character'::text typ,id,game_id,name from public.characters where v_type='character' and id=v_char
 union all select 'party',id,game_id,summary from public.parties where v_type='party' and id=v_char
 union all select 'mechanism',id,game_id,title from public.mechanisms where v_type='mechanism' and id=v_char
 union all select 'version',id,game_id,concat_ws(' ',version_no,version_name) from public.game_versions where v_type='version' and id=v_char
 ) e join public.game_play_policies g on g.game_id=e.game_id where g.play_tier between 1 and 3 and g.game_kind='live_service';
 if not found then raise exception 'ENTITY_OUTSIDE_SCOPE'; end if;
 if p_action='options' then
  return jsonb_build_object('character',case when v_type='character' then jsonb_build_object('id',v_char,'name',v_name) else null end,'entity',jsonb_build_object('id',v_char,'type',v_type,'name',v_name),
   'projects',coalesce((select jsonb_agg(jsonb_build_object('id',p.project_id,'name',p.name,'revision',s.revision) order by s.updated_at desc) from public.creator_projects p join public.creator_os_workspace_snapshots s using(project_id,owner_user_id)
    where p.owner_user_id=v_owner and p.game_id=v_game and public.creator_os_lifecycle(s.project_data)='active' and p.archived_at is null and p.evidence_locked_at is null and p.master_script_locked_at is null and p.locks='{}'::jsonb and s.project_data->'locks'='{"audio":false,"final":false,"script":false,"publish":false,"timeline":false}'::jsonb),'[]'::jsonb),
   'resources',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'title',coalesce(r.title,r.url),'url',r.url,'authority',r.source_authority,'type',r.resource_type) order by r.title,r.id) from public.resources r
    where exists(select 1 from public.resource_relations rr where rr.resource_id=r.id and rr.entity_type=v_type and rr.entity_id=v_char)
      and (r.source_authority in ('official','official_wiki','official_community','personal') or (v_type<>'character' and r.source_authority='community')) and r.url ~ '^https://[A-Za-z0-9.-]+(:443)?(/[^[:space:]@]*)?$' and r.url !~* '[?&](token|access_token|refresh_token|session|sessionid|auth|authorization|password|secret|api_key|signature|sign|ticket|code)=' and position(chr(92) in r.url)=0 and r.url !~ '[?&][^=&]*%'),'[]'::jsonb));
 end if;
 if p_action<>'attach' then raise exception 'INVALID_ACTION'; end if;
 v_pid:=p_payload->>'project_id';
 if coalesce(p_payload->>'resource_id','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' or coalesce(p_payload->>'expected_revision','') !~ '^[1-9][0-9]{0,17}$' then raise exception 'INVALID_REFERENCE'; end if;
 v_rid:=(p_payload->>'resource_id')::uuid; v_rev:=(p_payload->>'expected_revision')::bigint;
 -- Same root-then-snapshot lock order as creator_os_save_project.
 select * into v_project from public.creator_projects p where p.project_id=v_pid and p.owner_user_id=v_owner for update;
 if not found or v_project.game_id is distinct from v_game or v_project.archived_at is not null or v_project.evidence_locked_at is not null or v_project.master_script_locked_at is not null or v_project.locks is distinct from '{}'::jsonb then raise exception 'PROJECT_NOT_ELIGIBLE'; end if;
 select * into v_snapshot from public.creator_os_workspace_snapshots s where s.project_id=v_pid and s.owner_user_id=v_owner for update;
 if not found or public.creator_os_lifecycle(v_snapshot.project_data)<>'active' or v_snapshot.project_data->'locks' is distinct from '{"audio":false,"final":false,"script":false,"publish":false,"timeline":false}'::jsonb then raise exception 'PROJECT_LOCKED_OR_INACTIVE'; end if;
 if v_snapshot.revision<>v_rev then raise exception 'PROJECT_REVISION_CONFLICT'; end if;
 select r.* into v_resource from public.resources r where r.id=v_rid and exists(select 1 from public.resource_relations rr where rr.resource_id=r.id and rr.entity_type=v_type and rr.entity_id=v_char)
 and (r.source_authority in ('official','official_wiki','official_community','personal') or (v_type<>'character' and r.source_authority='community')) and r.url ~ '^https://[A-Za-z0-9.-]+(:443)?(/[^[:space:]@]*)?$' and r.url !~* '[?&](token|access_token|refresh_token|session|sessionid|auth|authorization|password|secret|api_key|signature|sign|ticket|code)=' and position(chr(92) in r.url)=0 and r.url !~ '[?&][^=&]*%';
 if not found then raise exception 'RESOURCE_NOT_ELIGIBLE'; end if;
 v_key:='nexus:'||v_type||':'||v_char::text||':'||v_rid::text;
 insert into public.creator_research_sources(project_id,owner_user_id,source_key,source_kind,source_url,source_updated_at,revalidation_required,metadata)
 values(v_pid,v_owner,v_key,'reference',v_resource.url,v_resource.updated_at,true,jsonb_build_object('origin',case when v_type='character' then 'nexus_character_reference' else 'nexus_entity_reference' end,'resource_id',v_rid,'entity_type',v_type,'entity_id',v_char,'entity_name',v_name,'character_id',case when v_type='character' then v_char else null end,'character_name',case when v_type='character' then v_name else null end,'title',coalesce(v_resource.title,v_resource.url),'source_authority',v_resource.source_authority,'resource_type',v_resource.resource_type))
 on conflict(project_id,owner_user_id,source_key) do nothing returning research_source_id into v_id;
 if v_id is null then select research_source_id into v_id from public.creator_research_sources where project_id=v_pid and owner_user_id=v_owner and source_key=v_key; end if;
 return jsonb_build_object('id',v_id,'key',v_key,'project_id',v_pid,'revalidation_required',true);
end $function$;

CREATE OR REPLACE FUNCTION gucc_private.nexus_safe_source_url(p_url text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE STRICT
 SET search_path TO ''
AS $function$
 select case when p_url ~ '^https://[A-Za-z0-9.-]+(:443)?([/?#][^[:space:][:cntrl:]]*)?$'
 and position(chr(92) in p_url)=0
 and p_url !~* '[?&#](token|access[_-]?token|refresh[_-]?token|session(id)?|auth|authorization|password|secret|api[_-]?key|signature|sign|ticket|code)='
 and p_url !~ '[?&#][^=&?#]*%'
 then p_url end
$function$;

CREATE OR REPLACE FUNCTION public.app_apply_creator_qa_report()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_package public.creator_publish_packages%rowtype;
begin
  select * into v_package from public.creator_publish_packages where publish_package_id=new.publish_package_id for update;
  if not found or v_package.project_id<>new.project_id or v_package.owner_user_id<>new.owner_user_id then raise exception 'QA package ownership mismatch'; end if;
  if v_package.release_locked_at is not null then raise exception 'Released package cannot receive a replacement QA report'; end if;
  if v_package.platform_locked_at is null then raise exception 'AI QA requires Platform Variant Lock'; end if;
  if new.package_revision<>v_package.package_revision then raise exception 'QA report revision is stale'; end if;
  update public.creator_publish_packages set qa_status=new.status, qa_package_revision=new.package_revision, qa_report_id=new.qa_report_id,
    human_reviewed_at=case when new.status='PASS' then human_reviewed_at else null end,
    human_reviewed_by=case when new.status='PASS' then human_reviewed_by else null end
    where publish_package_id=new.publish_package_id;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_attach_character_notion(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_game_input text := nullif(trim(coalesce(p_payload->>'game_code', p_payload->>'game')), '');
  v_character_input text := nullif(trim(coalesce(p_payload->>'character_name', p_payload->>'name')), '');
  v_kind_raw text := lower(nullif(trim(coalesce(p_payload->>'kind', p_payload->>'type')), ''));
  v_kind text;
  v_url text := nullif(trim(coalesce(p_payload->>'notion_url', p_payload->>'url')), '');
  v_title text := nullif(trim(p_payload->>'title'), '');
  v_note text := nullif(trim(p_payload->>'note'), '');
  v_allow_replace boolean := coalesce((p_payload->>'allow_replace')::boolean, false);
  v_game_id uuid;
  v_character_id uuid;
  v_character_name text;
  v_full_name text;
  v_resource_id uuid;
  v_existing_url text;
  v_relation_type text;
  v_resource_type text;
  v_game_title text;
begin
  if v_game_input is null then raise exception 'game_code/game is required'; end if;
  if v_character_input is null then raise exception 'character_name/name is required'; end if;

  v_kind := case
    when v_kind_raw in ('analysis', 'research', 'combat', '解析') then 'analysis'
    when v_kind_raw in ('persona', 'character', 'lore', '人物') then 'persona'
    when v_kind_raw in ('build', 'growth', '养成') then 'build'
    else null
  end;
  if v_kind is null then raise exception 'kind must be analysis, persona, or build'; end if;

  if v_url is null then raise exception 'notion_url/url is required'; end if;
  if v_url !~* '^https://([a-z0-9-]+\.)?(notion\.so|notion\.site|notion\.com)/' then
    raise exception 'notion_url must be a Notion URL';
  end if;

  v_game_id := public.app_game_id(v_game_input);
  if v_game_id is null then raise exception 'Game not found: %', v_game_input; end if;

  select c.id, c.name, c.full_name, coalesce(g.title, g.code, g.short_code)
    into v_character_id, v_character_name, v_full_name, v_game_title
  from public.characters c
  join public.games g on g.id = c.game_id
  where c.game_id = v_game_id
    and (
      lower(trim(c.name)) = lower(v_character_input)
      or lower(trim(coalesce(c.full_name, ''))) = lower(v_character_input)
    )
  order by case when lower(trim(c.name)) = lower(v_character_input) then 0 else 1 end
  limit 1;

  if v_character_id is null then
    raise exception 'Character not found in %: %', v_game_input, v_character_input;
  end if;

  case v_kind
    when 'analysis' then
      v_relation_type := 'notion_analysis';
      v_resource_type := 'character_analysis';
      v_title := coalesce(v_title, format('AI解析｜%s｜%s', v_game_title, v_character_name));
    when 'persona' then
      v_relation_type := 'notion_persona';
      v_resource_type := 'character_persona';
      v_title := coalesce(v_title, format('AI人物｜%s｜%s', v_game_title, v_character_name));
    when 'build' then
      v_relation_type := 'notion_build';
      v_resource_type := 'character_build';
      v_title := coalesce(v_title, format('AI养成｜%s｜%s', v_game_title, v_character_name));
  end case;

  select rr.resource_id, r.url
    into v_resource_id, v_existing_url
  from public.resource_relations rr
  join public.resources r on r.id = rr.resource_id
  where rr.entity_type = 'character'
    and rr.entity_id = v_character_id
    and rr.relation_type = v_relation_type
    and rr.source_sheet = 'notion_ai_archive'
  order by rr.updated_at desc
  limit 1;

  if v_resource_id is not null then
    if v_existing_url is distinct from v_url and not v_allow_replace then
      raise exception 'Existing Notion main page already attached for % / % / %: %. Update that page instead, or pass allow_replace=true only for an intentional replacement.',
        v_game_input, v_character_name, v_kind, v_existing_url;
    end if;

    update public.resources
    set resource_type = v_resource_type,
        title = v_title,
        url = case when v_allow_replace then v_url else coalesce(v_existing_url, v_url) end,
        note = coalesce(v_note, note),
        source = 'notion_ai_archive',
        source_host = 'notion.so',
        source_authority = 'personal',
        ingested_via = 'ai',
        updated_at = now()
    where id = v_resource_id;
  else
    insert into public.resources(
      id, resource_type, title, url, note, source, source_host, source_authority, ingested_via, updated_at
    ) values (
      gen_random_uuid(), v_resource_type, v_title, v_url, v_note,
      'notion_ai_archive', 'notion.so', 'personal', 'ai', now()
    )
    on conflict (url) where url is not null do update set
      resource_type = excluded.resource_type,
      title = excluded.title,
      note = coalesce(excluded.note, public.resources.note),
      source = 'notion_ai_archive',
      source_host = 'notion.so',
      source_authority = 'personal',
      ingested_via = 'ai',
      updated_at = now()
    returning id into v_resource_id;
  end if;

  insert into public.resource_relations(
    id, resource_id, entity_type, entity_id, relation_type, source_sheet, source_field, updated_at
  ) values (
    gen_random_uuid(), v_resource_id, 'character', v_character_id, v_relation_type,
    'notion_ai_archive', v_kind, now()
  )
  on conflict (entity_type, entity_id, relation_type, source_sheet)
    where entity_type = 'character' and source_sheet = 'notion_ai_archive'
  do update set
    resource_id = excluded.resource_id,
    source_field = excluded.source_field,
    updated_at = now();

  return jsonb_build_object(
    'saved', true,
    'character_id', v_character_id,
    'canonical_name', v_character_name,
    'full_name', v_full_name,
    'resource_id', v_resource_id,
    'kind', v_kind,
    'relation_type', v_relation_type,
    'resource_type', v_resource_type,
    'title', v_title,
    'url', case when v_resource_id is not null and not v_allow_replace then coalesce(v_existing_url, v_url) else v_url end
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.app_attach_mechanism_notion(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare mid uuid; link text:=p_payload->>'notion_url'; title text:=nullif(btrim(p_payload->>'title'),''); target jsonb; rid uuid;
begin
 if coalesce(p_payload->>'mechanism_id','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then raise exception 'INVALID_MECHANISM_ID';end if;
 if link is null or link !~* '^https://(www[.]notion[.]so|notion[.]so|app[.]notion[.]com|notion[.]com)/' or gucc_private.nexus_safe_source_url(link) is null or title is null then raise exception 'INVALID_NOTION_REFERENCE';end if;
 if coalesce(p_payload->>'allow_replace','false')<>'false' then raise exception 'REPLACEMENT_NOT_SUPPORTED';end if;
 mid:=(p_payload->>'mechanism_id')::uuid;
 perform 1 from public.mechanisms m where m.id=mid for update;
 target:=public.app_get_mechanism_notion_target(jsonb_build_object('mechanism_id',mid));
 if target->>'found'<>'true' then raise exception 'MECHANISM_NOT_FOUND';end if;
 if target->>'has_existing_page'='true' then
  if target->>'notion_url' is distinct from link then raise exception 'EXISTING_MECHANISM_MAIN_PAGE';end if;
  rid:=(target->>'resource_id')::uuid;
  if not exists(select 1 from public.resources r where r.id=rid and r.resource_type='mechanism_analysis') then raise exception 'RESOURCE_TYPE_CONFLICT';end if;
 else
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nexus-notion:'||link,0));
  if exists(select 1 from public.resources r where r.url=link) then raise exception 'NOTION_URL_ALREADY_EXISTS_REVIEW_REQUIRED';end if;
  insert into public.resources(resource_type,title,url,source,source_host,source_authority,ingested_via) values('mechanism_analysis',title,link,'notion_ai_archive',split_part(split_part(link,'://',2),'/',1),'personal','ai') returning id into rid;
  insert into public.resource_relations(resource_id,entity_type,entity_id,relation_type,source_sheet,source_field) values(rid,'mechanism',mid,'notion_analysis','notion_ai_archive','notion_page');
 end if;
 return jsonb_build_object('saved',true,'mechanism_id',mid,'resource_id',rid,'relation_type','notion_analysis','resource_type','mechanism_analysis','url',link);
end $function$;

CREATE OR REPLACE FUNCTION public.app_attach_party_notion(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_party_id uuid := nullif(p_payload->>'party_id', '')::uuid;
  v_url text := nullif(trim(coalesce(p_payload->>'notion_url', p_payload->>'url')), '');
  v_title text := nullif(trim(p_payload->>'title'), '');
  v_note text := nullif(trim(p_payload->>'note'), '');
  v_allow_replace boolean := coalesce((p_payload->>'allow_replace')::boolean, false);
  v_resource_id uuid;
  v_existing_url text;
  v_summary text;
  v_game_title text;
begin
  if v_party_id is null then raise exception 'party_id is required'; end if;
  if v_url is null then raise exception 'notion_url/url is required'; end if;
  if v_url !~* '^https://([a-z0-9-]+\.)?(notion\.so|notion\.site|notion\.com)/' then
    raise exception 'notion_url must be a Notion URL';
  end if;

  select p.summary, coalesce(g.title, g.code, g.short_code)
    into v_summary, v_game_title
  from public.parties p
  join public.games g on g.id = p.game_id
  where p.id = v_party_id;

  if v_summary is null then raise exception 'Party not found: %', v_party_id; end if;
  v_title := coalesce(v_title, format('AI阵容解析｜%s｜%s', v_game_title, v_summary));

  select rr.resource_id, r.url
    into v_resource_id, v_existing_url
  from public.resource_relations rr
  join public.resources r on r.id = rr.resource_id
  where rr.entity_type = 'party'
    and rr.entity_id = v_party_id
    and rr.relation_type = 'notion_analysis'
    and rr.source_sheet = 'notion_ai_archive'
  order by rr.updated_at desc nulls last
  limit 1;

  if v_resource_id is not null then
    if v_existing_url is distinct from v_url and not v_allow_replace then
      raise exception 'Existing Notion main page already attached for party %: %. Update that page instead, or pass allow_replace=true only for an intentional replacement.',
        v_party_id, v_existing_url;
    end if;

    update public.resources
    set resource_type = 'party_analysis',
        title = v_title,
        url = case when v_allow_replace then v_url else coalesce(v_existing_url, v_url) end,
        note = coalesce(v_note, note),
        source = 'notion_ai_archive',
        source_host = 'notion.so',
        source_authority = 'personal',
        ingested_via = 'ai',
        updated_at = now()
    where id = v_resource_id;
  else
    insert into public.resources(
      id, resource_type, title, url, note, source, source_host, source_authority, ingested_via, updated_at
    ) values (
      gen_random_uuid(), 'party_analysis', v_title, v_url, v_note,
      'notion_ai_archive', 'notion.so', 'personal', 'ai', now()
    )
    on conflict (url) where url is not null do update set
      resource_type = excluded.resource_type,
      title = excluded.title,
      note = coalesce(excluded.note, public.resources.note),
      source = 'notion_ai_archive',
      source_host = 'notion.so',
      source_authority = 'personal',
      ingested_via = 'ai',
      updated_at = now()
    returning id into v_resource_id;
  end if;

  insert into public.resource_relations(
    id, resource_id, entity_type, entity_id, relation_type, source_sheet, source_field, updated_at
  ) values (
    gen_random_uuid(), v_resource_id, 'party', v_party_id, 'notion_analysis',
    'notion_ai_archive', 'analysis', now()
  )
  on conflict (entity_type, entity_id, relation_type, source_sheet)
    where entity_type = 'party' and source_sheet = 'notion_ai_archive'
  do update set
    resource_id = excluded.resource_id,
    source_field = excluded.source_field,
    updated_at = now();

  return jsonb_build_object(
    'saved', true,
    'party_id', v_party_id,
    'resource_id', v_resource_id,
    'relation_type', 'notion_analysis',
    'resource_type', 'party_analysis',
    'title', v_title,
    'url', case when v_resource_id is not null and not v_allow_replace then coalesce(v_existing_url, v_url) else v_url end
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.app_creator_artifact_ready(p_project_id text, p_owner_user_id uuid, p_scope_type text, p_scope_id text, p_file_key text, p_require_real_audio boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select exists (
    select 1
    from public.creator_project_files f
    where f.project_id = p_project_id
      and f.owner_user_id = p_owner_user_id
      and f.artifact_scope_type = p_scope_type
      and f.artifact_scope_id = p_scope_id
      and f.file_key = p_file_key
      and lower(f.status) in ('ready','present','available','locked')
      and (not p_require_real_audio or f.metadata->>'timing_provenance' = 'real_audio')
  );
$function$;

CREATE OR REPLACE FUNCTION public.app_creator_human_action_active()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(current_setting('app.creator_human_action', true), '') = 'confirmed';
$function$;

CREATE OR REPLACE FUNCTION public.app_creator_human_lock(p_owner_user_id uuid, p_scope_type text, p_scope_id text, p_lock_type text, p_locked boolean, p_expected_revision bigint, p_confirmed_by_human boolean, p_reason text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_now timestamptz := now();
  v_project public.creator_projects%rowtype;
  v_track public.creator_language_tracks%rowtype;
  v_visual public.creator_visual_masters%rowtype;
  v_package public.creator_publish_packages%rowtype;
  v_publication public.creator_publications%rowtype;
  v_result jsonb;
  v_missing text[] := '{}'::text[];
  v_key text;
begin
  if p_owner_user_id is null or not coalesce(p_confirmed_by_human,false) then
    raise exception 'Explicit human confirmation is required';
  end if;
  if nullif(btrim(p_reason), '') is null then raise exception 'Human lock/unlock reason is required'; end if;
  perform set_config('app.creator_human_action', 'confirmed', true);

  if p_scope_type='project' then
    select * into v_project from public.creator_projects where project_id=p_scope_id and owner_user_id=p_owner_user_id for update;
    if not found then raise exception 'Creator Project not found'; end if;
    if p_expected_revision is distinct from v_project.global_revision then raise exception 'Global Project revision conflict'; end if;
    if p_locked and p_lock_type='project_scope' and not public.app_creator_artifact_ready(v_project.project_id,p_owner_user_id,'project',v_project.project_id,'PROJECT_BRIEF',false) then
      raise exception 'Project Scope Lock requires PROJECT_BRIEF';
    elsif p_locked and p_lock_type='evidence_snapshot' then
      foreach v_key in array array['KNOWLEDGE_BASE','EVIDENCE_INDEX','FACT_SNAPSHOT'] loop
        if not public.app_creator_artifact_ready(v_project.project_id,p_owner_user_id,'project',v_project.project_id,v_key,false) then v_missing:=array_append(v_missing,v_key); end if;
      end loop;
      if cardinality(v_missing)>0 then raise exception 'Evidence Snapshot Lock missing artifacts: %', array_to_string(v_missing,', '); end if;
    elsif p_locked and p_lock_type='master_script' and not public.app_creator_artifact_ready(v_project.project_id,p_owner_user_id,'project',v_project.project_id,'MASTER_SCRIPT_ZH',false) then
      raise exception 'Master Script Lock requires MASTER_SCRIPT_ZH';
    end if;

    if p_lock_type='project_scope' then
      update public.creator_projects set project_scope_locked_at=case when p_locked then v_now else null end, project_scope_locked_by=case when p_locked then p_owner_user_id else null end, global_revision=global_revision+1 where project_id=v_project.project_id returning to_jsonb(creator_projects.*) into v_result;
    elsif p_lock_type='evidence_snapshot' then
      update public.creator_projects set evidence_locked_at=case when p_locked then v_now else null end, evidence_locked_by=case when p_locked then p_owner_user_id else null end,
        global_stale_at=case when p_locked then global_stale_at else v_now end, global_stale_reason=case when p_locked then global_stale_reason else 'EVIDENCE_UNLOCKED' end,
        global_revision=global_revision+1 where project_id=v_project.project_id returning to_jsonb(creator_projects.*) into v_result;
    elsif p_lock_type='master_script' then
      update public.creator_projects set master_script_locked_at=case when p_locked then v_now else null end, master_script_locked_by=case when p_locked then p_owner_user_id else null end,
        global_revision=global_revision+1 where project_id=v_project.project_id returning to_jsonb(creator_projects.*) into v_result;
      if not p_locked then
        update public.creator_language_tracks set status='SCRIPTING', script_locked_at=null, script_locked_by=null, voice_timeline_locked_at=null, voice_timeline_locked_by=null,
          stale_at=v_now, stale_reason='MASTER_SCRIPT_REVISED' where project_id=v_project.project_id and owner_user_id=p_owner_user_id;
      end if;
    else raise exception 'Unsupported Project lock type'; end if;

  elsif p_scope_type='language_track' then
    select * into v_track from public.creator_language_tracks where language_track_id::text=p_scope_id and owner_user_id=p_owner_user_id for update;
    if not found then raise exception 'Language Track not found'; end if;
    if p_expected_revision is distinct from v_track.revision then raise exception 'Language Track revision conflict'; end if;
    if p_lock_type='language_script' then
      if p_locked and not public.app_creator_artifact_ready(v_track.project_id,p_owner_user_id,'language_track',v_track.language_track_id::text,'VOICE_SCRIPT',false) then raise exception 'Language Script Lock requires VOICE_SCRIPT'; end if;
      update public.creator_language_tracks set script_locked_at=case when p_locked then v_now else null end, script_locked_by=case when p_locked then p_owner_user_id else null end,
        voice_timeline_locked_at=case when p_locked then voice_timeline_locked_at else null end, voice_timeline_locked_by=case when p_locked then voice_timeline_locked_by else null end,
        status=case when p_locked then 'SCRIPT_LOCKED' else 'SCRIPTING' end, stale_at=case when p_locked then null else v_now end,
        stale_reason=case when p_locked then null else 'LANGUAGE_SCRIPT_UNLOCKED' end where language_track_id=v_track.language_track_id returning to_jsonb(creator_language_tracks.*) into v_result;
    elsif p_lock_type='voice_timeline' then
      if p_locked then
        if v_track.script_locked_at is null then raise exception 'Voice / Timeline Lock requires Language Script Lock'; end if;
        foreach v_key in array array['AUDIO_MASTER','SUBTITLE_MASTER','TIMELINE_SENTENCE','TRANSCRIPT_ALIGNED','ALIGNMENT_REPORT'] loop
          if not public.app_creator_artifact_ready(v_track.project_id,p_owner_user_id,'language_track',v_track.language_track_id::text,v_key,v_key='AUDIO_MASTER') then v_missing:=array_append(v_missing,v_key); end if;
        end loop;
        if cardinality(v_missing)>0 then raise exception 'Voice / Timeline Lock missing or invalid real-audio artifacts: %', array_to_string(v_missing,', '); end if;
        if v_track.alignment_status<>'VALID' or v_track.timing_provenance<>'real_audio' then raise exception 'Voice / Timeline Lock requires VALID real-audio alignment'; end if;
      end if;
      update public.creator_language_tracks set voice_timeline_locked_at=case when p_locked then v_now else null end, voice_timeline_locked_by=case when p_locked then p_owner_user_id else null end,
        status=case when p_locked then 'READY' else 'TIMELINE_GENERATION' end, stale_at=case when p_locked then null else v_now end,
        stale_reason=case when p_locked then null else 'VOICE_TIMELINE_UNLOCKED' end where language_track_id=v_track.language_track_id returning to_jsonb(creator_language_tracks.*) into v_result;
    else raise exception 'Unsupported Language Track lock type'; end if;

  elsif p_scope_type='visual_master' then
    select * into v_visual from public.creator_visual_masters where visual_master_id::text=p_scope_id and owner_user_id=p_owner_user_id for update;
    if not found then raise exception 'Visual Master not found'; end if;
    if p_expected_revision is distinct from v_visual.revision then raise exception 'Visual Master revision conflict'; end if;
    if p_lock_type='visual_master' then
      if p_locked and (not public.app_creator_artifact_ready(v_visual.project_id,p_owner_user_id,'visual_master',v_visual.visual_master_id::text,'VISUAL_MASTER_TIMELINE',false)
        or not exists(select 1 from public.creator_visual_segments s where s.visual_master_id=v_visual.visual_master_id)) then raise exception 'Visual Master Lock requires semantic Visual Timeline'; end if;
      update public.creator_visual_masters set visual_locked_at=case when p_locked then v_now else null end, visual_locked_by=case when p_locked then p_owner_user_id else null end,
        edit_plan_locked_at=case when p_locked then edit_plan_locked_at else null end, edit_plan_locked_by=case when p_locked then edit_plan_locked_by else null end,
        master_render_locked_at=case when p_locked then master_render_locked_at else null end, master_render_locked_by=case when p_locked then master_render_locked_by else null end,
        status=case when p_locked then 'LOCKED' else 'STORYBOARDING' end, stale_at=case when p_locked then null else v_now end, stale_reason=case when p_locked then null else 'VISUAL_MASTER_UNLOCKED' end
        where visual_master_id=v_visual.visual_master_id returning to_jsonb(creator_visual_masters.*) into v_result;
    elsif p_lock_type='edit_plan' then
      if p_locked and (v_visual.visual_locked_at is null
        or not public.app_creator_artifact_ready(v_visual.project_id,p_owner_user_id,'visual_master',v_visual.visual_master_id::text,'EDIT_DECISION_LIST',false)
        or not public.app_creator_artifact_ready(v_visual.project_id,p_owner_user_id,'visual_master',v_visual.visual_master_id::text,'SHOT_LIST',false)) then raise exception 'Edit Plan Lock requires Visual Master Lock, EDIT_DECISION_LIST and SHOT_LIST'; end if;
      update public.creator_visual_masters set edit_plan_locked_at=case when p_locked then v_now else null end, edit_plan_locked_by=case when p_locked then p_owner_user_id else null end,
        master_render_locked_at=case when p_locked then master_render_locked_at else null end, master_render_locked_by=case when p_locked then master_render_locked_by else null end
        where visual_master_id=v_visual.visual_master_id returning to_jsonb(creator_visual_masters.*) into v_result;
    elsif p_lock_type='master_render' then
      if p_locked and (v_visual.edit_plan_locked_at is null
        or not public.app_creator_artifact_ready(v_visual.project_id,p_owner_user_id,'visual_master',v_visual.visual_master_id::text,'MASTER_VIDEO',false)
        or not public.app_creator_artifact_ready(v_visual.project_id,p_owner_user_id,'visual_master',v_visual.visual_master_id::text,'BUILD_REPORT',false)
        or not public.app_creator_artifact_ready(v_visual.project_id,p_owner_user_id,'visual_master',v_visual.visual_master_id::text,'QC_REPORT',false)) then raise exception 'Master Render Lock requires Edit Plan Lock, MASTER_VIDEO, BUILD_REPORT and QC_REPORT'; end if;
      update public.creator_visual_masters set master_render_locked_at=case when p_locked then v_now else null end, master_render_locked_by=case when p_locked then p_owner_user_id else null end
        where visual_master_id=v_visual.visual_master_id returning to_jsonb(creator_visual_masters.*) into v_result;
    else raise exception 'Unsupported Visual Master lock type'; end if;
    if not p_locked then
      update public.creator_variants set status='ASSEMBLING', stale_at=v_now, stale_reason='VISUAL_MASTER_REVISED', revision=revision+1 where visual_master_id=v_visual.visual_master_id;
      update public.creator_publish_packages set platform_locked_at=null, platform_locked_by=null, qa_status='STALE', qa_package_revision=null, qa_report_id=null,
        human_reviewed_at=null, human_reviewed_by=null where variant_id in (select variant_id from public.creator_variants where visual_master_id=v_visual.visual_master_id) and release_locked_at is null;
    end if;

  elsif p_scope_type='publish_package' then
    select * into v_package from public.creator_publish_packages where publish_package_id::text=p_scope_id and owner_user_id=p_owner_user_id for update;
    if not found then raise exception 'Publish Package not found'; end if;
    if p_expected_revision is distinct from v_package.package_revision then raise exception 'Publish Package revision conflict'; end if;
    if v_package.release_locked_at is not null and not p_locked then raise exception 'Release Lock is immutable; create a new Publish Package identity'; end if;
    if p_lock_type='platform_variant' then
      if p_locked and (v_package.validation_status<>'VALID' or v_package.package_manifest='{}'::jsonb) then raise exception 'Platform Variant Lock requires a validated Publish Package'; end if;
      update public.creator_publish_packages set platform_locked_at=case when p_locked then v_now else null end, platform_locked_by=case when p_locked then p_owner_user_id else null end,
        qa_status=case when p_locked then 'PENDING' else 'STALE' end, qa_package_revision=null, qa_report_id=null, human_reviewed_at=null, human_reviewed_by=null
        where publish_package_id=v_package.publish_package_id returning to_jsonb(creator_publish_packages.*) into v_result;
    elsif p_lock_type='human_final_review' then
      if not p_locked then raise exception 'Human Final Review is recorded as completion, not an unlock'; end if;
      if v_package.platform_locked_at is null or v_package.qa_status<>'PASS' or v_package.qa_package_revision<>v_package.package_revision then raise exception 'Human Final Review requires current QA PASS after Platform Variant Lock'; end if;
      update public.creator_publish_packages set human_reviewed_at=v_now, human_reviewed_by=p_owner_user_id where publish_package_id=v_package.publish_package_id returning to_jsonb(creator_publish_packages.*) into v_result;
    elsif p_lock_type='release' then
      if not p_locked then raise exception 'Release Lock is immutable; create a new Publish Package identity'; end if;
      if v_package.platform_locked_at is null or v_package.qa_status<>'PASS' or v_package.qa_package_revision<>v_package.package_revision or v_package.human_reviewed_at is null then raise exception 'Release Lock requires Platform Variant Lock, current QA PASS and Human Final Review'; end if;
      update public.creator_publish_packages set release_locked_at=v_now, release_locked_by=p_owner_user_id,
        release_snapshot=jsonb_build_object('publishPackageId',publish_package_id,'projectId',project_id,'variantId',variant_id,'presentationId',presentation_id,'channelId',channel_id,'packageRevision',package_revision,'packageManifest',package_manifest,'qaReportId',qa_report_id,'approvedAt',v_now)
        where publish_package_id=v_package.publish_package_id returning to_jsonb(creator_publish_packages.*) into v_result;
    else raise exception 'Unsupported Publish Package lock type'; end if;

  elsif p_scope_type='publication' then
    select * into v_publication from public.creator_publications where publication_id::text=p_scope_id and owner_user_id=p_owner_user_id for update;
    if not found then raise exception 'Publication not found'; end if;
    if p_expected_revision is distinct from v_publication.revision then raise exception 'Publication revision conflict'; end if;
    if p_lock_type<>'final_publish_confirmation' then raise exception 'Unsupported Publication lock type'; end if;
    if not p_locked and v_publication.status in ('SCHEDULED','PUBLISHING','PUBLISHED') then raise exception 'Final Publish Confirmation cannot be withdrawn after Distribution starts'; end if;
    update public.creator_publications set final_publish_confirmed_at=case when p_locked then v_now else null end, final_publish_confirmed_by=case when p_locked then p_owner_user_id else null end
      where publication_id=v_publication.publication_id returning to_jsonb(creator_publications.*) into v_result;
  else raise exception 'Unsupported human lock scope'; end if;

  insert into public.creator_project_events(project_id, owner_user_id, event_type, state, detail)
  values (coalesce(v_project.project_id,v_track.project_id,v_visual.project_id,v_package.project_id,v_publication.project_id), p_owner_user_id,
    'GLOBAL_HUMAN_GATE_CHANGED', upper(p_scope_type), jsonb_build_object('scopeType',p_scope_type,'scopeId',p_scope_id,'lockType',p_lock_type,'locked',p_locked,'reason',p_reason));
  return jsonb_build_object('status','saved','entity',v_result);
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_creator_review_learning(p_owner_user_id uuid, p_learning_id uuid, p_decision text, p_review_note text, p_confirmed_by_human boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_learning public.creator_learnings%rowtype;
begin
  if not coalesce(p_confirmed_by_human,false) then raise exception 'Explicit human confirmation is required'; end if;
  if upper(p_decision) not in ('ACCEPTED','REJECTED') then raise exception 'Learning decision must be ACCEPTED or REJECTED'; end if;
  select * into v_learning from public.creator_learnings where learning_id=p_learning_id and owner_user_id=p_owner_user_id for update;
  if not found then raise exception 'Learning Proposal not found'; end if;
  if v_learning.status<>'PROPOSED' then raise exception 'Only a PROPOSED Learning can be reviewed'; end if;
  perform set_config('app.creator_human_action','confirmed',true);
  if upper(p_decision)='ACCEPTED' and v_learning.supersedes_learning_id is not null then
    update public.creator_learnings set status='SUPERSEDED', reviewed_at=now(), reviewed_by=p_owner_user_id, review_note='Superseded by accepted learning '||p_learning_id::text where learning_id=v_learning.supersedes_learning_id and owner_user_id=p_owner_user_id;
  end if;
  update public.creator_learnings set status=upper(p_decision), reviewed_at=now(), reviewed_by=p_owner_user_id, review_note=nullif(btrim(p_review_note),'') where learning_id=p_learning_id returning * into v_learning;
  return jsonb_build_object('status','saved','learning',to_jsonb(v_learning));
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_delete_character(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id uuid := (p_payload->>'id')::uuid;
begin
  update public.party_members set character_id = null where character_id = v_id;
  update public.version_banners set character_id = null where character_id = v_id;
  delete from public.resource_relations where entity_type = 'character' and entity_id = v_id;
  delete from public.character_names where character_id = v_id;
  delete from public.character_progress where character_id = v_id;
  delete from public.character_evaluations where character_id = v_id;
  delete from public.characters where id = v_id;
  return jsonb_build_object('id', v_id, 'deleted', true);
end $function$;

CREATE OR REPLACE FUNCTION public.app_delete_mechanism(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_id uuid := nullif(p_payload->>'id', '')::uuid;
  v_title text;
begin
  if v_id is null then
    raise exception 'Mechanism id is required';
  end if;

  select title into v_title
  from public.mechanisms
  where id = v_id
  for update;
  if not found then
    raise exception 'Mechanism not found: %', v_id;
  end if;

  delete from public.resource_relations
  where entity_type = 'mechanism'
    and entity_id = v_id;

  delete from public.mechanisms
  where id = v_id;

  return jsonb_build_object('id', v_id, 'title', v_title, 'deleted', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_delete_party(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id uuid := (p_payload->>'id')::uuid;
begin
  delete from public.resource_relations where entity_type = 'party' and entity_id = v_id;
  delete from public.party_members where party_id = v_id;
  delete from public.parties where id = v_id;
  return jsonb_build_object('id',v_id,'deleted',true);
end $function$;

CREATE OR REPLACE FUNCTION public.app_delete_version(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id uuid := (p_payload->>'id')::uuid;
begin
  delete from public.resource_relations where entity_type in ('version', 'game_version') and entity_id = v_id;
  delete from public.version_banners where version_id = v_id;
  delete from public.game_versions where id = v_id;
  return jsonb_build_object('id',v_id,'deleted',true);
end $function$;

CREATE OR REPLACE FUNCTION public.app_game_id(p_game_code text)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare v_id uuid;
begin
  select id into v_id
  from public.games
  where lower(coalesce(short_code, '')) = lower(coalesce(p_game_code, ''))
     or lower(coalesce(code, '')) = lower(coalesce(p_game_code, ''))
     or lower(coalesce(title, '')) = lower(coalesce(p_game_code, ''))
  limit 1;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION public.app_get_character_detail(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_id uuid := (p_payload->>'id')::uuid;
  v_result jsonb;
begin
  select to_jsonb(x) into v_result
  from (
    select
      c.id,
      c.name,
      c.name as character_name,
      c.full_name,
      c.release_date,
      g.short_code as game_code,
      coalesce(g.title, g.code, g.short_code) as game_title,
      c.element, c.profession, c.sex, c.rarity, c.note,
      cp.research_status, cp.build_status, cp.progress_note as research_note,
      ce.like_level, ce.role_type, ce.power_rank, ce.note as evaluation_note,
      coalesce((select jsonb_object_agg(cn.lang, cn.name) from public.character_names cn where cn.character_id = c.id), '{}'::jsonb) as names,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'title', r.title,
          'url', r.url,
          'relation_type', rr.relation_type,
          'note', r.note
        ))
        from public.resource_relations rr
        join public.resources r on r.id = rr.resource_id
        where rr.entity_type = 'character' and rr.entity_id = c.id
      ), '[]'::jsonb) as links
    from public.characters c
    left join public.games g on g.id = c.game_id
    left join public.character_progress cp on cp.character_id = c.id
    left join lateral (
      select * from public.character_evaluations ce0
      where ce0.character_id = c.id
      order by case when ce0.context = 'current' then 0 else 1 end,
               ce0.created_at desc nulls last
      limit 1
    ) ce on true
    where c.id = v_id
  ) x;

  if v_result is null then raise exception 'Character not found: %', v_id; end if;
  return v_result;
end $function$;

CREATE OR REPLACE FUNCTION public.app_get_character_notion_target(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_game_input text := nullif(trim(coalesce(p_payload->>'game_code', p_payload->>'game')), '');
  v_character_input text := nullif(trim(coalesce(p_payload->>'character_name', p_payload->>'name')), '');
  v_kind_raw text := lower(nullif(trim(coalesce(p_payload->>'kind', p_payload->>'type')), ''));
  v_kind text;
  v_game_id uuid;
  v_character_id uuid;
  v_character_name text;
  v_full_name text;
  v_relation_type text;
  v_resource_id uuid;
  v_url text;
begin
  if v_game_input is null then raise exception 'game_code/game is required'; end if;
  if v_character_input is null then raise exception 'character_name/name is required'; end if;

  v_kind := case
    when v_kind_raw in ('analysis', 'research', 'combat', '解析') then 'analysis'
    when v_kind_raw in ('persona', 'character', 'lore', '人物') then 'persona'
    when v_kind_raw in ('build', 'growth', '养成') then 'build'
    else null
  end;
  if v_kind is null then raise exception 'kind must be analysis, persona, or build'; end if;

  v_game_id := public.app_game_id(v_game_input);
  if v_game_id is null then raise exception 'Game not found: %', v_game_input; end if;

  select c.id, c.name, c.full_name
    into v_character_id, v_character_name, v_full_name
  from public.characters c
  where c.game_id = v_game_id
    and (
      lower(trim(c.name)) = lower(v_character_input)
      or lower(trim(coalesce(c.full_name, ''))) = lower(v_character_input)
    )
  order by case when lower(trim(c.name)) = lower(v_character_input) then 0 else 1 end
  limit 1;

  if v_character_id is null then
    return jsonb_build_object('found', false, 'game_code', v_game_input, 'character_input', v_character_input, 'kind', v_kind);
  end if;

  v_relation_type := case v_kind
    when 'analysis' then 'notion_analysis'
    when 'persona' then 'notion_persona'
    when 'build' then 'notion_build'
  end;

  select rr.resource_id, r.url
    into v_resource_id, v_url
  from public.resource_relations rr
  join public.resources r on r.id = rr.resource_id
  where rr.entity_type = 'character'
    and rr.entity_id = v_character_id
    and rr.relation_type = v_relation_type
    and rr.source_sheet = 'notion_ai_archive'
  order by rr.updated_at desc
  limit 1;

  return jsonb_build_object(
    'found', true,
    'character_id', v_character_id,
    'canonical_name', v_character_name,
    'full_name', v_full_name,
    'kind', v_kind,
    'relation_type', v_relation_type,
    'has_existing_page', v_resource_id is not null and v_url is not null,
    'resource_id', v_resource_id,
    'notion_url', v_url
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.app_get_mechanism_detail(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
  select to_jsonb(x)
  from (
    select
      m.id,
      g.short_code as game_code,
      g.code as game_key,
      g.title as game_title,
      m.title,
      m.mechanism_type,
      m.description,
      m.note,
      m.research_status,
      m.source_url,
      m.verified_at,
      m.created_at,
      m.updated_at,
      coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'resource_id', r.id,
            'title', r.title,
            'url', r.url,
            'relation_type', rr.relation_type,
            'source', r.source,
            'note', r.note,
            'resource_type', r.resource_type
          )
          order by
            case rr.relation_type
              when 'official_reference' then 1
              when 'guide' then 2
              when 'research' then 3
              when 'demo' then 4
              when 'reference' then 5
              else 6
            end,
            coalesce(r.title, r.url),
            rr.id
        )
        from public.resource_relations rr
        join public.resources r on r.id = rr.resource_id
        where rr.entity_type = 'mechanism'
          and rr.entity_id = m.id
      ), '[]'::jsonb) as links
    from public.mechanisms m
    join public.games g on g.id = m.game_id
    where m.id = nullif(p_payload->>'id', '')::uuid
  ) x;
$function$;

CREATE OR REPLACE FUNCTION public.app_get_mechanism_notion_target(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare mid uuid; v public.mechanisms%rowtype; n int; rid uuid; link text;
begin
 if coalesce(p_payload->>'mechanism_id','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then raise exception 'INVALID_MECHANISM_ID';end if;
 mid:=(p_payload->>'mechanism_id')::uuid;
 select m.* into v from public.mechanisms m join public.game_play_policies p on p.game_id=m.game_id where m.id=mid and p.play_tier between 1 and 3 and p.game_kind='live_service';
 if not found then return jsonb_build_object('found',false,'mechanism_id',mid);end if;
 select count(distinct r.id) into n from public.resource_relations rr join public.resources r on r.id=rr.resource_id where rr.entity_type='mechanism' and rr.entity_id=mid and rr.relation_type='notion_analysis';
 if n>1 then raise exception 'MULTIPLE_MECHANISM_MAIN_PAGES';end if;
 select r.id,r.url into rid,link from public.resource_relations rr join public.resources r on r.id=rr.resource_id where rr.entity_type='mechanism' and rr.entity_id=mid and rr.relation_type='notion_analysis' limit 1;
 if rid is not null and (link is null or link !~* '^https://(www[.]notion[.]so|notion[.]so|app[.]notion[.]com|notion[.]com)/' or gucc_private.nexus_safe_source_url(link) is null) then raise exception 'INVALID_EXISTING_MAIN_PAGE';end if;
 return jsonb_build_object('found',true,'mechanism_id',mid,'title',v.title,'has_existing_page',rid is not null,'resource_id',rid,'notion_url',link);
end $function$;

CREATE OR REPLACE FUNCTION public.app_get_or_create_party_analysis_target(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_game_input text := nullif(trim(coalesce(p_payload->>'game_code', p_payload->>'game')), '');
  v_game_id uuid;
  v_game_code text;
  v_game_title text;
  v_members jsonb := coalesce(p_payload->'members', '[]'::jsonb);
  v_member_count int;
  v_target_key text[] := '{}'::text[];
  v_target_names text[] := '{}'::text[];
  v_members_out jsonb := '[]'::jsonb;
  v_party_id uuid := nullif(p_payload->>'party_id', '')::uuid;
  v_summary text := nullif(trim(p_payload->>'summary'), '');
  v_party_type text := nullif(trim(p_payload->>'party_type'), '');
  v_status text := nullif(trim(p_payload->>'status'), '');
  v_hold_status text := nullif(trim(p_payload->>'hold_status'), '');
  v_description text := nullif(trim(p_payload->>'description'), '');
  v_create_if_missing boolean := coalesce((p_payload->>'create_if_missing')::boolean, true);
  v_created boolean := false;
  v_existing_summary text;
  v_existing_party_type text;
  v_existing_status text;
  v_existing_hold_status text;
  v_existing_description text;
  v_resource_id uuid;
  v_notion_url text;
  v_canonical_name text;
  v_char_id uuid;
  v_sorted_key text[];
  rec record;
begin
  if v_game_input is null then raise exception 'game_code/game is required'; end if;
  if jsonb_typeof(v_members) <> 'array' then raise exception 'members must be a JSON array of character names'; end if;

  v_member_count := jsonb_array_length(v_members);
  if v_member_count < 1 then raise exception 'members must contain at least one character name'; end if;

  v_game_id := public.app_game_id(v_game_input);
  if v_game_id is null then raise exception 'Game not found: %', v_game_input; end if;

  select g.short_code, coalesce(g.title, g.code, g.short_code)
    into v_game_code, v_game_title
  from public.games g
  where g.id = v_game_id;

  for rec in
    select ordinality::int as slot_no, trim(value) as raw_name
    from jsonb_array_elements_text(v_members) with ordinality
  loop
    if nullif(rec.raw_name, '') is null then raise exception 'members cannot contain empty character names'; end if;
    v_char_id := public.app_resolve_character_id(v_game_id, rec.raw_name);
    select c.name into v_canonical_name from public.characters c where c.id = v_char_id;
    v_canonical_name := coalesce(v_canonical_name, rec.raw_name);
    v_target_names := array_append(v_target_names, v_canonical_name);
    v_target_key := array_append(v_target_key, lower(trim(v_canonical_name)));
    v_members_out := v_members_out || jsonb_build_array(jsonb_build_object(
      'slot_no', rec.slot_no,
      'input_name', rec.raw_name,
      'name', v_canonical_name,
      'character_id', v_char_id
    ));
  end loop;

  select array_agg(x order by x) into v_sorted_key from unnest(v_target_key) as x;

  if v_party_id is not null then
    select p.summary, p.party_type, p.status, p.hold_status, p.description
      into v_existing_summary, v_existing_party_type, v_existing_status, v_existing_hold_status, v_existing_description
    from public.parties p
    where p.id = v_party_id and p.game_id = v_game_id;
    if not found then raise exception 'Party not found in game: %', v_party_id; end if;
  else
    select q.party_id, q.summary, q.party_type, q.status, q.hold_status, q.description
      into v_party_id, v_existing_summary, v_existing_party_type, v_existing_status, v_existing_hold_status, v_existing_description
    from (
      select
        p.id as party_id,
        p.summary,
        p.party_type,
        p.status,
        p.hold_status,
        p.description,
        p.updated_at,
        count(pm.id)::int as member_count,
        array_agg(lower(trim(coalesce(c.name, pm.member_name_raw))) order by lower(trim(coalesce(c.name, pm.member_name_raw)))) as member_key
      from public.parties p
      join public.party_members pm on pm.party_id = p.id
      left join public.characters c on c.id = pm.character_id
      where p.game_id = v_game_id
      group by p.id, p.summary, p.party_type, p.status, p.hold_status, p.description, p.updated_at
    ) q
    where q.member_count = v_member_count and q.member_key = v_sorted_key
    order by
      case when v_summary is not null and lower(trim(q.summary)) = lower(v_summary) then 0 else 1 end,
      q.updated_at desc nulls last
    limit 1;
  end if;

  if v_party_id is null then
    if not v_create_if_missing then
      return jsonb_build_object(
        'found', false,
        'created', false,
        'game_code', coalesce(v_game_code, v_game_input),
        'game_title', v_game_title,
        'members', v_members_out,
        'relation_type', 'notion_analysis',
        'has_existing_page', false
      );
    end if;

    v_summary := coalesce(v_summary, array_to_string(v_target_names, ' + '));
    v_status := coalesce(v_status, 'OK');
    v_hold_status := coalesce(v_hold_status, 'NO');

    insert into public.parties(id, game_id, summary, party_type, status, hold_status, description)
    values (gen_random_uuid(), v_game_id, v_summary, v_party_type, v_status, v_hold_status, v_description)
    returning id, summary, party_type, status, hold_status, description
      into v_party_id, v_existing_summary, v_existing_party_type, v_existing_status, v_existing_hold_status, v_existing_description;

    for rec in
      select ordinality::int as slot_no, trim(value) as raw_name
      from jsonb_array_elements_text(v_members) with ordinality
    loop
      v_char_id := public.app_resolve_character_id(v_game_id, rec.raw_name);
      insert into public.party_members(id, party_id, slot_no, character_id, member_name_raw)
      values (gen_random_uuid(), v_party_id, rec.slot_no, v_char_id, rec.raw_name);
    end loop;

    v_created := true;
  end if;

  select rr.resource_id, r.url
    into v_resource_id, v_notion_url
  from public.resource_relations rr
  join public.resources r on r.id = rr.resource_id
  where rr.entity_type = 'party'
    and rr.entity_id = v_party_id
    and rr.relation_type = 'notion_analysis'
    and rr.source_sheet = 'notion_ai_archive'
  order by rr.updated_at desc nulls last
  limit 1;

  return jsonb_build_object(
    'found', true,
    'created', v_created,
    'party_id', v_party_id,
    'game_code', coalesce(v_game_code, v_game_input),
    'game_title', v_game_title,
    'summary', v_existing_summary,
    'party_type', v_existing_party_type,
    'status', v_existing_status,
    'hold_status', v_existing_hold_status,
    'description', v_existing_description,
    'members', v_members_out,
    'relation_type', 'notion_analysis',
    'resource_type', 'party_analysis',
    'has_existing_page', v_resource_id is not null and v_notion_url is not null,
    'resource_id', v_resource_id,
    'notion_url', v_notion_url
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.app_guard_creator_artifact_scope()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_changed boolean := true;
  v_track public.creator_language_tracks%rowtype;
  v_visual public.creator_visual_masters%rowtype;
  v_variant public.creator_variants%rowtype;
begin
  new.artifact_scope_type := coalesce(nullif(btrim(new.artifact_scope_type), ''), 'project');
  if tg_op = 'UPDATE' then
    v_changed := (new.relative_path, new.kind, new.status, new.storage_provider, new.provider_file_id, new.provider_url,
      new.filename, new.mime_type, new.size_bytes, new.checksum, new.metadata)
      is distinct from (old.relative_path, old.kind, old.status, old.storage_provider, old.provider_file_id, old.provider_url,
      old.filename, old.mime_type, old.size_bytes, old.checksum, old.metadata);
  end if;

  if new.artifact_scope_type = 'project' then
    new.artifact_scope_id := coalesce(nullif(btrim(new.artifact_scope_id), ''), new.project_id);
    if new.artifact_scope_id <> new.project_id then raise exception 'project artifact scope_id must equal project_id'; end if;
    if v_changed and not public.app_creator_human_action_active() and exists (
      select 1 from public.creator_projects p where p.project_id=new.project_id and p.owner_user_id=new.owner_user_id
        and ((new.file_key='PROJECT_BRIEF' and p.project_scope_locked_at is not null)
          or (new.file_key in ('KNOWLEDGE_BASE','EVIDENCE_INDEX','COMMUNITY_QUESTION_POOL','RESEARCH_CONCLUSIONS','SOURCE_FRESHNESS','FACT_SNAPSHOT') and p.evidence_locked_at is not null)
          or (new.file_key in ('MASTER_SCRIPT_ZH','CONTENT_OUTLINE','CHAPTER_PLAN','VISUAL_CUE_MAP') and p.master_script_locked_at is not null))
    ) then raise exception 'locked Project artifact cannot be changed without explicit human unlock'; end if;
  elsif new.artifact_scope_type = 'language_track' then
    if nullif(btrim(new.artifact_scope_id), '') is null then raise exception 'language_track artifact requires artifact_scope_id'; end if;
    select * into v_track from public.creator_language_tracks t
      where t.language_track_id::text=new.artifact_scope_id and t.project_id=new.project_id and t.owner_user_id=new.owner_user_id;
    if not found then raise exception 'language_track artifact scope ownership mismatch'; end if;
    if v_changed and not public.app_creator_human_action_active()
       and ((new.file_key='VOICE_SCRIPT' and v_track.script_locked_at is not null)
         or (new.file_key in ('AUDIO_MASTER','SUBTITLE_MASTER','TIMELINE_SENTENCE','TRANSCRIPT_ALIGNED','ALIGNMENT_REPORT') and v_track.voice_timeline_locked_at is not null)) then
      raise exception 'locked Language Track artifact cannot be changed without explicit human unlock';
    end if;
  elsif new.artifact_scope_type = 'visual_master' then
    if nullif(btrim(new.artifact_scope_id), '') is null then raise exception 'visual_master artifact requires artifact_scope_id'; end if;
    select * into v_visual from public.creator_visual_masters v
      where v.visual_master_id::text=new.artifact_scope_id and v.project_id=new.project_id and v.owner_user_id=new.owner_user_id;
    if not found then raise exception 'visual_master artifact scope ownership mismatch'; end if;
    if v_changed and not public.app_creator_human_action_active()
       and ((new.file_key='VISUAL_MASTER_TIMELINE' and v_visual.visual_locked_at is not null)
         or (new.file_key in ('EDIT_DECISION_LIST','SHOT_LIST','ANIMATION_INSTRUCTIONS','SUBTITLE_INSTRUCTIONS','BGM_INSTRUCTIONS','SFX_INSTRUCTIONS','ASSET_ASSIGNMENT','TIMING_PROJECTION') and v_visual.edit_plan_locked_at is not null)
         or (new.file_key in ('BUILD_MANIFEST','CODEX_BUILD_INSTRUCTIONS','BUILD_REPORT','QC_REPORT','MISSING_ASSET_REPORT','MASTER_VIDEO') and v_visual.master_render_locked_at is not null)) then
      raise exception 'locked Visual Master artifact cannot be changed without explicit human unlock';
    end if;
  elsif new.artifact_scope_type = 'variant' then
    if nullif(btrim(new.artifact_scope_id), '') is null then raise exception 'variant artifact requires artifact_scope_id'; end if;
    select * into v_variant from public.creator_variants v
      where v.variant_id::text=new.artifact_scope_id and v.project_id=new.project_id and v.owner_user_id=new.owner_user_id;
    if not found then raise exception 'variant artifact scope ownership mismatch'; end if;
    if v_changed and new.file_key in ('BUILD_MANIFEST','EXPORT_MANIFEST','PUBLISH_PACKAGE','RELEASE_PACK')
       and not public.app_creator_human_action_active() and exists (
         select 1 from public.creator_publish_packages p where p.variant_id=v_variant.variant_id
           and p.owner_user_id=new.owner_user_id and p.platform_locked_at is not null
       ) then raise exception 'Platform Variant locked artifact cannot be changed without explicit human unlock'; end if;
  else
    raise exception 'unsupported artifact scope type: %', new.artifact_scope_type;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_guard_creator_language_track_locks()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if (
    new.script_locked_at is distinct from old.script_locked_at
    or new.script_locked_by is distinct from old.script_locked_by
    or new.voice_timeline_locked_at is distinct from old.voice_timeline_locked_at
    or new.voice_timeline_locked_by is distinct from old.voice_timeline_locked_by
  ) and not public.app_creator_human_action_active() then
    raise exception 'human-owned Language Track lock cannot be changed by generic or AI write';
  end if;
  if old.voice_timeline_locked_at is not null and not public.app_creator_human_action_active()
     and (new.timing_provenance, new.alignment_status, new.audio_revision, new.timeline_revision)
         is distinct from (old.timing_provenance, old.alignment_status, old.audio_revision, old.timeline_revision) then
    raise exception 'Voice / Timeline locked Language Track is immutable until explicit human unlock';
  end if;
  new.revision := case when to_jsonb(new) - array['updated_at','revision'] is distinct from to_jsonb(old) - array['updated_at','revision'] then old.revision + 1 else old.revision end;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_guard_creator_learning_review()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status and not public.app_creator_human_action_active() then
    raise exception 'Learning acceptance/rejection is a human-only decision';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_guard_creator_presentation_dependencies()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_presentation_id uuid;
begin
  v_presentation_id := case when tg_op='DELETE' then old.presentation_id else new.presentation_id end;
  if exists (
    select 1 from public.creator_publish_packages p
    where p.presentation_id=v_presentation_id and p.platform_locked_at is not null
  ) and not public.app_creator_human_action_active() then
    raise exception 'Platform Variant locked presentation is immutable';
  end if;
  if tg_op='UPDATE' then new.revision := old.revision + 1; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_guard_creator_project_global_locks()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if (
    new.project_scope_locked_at is distinct from old.project_scope_locked_at
    or new.project_scope_locked_by is distinct from old.project_scope_locked_by
    or new.evidence_locked_at is distinct from old.evidence_locked_at
    or new.evidence_locked_by is distinct from old.evidence_locked_by
    or new.master_script_locked_at is distinct from old.master_script_locked_at
    or new.master_script_locked_by is distinct from old.master_script_locked_by
  ) and not public.app_creator_human_action_active() then
    raise exception 'human-owned Project lock cannot be changed by generic or AI write';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_guard_creator_publication()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_package public.creator_publish_packages%rowtype;
begin
  if new.metadata->>'recordSource'='external_manual' then
    if tg_op<>'INSERT' then raise exception 'MANUAL_PUBLICATION_HISTORY_IMMUTABLE';end if;
    if auth.uid() is null or new.owner_user_id<>auth.uid()
      or coalesce(current_setting('app.creator_manual_record',true),'')<>auth.uid()::text
      or new.metadata->>'humanConfirmed' is distinct from 'true'
      or new.video_id is null or new.publish_package_id is null
      or new.status not in ('READY_TO_PUBLISH','FAILED','PUBLISHED') then
      raise exception 'EXPLICIT_MANUAL_RECORD_REQUIRED' using errcode='42501';
    end if;
    select * into v_package from public.creator_publish_packages where publish_package_id=new.publish_package_id;
    if not found or v_package.project_id<>new.project_id or v_package.owner_user_id<>new.owner_user_id
      or v_package.video_id is distinct from new.video_id or v_package.metadata->>'recordSource' is distinct from 'external_manual' then
      raise exception 'MANUAL_PACKAGE_IDENTITY_MISMATCH';
    end if;
    if new.status='PUBLISHED' and (new.final_publish_confirmed_at is null or new.final_publish_confirmed_by is distinct from auth.uid()
      or (nullif(btrim(new.post_url),'') is null and nullif(btrim(new.post_id),'') is null)) then
      raise exception 'MANUAL_PUBLISH_CONFIRMATION_REQUIRED';
    end if;
    return new;
  end if;
  if (
    (tg_op = 'INSERT' and (new.final_publish_confirmed_at is not null or new.final_publish_confirmed_by is not null))
    or (tg_op = 'UPDATE' and (
      new.final_publish_confirmed_at is distinct from old.final_publish_confirmed_at
      or new.final_publish_confirmed_by is distinct from old.final_publish_confirmed_by
    ))
  ) and not public.app_creator_human_action_active() then
    raise exception 'Final Publish Confirmation is a human-only gate';
  end if;

  if new.status in ('SCHEDULED','PUBLISHING','PUBLISHED') then
    if new.publish_package_id is null then raise exception 'Distribution requires a Publish Package'; end if;
    select * into v_package from public.creator_publish_packages where publish_package_id = new.publish_package_id;
    if not found or v_package.project_id <> new.project_id or v_package.owner_user_id <> new.owner_user_id then
      raise exception 'Publication package ownership mismatch';
    end if;
    if v_package.platform_locked_at is null or v_package.qa_status <> 'PASS'
       or v_package.qa_package_revision <> v_package.package_revision
       or v_package.human_reviewed_at is null or v_package.release_locked_at is null then
      raise exception 'Distribution blocked: Platform Lock, current QA PASS, Human Review and Release Lock are required';
    end if;
    if new.final_publish_confirmed_at is null then
      raise exception 'Distribution blocked: Final Publish Confirmation is required';
    end if;
    if new.publish_package_snapshot = '{}'::jsonb then new.publish_package_snapshot := v_package.release_snapshot; end if;
  end if;
  if new.status = 'PUBLISHED' and (nullif(btrim(new.post_id), '') is null or nullif(btrim(new.post_url), '') is null or new.published_at is null) then
    raise exception 'Published Publication requires post_id, post_url and published_at';
  end if;
  if tg_op = 'UPDATE' then new.revision := old.revision + 1; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_guard_creator_publish_package()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_content_changed boolean;
begin
  v_content_changed := (new.variant_id, new.presentation_id, new.channel_id, new.package_manifest, new.metadata)
    is distinct from (old.variant_id, old.presentation_id, old.channel_id, old.package_manifest, old.metadata);

  if old.release_locked_at is not null and to_jsonb(new) - 'updated_at' is distinct from to_jsonb(old) - 'updated_at' then
    raise exception 'Release-approved Publish Package snapshot is immutable; create a new package revision identity';
  end if;
  if old.platform_locked_at is not null and v_content_changed and not public.app_creator_human_action_active() then
    raise exception 'Platform Variant locked package cannot be changed by generic or AI write';
  end if;
  if (
    new.platform_locked_at is distinct from old.platform_locked_at
    or new.platform_locked_by is distinct from old.platform_locked_by
    or new.human_reviewed_at is distinct from old.human_reviewed_at
    or new.human_reviewed_by is distinct from old.human_reviewed_by
    or new.release_locked_at is distinct from old.release_locked_at
    or new.release_locked_by is distinct from old.release_locked_by
    or new.release_snapshot is distinct from old.release_snapshot
  ) and not public.app_creator_human_action_active() then
    raise exception 'human-owned Publish Package gate cannot be changed by generic or AI write';
  end if;
  if v_content_changed then
    new.package_revision := old.package_revision + 1;
    new.qa_status := 'STALE';
    new.qa_package_revision := null;
    new.qa_report_id := null;
    new.human_reviewed_at := null;
    new.human_reviewed_by := null;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_guard_creator_variant_dependencies()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_variant_id uuid;
begin
  v_variant_id := case when tg_op='DELETE' then old.variant_id else new.variant_id end;
  if exists (
    select 1 from public.creator_publish_packages p
    where p.variant_id=v_variant_id and p.platform_locked_at is not null
  ) and not public.app_creator_human_action_active() then
    raise exception 'Platform Variant locked composition/presentation is immutable';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_guard_creator_visual_master_locks()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if (
    new.visual_locked_at is distinct from old.visual_locked_at
    or new.visual_locked_by is distinct from old.visual_locked_by
    or new.edit_plan_locked_at is distinct from old.edit_plan_locked_at
    or new.edit_plan_locked_by is distinct from old.edit_plan_locked_by
    or new.master_render_locked_at is distinct from old.master_render_locked_at
    or new.master_render_locked_by is distinct from old.master_render_locked_by
  ) and not public.app_creator_human_action_active() then
    raise exception 'human-owned Visual Master lock cannot be changed by generic or AI write';
  end if;
  new.revision := case when to_jsonb(new) - array['updated_at','revision'] is distinct from to_jsonb(old) - array['updated_at','revision'] then old.revision + 1 else old.revision end;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_guard_creator_visual_projection_rows()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_segment_id uuid;
  v_edit_lock timestamptz;
begin
  v_segment_id := case when tg_op='DELETE' then old.visual_segment_id else new.visual_segment_id end;
  select vm.edit_plan_locked_at into v_edit_lock
  from public.creator_visual_segments s join public.creator_visual_masters vm on vm.visual_master_id=s.visual_master_id
  where s.visual_segment_id=v_segment_id;
  if v_edit_lock is not null and not public.app_creator_human_action_active() then
    raise exception 'Edit Plan locked Visual Projection is immutable';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_guard_creator_visual_timeline_rows()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_visual_master_id uuid;
  v_lock timestamptz;
begin
  v_visual_master_id := case when tg_op='DELETE' then old.visual_master_id else new.visual_master_id end;
  select visual_locked_at into v_lock from public.creator_visual_masters where visual_master_id=v_visual_master_id;
  if v_lock is not null and not public.app_creator_human_action_active() then
    raise exception 'Visual Master Timeline is human-locked';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_invalidate_creator_global_dependents()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_scope_type text := case when tg_op='DELETE' then old.artifact_scope_type else new.artifact_scope_type end;
  v_scope_id text := case when tg_op='DELETE' then old.artifact_scope_id else new.artifact_scope_id end;
  v_file_key text := case when tg_op='DELETE' then old.file_key else new.file_key end;
  v_project_id text := case when tg_op='DELETE' then old.project_id else new.project_id end;
  v_owner_user_id uuid := case when tg_op='DELETE' then old.owner_user_id else new.owner_user_id end;
  v_metadata jsonb := case when tg_op='DELETE' then '{}'::jsonb else new.metadata end;
begin
  if v_scope_type='project' and v_file_key=any(array['PROJECT_BRIEF','KNOWLEDGE_BASE','EVIDENCE_INDEX','COMMUNITY_QUESTION_POOL','RESEARCH_CONCLUSIONS','SOURCE_FRESHNESS','FACT_SNAPSHOT','CONTENT_OUTLINE','CHAPTER_PLAN','MASTER_SCRIPT_ZH','VISUAL_CUE_MAP']) then
    update public.creator_projects set global_revision=global_revision+1, global_stale_at=now(), global_stale_reason=v_file_key||'_CHANGED'
    where project_id=v_project_id and owner_user_id=v_owner_user_id;
  elsif v_scope_type='language_track' then
    if v_file_key='VOICE_SCRIPT' then
      update public.creator_language_tracks set script_revision=script_revision+1, status='SCRIPTING', stale_at=now(), stale_reason='VOICE_SCRIPT_CHANGED'
      where language_track_id::text=v_scope_id and owner_user_id=v_owner_user_id;
    elsif v_file_key='AUDIO_MASTER' then
      update public.creator_language_tracks set audio_revision=audio_revision+1, timeline_revision=0, timing_provenance=nullif(v_metadata->>'timing_provenance',''),
        alignment_status='PENDING', status='AUDIO_PRODUCTION', stale_at=now(), stale_reason='AUDIO_MASTER_CHANGED'
      where language_track_id::text=v_scope_id and owner_user_id=v_owner_user_id;
    elsif v_file_key=any(array['SUBTITLE_MASTER','TIMELINE_SENTENCE','TRANSCRIPT_ALIGNED','ALIGNMENT_REPORT']) then
      update public.creator_language_tracks set timeline_revision=timeline_revision+1, status='TIMELINE_GENERATION', stale_at=now(), stale_reason='TIMELINE_BUNDLE_CHANGED'
      where language_track_id::text=v_scope_id and owner_user_id=v_owner_user_id;
    end if;
  elsif v_scope_type='visual_master' then
    update public.creator_visual_masters set stale_at=now(), stale_reason=v_file_key||'_CHANGED'
    where visual_master_id::text=v_scope_id and owner_user_id=v_owner_user_id;
  elsif v_scope_type='variant' then
    update public.creator_variants set revision=revision+1, stale_at=now(), stale_reason=v_file_key||'_CHANGED'
    where variant_id::text=v_scope_id and owner_user_id=v_owner_user_id;
    update public.creator_publish_packages set validation_status='DRAFT', validation_errors=jsonb_build_array('Variant artifact changed'), qa_status='STALE', qa_package_revision=null, qa_report_id=null,
      human_reviewed_at=null, human_reviewed_by=null
    where variant_id::text=v_scope_id and owner_user_id=v_owner_user_id and platform_locked_at is null and release_locked_at is null;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_invalidate_creator_package_dependencies()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_variant_id uuid;
  v_presentation_id uuid;
begin
  if tg_table_name='creator_platform_presentations' then
    v_presentation_id := case when tg_op='DELETE' then old.presentation_id else new.presentation_id end;
    update public.creator_publish_packages set validation_status='DRAFT', validation_errors=jsonb_build_array('Platform Presentation changed'), qa_status='STALE', qa_package_revision=null, qa_report_id=null,
      human_reviewed_at=null, human_reviewed_by=null
    where presentation_id=v_presentation_id and platform_locked_at is null and release_locked_at is null;
  else
    v_variant_id := case when tg_op='DELETE' then old.variant_id else new.variant_id end;
    update public.creator_publish_packages set validation_status='DRAFT', validation_errors=jsonb_build_array('Variant composition changed'), qa_status='STALE', qa_package_revision=null, qa_report_id=null,
      human_reviewed_at=null, human_reviewed_by=null
    where variant_id=v_variant_id and platform_locked_at is null and release_locked_at is null;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_invalidate_creator_visual_timeline()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_visual_master_id uuid;
begin
  if tg_table_name='creator_visual_segments' then
    v_visual_master_id := case when tg_op='DELETE' then old.visual_master_id else new.visual_master_id end;
  else
    select s.visual_master_id into v_visual_master_id
    from public.creator_visual_segments s
    where s.visual_segment_id=case when tg_op='DELETE' then old.visual_segment_id else new.visual_segment_id end;
  end if;
  if v_visual_master_id is not null then
    update public.creator_visual_masters set stale_at=now(), stale_reason=case when tg_table_name='creator_visual_segments' then 'SEMANTIC_TIMELINE_CHANGED' else 'LANGUAGE_PROJECTION_CHANGED' end
    where visual_master_id=v_visual_master_id;
    update public.creator_variants set revision=revision+1, stale_at=now(), stale_reason='VISUAL_TIMELINE_CHANGED'
    where visual_master_id=v_visual_master_id;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_nexus_action_catalog(p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select public.app_nexus_action_preview(p_payload)||jsonb_build_object('mode','active_actions','source_verification','legacy_unverified_until_reviewed')
$function$;

CREATE OR REPLACE FUNCTION public.app_nexus_action_inventory(p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('candidates',coalesce(jsonb_agg(jsonb_build_object(
 'id',c.candidate_key,'family',c.action_family,'label',c.label,'kind',c.kind,
 'game_key',c.game_key,'account_kind',c.account_kind,'resource_id',c.resource_id,
 'url',coalesce(r.url,c.pending_url),'note',c.note,'default_candidate',c.default_candidate,
 'verification',c.verification_status,'revision',c.revision,'legacy_path',c.legacy_path,'legacy_line',c.legacy_line
 ) order by c.sort_order),'[]'::jsonb))
 from gucc_private.nexus_action_candidates c left join public.resources r on r.id=c.resource_id
 where exists(select 1 from public.app_users u where u.user_id::text=p_payload->>'owner_user_id' and u.is_active and u.role='owner')
$function$;

CREATE OR REPLACE FUNCTION public.app_nexus_action_preview(p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 with candidates as (
  select c.*,p.play_tier,p.game_kind,p.game_name,p.sort_order policy_order,
   case when c.action_family='game.video' then case when p.play_tier in (1,2) then 'game.ab' when p.play_tier=3 then 'game.gamma' when p.play_tier=4 then 'game.delta' end else c.action_family end action_id,
   gucc_private.nexus_safe_source_url(coalesce(r.url,c.pending_url)) as url
  from gucc_private.nexus_action_candidates c left join public.game_play_policies p on p.game_key=c.game_key left join public.resources r on r.id=c.resource_id
 ), eligible as (
  select *, case when kind='web' and url is not null and default_candidate and action_family<>'game.observation' and (action_family<>'game.video' or (play_tier between 1 and 4 and (account_kind in ('official_main','official_secondary') and (play_tier<>4 or account_kind='official_main')))) and (action_family not like 'game.%' or play_tier between 1 and 4) then true else false end as default_selected
  from candidates
  where (action_family<>'game.video' or play_tier between 1 and 4)
    and (action_family not like 'game.%' or play_tier between 1 and 4)
 )
 select jsonb_build_object('mode','shadow_preview','actions',coalesce((select jsonb_agg(to_jsonb(d) || jsonb_build_object('targets',coalesce((select jsonb_agg(jsonb_build_object('id',e.candidate_key,'label',e.label,'kind',e.kind,'url',case when e.kind='web' and e.url is not null then e.url else null end,'game_name',e.game_name,'game_key',e.game_key,'play_tier',e.play_tier,'note',e.note,'verification',e.verification_status,'default_selected',e.default_selected,'resource_id',e.resource_id) order by e.play_tier nulls last,e.policy_order nulls last,e.sort_order) from eligible e where e.action_id=d.action_id),'[]'::jsonb)) order by d.sort_order) from gucc_private.nexus_action_definitions d),'[]'::jsonb),
 'coverage',jsonb_build_object('total',(select count(*) from gucc_private.nexus_action_candidates),'reused',(select count(*) from gucc_private.nexus_action_candidates where resource_id is not null),'pending',(select count(*) from gucc_private.nexus_action_candidates where pending_url is not null),'blocked',(select count(*) from gucc_private.nexus_action_candidates where kind='blocked'),'reminders',(select count(*) from gucc_private.nexus_action_candidates where kind='reminder'),'unmapped',(select count(*) from gucc_private.nexus_action_candidates where kind='unmapped')))
$function$;

CREATE OR REPLACE FUNCTION public.app_nexus_action_save(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare prior gucc_private.nexus_action_candidates%rowtype; after_row gucc_private.nexus_action_candidates%rowtype;
 label_new text:=btrim(p_payload->>'label'); note_new text:=nullif(btrim(p_payload->>'note'),'');
 url_new text:=nullif(btrim(p_payload->>'pending_url'),''); enabled boolean; expected integer;
 owner_id uuid; old_cfg jsonb; new_cfg jsonb;
begin
 select u.user_id into owner_id from public.app_users u where u.user_id::text=p_payload->>'owner_user_id' and u.is_active and u.role='owner';
 if not found then raise exception 'OWNER_REQUIRED'; end if;
 if coalesce(length(label_new),0) not between 1 and 240 or coalesce(length(note_new),0)>2000 or coalesce(p_payload->>'expected_revision','') !~ '^[1-9][0-9]{0,8}$' or jsonb_typeof(p_payload->'default_candidate') is distinct from 'boolean' then raise exception 'INVALID_CONFIG'; end if;
 expected:=(p_payload->>'expected_revision')::integer; enabled:=(p_payload->>'default_candidate')::boolean;
 select * into prior from gucc_private.nexus_action_candidates where candidate_key=p_payload->>'id' for update;
 if not found or prior.revision<>expected then raise exception 'ACTION_REVISION_CONFLICT'; end if;
 if prior.kind<>'web' then raise exception 'HISTORICAL_TARGET_PROTECTED'; end if;
 if enabled and (prior.action_family='game.observation' or (prior.action_family='game.video' and coalesce(prior.account_kind,'') not in ('official_main','official_secondary'))) then raise exception 'DEFAULT_SCOPE_PROTECTED'; end if;
 if prior.resource_id is not null then
  if url_new is not null then raise exception 'RESOURCE_URL_PROTECTED'; end if;
 elsif url_new is null then raise exception 'PENDING_URL_REQUIRED';
 elsif url_new is distinct from prior.pending_url then
  -- New URL edits accept only simple HTTPS host/path with no credentials or query/fragment.
  -- Existing inherited URLs remain subject to the launcher's separate safety validator.
  if length(url_new)>2048 or url_new !~ '^https://[A-Za-z0-9.-]+(:443)?(/[^[:space:]?#@]*)?$' or url_new ~ '[[:cntrl:]]' or position(chr(92) in url_new)>0 then raise exception 'UNSAFE_URL'; end if;
  if exists(select 1 from public.resources r where r.url=url_new) then raise exception 'EXISTING_RESOURCE_REQUIRES_LINK_REVIEW'; end if;
 end if;
 old_cfg:=jsonb_build_object('label',prior.label,'note',prior.note,'pending_url',prior.pending_url,'default_candidate',prior.default_candidate);
 new_cfg:=jsonb_build_object('label',label_new,'note',note_new,'pending_url',url_new,'default_candidate',enabled);
 if old_cfg=new_cfg then return jsonb_build_object('id',prior.candidate_key,'revision',prior.revision,'unchanged',true); end if;
 update gucc_private.nexus_action_candidates set label=label_new,note=note_new,pending_url=url_new,default_candidate=enabled,revision=revision+1,verification_status=case when prior.pending_url is distinct from url_new then 'legacy_unverified' else prior.verification_status end
 where candidate_key=prior.candidate_key returning * into after_row;
 insert into gucc_private.nexus_action_change_log(candidate_key,previous_revision,next_revision,previous_config,next_config,changed_by)
 values(prior.candidate_key,prior.revision,after_row.revision,old_cfg,new_cfg,owner_id);
 return jsonb_build_object('id',after_row.candidate_key,'revision',after_row.revision,'unchanged',false);
end $function$;

CREATE OR REPLACE FUNCTION public.app_nexus_ai_activate(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare k text:=p_payload->>'key'; expected integer; baseline integer; d gucc_private.nexus_ai_content%rowtype; a gucc_private.nexus_ai_content%rowtype;
begin
 if not exists(select 1 from public.app_users u where u.user_id::text=p_payload->>'owner_user_id' and u.is_active and u.role='owner') then raise exception 'OWNER_REQUIRED'; end if;
 if k is null or length(k)>160 or coalesce(p_payload->>'expected_version','') !~ '^[1-9][0-9]{0,8}$' or coalesce(p_payload->>'expected_active_version','') !~ '^[1-9][0-9]{0,8}$' then raise exception 'INVALID_ACTIVATION'; end if;
 expected:=(p_payload->>'expected_version')::integer;baseline:=(p_payload->>'expected_active_version')::integer;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nexus-ai:'||k,0));
 select * into d from gucc_private.nexus_ai_content where content_key=k and state='draft' order by version desc limit 1 for update;
 if not found or d.kind='source' or d.version<>expected then raise exception 'DRAFT_REVISION_CONFLICT'; end if;
 select * into a from gucc_private.nexus_ai_content where content_key=k and state='active' for update;
 if not found or a.version<>baseline or d.version<=a.version or d.domain<>a.domain or d.kind<>a.kind then raise exception 'ACTIVE_REVISION_CONFLICT'; end if;
 update gucc_private.nexus_ai_content set state='superseded' where content_key=k and version=a.version;
 update gucc_private.nexus_ai_content set state='active' where content_key=k and version=d.version;
 return jsonb_build_object('key',k,'version',d.version,'state','active','previous_version',a.version);
end $function$;

CREATE OR REPLACE FUNCTION public.app_nexus_ai_catalog(p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('mode','active_research','documents',coalesce((select jsonb_agg(jsonb_build_object('key',content_key,'version',version,'title',title,'domain',domain,'kind',kind,'state',state,'body',body,'supersedes',supersedes_keys) order by domain,content_key) from gucc_private.nexus_ai_content where state='active' and content_key<>'creator.expression'),'[]'::jsonb),'archive_count',(select count(*) from gucc_private.nexus_ai_content where state='archived'))
$function$;

CREATE OR REPLACE FUNCTION public.app_nexus_ai_document(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('key',content_key,'version',version,'title',title,'domain',domain,'kind',kind,'state',state,'body',body,'source_path',source_path,'source_sha',source_sha,'supersedes',supersedes_keys)
 from gucc_private.nexus_ai_content
 where content_key=p_payload->>'key' and version=(p_payload->>'version')::integer
 and exists(select 1 from public.app_users u where u.user_id::text=p_payload->>'owner_user_id' and u.is_active and u.role='owner')
$function$;

CREATE OR REPLACE FUNCTION public.app_nexus_ai_inventory(p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('documents',coalesce(jsonb_agg(jsonb_build_object(
  'key',content_key,'version',version,'title',title,'domain',domain,'kind',kind,
  'state',state,'source_path',source_path,'source_sha',source_sha,'chars',length(body),
  'created_at',created_at) order by domain,content_key,version desc),'[]'::jsonb))
 from gucc_private.nexus_ai_content
 where exists(select 1 from public.app_users u where u.user_id::text=p_payload->>'owner_user_id' and u.is_active and u.role='owner')
$function$;

CREATE OR REPLACE FUNCTION public.app_nexus_ai_preview(p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('mode','draft_preview','documents',coalesce((select jsonb_agg(jsonb_build_object('key',content_key,'version',version,'title',title,'domain',domain,'kind',kind,'state',state,'body',body,'supersedes',supersedes_keys) order by domain,content_key) from gucc_private.nexus_ai_content where state='draft'),'[]'::jsonb),'archive_count',(select count(*) from gucc_private.nexus_ai_content where state='archived'))
$function$;

CREATE OR REPLACE FUNCTION public.app_nexus_ai_save_draft(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare k text:=p_payload->>'key'; expected integer; proposed text:=p_payload->>'body'; prior gucc_private.nexus_ai_content%rowtype; next_version integer;
begin
 if not exists(select 1 from public.app_users u where u.user_id::text=p_payload->>'owner_user_id' and u.is_active and u.role='owner') then raise exception 'OWNER_REQUIRED'; end if;
 if k is null or length(k)>160 or coalesce(length(btrim(proposed)),0)=0 or length(proposed)>60000 or coalesce(p_payload->>'expected_version','') !~ '^[1-9][0-9]{0,8}$' then raise exception 'INVALID_DRAFT'; end if;
 expected:=(p_payload->>'expected_version')::integer;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nexus-ai:'||k,0));
 select * into prior from gucc_private.nexus_ai_content where content_key=k and state in ('draft','active') order by version desc limit 1 for update;
 if not found or prior.kind='source' or prior.version<>expected then raise exception 'DRAFT_REVISION_CONFLICT'; end if;
 if prior.state='draft' and prior.body=proposed then return jsonb_build_object('key',k,'version',prior.version,'state','draft','unchanged',true); end if;
 select max(version)+1 into next_version from gucc_private.nexus_ai_content where content_key=k;
 if prior.state='draft' then update gucc_private.nexus_ai_content set state='superseded' where content_key=k and version=prior.version; end if;
 insert into gucc_private.nexus_ai_content(content_key,version,title,domain,kind,state,body,supersedes_keys)
 values(k,next_version,prior.title,prior.domain,prior.kind,'draft',proposed,prior.supersedes_keys);
 return jsonb_build_object('key',k,'version',next_version,'state','draft','unchanged',false);
end $function$;

CREATE OR REPLACE FUNCTION public.app_nexus_creator_governance(p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('mode','creator_governance','runtime_version','2026-11-10',
 'documents',coalesce((select jsonb_agg(jsonb_build_object('key',content_key,'version',version,'title',title,'state',state,'body',body,'source_sha',source_sha) order by case content_key when 'creator.rulebook' then 1 when 'creator.capabilities' then 2 when 'creator.tasks' then 3 else 4 end) from gucc_private.nexus_ai_content where (content_key in ('creator.rulebook','creator.capabilities','creator.tasks') and state='archived' and version=1) or (content_key='creator.expression' and state='active')),'[]'::jsonb))
$function$;

CREATE OR REPLACE FUNCTION public.app_nexus_knowledge_document(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('path',source_path,'sha',source_sha,'title',title,'body',body,'verification',verification_status) from gucc_private.nexus_knowledge_documents where source_path=p_payload->>'path' and body is not null
$function$;

CREATE OR REPLACE FUNCTION public.app_nexus_knowledge_inventory(p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('documents',coalesce((select jsonb_agg(jsonb_build_object('path',d.source_path,'sha',d.source_sha,'bytes',d.source_bytes,'game_key',d.game_key,'kind',d.kind,'version_hint',d.version_hint,'title',d.title,'imported',d.body is not null,'verification',d.verification_status) order by d.source_path) from gucc_private.nexus_knowledge_documents d),'[]'::jsonb),
 'games',coalesce((select jsonb_agg(jsonb_build_object('game_key',p.game_key,'name',p.game_name,'tier',p.play_tier,'kind',p.game_kind,'recorded_versions',coalesce((select jsonb_agg(jsonb_build_object('version',v.version_no,'name',v.version_name,'start_date',v.start_date,'end_date',v.end_date) order by v.start_date desc nulls last,v.version_no) from public.game_versions v where v.game_id=p.game_id),'[]'::jsonb)) order by p.play_tier,p.sort_order) from public.game_play_policies p where p.play_tier<=3 and p.game_kind='live_service'),'[]'::jsonb))
$function$;

CREATE OR REPLACE FUNCTION public.app_nexus_research_chats(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare o uuid; t text:=p_payload->>'entity_type'; e uuid; a text:=coalesce(p_payload->>'operation','list'); link text:=p_payload->>'chat_url'; label text:=btrim(p_payload->>'title'); cid uuid; rid uuid; ctx jsonb; result jsonb;
begin
 select user_id into o from public.app_users where user_id::text=p_payload->>'owner_user_id' and role='owner' and is_active;
 if o is null then raise exception 'OWNER_REQUIRED';end if;
 if t is null or t not in ('character','party','mechanism','version') or coalesce(p_payload->>'entity_id','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then raise exception 'INVALID_RESEARCH_ENTITY';end if;
 e:=(p_payload->>'entity_id')::uuid;
 ctx:=public.app_nexus_research_context(jsonb_build_object('entity_type',t,'entity_id',e));
 if a='add' then
  if coalesce(link,'') !~ '^https://chatgpt[.]com/(g/g-p-[a-f0-9]{32}/)?c/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' or coalesce(length(label),0) not between 1 and 160 then raise exception 'INVALID_CHAT_LINK';end if;
  cid:=right(link,36)::uuid;
  insert into gucc_private.nexus_research_chats(owner_user_id,entity_type,entity_id,conversation_id,chat_url,title) values(o,t,e,cid,link,label) on conflict(owner_user_id,entity_type,entity_id,conversation_id) do nothing returning id into rid;
  if rid is null then select id into rid from gucc_private.nexus_research_chats where owner_user_id=o and entity_type=t and entity_id=e and conversation_id=cid;end if;
 elsif a='remove' then
  if coalesce(p_payload->>'id','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then raise exception 'INVALID_LINK_ID';end if;
  delete from gucc_private.nexus_research_chats where owner_user_id=o and entity_type=t and entity_id=e and id=(p_payload->>'id')::uuid returning id into rid;
  if rid is null then raise exception 'LINK_NOT_FOUND';end if;
 elsif a<>'list' then raise exception 'INVALID_OPERATION';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'url',chat_url,'created_at',created_at) order by created_at desc,id),'[]'::jsonb) into result from gucc_private.nexus_research_chats where owner_user_id=o and entity_type=t and entity_id=e;
 return jsonb_build_object('entity_type',t,'entity_id',e,'id',rid,'links',result);
end $function$;

CREATE OR REPLACE FUNCTION public.app_nexus_research_context(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t text:=p_payload->>'entity_type'; eid uuid; gid uuid; subject jsonb; refs jsonb; g jsonb;
begin
 if t is null or t not in ('character','party','mechanism','version') or coalesce(p_payload->>'entity_id','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then raise exception 'INVALID_RESEARCH_ENTITY';end if;
 eid:=(p_payload->>'entity_id')::uuid;
 if t='character' then
 select c.game_id,jsonb_build_object('id',c.id,'type',t,'name',c.name,'full_name',c.full_name,'release_date',c.release_date,'element',c.element,'profession',c.profession,'rarity',c.rarity,'build_guides',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'title',b.title,'server_scope',b.server_scope,'version_context',b.version_context,'conditions',b.conditions,'equipment',b.equipment,'main_stats',b.main_stats,'stat_targets',b.stat_targets,'substat_priority',b.substat_priority,'after_targets',b.after_targets,'skill_priority',b.skill_priority,'review_status',b.review_status,'checked_on',b.checked_on) order by b.sort_order,b.id) from public.character_build_guides b where b.character_id=c.id),'[]'::jsonb)) into gid,subject from public.characters c where c.id=eid;
 elsif t='party' then
 select a.game_id,jsonb_build_object('id',a.id,'type',t,'name',a.summary,'party_type',a.party_type,'members',coalesce((select jsonb_agg(jsonb_build_object('id',m.character_id,'name',coalesce(c.name,m.member_name_raw),'slot',m.slot_no,'role',m.member_role) order by m.slot_no,m.id) from public.party_members m left join public.characters c on c.id=m.character_id where m.party_id=a.id),'[]'::jsonb)) into gid,subject from public.parties a where a.id=eid;
 elsif t='mechanism' then
 select m.game_id,jsonb_build_object('id',m.id,'type',t,'name',m.title,'mechanism_type',m.mechanism_type,'description',m.description,'verified_at',m.verified_at) into gid,subject from public.mechanisms m where m.id=eid;
 else
 select v.game_id,jsonb_build_object('id',v.id,'type',t,'name',concat_ws(' ',v.version_no,v.version_name),'version_no',v.version_no,'start_date',v.start_date,'end_date',v.end_date,'note',v.note,'review_status',v.detail_review_status) into gid,subject from public.game_versions v where v.id=eid;
 end if;
 if subject is null then raise exception 'RESEARCH_ENTITY_NOT_FOUND';end if;
 select jsonb_build_object('key',p.game_key,'code',a.short_code,'full_code',a.code,'title',p.game_name,'tier',p.play_tier,'kind',p.game_kind) into g from public.game_play_policies p join public.games a on a.id=p.game_id where p.game_id=gid and p.play_tier between 1 and 3 and p.game_kind='live_service';
 if g is null then raise exception 'RESEARCH_ENTITY_OUTSIDE_SCOPE';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'title',r.title,'url',gucc_private.nexus_safe_source_url(r.url),'authority',r.source_authority,'relation_type',rr.relation_type,'resource_type',r.resource_type,'source_sheet',rr.source_sheet) order by rr.relation_type,r.title,r.id),'[]'::jsonb) into refs from public.resource_relations rr join public.resources r on r.id=rr.resource_id where rr.entity_type=t and rr.entity_id=eid and gucc_private.nexus_safe_source_url(r.url) is not null;
 return jsonb_build_object('mode','research_context','entity',subject,'game',g,'resources',refs);
end $function$;

CREATE OR REPLACE FUNCTION public.app_nexus_research_reference(p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select gucc_private.nexus_research_reference(p_action,p_payload); $function$;

CREATE OR REPLACE FUNCTION public.app_nexus_source_catalog(p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('mode','live_sources','games',coalesce(jsonb_agg(jsonb_build_object(
 'game_key',p.game_key,'code',g.short_code,'name',p.game_name,'tier',p.play_tier,
 'sources',coalesce((select jsonb_agg(to_jsonb(src) order by src.authority,src.title,src.id) from
 (select distinct r.id,coalesce(nullif(r.title,''),r.url) title,gucc_private.nexus_safe_source_url(r.url) url,r.source_authority authority,rr.relation_type
 from public.resource_relations rr join public.resources r on r.id=rr.resource_id
 where rr.entity_type='game' and rr.entity_id=g.id and rr.relation_type in ('reference','wiki_resource','bilibili_homepage') and (r.source_authority in ('official','official_wiki','official_community','personal','community') or rr.relation_type in ('wiki_resource','bilibili_homepage')) and gucc_private.nexus_safe_source_url(r.url) is not null) src),'[]'::jsonb)
 ) order by p.play_tier,p.sort_order),'[]'::jsonb))
 from public.game_play_policies p join public.games g on g.id=p.game_id where p.play_tier between 1 and 3 and p.game_kind='live_service'
$function$;

CREATE OR REPLACE FUNCTION public.app_normalize_character_name(p_text text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
  select lower(
    regexp_replace(
      translate(trim(coalesce(p_text, '')), '•・‧∙', '····'),
      '\s+', '', 'g'
    )
  )
$function$;

CREATE OR REPLACE FUNCTION public.app_prune_creator_project_files()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_files jsonb := coalesce(new.project_data->'files', '{}'::jsonb);
  v_legacy_keys text[] := array[
    'PROJECT_DATA','PROJECT_MANIFEST','STATUS','RESEARCH','CONTENT_LOCK','VOICE_MASTER','TTS_MANIFEST',
    'LYRICS','SUNO_PROMPT','AUDIO_MASTER','MUSIC_MASTER','INSTRUMENTAL','SUBTITLE_MASTER','TIMELINE_SENTENCE',
    'TRANSCRIPT_ALIGNED','ALIGNMENT_REPORT','PRE_ASSET_GUIDE','ASSET_INDEX','EDIT_BLUEPRINT','VISUAL_STYLE',
    'EXPORT_SPEC','VIDEO_V0_REVIEW','BUILD_REPORT','QC_REPORT','MISSING_ASSET_REPORT','REVIEW_NOTES','VIDEO_V1','RELEASE_PACK'
  ];
begin
  if jsonb_typeof(v_files) <> 'object' then v_files := '{}'::jsonb; end if;
  delete from public.creator_project_files f
  where f.project_id=new.project_id and f.owner_user_id=new.owner_user_id
    and f.artifact_scope_type='project' and f.artifact_scope_id=new.project_id
    and f.file_key=any(v_legacy_keys) and not (v_files ? f.file_key);
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_reset_creator_human_action_after_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  perform set_config('app.creator_human_action', '', true);
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_reset_creator_human_action_after_learning()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  perform set_config('app.creator_human_action', '', true);
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_resolve_character_id(p_game_id uuid, p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare v_id uuid;
begin
  if p_game_id is null or nullif(trim(coalesce(p_name,'')), '') is null then return null; end if;

  select c.id into v_id
  from public.characters c
  where c.game_id = p_game_id and c.name = trim(p_name)
  limit 1;
  if v_id is not null then return v_id; end if;

  select c.id into v_id
  from public.character_names cn
  join public.characters c on c.id = cn.character_id
  where c.game_id = p_game_id and cn.name = trim(p_name)
  order by case when cn.lang='zh' then 0 else 1 end, cn.created_at
  limit 1;
  if v_id is not null then return v_id; end if;

  select c.id into v_id
  from public.characters c
  where c.game_id = p_game_id
    and public.app_normalize_character_name(c.name) = public.app_normalize_character_name(p_name)
  order by c.created_at
  limit 1;
  if v_id is not null then return v_id; end if;

  select c.id into v_id
  from public.character_names cn
  join public.characters c on c.id = cn.character_id
  where c.game_id = p_game_id
    and public.app_normalize_character_name(cn.name) = public.app_normalize_character_name(p_name)
  order by case when cn.lang='zh' then 0 else 1 end, cn.created_at
  limit 1;

  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION public.app_save_character(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_id uuid := nullif(p_payload->>'id', '')::uuid;
  v_game_id uuid := public.app_game_id(p_payload->>'game_code');
  v_name text := nullif(trim(coalesce(p_payload->>'name', p_payload->>'character_name')), '');
  v_full_name text;
  v_character_id uuid;
  v_existing_id uuid;
  rec record;
  v_resource_id uuid;
begin
  if v_game_id is null then raise exception 'Game not found: %', p_payload->>'game_code'; end if;
  if v_name is null then raise exception 'Character name is required'; end if;
  v_full_name := coalesce(nullif(trim(p_payload->>'full_name'), ''), v_name);

  if v_id is null then
    select c.id into v_existing_id
    from public.characters c
    where c.game_id = v_game_id and c.name = v_name
    limit 1;
    if v_existing_id is not null then
      raise exception 'Character already exists: %. Edit the existing record instead of creating a duplicate.', v_name;
    end if;

    insert into public.characters(
      id, game_id, name, full_name, release_date,
      element, profession, sex, rarity, note
    )
    values (
      gen_random_uuid(),
      v_game_id,
      v_name,
      v_full_name,
      nullif(p_payload->>'release_date','')::date,
      nullif(p_payload->>'element',''),
      nullif(p_payload->>'profession',''),
      nullif(p_payload->>'sex',''),
      nullif(p_payload->>'rarity',''),
      nullif(p_payload->>'note','')
    )
    returning id into v_character_id;
  else
    if exists (
      select 1 from public.characters c
      where c.game_id=v_game_id and c.name=v_name and c.id<>v_id
    ) then
      raise exception 'Another character already uses this name in the same game: %', v_name;
    end if;

    update public.characters set
      game_id = v_game_id,
      name = v_name,
      full_name = v_full_name,
      release_date = case
        when p_payload ? 'release_date' then nullif(p_payload->>'release_date','')::date
        else release_date
      end,
      element = nullif(p_payload->>'element',''),
      profession = nullif(p_payload->>'profession',''),
      sex = nullif(p_payload->>'sex',''),
      rarity = nullif(p_payload->>'rarity',''),
      note = nullif(p_payload->>'note',''),
      updated_at = now()
    where id = v_id
    returning id into v_character_id;
  end if;

  if v_character_id is null then raise exception 'Character not found: %', v_id; end if;

  insert into public.character_progress(character_id, research_status, build_status, progress_note)
  values (
    v_character_id,
    public.app_strip_sort_prefix(p_payload->>'research_status'),
    public.app_strip_sort_prefix(p_payload->>'build_status'),
    nullif(coalesce(p_payload->>'research_note', p_payload->>'progress_note'),'')
  )
  on conflict (character_id) do update set
    research_status=excluded.research_status,
    build_status=excluded.build_status,
    progress_note=excluded.progress_note,
    updated_at=now();

  insert into public.character_evaluations(
    id, character_id, context, role_type, power_rank, like_level, note
  )
  values (
    gen_random_uuid(),
    v_character_id,
    'current',
    nullif(p_payload->>'role_type',''),
    nullif(p_payload->>'power_rank',''),
    public.app_strip_sort_prefix(p_payload->>'like_level'),
    nullif(p_payload->>'evaluation_note','')
  )
  on conflict (character_id, context) do update set
    role_type=excluded.role_type,
    power_rank=excluded.power_rank,
    like_level=excluded.like_level,
    note=excluded.note;

  insert into public.character_names(id, character_id, lang, name)
  values (gen_random_uuid(), v_character_id, 'zh', v_name)
  on conflict (character_id, lang) do update set name=excluded.name;

  if p_payload ? 'names' then
    delete from public.character_names
    where character_id=v_character_id and lang<>'zh';
  end if;

  for rec in
    select * from jsonb_each_text(coalesce(p_payload->'names','{}'::jsonb))
  loop
    if nullif(trim(rec.value),'') is not null then
      insert into public.character_names(id, character_id, lang, name)
      values (gen_random_uuid(), v_character_id, lower(trim(rec.key)), trim(rec.value))
      on conflict (character_id, lang) do update set name=excluded.name;
    end if;
  end loop;

  if p_payload ? 'links' then
    delete from public.resource_relations rr
    using public.resources r
    where rr.resource_id=r.id
      and rr.entity_type='character'
      and rr.entity_id=v_character_id
      and rr.source_sheet is null
      and rr.source_field is null
      and not exists (
        select 1
        from jsonb_to_recordset(coalesce(p_payload->'links','[]'::jsonb))
          as x(title text, url text, relation_type text, source text, note text)
        where nullif(trim(coalesce(x.url,'')),'') is not null
          and trim(x.url)=r.url
          and coalesce(nullif(x.relation_type,''),'research')=rr.relation_type
      );
  end if;

  for rec in
    select * from jsonb_to_recordset(coalesce(p_payload->'links','[]'::jsonb))
      as x(title text, url text, relation_type text, source text, note text)
  loop
    if nullif(trim(coalesce(rec.url,'')),'') is not null then
      insert into public.resources(id, resource_type, title, url, source, note)
      values (
        gen_random_uuid(),
        'link',
        nullif(rec.title,''),
        trim(rec.url),
        coalesce(nullif(rec.source,''),'frontend'),
        nullif(rec.note,'')
      )
      on conflict (url) where url is not null do update set
        title=coalesce(excluded.title, public.resources.title),
        source=coalesce(public.resources.source, excluded.source),
        note=coalesce(excluded.note, public.resources.note)
      returning id into v_resource_id;

      insert into public.resource_relations(
        id, resource_id, entity_type, entity_id, relation_type
      )
      values (
        gen_random_uuid(),
        v_resource_id,
        'character',
        v_character_id,
        coalesce(nullif(rec.relation_type,''),'research')
      )
      on conflict do nothing;
    end if;
  end loop;

  return jsonb_build_object('id',v_character_id,'saved',true);
end $function$;

CREATE OR REPLACE FUNCTION public.app_save_mechanism(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_id uuid := nullif(p_payload->>'id', '')::uuid;
  v_mechanism public.mechanisms%rowtype;
  v_game_id uuid;
  v_title text;
  v_mechanism_type text;
  v_description text;
  v_note text;
  v_research_status text;
  v_verified_at date;
  v_saved_id uuid;
  v_resource_id uuid;
  rec record;
begin
  if v_id is not null then
    select * into v_mechanism
    from public.mechanisms
    where id = v_id
    for update;
    if not found then
      raise exception 'Mechanism not found: %', v_id;
    end if;
  end if;

  if p_payload ? 'game_code' then
    v_game_id := public.app_game_id(p_payload->>'game_code');
  else
    v_game_id := v_mechanism.game_id;
  end if;
  if v_game_id is null then
    raise exception 'Game not found: %', p_payload->>'game_code';
  end if;

  if p_payload ? 'title' then
    v_title := nullif(btrim(p_payload->>'title'), '');
  else
    v_title := v_mechanism.title;
  end if;
  if v_title is null then
    raise exception 'Mechanism title is required';
  end if;

  v_mechanism_type := case when p_payload ? 'mechanism_type' then nullif(btrim(p_payload->>'mechanism_type'), '') else v_mechanism.mechanism_type end;
  v_description := case when p_payload ? 'description' then nullif(p_payload->>'description', '') else v_mechanism.description end;
  v_note := case when p_payload ? 'note' then nullif(p_payload->>'note', '') else v_mechanism.note end;
  v_research_status := case
    when p_payload ? 'research_status' then nullif(btrim(p_payload->>'research_status'), '')
    when v_id is null then '✕'
    else v_mechanism.research_status
  end;
  if v_research_status is null or v_research_status not in ('◯', '△', '✕') then
    raise exception 'research_status must be one of ◯ / △ / ✕';
  end if;
  v_verified_at := case
    when p_payload ? 'verified_at' then nullif(btrim(p_payload->>'verified_at'), '')::date
    else v_mechanism.verified_at
  end;

  if exists (
    select 1
    from public.mechanisms m
    where m.game_id = v_game_id
      and m.title = v_title
      and (v_id is null or m.id <> v_id)
  ) then
    raise exception 'Mechanism already exists in this game: %. Edit the existing record instead of creating a duplicate.', v_title;
  end if;

  if v_id is null then
    insert into public.mechanisms (
      id, game_id, title, mechanism_type, description, note, research_status, verified_at
    ) values (
      gen_random_uuid(), v_game_id, v_title, v_mechanism_type, v_description, v_note, v_research_status, v_verified_at
    ) returning id into v_saved_id;
  else
    update public.mechanisms
    set game_id = v_game_id,
        title = v_title,
        mechanism_type = v_mechanism_type,
        description = v_description,
        note = v_note,
        research_status = v_research_status,
        verified_at = v_verified_at,
        updated_at = now()
    where id = v_id
    returning id into v_saved_id;
  end if;

  if p_payload ? 'links' then
    delete from public.resource_relations rr
    using public.resources r
    where rr.resource_id = r.id
      and rr.entity_type = 'mechanism'
      and rr.entity_id = v_saved_id
      and rr.source_sheet is null
      and rr.source_field is null
      and not exists (
        select 1
        from jsonb_to_recordset(coalesce(p_payload->'links', '[]'::jsonb))
          as x(title text, url text, relation_type text, source text, note text)
        where nullif(btrim(coalesce(x.url, '')), '') is not null
          and btrim(x.url) = r.url
          and coalesce(nullif(btrim(x.relation_type), ''), 'reference') = rr.relation_type
      );

    for rec in
      select *
      from jsonb_to_recordset(coalesce(p_payload->'links', '[]'::jsonb))
        as x(title text, url text, relation_type text, source text, note text)
    loop
      if nullif(btrim(coalesce(rec.url, '')), '') is null then
        if nullif(btrim(coalesce(rec.title, '')), '') is not null
           or nullif(btrim(coalesce(rec.relation_type, '')), '') is not null
           or nullif(btrim(coalesce(rec.source, '')), '') is not null
           or nullif(btrim(coalesce(rec.note, '')), '') is not null then
          raise exception 'Every mechanism resource needs a URL';
        end if;
        continue;
      end if;

      insert into public.resources (id, resource_type, title, url, source, note)
      values (
        gen_random_uuid(),
        'link',
        coalesce(nullif(btrim(rec.title), ''), btrim(rec.url)),
        btrim(rec.url),
        nullif(btrim(rec.source), ''),
        nullif(rec.note, '')
      )
      on conflict (url) where url is not null do update set
        title = coalesce(nullif(excluded.title, ''), public.resources.title),
        source = coalesce(excluded.source, public.resources.source),
        note = excluded.note
      returning id into v_resource_id;

      insert into public.resource_relations (id, resource_id, entity_type, entity_id, relation_type)
      values (
        gen_random_uuid(),
        v_resource_id,
        'mechanism',
        v_saved_id,
        coalesce(nullif(btrim(rec.relation_type), ''), 'reference')
      )
      on conflict do nothing;
    end loop;
  end if;

  return jsonb_build_object('id', v_saved_id, 'saved', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_save_party(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_id uuid := nullif(p_payload->>'id','')::uuid;
  v_game_id uuid := public.app_game_id(p_payload->>'game_code');
  v_party_id uuid;
  rec record;
  v_char_id uuid;
  v_resource_id uuid;
  v_slots int[] := '{}'::int[];
begin
  if v_game_id is null then raise exception 'Game not found: %', p_payload->>'game_code'; end if;

  if v_id is null then
    insert into public.parties(id, game_id, summary, party_type, status, description)
    values (gen_random_uuid(), v_game_id, nullif(p_payload->>'summary',''), nullif(p_payload->>'party_type',''), coalesce(nullif(p_payload->>'status',''),'✕'), nullif(p_payload->>'description',''))
    returning id into v_party_id;
  else
    update public.parties set game_id=v_game_id, summary=nullif(p_payload->>'summary',''), party_type=nullif(p_payload->>'party_type',''), status=coalesce(nullif(p_payload->>'status',''),status), description=nullif(p_payload->>'description',''), updated_at=now()
    where id=v_id returning id into v_party_id;
  end if;

  if v_party_id is null then raise exception 'Party not found: %', v_id; end if;

  if p_payload ? 'members' then
    for rec in select * from jsonb_to_recordset(coalesce(p_payload->'members','[]'::jsonb)) as x(slot_no int, name text, member_role text) loop
      if nullif(trim(coalesce(rec.name,'')),'') is not null then
        rec.slot_no := coalesce(rec.slot_no,1);
        v_slots := array_append(v_slots,rec.slot_no);
        v_char_id := public.app_resolve_character_id(v_game_id,rec.name);
        insert into public.party_members(id, party_id, slot_no, character_id, member_name_raw, member_role)
        values (gen_random_uuid(), v_party_id, rec.slot_no, v_char_id, trim(rec.name), rec.member_role)
        on conflict (party_id,slot_no) do update set character_id=excluded.character_id, member_name_raw=excluded.member_name_raw, member_role=excluded.member_role;
      end if;
    end loop;

    if cardinality(v_slots)=0 then
      delete from public.party_members where party_id=v_party_id;
    else
      delete from public.party_members where party_id=v_party_id and not (slot_no=any(v_slots));
    end if;
  end if;


  if p_payload ? 'links' then
    delete from public.resource_relations rr using public.resources r
    where rr.resource_id=r.id and rr.entity_type='party' and rr.entity_id=v_party_id
      and rr.source_sheet='party_editor' and rr.source_field='links'
      and not exists(select 1 from jsonb_to_recordset(coalesce(p_payload->'links','[]'::jsonb)) as x(title text,url text) where trim(x.url)=r.url);
    for rec in select * from jsonb_to_recordset(coalesce(p_payload->'links','[]'::jsonb)) as x(title text,url text) loop
      if nullif(trim(rec.url),'') is null then continue; end if;
      if trim(rec.url) !~* '^https?://' then raise exception 'Invalid resource URL'; end if;
      insert into public.resources(resource_type,title,url,source,ingested_via)
      values('party_reference',coalesce(nullif(trim(rec.title),''),'阵容攻略'),trim(rec.url),'阵容编辑器','frontend')
      on conflict(url) where url is not null do update set title=coalesce(public.resources.title,excluded.title)
      returning id into v_resource_id;
      if not exists(select 1 from public.resource_relations where resource_id=v_resource_id and entity_type='party' and entity_id=v_party_id) then
        insert into public.resource_relations(resource_id,entity_type,entity_id,relation_type,source_sheet,source_field)
        values(v_resource_id,'party',v_party_id,'reference','party_editor','links') on conflict do nothing;
      end if;
    end loop;
  end if;
  return jsonb_build_object('id',v_party_id,'saved',true);
end $function$;

CREATE OR REPLACE FUNCTION public.app_save_version(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_id uuid := nullif(p_payload->>'id','')::uuid;
  v_game_id uuid := public.app_game_id(p_payload->>'game_code');
  v_version_no text := nullif(trim(p_payload->>'version_no'),'');
  v_version_id uuid;
  v_existing_id uuid;
  rec record;
  b_old public.version_banners%rowtype;
  b_id uuid;
  b_seen uuid[] := ARRAY[]::uuid[];
  b_start timestamptz;
  b_end timestamptz;
  b_start_date date;
  b_end_date date;
  b_count int;
  b_item jsonb;
  v_char_id uuid;
begin
  if v_game_id is null then raise exception 'Game not found: %', p_payload->>'game_code'; end if;
  if v_version_no is null then raise exception 'Version number is required'; end if;

  if v_id is null then
    select id into v_existing_id from public.game_versions where game_id=v_game_id and version_no=v_version_no limit 1;
    if v_existing_id is not null then raise exception 'Version already exists: %. Edit the existing record instead.', v_version_no; end if;
    insert into public.game_versions(id, game_id, version_no, version_name, start_date, end_date, note)
    values (
      gen_random_uuid(), v_game_id, v_version_no,
      nullif(p_payload->>'version_name',''),
      nullif(p_payload->>'start_date','')::date,
      nullif(p_payload->>'end_date','')::date,
      nullif(p_payload->>'note','')
    ) returning id into v_version_id;
  else
    if exists (select 1 from public.game_versions where game_id=v_game_id and version_no=v_version_no and id<>v_id) then
      raise exception 'Another record already uses this version number in the same game: %', v_version_no;
    end if;
    update public.game_versions set
      game_id=v_game_id,
      version_no=v_version_no,
      version_name=nullif(p_payload->>'version_name',''),
      start_date=nullif(p_payload->>'start_date','')::date,
      end_date=nullif(p_payload->>'end_date','')::date,
      note=nullif(p_payload->>'note',''),
      updated_at=now()
    where id=v_id returning id into v_version_id;
  end if;

  if v_version_id is null then raise exception 'Version not found: %', v_id; end if;

  if p_payload ? 'detail_source' then
    update public.game_versions set detail_source=nullif(p_payload->>'detail_source',''),
      detail_review_status=coalesce(nullif(p_payload->>'detail_review_status',''),detail_review_status)
      where id=v_version_id;
  end if;

  if p_payload ? 'banners' then
    for b_item in select value from jsonb_array_elements(coalesce(p_payload->'banners','[]'::jsonb))
    loop
      if nullif(trim(coalesce(b_item->>'character_name','')),'') is null then continue; end if;
      v_char_id := public.app_resolve_character_id(v_game_id,b_item->>'character_name');
      b_id := nullif(b_item->>'id','')::uuid;
      if b_id is not null then
        select * into b_old from public.version_banners where id=b_id and version_id=v_version_id;
        if not found then raise exception 'Invalid banner ID for this version'; end if;
      else
        select count(*) into b_count from public.version_banners b
        where b.version_id=v_version_id and (b.character_id=v_char_id or b.character_name_raw=trim(b_item->>'character_name'))
          and b.phase=coalesce(nullif(b_item->>'phase',''),'unknown')
          and b.pool_type=coalesce(nullif(b_item->>'pool_type',''),'unknown')
          and b.entry_role=coalesce(nullif(b_item->>'entry_role',''),'unknown')
          and b.pool_name is not distinct from nullif(b_item->>'pool_name','')
          and not(b.id=any(b_seen));
        if b_count>1 then raise exception 'Ambiguous banner identity; reload editor'; end if;
        select * into b_old from public.version_banners b
        where b.version_id=v_version_id and (b.character_id=v_char_id or b.character_name_raw=trim(b_item->>'character_name'))
          and b.phase=coalesce(nullif(b_item->>'phase',''),'unknown')
          and b.pool_type=coalesce(nullif(b_item->>'pool_type',''),'unknown')
          and b.entry_role=coalesce(nullif(b_item->>'entry_role',''),'unknown')
          and b.pool_name is not distinct from nullif(b_item->>'pool_name','')
          and not(b.id=any(b_seen));
        b_id := b_old.id;
      end if;
      if b_id=any(b_seen) then raise exception 'Duplicate banner ID'; end if;
      b_start:=nullif(b_item->>'start_at','')::timestamptz;
      b_end:=nullif(b_item->>'end_at','')::timestamptz;
      b_start_date:=coalesce((b_start at time zone 'Asia/Tokyo')::date,case when b_item ? 'start_date' then nullif(b_item->>'start_date','')::date else b_old.start_date end);
      b_end_date:=coalesce((b_end at time zone 'Asia/Tokyo')::date,case when b_item ? 'end_date' then nullif(b_item->>'end_date','')::date else b_old.end_date end);
      if b_id is null then
        insert into public.version_banners(version_id,phase,banner_type,pool_type,entry_role,pool_name,is_featured,character_id,character_name_raw,start_at,end_at,start_date,end_date,note,source_note)
        values(v_version_id,coalesce(nullif(b_item->>'phase',''),'unknown'),coalesce(nullif(b_item->>'banner_type',''),'unknown'),coalesce(nullif(b_item->>'pool_type',''),'unknown'),coalesce(nullif(b_item->>'entry_role',''),'unknown'),nullif(b_item->>'pool_name',''),coalesce((b_item->>'is_featured')::boolean,true),v_char_id,trim(b_item->>'character_name'),b_start,b_end,b_start_date,b_end_date,nullif(b_item->>'note',''),nullif(b_item->>'source_note',''))
        returning id into b_id;
      else
        update public.version_banners set phase=coalesce(nullif(b_item->>'phase',''),'unknown'),pool_type=coalesce(nullif(b_item->>'pool_type',''),'unknown'),entry_role=coalesce(nullif(b_item->>'entry_role',''),'unknown'),banner_type=case when b_old.entry_role is distinct from b_item->>'entry_role' or b_old.pool_type is distinct from b_item->>'pool_type' then coalesce(nullif(b_item->>'banner_type',''),'unknown') else b_old.banner_type end,
          pool_name=nullif(b_item->>'pool_name',''),is_featured=coalesce((b_item->>'is_featured')::boolean,true),
          character_id=v_char_id,character_name_raw=case when b_old.character_id=v_char_id then b_old.character_name_raw else trim(b_item->>'character_name') end,
          start_at=b_start,end_at=b_end,start_date=b_start_date,end_date=b_end_date,note=nullif(b_item->>'note',''),
          source_note=case when b_item ? 'source_note' then nullif(b_item->>'source_note','') else b_old.source_note end
          where id=b_id and (b_old.phase,b_old.pool_type,b_old.entry_role,b_old.pool_name,b_old.is_featured,b_old.character_id,b_old.start_at,b_old.end_at,b_old.start_date,b_old.end_date,b_old.note,b_old.source_note) is distinct from
          (coalesce(nullif(b_item->>'phase',''),'unknown'),coalesce(nullif(b_item->>'pool_type',''),'unknown'),coalesce(nullif(b_item->>'entry_role',''),'unknown'),nullif(b_item->>'pool_name',''),coalesce((b_item->>'is_featured')::boolean,true),v_char_id,b_start,b_end,b_start_date,b_end_date,nullif(b_item->>'note',''),case when b_item ? 'source_note' then nullif(b_item->>'source_note','') else b_old.source_note end);
      end if;
      b_seen:=array_append(b_seen,b_id);
    end loop;
    if coalesce((p_payload->>'confirm_banner_removals')::boolean,false) then
      delete from public.version_banners where version_id=v_version_id and not(id=any(b_seen));
    elsif exists(select 1 from public.version_banners where version_id=v_version_id and not(id=any(b_seen))) then
      raise exception 'Reload the version editor before removing or reclassifying existing banners';
    end if;
  end if;

  if p_payload ? 'acquisitions' then
    for rec in
      select * from jsonb_to_recordset(coalesce(p_payload->'acquisitions','[]'::jsonb))
      as x(acquisition_type text, character_name text, start_at text, end_at text, note text)
    loop
      if nullif(trim(coalesce(rec.character_name,'')),'') is not null then
        v_char_id := public.app_resolve_character_id(v_game_id,rec.character_name);
        insert into public.version_acquisitions(version_id, acquisition_type, character_id, character_name_raw, start_at, end_at, note)
        values (v_version_id, coalesce(nullif(rec.acquisition_type,''),'other'), v_char_id, coalesce((select a.character_name_raw from public.version_acquisitions a where a.version_id=v_version_id and a.acquisition_type=coalesce(nullif(rec.acquisition_type,''),'other') and (a.character_name_raw=trim(rec.character_name) or a.character_id=v_char_id) order by (a.character_name_raw=trim(rec.character_name)) desc limit 1),trim(rec.character_name)),
          nullif(rec.start_at,'')::timestamptz, nullif(rec.end_at,'')::timestamptz, nullif(rec.note,''))
        on conflict (version_id,acquisition_type,character_name_raw) do update set
          character_id=excluded.character_id,start_at=excluded.start_at,end_at=excluded.end_at,note=excluded.note;
      end if;
    end loop;
    -- Preserve evidence and identity on normal saves. Explicit removal still follows the submitted list.
    delete from public.version_acquisitions a where a.version_id=v_version_id and not exists (
      select 1 from jsonb_to_recordset(coalesce(p_payload->'acquisitions','[]'::jsonb)) as x(acquisition_type text,character_name text)
      where coalesce(nullif(x.acquisition_type,''),'other')=a.acquisition_type
      and (trim(x.character_name)=a.character_name_raw or public.app_resolve_character_id(v_game_id,x.character_name)=a.character_id)
    );
  end if;

  return jsonb_build_object('id',v_version_id,'saved',true);
end $function$;

CREATE OR REPLACE FUNCTION public.app_search_characters(p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_keyword text := nullif(trim(p_payload->>'keyword'), '');
  v_game_code text := nullif(trim(p_payload->>'game_code'), '');
  v_limit int := least(greatest(coalesce((p_payload->>'limit')::int, 120), 1), 1000);
  v_result jsonb;
  v_paged boolean := coalesce(p_payload->>'page_mode','') = 'true';
  v_offset integer := case when v_paged then greatest(coalesce((p_payload->>'offset')::int,0),0) else 0 end;
  v_total bigint;
  v_research text := nullif(upper(regexp_replace(trim(coalesce(p_payload->>'research_status','')), '^\d+\s*[-_.：:]\s*', '')), '');
  v_build text := nullif(upper(regexp_replace(trim(coalesce(p_payload->>'build_status','')), '^\d+\s*[-_.：:]\s*', '')), '');
begin
  select coalesce(jsonb_agg(to_jsonb(x) - 'page_total' order by x.release_date desc nulls last, x.character_name, x.id), '[]'::jsonb), coalesce(max(x.page_total),0) into v_result, v_total
  from (
    select
      c.id,
      case when v_paged then count(*) over () else null end as page_total,
      c.name as character_name,
      c.full_name,
      c.release_date,
      g.short_code as game_code,
      coalesce(g.title, g.code, g.short_code) as game_title,
      c.element, c.profession, c.sex, c.rarity, c.note,
      cp.research_status, cp.build_status, cp.progress_note as research_note,
      ce.like_level, ce.role_type, ce.power_rank, ce.note as evaluation_note,
      coalesce((
        select jsonb_object_agg(cn.lang, cn.name order by cn.lang)
        from public.character_names cn
        where cn.character_id = c.id
          and cn.lang in ('en', 'jp', 'kr')
      ), '{}'::jsonb) as names,
      coalesce((
        select jsonb_agg(jsonb_build_object('title', r.title, 'url', r.url, 'relation_type', rr.relation_type))
        from public.resource_relations rr
        join public.resources r on r.id = rr.resource_id
        where rr.entity_type = 'character' and rr.entity_id = c.id
      ), '[]'::jsonb) as links,
      coalesce((
        select jsonb_agg(to_jsonb(bg) - 'source_note' - 'character_id' - 'created_at' - 'updated_at' order by bg.sort_order,bg.guide_key)
        from public.character_build_guides bg
        where bg.character_id=c.id
      ), '[]'::jsonb) as build_guides
    from public.characters c
    left join public.games g on g.id = c.game_id
    left join public.character_progress cp on cp.character_id = c.id
    left join lateral (
      select * from public.character_evaluations ce0
      where ce0.character_id = c.id
      order by case when ce0.context = 'current' then 0 else 1 end,
               ce0.created_at desc nulls last
      limit 1
    ) ce on true
    where (coalesce(p_payload->>'db_scope','') not in ('SA','SAG') OR exists (select 1 from public.game_play_policies gp where gp.game_id=g.id and (gp.play_tier in (1,2) or (p_payload->>'db_scope' = 'SAG' and gp.play_tier=3)) and (p_payload->>'db_scope' <> 'SAG' or gp.game_kind='live_service'))) and (v_game_code is null or g.short_code = v_game_code or g.code = v_game_code or g.title = v_game_code)
      and (
        v_keyword is null
        or c.name ilike '%' || v_keyword || '%'
        or coalesce(c.full_name, '') ilike '%' || v_keyword || '%'
        or coalesce(g.title, '') ilike '%' || v_keyword || '%'
        or coalesce(c.rarity, '') ilike '%' || v_keyword || '%'
        or coalesce(cp.research_status, '') ilike '%' || v_keyword || '%'
        or coalesce(cp.build_status, '') ilike '%' || v_keyword || '%'
        or exists (
          select 1 from public.character_names cn_search
          where cn_search.character_id = c.id
            and cn_search.name ilike '%' || v_keyword || '%'
        )
      )
      and (not v_paged or v_research is null or upper(regexp_replace(trim(coalesce(cp.research_status,'')), '^\d+\s*[-_.：:]\s*', '')) = v_research)
      and (not v_paged or v_build is null or upper(regexp_replace(trim(coalesce(cp.build_status,'')), '^\d+\s*[-_.：:]\s*', '')) = v_build)
    order by c.release_date desc nulls last, c.name, c.id
    limit v_limit offset v_offset
  ) x;
  if v_paged then
    return jsonb_build_object('rows',v_result,'total',v_total,'offset',v_offset);
  end if;
  return v_result;
end $function$;

CREATE OR REPLACE FUNCTION public.app_search_mechanisms(p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
  with params as (
    select
      btrim(coalesce(p_payload->>'keyword', '')) as keyword,
      btrim(coalesce(p_payload->>'game_code', '')) as game_code,
      btrim(coalesce(p_payload->>'mechanism_type', '')) as mechanism_type,
      least(greatest(coalesce(nullif(p_payload->>'limit', '')::int, 200), 1), 1000) as row_limit
  ), rows as (
    select
      m.id,
      g.short_code as game_code,
      g.code as game_key,
      g.title as game_title,
      m.title,
      m.mechanism_type,
      m.description,
      m.note,
      m.research_status,
      m.source_url,
      m.verified_at,
      m.created_at,
      m.updated_at,
      coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'resource_id', r.id,
            'title', r.title,
            'url', r.url,
            'relation_type', rr.relation_type,
            'source', r.source,
            'note', r.note,
            'resource_type', r.resource_type
          )
          order by
            case rr.relation_type
              when 'official_reference' then 1
              when 'guide' then 2
              when 'research' then 3
              when 'demo' then 4
              when 'reference' then 5
              else 6
            end,
            coalesce(r.title, r.url),
            rr.id
        )
        from public.resource_relations rr
        join public.resources r on r.id = rr.resource_id
        where rr.entity_type = 'mechanism'
          and rr.entity_id = m.id
      ), '[]'::jsonb) as links
    from public.mechanisms m
    join public.games g on g.id = m.game_id
    cross join params p
    where (coalesce(p_payload->>'db_scope','') not in ('SA','SAG') OR exists (select 1 from public.game_play_policies gp where gp.game_id=g.id and (gp.play_tier in (1,2) or (p_payload->>'db_scope' = 'SAG' and gp.play_tier=3)) and (p_payload->>'db_scope' <> 'SAG' or gp.game_kind='live_service'))) and (
        p.game_code = ''
        or lower(coalesce(g.short_code, '')) = lower(p.game_code)
        or lower(coalesce(g.code, '')) = lower(p.game_code)
        or lower(coalesce(g.title, '')) = lower(p.game_code)
      )
      and (p.mechanism_type = '' or lower(coalesce(m.mechanism_type, '')) = lower(p.mechanism_type))
      and (
        p.keyword = ''
        or m.title ilike '%' || p.keyword || '%'
        or coalesce(m.description, '') ilike '%' || p.keyword || '%'
        or coalesce(m.note, '') ilike '%' || p.keyword || '%'
        or coalesce(m.mechanism_type, '') ilike '%' || p.keyword || '%'
        or coalesce(g.short_code, '') ilike '%' || p.keyword || '%'
        or coalesce(g.code, '') ilike '%' || p.keyword || '%'
        or coalesce(g.title, '') ilike '%' || p.keyword || '%'
        or exists (
          select 1
          from public.resource_relations rr2
          join public.resources r2 on r2.id = rr2.resource_id
          where rr2.entity_type = 'mechanism'
            and rr2.entity_id = m.id
            and (
              coalesce(r2.title, '') ilike '%' || p.keyword || '%'
              or coalesce(r2.url, '') ilike '%' || p.keyword || '%'
              or coalesce(r2.source, '') ilike '%' || p.keyword || '%'
              or coalesce(r2.note, '') ilike '%' || p.keyword || '%'
            )
        )
      )
    order by g.title, m.title, m.id
    limit (select row_limit from params)
  )
  select coalesce(jsonb_agg(to_jsonb(rows) order by game_title, title, id), '[]'::jsonb)
  from rows;
$function$;

CREATE OR REPLACE FUNCTION public.app_search_parties(p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_keyword text := nullif(trim(p_payload->>'keyword'), '');
  v_game_code text := nullif(trim(p_payload->>'game_code'), '');
  v_limit int := least(greatest(coalesce((p_payload->>'limit')::int, 80), 1), 200);
  v_result jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v_result
  from (
    select p.id, p.game_id, p.summary, p.party_type, p.status, p.description, p.created_at, p.updated_at, g.short_code as game_code,
      coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'slot_no', pm.slot_no,
            'name', coalesce(c.name, pm.member_name_raw),
            'member_role', pm.member_role
          ) order by pm.slot_no
        )
        from public.party_members pm
        left join public.characters c on c.id = pm.character_id
        where pm.party_id = p.id
      ), '[]'::jsonb) as members,
      coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'title', r.title,
            'url', r.url,
            'relation_type', rr.relation_type,
            'note', r.note,
            'resource_type', r.resource_type,
            'editable', coalesce(rr.source_sheet='party_editor' and rr.source_field='links',false)
          ) order by case when rr.relation_type = 'notion_analysis' then 0 else 1 end, rr.updated_at desc nulls last
        )
        from public.resource_relations rr
        join public.resources r on r.id = rr.resource_id
        where rr.entity_type = 'party' and rr.entity_id = p.id
      ), '[]'::jsonb) as links
    from public.parties p
    left join public.games g on g.id = p.game_id
    where (coalesce(p_payload->>'db_scope','') not in ('SA','SAG') OR exists (select 1 from public.game_play_policies gp where gp.game_id=g.id and (gp.play_tier in (1,2) or (p_payload->>'db_scope' = 'SAG' and gp.play_tier=3)) and (p_payload->>'db_scope' <> 'SAG' or gp.game_kind='live_service'))) and (v_game_code is null or g.short_code = v_game_code or g.code = v_game_code or g.title = v_game_code)
      and (
        v_keyword is null
        or p.summary ilike '%'||v_keyword||'%'
        or p.description ilike '%'||v_keyword||'%'
        or exists (
          select 1
          from public.party_members pm
          left join public.characters c on c.id = pm.character_id
          where pm.party_id = p.id
            and coalesce(c.name, pm.member_name_raw, '') ilike '%'||v_keyword||'%'
        )
      )
    order by p.updated_at desc nulls last, p.created_at desc nulls last
    limit v_limit
  ) x;
  return v_result;
end
$function$;

CREATE OR REPLACE FUNCTION public.app_search_resources(p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_keyword text := nullif(trim(p_payload->>'keyword'), '');
  v_limit int := least(greatest(coalesce((p_payload->>'limit')::int, 100), 1), 300);
  v_result jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v_result
  from (
    select r.*, rr.entity_type, rr.relation_type
    from public.resources r
    left join public.resource_relations rr on rr.resource_id = r.id
    where v_keyword is null or r.title ilike '%'||v_keyword||'%' or r.url ilike '%'||v_keyword||'%' or r.note ilike '%'||v_keyword||'%'
    order by r.created_at desc nulls last
    limit v_limit
  ) x;
  return v_result;
end $function$;

CREATE OR REPLACE FUNCTION public.app_search_versions(p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_keyword text := nullif(trim(p_payload->>'keyword'), '');
  v_game_code text := nullif(trim(p_payload->>'game_code'), '');
  v_limit int := least(greatest(coalesce((p_payload->>'limit')::int, 80), 1), 500);
  v_result jsonb;
begin

  if p_payload->>'db_scope' = 'SAG' and p_payload->>'db_overview' = 'true' then
    return (
      select coalesce(jsonb_agg(jsonb_build_object(
        'game_code',coalesce(g.short_code,g.code),'game_title',g.title,'play_tier',gp.play_tier,
        'characters',(select count(*) from public.characters c where c.game_id=g.id),
        'parties',(select count(*) from public.parties p where p.game_id=g.id),
        'mechanisms',(select count(*) from public.mechanisms m where m.game_id=g.id),
        'versions',(select count(*) from public.game_versions v where v.game_id=g.id),
        'missing_release_date',(select count(*) from public.characters c where c.game_id=g.id and c.release_date is null),
        'missing_mechanism_verification',(select count(*) from public.mechanisms m where m.game_id=g.id and m.verified_at is null),
        'matrix',(select coalesce(jsonb_agg(jsonb_build_object('research',x.research,'build',x.build,'count',x.n)), '[]'::jsonb)
          from (select coalesce(cp.research_status,'待核实') research, coalesce(cp.build_status,'待核实') build,count(*) n
            from public.characters c left join public.character_progress cp on cp.character_id=c.id where c.game_id=g.id group by 1,2) x)
      ) order by gp.play_tier,gp.sort_order,g.title),'[]'::jsonb)
      from public.games g join public.game_play_policies gp on gp.game_id=g.id where gp.play_tier in (1,2,3) and gp.game_kind='live_service'
    );
  end if;
  if p_payload->>'db_scope' in ('SA','SAG') and p_payload->>'db_catalog' = 'true' then
    return (select coalesce(jsonb_agg(jsonb_build_object('game_code',coalesce(g.short_code,g.code),'game_code_full',g.code,'game_title',g.title,'play_tier',gp.play_tier,'game_kind',gp.game_kind) order by gp.play_tier,gp.sort_order,g.title),'[]'::jsonb) from public.games g join public.game_play_policies gp on gp.game_id=g.id where (gp.play_tier in (1,2) or (p_payload->>'db_scope' = 'SAG' and gp.play_tier=3)) and (p_payload->>'db_scope' <> 'SAG' or gp.game_kind='live_service'));
  end if;
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v_result
  from (
    select gv.*, g.short_code as game_code, g.code as game_code_full, g.title as game_title,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', vb.id,
          'start_date', vb.start_date,
          'end_date', vb.end_date,
          'source_note', vb.source_note,
          'phase', vb.phase,
          'banner_type', vb.banner_type,
          'pool_type', vb.pool_type,
          'entry_role', vb.entry_role,
          'is_debut', coalesce((vb.entry_role='featured_new' and vb.pool_type not in ('rerun','selector','custom') and (c.release_date is null or gv.start_date is null or c.release_date>=gv.start_date) and (gv.end_date is null or c.release_date is null or c.release_date<gv.end_date)) or (vb.entry_role='standard_addition' and (c.release_date is not null and gv.start_date is not null and c.release_date >= gv.start_date and (case when gv.end_date is null then c.release_date=gv.start_date else c.release_date<gv.end_date end))),false),
          'pool_name', vb.pool_name,
          'is_featured', vb.is_featured,
          'character_name', coalesce(c.name, vb.character_name_raw),
          'start_at', vb.start_at,
          'end_at', vb.end_at,
          'note', vb.note
        ) order by vb.start_at nulls last, vb.created_at)
        from public.version_banners vb
        left join public.characters c on c.id = vb.character_id
        where vb.version_id = gv.id
      ), '[]'::jsonb) as banners,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', va.id,
          'acquisition_type', va.acquisition_type,
          'is_debut', coalesce((ca.release_date is not null and gv.start_date is not null and ca.release_date >= gv.start_date and (case when gv.end_date is null then ca.release_date=gv.start_date else ca.release_date<gv.end_date end)) and (va.start_at is null or (va.start_at at time zone 'Asia/Tokyo')::date=ca.release_date),false),
          'character_name', coalesce(ca.name, va.character_name_raw),
          'start_at', va.start_at,
          'end_at', va.end_at,
          'note', va.note
        ) order by va.start_at nulls last, va.created_at)
        from public.version_acquisitions va
        left join public.characters ca on ca.id = va.character_id
        where va.version_id = gv.id
      ), '[]'::jsonb) as acquisitions
    from public.game_versions gv
    left join public.games g on g.id = gv.game_id
    where (coalesce(p_payload->>'db_scope','') not in ('SA','SAG') OR exists (select 1 from public.game_play_policies gp where gp.game_id=g.id and (gp.play_tier in (1,2) or (p_payload->>'db_scope' = 'SAG' and gp.play_tier=3)) and (p_payload->>'db_scope' <> 'SAG' or gp.game_kind='live_service'))) and (v_game_code is null or g.short_code = v_game_code or g.code = v_game_code or g.title = v_game_code)
      and (
        v_keyword is null
        or gv.version_no ilike '%'||v_keyword||'%'
        or gv.version_name ilike '%'||v_keyword||'%'
        or gv.note ilike '%'||v_keyword||'%'
        or exists (
          select 1 from public.version_banners vb
          left join public.characters c on c.id = vb.character_id
          where vb.version_id = gv.id
            and (coalesce(c.name, vb.character_name_raw, '') ilike '%'||v_keyword||'%'
              or coalesce(vb.pool_name,'') ilike '%'||v_keyword||'%'
              or coalesce(vb.pool_type,'') ilike '%'||v_keyword||'%'
              or coalesce(vb.entry_role,'') ilike '%'||v_keyword||'%')
        )
        or exists (
          select 1 from public.version_acquisitions va
          left join public.characters ca on ca.id = va.character_id
          where va.version_id = gv.id
            and (coalesce(ca.name, va.character_name_raw, '') ilike '%'||v_keyword||'%'
              or coalesce(va.acquisition_type,'') ilike '%'||v_keyword||'%')
        )
      )
    order by gv.start_date desc nulls last, gv.created_at desc
    limit v_limit
  ) x;
  return v_result;
end $function$;

CREATE OR REPLACE FUNCTION public.app_strip_sort_prefix(p_text text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
  select nullif(trim(regexp_replace(coalesce(p_text, ''), '^\s*\d+\s*[-－—_、.．]\s*', '')), '')
$function$;

CREATE OR REPLACE FUNCTION public.app_sync_creator_project_game()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_catalog'
AS $function$
begin
  if nullif(trim(new.game),'') is null then
    new.game_id := null;
  else
    select g.id into new.game_id
    from public.games g
    where lower(trim(new.game)) = lower(g.title)
       or lower(trim(new.game)) = lower(coalesce(g.code,''))
       or lower(trim(new.game)) = lower(coalesce(g.short_code,''))
    order by case when lower(trim(new.game)) = lower(g.title) then 0 else 1 end
    limit 1;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_sync_creator_release_platform()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_catalog'
AS $function$
begin
  if nullif(trim(new.platform),'') is null then
    new.platform_id := null;
  else
    select p.id into new.platform_id
    from public.platforms p
    where lower(trim(new.platform)) = lower(p.name)
    limit 1;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_sync_resource_metadata()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_host text;
begin
  v_host := case
    when new.url is null then null
    else lower(substring(new.url from '^[A-Za-z][A-Za-z0-9+.-]*://([^/:?#]+)'))
  end;
  new.source_host := v_host;

  if new.ingested_via is null or new.ingested_via = 'unknown' then
    new.ingested_via := case
      when new.source = 'frontend' then 'frontend'
      when new.url is null then 'manual'
      else 'unknown'
    end;
  end if;

  if new.source_authority is null or new.source_authority = 'unknown' then
    new.source_authority := case
      when new.source = 'official' then 'official'
      when v_host in ('baike.mihoyo.com','wiki.kurobbs.com','wiki.skland.com') then 'official_wiki'
      when v_host in ('bbs.mihoyo.com','www.hoyolab.com','www.kurobbs.com') then 'official_community'
      when new.source = '米游社' then 'official_community'
      when new.source = '森空岛' then 'official_wiki'
      else 'unknown'
    end;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_update_character_status(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_id uuid;
  v_research text;
  v_build text;
  v_result jsonb;
begin
  if auth.uid() is null or not exists (
    select 1 from public.app_users
    where user_id = auth.uid() and is_active = true
  ) then
    raise exception 'GUCC authorization required' using errcode = '42501';
  end if;

  v_id := (p_payload->>'id')::uuid;
  v_research := trim(coalesce(p_payload->>'research_status',''));
  v_build := trim(coalesce(p_payload->>'build_status',''));
  if v_id is null or v_research not in ('◯','△','✕','対象外')
      or v_build not in ('◯','△','✕','対象外') then
    raise exception 'Character status requires id and two valid values';
  end if;
  if not exists (select 1 from public.characters where id = v_id) then
    raise exception 'Character not found';
  end if;
  perform 1 from public.characters where id=v_id for update;
  if p_payload ? 'expected_updated_at' and (select updated_at from public.character_progress where character_id=v_id) is distinct from (p_payload->>'expected_updated_at')::timestamptz then
    raise exception 'CHARACTER_STATUS_REVISION_CONFLICT' using errcode='40001';
  end if;
  insert into public.character_progress (character_id,research_status,build_status)
  values(v_id,v_research,v_build)
  on conflict(character_id) do update
  set research_status = excluded.research_status,
      build_status = excluded.build_status,
      updated_at = now();
  if p_payload->>'verification_source'='human_ui' then
    insert into gucc_private.character_status_verifications(character_id,verified_by,verified_at,progress_updated_at,source,research_status,build_status)
    values(v_id,auth.uid(),now(),(select updated_at from public.character_progress where character_id=v_id),'human_ui',v_research,v_build)
    on conflict(character_id) do update set verified_by=excluded.verified_by,verified_at=excluded.verified_at,progress_updated_at=excluded.progress_updated_at,
      source=excluded.source,research_status=excluded.research_status,build_status=excluded.build_status;
  end if;
  select jsonb_build_object(
    'id', c.id, 'research_status', cp.research_status,
    'build_status', cp.build_status, 'updated_at', cp.updated_at,
    'verification',(select to_jsonb(v)-'verified_by' from gucc_private.character_status_verifications v where v.character_id=c.id)
  ) into v_result
  from public.characters c
  join public.character_progress cp on cp.character_id=c.id
  where c.id = v_id;
  return v_result;
end $function$;

CREATE OR REPLACE FUNCTION public.aura_discovery_action(p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select gucc_private.aura_discovery_action(p_action,p_payload); $function$;

CREATE OR REPLACE FUNCTION public.character_status_verifications()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select gucc_private.character_verifications();
$function$;

CREATE OR REPLACE FUNCTION public.creator_archive_has_retained_drive_proof(p_archive jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce(p_archive ->> 'provider', '') = 'google_drive'
     and nullif(btrim(coalesce(p_archive ->> 'folderId', '')), '') is not null
     and nullif(btrim(coalesce(p_archive ->> 'mainFileId', '')), '') is not null
     and coalesce(p_archive ->> 'folderUrl', '') like 'https://drive.google.com/%'
     and coalesce(p_archive ->> 'mainFileUrl', '') like 'https://drive.google.com/%'
     and nullif(btrim(coalesce(p_archive ->> 'verifiedAt', '')), '') is not null
     and nullif(btrim(coalesce(p_archive ->> 'checksum', '')), '') is not null;
$function$;

CREATE OR REPLACE FUNCTION public.creator_archive_preserves_prior_proof(p_old_archive jsonb, p_new_archive jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case
    when public.creator_archive_has_retained_drive_proof(p_old_archive)
      then public.creator_archive_has_retained_drive_proof(p_new_archive)
       and coalesce(p_new_archive ->> 'folderId', '') = coalesce(p_old_archive ->> 'folderId', '')
       and coalesce(p_new_archive ->> 'mainFileId', '') = coalesce(p_old_archive ->> 'mainFileId', '')
       and coalesce(p_new_archive ->> 'folderUrl', '') = coalesce(p_old_archive ->> 'folderUrl', '')
       and coalesce(p_new_archive ->> 'mainFileUrl', '') = coalesce(p_old_archive ->> 'mainFileUrl', '')
       and coalesce(p_new_archive ->> 'verifiedAt', '') = coalesce(p_old_archive ->> 'verifiedAt', '')
       and coalesce(p_new_archive ->> 'checksum', '') = coalesce(p_old_archive ->> 'checksum', '')
    when nullif(btrim(coalesce(p_old_archive ->> 'overrideReason', '')), '') is not null
      then coalesce(p_new_archive ->> 'overrideReason', '') = coalesce(p_old_archive ->> 'overrideReason', '')
    else false
  end;
$function$;

CREATE OR REPLACE FUNCTION public.creator_archive_transition_is_verified(p_archive jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case
    when coalesce(p_archive ->> 'status', '') = 'published'
      then coalesce(p_archive ->> 'provider', '') = 'google_drive'
       and nullif(btrim(coalesce(p_archive ->> 'folderId', '')), '') is not null
       and nullif(btrim(coalesce(p_archive ->> 'mainFileId', '')), '') is not null
       and coalesce(p_archive ->> 'folderUrl', '') like 'https://drive.google.com/%'
       and coalesce(p_archive ->> 'mainFileUrl', '') like 'https://drive.google.com/%'
       and nullif(btrim(coalesce(p_archive ->> 'verifiedAt', '')), '') is not null
       and nullif(btrim(coalesce(p_archive ->> 'checksum', '')), '') is not null
    when coalesce(p_archive ->> 'status', '') = 'manual_override'
      then nullif(btrim(coalesce(p_archive ->> 'overrideReason', '')), '') is not null
    else false
  end;
$function$;

CREATE OR REPLACE FUNCTION public.creator_os_lifecycle(d jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select case when nullif(d->>'deletedAt','') is not null then 'trash'
 when nullif(d->>'archivedAt','') is not null then 'archived'
 when nullif(d->>'completedAt','') is not null then 'completed' else 'active' end;
$function$;

CREATE OR REPLACE FUNCTION public.creator_os_portal_dashboard()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with allowed as (
    select auth.uid() as uid
    where auth.uid() is not null
      and exists (
        select 1 from public.app_users u
        where u.user_id=auth.uid() and u.is_active
      )
  ),
  joined as (
    select p.project_id,p.name as root_name,p.game as root_game,p.current_state as root_state,
      p.source_workspace_version,
      s.project_data as d,s.revision,s.updated_at as snapshot_updated,p.updated_at as root_updated
    from public.creator_projects p
    join allowed a on p.owner_user_id=a.uid
    left join public.creator_os_workspace_snapshots s
      on s.project_id=p.project_id and s.owner_user_id=p.owner_user_id
    order by greatest(p.updated_at,coalesce(s.updated_at,p.updated_at)) desc
    limit 500
  ),
  outlined as (
    select j.*,
      case
        when j.d is null then 'legacy'
        else public.creator_os_lifecycle(j.d)
      end as life,
      case when jsonb_typeof(j.d->'promptFlow')='array'
        then j.d->'promptFlow' else '[]'::jsonb end as nodes
    from joined j
  ),
  summary as (
    select x.*,
       jsonb_array_length(x.nodes) as total_nodes,
       (select count(*) from jsonb_array_elements(x.nodes) n
        where n->>'status' in ('DONE','SKIPPED')) as done_nodes,
       (select jsonb_build_object('name',n->>'name','id',n->>'promptId','status',n->>'status','executor',n->>'executor')
        from jsonb_array_elements(x.nodes) with ordinality a(n,pos)
        where coalesce(n->>'status','PENDING') not in ('DONE','SKIPPED','CANCELLED')
        order by pos limit 1) as next_node
    from outlined x
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'projectId',project_id,
    'name',coalesce(nullif(d->>'name',''),root_name),
    'game',coalesce(nullif(d->>'game',''),root_game),
    'version',coalesce(d->>'version',''),
    'topic',coalesce(d->>'idea',''),
    'status',coalesce(d->>'status','LEGACY'),
    'lifecycle',life,
    'currentState',root_state,
    'sourceVersion',source_workspace_version,
    'revision',coalesce(revision,0),
    'updatedAt',greatest(root_updated,coalesce(snapshot_updated,root_updated)),
    'completedAt',d->>'completedAt',
    'archivedAt',d->>'archivedAt',
    'deletedAt',d->>'deletedAt',
    'projectCode',d->>'projectCode',
    'videoCount',(select count(*) from public.creator_video_workspaces v where v.project_id=summary.project_id and v.owner_user_id=auth.uid()),
    'totalDeliverables',6*(select count(*) from public.creator_video_workspaces v where v.project_id=summary.project_id and v.owner_user_id=auth.uid()),
    'confirmedDeliverables',(select count(*) from public.creator_deliverable_records r where r.project_id=summary.project_id and r.owner_user_id=auth.uid() and r.status='confirmed'),
    
    'nextDeliverable',(
      select jsonb_build_object('videoId',v.video_id,'videoTitle',v.title,'key',k.key,
        'status',coalesce(r.status,'not_started'))
      from public.creator_video_workspaces v
      cross join (values ('script',1),('subtitle',2),('visual',3),('sound',4),('cover',5),('publish',6)) k(key,pos)
      left join public.creator_deliverable_records r on r.project_id=v.project_id and r.video_id=v.video_id
        and r.deliverable_key=k.key and r.owner_user_id=v.owner_user_id
      where v.project_id=summary.project_id and v.owner_user_id=auth.uid() and coalesce(r.status,'not_started')<>'confirmed'
      order by case coalesce(r.status,'not_started') when 'review' then 0 when 'blocked' then 1 when 'in_progress' then 2 else 3 end,
        v.created_at,v.video_id,k.pos
      limit 1
    ),
'doneNodes',done_nodes,
    'totalNodes',total_nodes,
    'nextNode',next_node
  ) order by greatest(root_updated,coalesce(snapshot_updated,root_updated)) desc), '[]'::jsonb)
  from summary;
$function$;

CREATE OR REPLACE FUNCTION public.creator_os_save_project(p_project jsonb, p_expected_revision bigint DEFAULT NULL::bigint)
 RETURNS creator_os_workspace_snapshots
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_id text;
  v_root public.creator_projects%rowtype;
  v_result public.creator_os_workspace_snapshots%rowtype;
  v_name text;
  v_game text;
  v_idea text;
begin
  if v_user is null or not exists (
    select 1 from public.app_users a where a.user_id=v_user and a.is_active
  ) then raise exception 'CREATOR_OS_NOT_AUTHORIZED' using errcode='42501'; end if;
  if jsonb_typeof(p_project) <> 'object' then raise exception 'Invalid project object'; end if;
  v_id:=nullif(trim(p_project->>'projectId'),'');
  if v_id is null or char_length(v_id)>200 then raise exception 'Invalid projectId';end if;
  v_name:=left(coalesce(nullif(trim(p_project->>'name'),''),'待命名项目'),160);
  v_game:=left(coalesce(p_project->>'game',''),150);
  v_idea:=left(coalesce(p_project->>'idea',''),2000);
  -- Project ID is immutable. Root rows owned by the old production system must never
  -- have project_data/current_state/locks overwritten by the new workspace.
  insert into public.creator_projects
   (project_id,owner_user_id,name,game,topic,project_type,current_state,source_workspace_version,project_data)
  values (v_id,v_user,v_name,v_game,v_idea,'STANDARD_VIDEO','IDEA','creator-os-v3','{}'::jsonb)
  on conflict (project_id) do nothing;
  select * into v_root from public.creator_projects where project_id=v_id for update;
  if not found or v_root.owner_user_id<>v_user then
    raise exception 'Project identity belongs to another owner' using errcode='42501';
  end if;
  if v_root.source_workspace_version='creator-os-v3' then
    update public.creator_projects set name=v_name, game=v_game,topic=v_idea
     where project_id=v_id and owner_user_id=v_user
      and (name,game,topic) is distinct from (v_name,v_game,v_idea);
  end if;
  if p_expected_revision is null then
    insert into public.creator_os_workspace_snapshots(owner_user_id,project_id,project_data,revision)
    values(v_user,v_id,p_project,1) on conflict do nothing
    returning * into v_result;
    if not found then raise exception 'CREATOR_OS_REVISION_CONFLICT' using errcode='40001';end if;
  else
    update public.creator_os_workspace_snapshots
    set project_data=p_project, revision=revision+1, updated_at=now()
    where owner_user_id=v_user and project_id=v_id and revision=p_expected_revision
    returning * into v_result;
    if not found then raise exception 'CREATOR_OS_REVISION_CONFLICT' using errcode='40001';end if;
  end if;
  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.creator_os_save_publish_draft(p_project_id text, p_video_id text, p_draft jsonb, p_expected_revision bigint)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select gucc_private.creator_os_save_publish_draft(p_project_id,p_video_id,p_draft,p_expected_revision);
$function$;

CREATE OR REPLACE FUNCTION public.creator_publication_history(p_project_id text, p_video_id text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select gucc_private.creator_publication_history(p_project_id,p_video_id); $function$;

CREATE OR REPLACE FUNCTION public.creator_record_performance(p_project_id text, p_video_id text, p_publication_id uuid, p_snapshot jsonb)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select gucc_private.creator_record_performance(p_project_id,p_video_id,p_publication_id,p_snapshot); $function$;

CREATE OR REPLACE FUNCTION public.creator_record_publication(p_project_id text, p_video_id text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select gucc_private.creator_record_publication(p_project_id,p_video_id,p_payload);
$function$;

CREATE OR REPLACE FUNCTION public.creator_workspace_register_video(p_project_id text, p_video_id text, p_title text, p_expected_revision bigint)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$select gucc_private.creator_workspace_register_video(p_project_id,p_video_id,p_title,p_expected_revision);$function$;

CREATE OR REPLACE FUNCTION public.creator_workspace_save_deliverable(p_project_id text, p_video_id text, p_key text, p_status text, p_evidence jsonb, p_note text, p_expected_revision bigint)
 RETURNS creator_deliverable_records
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select gucc_private.creator_workspace_save_deliverable(p_project_id,p_video_id,p_key,p_status,p_evidence,p_note,p_expected_revision);
$function$;

CREATE OR REPLACE FUNCTION public.guard_creator_archive_state_transition()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_new_archive jsonb := coalesce(new.project_data #> '{integration,archive}', '{}'::jsonb);
  v_old_archive jsonb := case
    when tg_op = 'UPDATE' then coalesce(old.project_data #> '{integration,archive}', '{}'::jsonb)
    else '{}'::jsonb
  end;
  v_new_status text := coalesce(v_new_archive ->> 'status', '');
begin
  if tg_op = 'INSERT' then
    if new.current_state = 'ARCHIVED' and not public.creator_archive_transition_is_verified(v_new_archive) then
      raise exception using
        errcode = '23514',
        message = 'ARCHIVE_STATE_GATE: new Creator projects cannot be created as ARCHIVED without verified archive metadata';
    end if;
    return new;
  end if;

  if old.current_state = 'ARCHIVED' and new.current_state <> 'ARCHIVED' then
    raise exception using
      errcode = '23514',
      message = 'ARCHIVE_STATE_GATE: an ARCHIVED Creator project cannot be reopened by a generic project update';
  end if;

  if old.current_state <> 'ARCHIVED' and new.current_state = 'ARCHIVED'
     and not public.creator_archive_transition_is_verified(v_new_archive) then
    raise exception using
      errcode = '23514',
      message = 'ARCHIVE_STATE_GATE: ARCHIVED requires verified Google Drive archive metadata or an explicit manual override reason';
  end if;

  if old.current_state = 'ARCHIVED' and new.current_state = 'ARCHIVED' then
    if public.creator_archive_transition_is_verified(v_new_archive) then
      return new;
    end if;

    if v_new_status in ('pending', 'generating', 'generated', 'failed')
       and public.creator_archive_preserves_prior_proof(v_old_archive, v_new_archive) then
      return new;
    end if;

    raise exception using
      errcode = '23514',
      message = 'ARCHIVE_STATE_GATE: ARCHIVED archive refresh must preserve prior verified archive proof until replacement verification succeeds';
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.normalize_version_banner_classification()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_catalog'
AS $function$
begin
  if new.pool_type is null or new.pool_type = 'unknown' then
    new.pool_type := case new.banner_type
      when 'new_limited' then 'limited'
      when 'pickup' then 'limited'
      when 'rerun' then 'rerun'
      when 'collab' then 'collab'
      when 'standard_addition' then 'standard'
      when 'standard' then 'standard'
      else 'unknown'
    end;
  end if;

  if new.entry_role is null or new.entry_role = 'unknown' then
    new.entry_role := case new.banner_type
      when 'new_limited' then 'featured_new'
      when 'pickup' then 'featured'
      when 'rerun' then 'featured_rerun'
      when 'collab' then 'featured_new'
      when 'standard_addition' then 'standard_addition'
      when 'standard' then 'featured'
      else 'unknown'
    end;
  end if;

  if new.banner_type is null or new.banner_type = 'unknown' then
    new.banner_type := case
      when new.entry_role = 'standard_addition' then 'standard_addition'
      when new.entry_role = 'featured_rerun' then 'rerun'
      when new.pool_type = 'collab' then 'collab'
      when new.entry_role = 'featured_new' then 'new_limited'
      when new.pool_type = 'standard' then 'standard'
      when new.entry_role in ('featured','pool_option') then 'pickup'
      else 'other'
    end;
  end if;

  new.updated_at := now();
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.orbit_four_seat_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.game_key='zzz' and new.play_tier<>1 then
  raise exception 'ORBIT-5: absolute core cannot be demoted' using errcode='23514';
 end if;
 if new.play_tier in (1,2) then
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('orbit-four-seats:gucc',0));
  if (select count(*) from public.game_play_policies p where p.play_tier=new.play_tier and p.game_key<>new.game_key)>=2 then
   raise exception 'ORBIT-5: tier % has two occupied seats; demote an existing game before promotion',new.play_tier using errcode='23514';
  end if;
 end if;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION public.register_app_owner(p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  v_user_id uuid;
begin
  select id into v_user_id
  from auth.users
  where lower(email) = lower(p_email)
  order by created_at desc
  limit 1;

  if v_user_id is null then
    raise exception 'Auth user not found. Create/login this email in Supabase Auth first: %', p_email;
  end if;

  insert into public.app_users(user_id, email, role, is_active)
  values (v_user_id, lower(p_email), 'owner', true)
  on conflict (user_id) do update set
    email = excluded.email,
    role = 'owner',
    is_active = true;

  return jsonb_build_object('ok', true, 'user_id', v_user_id, 'email', lower(p_email));
end $function$;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.save_creator_file_location_observation(p_owner_user_id uuid, p_logical_file_id uuid, p_project_id text, p_device_id text, p_storage_provider text, p_location jsonb, p_event_type text DEFAULT NULL::text, p_state text DEFAULT NULL::text, p_event_detail jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_location public.creator_file_locations%rowtype;
begin
  if not exists (
    select 1 from public.creator_project_files f
    where f.id = p_logical_file_id
      and f.project_id = p_project_id
      and f.owner_user_id = p_owner_user_id
  ) then
    raise exception 'logical artifact ownership mismatch';
  end if;

  if not exists (
    select 1 from public.creator_devices d
    where d.owner_user_id = p_owner_user_id
      and d.device_id = p_device_id
  ) then
    raise exception 'creator device ownership mismatch';
  end if;

  insert into public.creator_file_locations (
    logical_file_id, project_id, owner_user_id, device_id, storage_provider,
    relative_path, availability, provider_file_id, provider_url, filename,
    mime_type, size_bytes, checksum, file_modified_at, observed_at, metadata
  ) values (
    p_logical_file_id, p_project_id, p_owner_user_id, p_device_id, coalesce(nullif(p_storage_provider, ''), 'local'),
    p_location->>'relative_path', coalesce(nullif(p_location->>'availability', ''), 'unknown'),
    nullif(p_location->>'provider_file_id', ''), nullif(p_location->>'provider_url', ''), nullif(p_location->>'filename', ''),
    nullif(p_location->>'mime_type', ''), nullif(p_location->>'size_bytes', '')::bigint, nullif(p_location->>'checksum', ''),
    nullif(p_location->>'file_modified_at', '')::timestamptz,
    coalesce(nullif(p_location->>'observed_at', '')::timestamptz, now()),
    coalesce(p_location->'metadata', '{}'::jsonb)
  )
  on conflict (owner_user_id, logical_file_id, device_id, storage_provider)
  do update set
    project_id = excluded.project_id,
    relative_path = excluded.relative_path,
    availability = excluded.availability,
    provider_file_id = excluded.provider_file_id,
    provider_url = excluded.provider_url,
    filename = excluded.filename,
    mime_type = excluded.mime_type,
    size_bytes = excluded.size_bytes,
    checksum = excluded.checksum,
    file_modified_at = excluded.file_modified_at,
    observed_at = excluded.observed_at,
    metadata = excluded.metadata,
    updated_at = now()
  returning * into v_location;

  if nullif(btrim(p_event_type), '') is not null then
    insert into public.creator_project_events (
      project_id, owner_user_id, event_type, state, detail
    ) values (
      p_project_id, p_owner_user_id, p_event_type, p_state, coalesce(p_event_detail, '{}'::jsonb)
    );
  end if;

  return to_jsonb(v_location);
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_creator_project_revision(p_owner_user_id uuid, p_project_id text, p_base_revision bigint, p_device_id text, p_project_row jsonb, p_files jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_current public.creator_projects%rowtype;
  v_revision bigint;
  v_now timestamptz := now();
begin
  if p_owner_user_id is null or nullif(btrim(p_project_id), '') is null then
    return jsonb_build_object('status', 'invalid', 'message', 'owner and project id are required');
  end if;

  select * into v_current
  from public.creator_projects
  where project_id = p_project_id
  for update;

  if not found then
    if coalesce(p_base_revision, 0) <> 0 then
      return jsonb_build_object('status', 'conflict', 'current_revision', 0, 'project', null);
    end if;

    insert into public.creator_projects (
      project_id, owner_user_id, name, game, topic, project_type, current_state,
      target_publish_date, locks, drive_root_id, drive_root_url, drive_folder_id,
      drive_folder_url, source_workspace_version, project_data, archived_at,
      revision, last_device_id, updated_at
    ) values (
      p_project_id,
      p_owner_user_id,
      coalesce(p_project_row ->> 'name', ''),
      coalesce(p_project_row ->> 'game', ''),
      coalesce(p_project_row ->> 'topic', ''),
      coalesce(nullif(p_project_row ->> 'project_type', ''), 'A_FULL_GUIDE'),
      coalesce(nullif(p_project_row ->> 'current_state', ''), 'IDEA'),
      nullif(p_project_row ->> 'target_publish_date', '')::date,
      coalesce(p_project_row -> 'locks', '{}'::jsonb),
      nullif(p_project_row ->> 'drive_root_id', ''),
      nullif(p_project_row ->> 'drive_root_url', ''),
      nullif(p_project_row ->> 'drive_folder_id', ''),
      nullif(p_project_row ->> 'drive_folder_url', ''),
      nullif(p_project_row ->> 'source_workspace_version', ''),
      coalesce(p_project_row -> 'project_data', '{}'::jsonb),
      case when p_project_row ->> 'current_state' = 'ARCHIVED' then v_now else null end,
      1,
      nullif(btrim(p_device_id), ''),
      v_now
    )
    on conflict (project_id) do nothing
    returning * into v_current;

    if not found then
      select * into v_current from public.creator_projects where project_id = p_project_id;
      if v_current.owner_user_id <> p_owner_user_id then
        return jsonb_build_object('status', 'forbidden');
      end if;
      return jsonb_build_object(
        'status', 'conflict',
        'current_revision', coalesce(v_current.revision, 0),
        'project', case when v_current.project_id is null then null else to_jsonb(v_current) end
      );
    end if;
    v_revision := 1;
  else
    if v_current.owner_user_id <> p_owner_user_id then
      return jsonb_build_object('status', 'forbidden');
    end if;
    if p_base_revision is null or p_base_revision <> v_current.revision then
      return jsonb_build_object(
        'status', 'conflict',
        'current_revision', v_current.revision,
        'project', to_jsonb(v_current)
      );
    end if;

    v_revision := v_current.revision + 1;
    update public.creator_projects
       set name = coalesce(p_project_row ->> 'name', ''),
           game = coalesce(p_project_row ->> 'game', ''),
           topic = coalesce(p_project_row ->> 'topic', ''),
           project_type = coalesce(nullif(p_project_row ->> 'project_type', ''), 'A_FULL_GUIDE'),
           current_state = coalesce(nullif(p_project_row ->> 'current_state', ''), 'IDEA'),
           target_publish_date = nullif(p_project_row ->> 'target_publish_date', '')::date,
           locks = coalesce(p_project_row -> 'locks', '{}'::jsonb),
           drive_root_id = nullif(p_project_row ->> 'drive_root_id', ''),
           drive_root_url = nullif(p_project_row ->> 'drive_root_url', ''),
           drive_folder_id = nullif(p_project_row ->> 'drive_folder_id', ''),
           drive_folder_url = nullif(p_project_row ->> 'drive_folder_url', ''),
           source_workspace_version = nullif(p_project_row ->> 'source_workspace_version', ''),
           project_data = coalesce(p_project_row -> 'project_data', '{}'::jsonb),
           archived_at = case when p_project_row ->> 'current_state' = 'ARCHIVED' then coalesce(archived_at, v_now) else null end,
           revision = v_revision,
           last_device_id = nullif(btrim(p_device_id), ''),
           updated_at = v_now
     where project_id = p_project_id
       and owner_user_id = p_owner_user_id
       and revision = p_base_revision
    returning * into v_current;

    if not found then
      select * into v_current from public.creator_projects where project_id = p_project_id;
      return jsonb_build_object(
        'status', 'conflict',
        'current_revision', coalesce(v_current.revision, 0),
        'project', case when v_current.project_id is null then null else to_jsonb(v_current) end
      );
    end if;
  end if;

  insert into public.creator_project_files (
    project_id, owner_user_id, artifact_scope_type, artifact_scope_id,
    file_key, relative_path, kind, status, storage_provider,
    provider_file_id, provider_url, filename, mime_type, size_bytes, checksum, metadata, updated_at
  )
  select
    p_project_id,
    p_owner_user_id,
    coalesce(nullif(btrim(f.artifact_scope_type), ''), 'project'),
    case
      when coalesce(nullif(btrim(f.artifact_scope_type), ''), 'project') = 'project'
        then coalesce(nullif(btrim(f.artifact_scope_id), ''), p_project_id)
      else nullif(btrim(f.artifact_scope_id), '')
    end,
    f.file_key,
    coalesce(f.relative_path, ''),
    coalesce(f.kind, 'other'),
    coalesce(f.status, 'Missing'),
    coalesce(f.storage_provider, 'local'),
    f.provider_file_id,
    f.provider_url,
    f.filename,
    f.mime_type,
    f.size_bytes,
    f.checksum,
    coalesce(f.metadata, '{}'::jsonb),
    v_now
  from jsonb_to_recordset(
    case when jsonb_typeof(p_files) = 'array' then p_files else '[]'::jsonb end
  ) as f(
    artifact_scope_type text,
    artifact_scope_id text,
    file_key text,
    relative_path text,
    kind text,
    status text,
    storage_provider text,
    provider_file_id text,
    provider_url text,
    filename text,
    mime_type text,
    size_bytes bigint,
    checksum text,
    metadata jsonb
  )
  where nullif(btrim(f.file_key), '') is not null
  on conflict (project_id, artifact_scope_type, artifact_scope_id, file_key) do update
    set owner_user_id = excluded.owner_user_id,
        relative_path = excluded.relative_path,
        kind = excluded.kind,
        status = excluded.status,
        storage_provider = excluded.storage_provider,
        provider_file_id = excluded.provider_file_id,
        provider_url = excluded.provider_url,
        filename = excluded.filename,
        mime_type = excluded.mime_type,
        size_bytes = excluded.size_bytes,
        checksum = excluded.checksum,
        metadata = excluded.metadata,
        updated_at = excluded.updated_at;

  return jsonb_build_object(
    'status', 'saved',
    'revision', v_revision,
    'project', to_jsonb(v_current)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.sync_character_release_date_from_acquisition()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_release_date date;
begin
  if new.character_id is null or new.start_at is null then
    return new;
  end if;

  v_release_date := (new.start_at at time zone 'Asia/Shanghai')::date;

  update public.characters c
  set release_date = case
        when c.release_date is null then v_release_date
        when v_release_date < c.release_date then v_release_date
        else c.release_date
      end,
      updated_at = case
        when c.release_date is null or v_release_date < c.release_date then now()
        else c.updated_at
      end
  where c.id = new.character_id;

  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.sync_character_release_date_from_banner()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_release_date date;
begin
  if new.character_id is null or new.start_at is null then
    return new;
  end if;

  if coalesce(new.banner_type, '') = 'rerun'
     or coalesce(new.entry_role, '') = 'featured_rerun' then
    return new;
  end if;

  v_release_date := (new.start_at at time zone 'Asia/Shanghai')::date;

  update public.characters c
  set release_date = case
        when c.release_date is null then v_release_date
        when v_release_date < c.release_date then v_release_date
        else c.release_date
      end,
      updated_at = case
        when c.release_date is null or v_release_date < c.release_date then now()
        else c.updated_at
      end
  where c.id = new.character_id;

  return new;
end $function$;

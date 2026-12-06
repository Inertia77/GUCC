-- Add the next actual video deliverable to the existing owner-scoped portal projection.
DO $portal$
DECLARE d text;
  marker constant text := '''doneNodes'',done_nodes,';
  addition constant text := $fields$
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
$fields$;
BEGIN
  select pg_get_functiondef('public.creator_os_portal_dashboard()'::regprocedure) into d;
  if strpos(d,'''nextDeliverable'',')>0 then return; end if;
  if strpos(d,marker)=0 then raise exception 'Portal projection precondition failed'; end if;
  execute replace(d,marker,addition||marker);
END $portal$;

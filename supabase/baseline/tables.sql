DO $guard$
BEGIN
  IF current_database() <> 'gucc_rehearsal' OR
     current_setting('gucc.isolated_test',true) IS DISTINCT FROM 'yes' OR
     inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'Only the isolated local GUCC rehearsal is allowed';
  END IF;
END
$guard$;

CREATE TABLE gucc_private.aura_discoveries (
  owner_id uuid NOT NULL,
  id uuid NOT NULL,
  content text NOT NULL,
  created_at timestamp with time zone NOT NULL,
  deleted_at timestamp with time zone
);

CREATE TABLE gucc_private.character_status_verifications (
  character_id uuid NOT NULL,
  verified_by uuid NOT NULL,
  verified_at timestamp with time zone NOT NULL,
  progress_updated_at timestamp with time zone NOT NULL,
  source text NOT NULL,
  research_status text NOT NULL,
  build_status text NOT NULL
);

CREATE TABLE gucc_private.creator_workspace_checkpoints (
  checkpoint_id text NOT NULL,
  captured_at timestamp with time zone DEFAULT now() NOT NULL,
  payload jsonb NOT NULL
);

CREATE TABLE gucc_private.nexus_action_candidates (
  candidate_key text NOT NULL,
  action_family text NOT NULL,
  label text NOT NULL,
  legacy_path text NOT NULL,
  legacy_line integer NOT NULL,
  kind text NOT NULL,
  resource_id uuid,
  pending_url text,
  game_key text,
  account_kind text,
  note text,
  default_candidate boolean DEFAULT false NOT NULL,
  sort_order integer NOT NULL,
  verification_status text DEFAULT 'legacy_unverified'::text NOT NULL,
  revision integer DEFAULT 1 NOT NULL
);

CREATE TABLE gucc_private.nexus_action_change_log (
  change_id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  candidate_key text NOT NULL,
  previous_revision integer NOT NULL,
  next_revision integer NOT NULL,
  previous_config jsonb NOT NULL,
  next_config jsonb NOT NULL,
  changed_by uuid NOT NULL,
  changed_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE gucc_private.nexus_action_definitions (
  action_id text NOT NULL,
  category text NOT NULL,
  title text NOT NULL,
  sort_order integer NOT NULL
);

CREATE TABLE gucc_private.nexus_ai_content (
  content_key text NOT NULL,
  version integer NOT NULL,
  title text NOT NULL,
  domain text NOT NULL,
  kind text NOT NULL,
  state text NOT NULL,
  body text NOT NULL,
  source_path text,
  source_sha text,
  supersedes_keys jsonb DEFAULT '[]'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE gucc_private.nexus_knowledge_documents (
  source_path text NOT NULL,
  source_sha text NOT NULL,
  source_bytes integer NOT NULL,
  game_key text,
  kind text NOT NULL,
  version_hint text,
  title text NOT NULL,
  body text,
  imported_at timestamp with time zone,
  verification_status text DEFAULT 'legacy_unverified'::text NOT NULL
);

CREATE TABLE gucc_private.nexus_research_chats (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  owner_user_id uuid NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  conversation_id uuid NOT NULL,
  chat_url text NOT NULL,
  title text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.app_users (
  user_id uuid NOT NULL,
  email text NOT NULL,
  role text DEFAULT 'owner'::text NOT NULL,
  is_active boolean DEFAULT true NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.character_build_guides (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  character_id uuid NOT NULL,
  guide_key text NOT NULL,
  title text NOT NULL,
  server_scope text NOT NULL,
  version_context text,
  conditions text NOT NULL,
  equipment jsonb DEFAULT '[]'::jsonb NOT NULL,
  main_stats jsonb DEFAULT '[]'::jsonb NOT NULL,
  stat_targets jsonb DEFAULT '[]'::jsonb NOT NULL,
  substat_priority text,
  after_targets text,
  skill_priority text,
  notes text,
  sources jsonb DEFAULT '[]'::jsonb NOT NULL,
  source_note text,
  review_status text DEFAULT 'partial'::text NOT NULL,
  checked_on date,
  sort_order integer DEFAULT 0 NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.character_evaluations (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  character_id uuid NOT NULL,
  context text DEFAULT 'current'::text NOT NULL,
  role_type text,
  power_rank text,
  note text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  like_level text,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.character_names (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  character_id uuid NOT NULL,
  lang text NOT NULL,
  name text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.character_progress (
  character_id uuid NOT NULL,
  research_status text NOT NULL,
  build_status text NOT NULL,
  progress_note text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.characters (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  game_id uuid NOT NULL,
  name text NOT NULL,
  element text,
  profession text,
  sex text,
  rarity text,
  note text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  full_name text,
  release_date date,
  source_note text
);

CREATE TABLE public.creator_asset_coverage (
  coverage_id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  visual_segment_id uuid,
  asset_id uuid,
  semantic_anchor text NOT NULL,
  coverage_status text NOT NULL,
  notes text,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_assets (
  asset_id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  asset_key text NOT NULL,
  asset_type text NOT NULL,
  label text DEFAULT ''::text NOT NULL,
  relative_path text,
  source_name text,
  source_url text,
  rights_status text DEFAULT 'unknown'::text NOT NULL,
  evidence_grade text DEFAULT 'unknown'::text NOT NULL,
  quality_status text DEFAULT 'unreviewed'::text NOT NULL,
  horizontal_compatible boolean,
  vertical_compatible boolean,
  reusable boolean DEFAULT false NOT NULL,
  semantic_tags text[] DEFAULT '{}'::text[] NOT NULL,
  clip_metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_channels (
  channel_id uuid DEFAULT gen_random_uuid() NOT NULL,
  owner_user_id uuid NOT NULL,
  platform_id uuid NOT NULL,
  channel_key text NOT NULL,
  name text NOT NULL,
  account_label text DEFAULT ''::text NOT NULL,
  market text DEFAULT 'Global'::text NOT NULL,
  primary_language text,
  language_mode text DEFAULT 'single_language'::text NOT NULL,
  supported_languages text[] DEFAULT '{}'::text[] NOT NULL,
  status text DEFAULT 'active'::text NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_deliverable_records (
  project_id text NOT NULL,
  video_id text NOT NULL,
  deliverable_key text NOT NULL,
  owner_user_id uuid DEFAULT auth.uid() NOT NULL,
  status text DEFAULT 'not_started'::text NOT NULL,
  evidence jsonb DEFAULT '{}'::jsonb NOT NULL,
  review_note text DEFAULT ''::text NOT NULL,
  reviewed_at timestamp with time zone,
  revision bigint DEFAULT 1 NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_deliverable_versions (
  project_id text NOT NULL,
  video_id text NOT NULL,
  deliverable_key text NOT NULL,
  revision bigint NOT NULL,
  owner_user_id uuid NOT NULL,
  record jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_devices (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  owner_user_id uuid NOT NULL,
  device_id text NOT NULL,
  label text DEFAULT ''::text NOT NULL,
  device_kind text DEFAULT 'unknown'::text NOT NULL,
  platform text,
  workspace_root text,
  capabilities jsonb DEFAULT '{}'::jsonb NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  first_seen_at timestamp with time zone DEFAULT now() NOT NULL,
  last_seen_at timestamp with time zone DEFAULT now() NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_file_locations (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  logical_file_id uuid NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  device_id text NOT NULL,
  storage_provider text DEFAULT 'local'::text NOT NULL,
  relative_path text NOT NULL,
  availability text DEFAULT 'unknown'::text NOT NULL,
  provider_file_id text,
  provider_url text,
  filename text,
  mime_type text,
  size_bytes bigint,
  checksum text,
  file_modified_at timestamp with time zone,
  observed_at timestamp with time zone DEFAULT now() NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_language_tracks (
  language_track_id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  track_key text NOT NULL,
  language_code text NOT NULL,
  label text DEFAULT ''::text NOT NULL,
  is_source boolean DEFAULT false NOT NULL,
  status text DEFAULT 'DRAFT'::text NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  revision bigint DEFAULT 1 NOT NULL,
  script_revision bigint DEFAULT 1 NOT NULL,
  audio_revision bigint DEFAULT 0 NOT NULL,
  timeline_revision bigint DEFAULT 0 NOT NULL,
  script_locked_at timestamp with time zone,
  script_locked_by uuid,
  voice_timeline_locked_at timestamp with time zone,
  voice_timeline_locked_by uuid,
  timing_provenance text,
  alignment_status text DEFAULT 'PENDING'::text NOT NULL,
  stale_at timestamp with time zone,
  stale_reason text
);

CREATE TABLE public.creator_learnings (
  learning_id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  learning_key text NOT NULL,
  performance_report_id uuid NOT NULL,
  category text NOT NULL,
  status text DEFAULT 'PROPOSED'::text NOT NULL,
  proposal jsonb NOT NULL,
  confidence numeric,
  reviewed_at timestamp with time zone,
  reviewed_by uuid,
  review_note text,
  supersedes_learning_id uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_os_publish_drafts (
  owner_user_id uuid NOT NULL,
  project_id text NOT NULL,
  video_id text NOT NULL,
  draft_data jsonb NOT NULL,
  revision bigint DEFAULT 1 NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_os_workspace_snapshots (
  owner_user_id uuid NOT NULL,
  project_id text NOT NULL,
  project_data jsonb NOT NULL,
  revision bigint DEFAULT 1 NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_performance_reports (
  performance_report_id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  report_key text NOT NULL,
  variant_id uuid NOT NULL,
  publication_id uuid,
  window_start timestamp with time zone NOT NULL,
  window_end timestamp with time zone NOT NULL,
  metrics_captured_through timestamp with time zone NOT NULL,
  report jsonb NOT NULL,
  report_artifact_id uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_platform_presentations (
  presentation_id uuid DEFAULT gen_random_uuid() NOT NULL,
  variant_id uuid NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  platform_id uuid NOT NULL,
  title text DEFAULT ''::text NOT NULL,
  description text DEFAULT ''::text NOT NULL,
  tags text[] DEFAULT '{}'::text[] NOT NULL,
  chapters jsonb DEFAULT '[]'::jsonb NOT NULL,
  language_metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  market_metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  export_profile jsonb DEFAULT '{}'::jsonb NOT NULL,
  platform_metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  thumbnail_artifact_id uuid,
  revision bigint DEFAULT 1 NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_project_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  event_type text NOT NULL,
  state text,
  detail jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_project_files (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  file_key text NOT NULL,
  relative_path text DEFAULT ''::text NOT NULL,
  kind text DEFAULT 'other'::text NOT NULL,
  status text DEFAULT 'Missing'::text NOT NULL,
  storage_provider text DEFAULT 'local'::text NOT NULL,
  provider_file_id text,
  provider_url text,
  filename text,
  mime_type text,
  size_bytes bigint,
  checksum text,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  artifact_scope_type text DEFAULT 'project'::text NOT NULL,
  artifact_scope_id text NOT NULL
);

CREATE TABLE public.creator_project_releases (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  platform text NOT NULL,
  status text DEFAULT 'draft'::text NOT NULL,
  post_url text,
  post_id text,
  published_at timestamp with time zone,
  snapshot jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  platform_id uuid
);

CREATE TABLE public.creator_projects (
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  name text DEFAULT ''::text NOT NULL,
  game text DEFAULT ''::text NOT NULL,
  topic text DEFAULT ''::text NOT NULL,
  project_type text DEFAULT 'A_FULL_GUIDE'::text NOT NULL,
  current_state text DEFAULT 'IDEA'::text NOT NULL,
  target_publish_date date,
  locks jsonb DEFAULT '{}'::jsonb NOT NULL,
  drive_root_id text,
  drive_root_url text,
  drive_folder_id text,
  drive_folder_url text,
  source_workspace_version text,
  project_data jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  archived_at timestamp with time zone,
  game_id uuid,
  revision bigint DEFAULT 1 NOT NULL,
  last_device_id text,
  global_revision bigint DEFAULT 1 NOT NULL,
  project_scope_locked_at timestamp with time zone,
  project_scope_locked_by uuid,
  evidence_locked_at timestamp with time zone,
  evidence_locked_by uuid,
  master_script_locked_at timestamp with time zone,
  master_script_locked_by uuid,
  global_stale_at timestamp with time zone,
  global_stale_reason text
);

CREATE TABLE public.creator_publication_metric_snapshots (
  metric_snapshot_id uuid DEFAULT gen_random_uuid() NOT NULL,
  publication_id uuid NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  captured_at timestamp with time zone NOT NULL,
  provider text NOT NULL,
  views bigint,
  likes bigint,
  comments bigint,
  shares bigint,
  saves bigint,
  watch_time_seconds numeric,
  average_view_duration_seconds numeric,
  retention_rate numeric,
  ctr numeric,
  followers_gained bigint,
  raw_snapshot jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_publications (
  publication_id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  variant_id uuid NOT NULL,
  channel_id uuid NOT NULL,
  status text DEFAULT 'READY_TO_PUBLISH'::text NOT NULL,
  post_id text,
  post_url text,
  scheduled_at timestamp with time zone,
  published_at timestamp with time zone,
  failure_reason text,
  publish_package_snapshot jsonb DEFAULT '{}'::jsonb NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  publish_package_id uuid,
  publication_mode text DEFAULT 'INITIAL'::text NOT NULL,
  retry_of_publication_id uuid,
  repost_of_publication_id uuid,
  final_publish_confirmed_at timestamp with time zone,
  final_publish_confirmed_by uuid,
  revision bigint DEFAULT 1 NOT NULL,
  video_id text
);

CREATE TABLE public.creator_publish_packages (
  publish_package_id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  package_key text NOT NULL,
  variant_id uuid NOT NULL,
  presentation_id uuid NOT NULL,
  channel_id uuid NOT NULL,
  package_revision bigint DEFAULT 1 NOT NULL,
  package_manifest jsonb DEFAULT '{}'::jsonb NOT NULL,
  validation_status text DEFAULT 'DRAFT'::text NOT NULL,
  validation_errors jsonb DEFAULT '[]'::jsonb NOT NULL,
  platform_locked_at timestamp with time zone,
  platform_locked_by uuid,
  qa_status text DEFAULT 'PENDING'::text NOT NULL,
  qa_package_revision bigint,
  qa_report_id uuid,
  human_reviewed_at timestamp with time zone,
  human_reviewed_by uuid,
  release_locked_at timestamp with time zone,
  release_locked_by uuid,
  release_snapshot jsonb DEFAULT '{}'::jsonb NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  video_id text
);

CREATE TABLE public.creator_qa_reports (
  qa_report_id uuid DEFAULT gen_random_uuid() NOT NULL,
  publish_package_id uuid NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  package_revision bigint NOT NULL,
  status text NOT NULL,
  checks jsonb DEFAULT '[]'::jsonb NOT NULL,
  findings jsonb DEFAULT '[]'::jsonb NOT NULL,
  report_artifact_id uuid,
  model_metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_research_sources (
  research_source_id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  source_key text NOT NULL,
  source_kind text DEFAULT 'official'::text NOT NULL,
  source_url text,
  version_context text,
  last_checked_at timestamp with time zone,
  source_updated_at timestamp with time zone,
  fact_snapshot jsonb DEFAULT '{}'::jsonb NOT NULL,
  is_stale boolean DEFAULT false NOT NULL,
  revalidation_required boolean DEFAULT false NOT NULL,
  source_change_note text,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_variant_language_tracks (
  variant_id uuid NOT NULL,
  language_track_id uuid NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  audio_role text DEFAULT 'primary'::text NOT NULL,
  subtitle_role text DEFAULT 'default'::text NOT NULL,
  sequence_no integer DEFAULT 1 NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_variants (
  variant_id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  variant_key text NOT NULL,
  label text DEFAULT ''::text NOT NULL,
  status text DEFAULT 'DRAFT'::text NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  visual_master_id uuid,
  revision bigint DEFAULT 1 NOT NULL,
  output_profile text,
  market text,
  format text,
  stale_at timestamp with time zone,
  stale_reason text,
  video_id text
);

CREATE TABLE public.creator_video_workspaces (
  project_id text NOT NULL,
  video_id text NOT NULL,
  owner_user_id uuid DEFAULT auth.uid() NOT NULL,
  title text NOT NULL,
  kind text DEFAULT 'video'::text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  legacy_branch text
);

CREATE TABLE public.creator_visual_masters (
  visual_master_id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  visual_master_key text NOT NULL,
  label text DEFAULT ''::text NOT NULL,
  status text DEFAULT 'DRAFT'::text NOT NULL,
  revision bigint DEFAULT 1 NOT NULL,
  visual_locked_at timestamp with time zone,
  visual_locked_by uuid,
  edit_plan_locked_at timestamp with time zone,
  edit_plan_locked_by uuid,
  master_render_locked_at timestamp with time zone,
  master_render_locked_by uuid,
  stale_at timestamp with time zone,
  stale_reason text,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_visual_segment_projections (
  visual_segment_id uuid NOT NULL,
  language_track_id uuid NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  start_ms bigint NOT NULL,
  end_ms bigint NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.creator_visual_segments (
  visual_segment_id uuid DEFAULT gen_random_uuid() NOT NULL,
  visual_master_id uuid NOT NULL,
  project_id text NOT NULL,
  owner_user_id uuid NOT NULL,
  semantic_anchor text NOT NULL,
  sequence_no integer NOT NULL,
  visual_intent text NOT NULL,
  evidence_requirement text,
  asset_references jsonb DEFAULT '[]'::jsonb NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.game_play_policies (
  game_key text NOT NULL,
  game_id uuid,
  game_name text NOT NULL,
  play_tier smallint NOT NULL,
  story_focus boolean DEFAULT false NOT NULL,
  game_kind text NOT NULL,
  routine_policy text NOT NULL,
  limited_event_policy text NOT NULL,
  sort_order integer NOT NULL,
  effective_on date DEFAULT '2026-11-03'::date NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.game_status (
  game_id uuid NOT NULL,
  content_tier text NOT NULL,
  output_enabled boolean NOT NULL,
  research_depth text NOT NULL,
  login_frequency text NOT NULL,
  spending_level text NOT NULL,
  info_attention text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.game_versions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  game_id uuid NOT NULL,
  version_no text NOT NULL,
  version_name text,
  start_date date,
  note text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  end_date date,
  legacy_note text,
  detail_source text,
  detail_review_status text DEFAULT 'pending'::text NOT NULL
);

CREATE TABLE public.games (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  short_code text,
  code text,
  title text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.gucc_character_status_backup_20261013 (
  character_id uuid NOT NULL,
  existed_before boolean NOT NULL,
  research_status text,
  build_status text,
  progress_note text,
  original_created_at timestamp with time zone,
  original_updated_at timestamp with time zone,
  captured_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.mechanisms (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  game_id uuid NOT NULL,
  title text NOT NULL,
  mechanism_type text,
  description text,
  note text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  source_url text,
  source_kind text DEFAULT 'unspecified'::text NOT NULL,
  verified_at date,
  research_status text DEFAULT '✕'::text NOT NULL,
  source_note text
);

CREATE TABLE public.parties (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  game_id uuid NOT NULL,
  summary text NOT NULL,
  party_type text,
  status text DEFAULT '✕'::text NOT NULL,
  hold_status text,
  description text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  source_note text
);

CREATE TABLE public.party_members (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  party_id uuid NOT NULL,
  slot_no integer NOT NULL,
  character_id uuid,
  member_name_raw text NOT NULL,
  member_role text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.platforms (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  name text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.resource_relations (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  resource_id uuid NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  relation_type text NOT NULL,
  source_sheet text,
  source_field text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.resources (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  resource_type text NOT NULL,
  title text,
  url text,
  note text,
  source text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  source_host text,
  source_authority text DEFAULT 'unknown'::text NOT NULL,
  ingested_via text DEFAULT 'unknown'::text NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.version_acquisitions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  version_id uuid NOT NULL,
  character_id uuid,
  character_name_raw text NOT NULL,
  acquisition_type text NOT NULL,
  start_at timestamp with time zone,
  end_at timestamp with time zone,
  note text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  source_note text
);

CREATE TABLE public.version_banners (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  version_id uuid NOT NULL,
  phase text NOT NULL,
  banner_type text NOT NULL,
  character_id uuid,
  character_name_raw text NOT NULL,
  note text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  start_at timestamp with time zone,
  end_at timestamp with time zone,
  pool_type text DEFAULT 'unknown'::text NOT NULL,
  entry_role text DEFAULT 'unknown'::text NOT NULL,
  pool_name text,
  is_featured boolean DEFAULT true NOT NULL,
  start_date date,
  end_date date,
  source_note text
);

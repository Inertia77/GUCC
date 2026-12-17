DO $guard$
BEGIN
  IF current_database() <> 'gucc_rehearsal' OR
     current_setting('gucc.isolated_test',true) IS DISTINCT FROM 'yes' OR
     inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'Only the isolated local GUCC rehearsal is allowed';
  END IF;
END
$guard$;

ALTER TABLE gucc_private.aura_discoveries ADD CONSTRAINT aura_discovery_content_check CHECK ((((deleted_at IS NULL) AND ((char_length(btrim(content)) >= 1) AND (char_length(btrim(content)) <= 2000))) OR ((deleted_at IS NOT NULL) AND (content = ''::text))));
ALTER TABLE gucc_private.character_status_verifications ADD CONSTRAINT character_status_verifications_build_status_check CHECK ((build_status = ANY (ARRAY['◯'::text, '△'::text, '✕'::text, '対象外'::text])));
ALTER TABLE gucc_private.character_status_verifications ADD CONSTRAINT character_status_verifications_research_status_check CHECK ((research_status = ANY (ARRAY['◯'::text, '△'::text, '✕'::text, '対象外'::text])));
ALTER TABLE gucc_private.character_status_verifications ADD CONSTRAINT character_status_verifications_source_check CHECK ((source = 'human_ui'::text));
ALTER TABLE gucc_private.nexus_action_candidates ADD CONSTRAINT nexus_action_candidates_check CHECK (((resource_id IS NULL) OR (pending_url IS NULL)));
ALTER TABLE gucc_private.nexus_action_candidates ADD CONSTRAINT nexus_action_candidates_check1 CHECK (((kind <> ALL (ARRAY['blocked'::text, 'reminder'::text])) OR ((resource_id IS NULL) AND (pending_url IS NULL))));
ALTER TABLE gucc_private.nexus_action_candidates ADD CONSTRAINT nexus_action_candidates_kind_check CHECK ((kind = ANY (ARRAY['web'::text, 'reminder'::text, 'blocked'::text, 'unmapped'::text])));
ALTER TABLE gucc_private.nexus_action_candidates ADD CONSTRAINT nexus_action_candidates_revision_check CHECK ((revision > 0));
ALTER TABLE gucc_private.nexus_action_definitions ADD CONSTRAINT nexus_action_definitions_category_check CHECK ((category = ANY (ARRAY['game'::text, 'creator'::text, 'learn'::text])));
ALTER TABLE gucc_private.nexus_action_definitions ADD CONSTRAINT nexus_action_definitions_sort_order_check CHECK ((sort_order > 0));
ALTER TABLE gucc_private.nexus_ai_content ADD CONSTRAINT nexus_ai_content_body_check CHECK ((length(body) > 0));
ALTER TABLE gucc_private.nexus_ai_content ADD CONSTRAINT nexus_ai_content_check CHECK (((kind <> 'source'::text) OR (state = 'archived'::text)));
ALTER TABLE gucc_private.nexus_ai_content ADD CONSTRAINT nexus_ai_content_kind_check CHECK ((kind = ANY (ARRAY['source'::text, 'rule'::text, 'capability'::text])));
ALTER TABLE gucc_private.nexus_ai_content ADD CONSTRAINT nexus_ai_content_state_check CHECK ((state = ANY (ARRAY['archived'::text, 'draft'::text, 'active'::text, 'superseded'::text])));
ALTER TABLE gucc_private.nexus_ai_content ADD CONSTRAINT nexus_ai_content_supersedes_keys_check CHECK ((jsonb_typeof(supersedes_keys) = 'array'::text));
ALTER TABLE gucc_private.nexus_ai_content ADD CONSTRAINT nexus_ai_content_version_check CHECK ((version > 0));
ALTER TABLE gucc_private.nexus_knowledge_documents ADD CONSTRAINT nexus_knowledge_documents_check CHECK (((body IS NULL) OR ((octet_length(body) = source_bytes) AND (encode(digest(((convert_to(('blob '::text || (source_bytes)::text), 'UTF8'::name) || decode('00'::text, 'hex'::text)) || convert_to(body, 'UTF8'::name)), 'sha1'::text), 'hex'::text) = source_sha))));
ALTER TABLE gucc_private.nexus_knowledge_documents ADD CONSTRAINT nexus_knowledge_documents_check1 CHECK (((body IS NULL) = (imported_at IS NULL)));
ALTER TABLE gucc_private.nexus_knowledge_documents ADD CONSTRAINT nexus_knowledge_documents_kind_check CHECK ((kind = ANY (ARRAY['administrative'::text, 'historical'::text, 'version'::text, 'topic'::text])));
ALTER TABLE gucc_private.nexus_knowledge_documents ADD CONSTRAINT nexus_knowledge_documents_source_bytes_check CHECK ((source_bytes >= 0));
ALTER TABLE gucc_private.nexus_knowledge_documents ADD CONSTRAINT nexus_knowledge_documents_source_sha_check CHECK ((source_sha ~ '^[a-f0-9]{40}$'::text));
ALTER TABLE gucc_private.nexus_research_chats ADD CONSTRAINT nexus_research_chats_chat_url_check CHECK ((length(chat_url) <= 250));
ALTER TABLE gucc_private.nexus_research_chats ADD CONSTRAINT nexus_research_chats_entity_type_check CHECK ((entity_type = ANY (ARRAY['character'::text, 'party'::text, 'mechanism'::text, 'version'::text])));
ALTER TABLE gucc_private.nexus_research_chats ADD CONSTRAINT nexus_research_chats_title_check CHECK (((length(btrim(title)) >= 1) AND (length(btrim(title)) <= 160)));
ALTER TABLE public.character_build_guides ADD CONSTRAINT character_build_guides_check CHECK (((review_status <> 'reviewed'::text) OR ((checked_on IS NOT NULL) AND (jsonb_array_length(sources) > 0))));
ALTER TABLE public.character_build_guides ADD CONSTRAINT character_build_guides_equipment_check CHECK ((jsonb_typeof(equipment) = 'array'::text));
ALTER TABLE public.character_build_guides ADD CONSTRAINT character_build_guides_guide_key_check CHECK (((length(btrim(guide_key)) >= 1) AND (length(btrim(guide_key)) <= 100)));
ALTER TABLE public.character_build_guides ADD CONSTRAINT character_build_guides_main_stats_check CHECK ((jsonb_typeof(main_stats) = 'array'::text));
ALTER TABLE public.character_build_guides ADD CONSTRAINT character_build_guides_review_status_check CHECK ((review_status = ANY (ARRAY['partial'::text, 'reviewed'::text, 'stale'::text])));
ALTER TABLE public.character_build_guides ADD CONSTRAINT character_build_guides_server_scope_check CHECK ((length(btrim(server_scope)) > 0));
ALTER TABLE public.character_build_guides ADD CONSTRAINT character_build_guides_sources_check CHECK ((jsonb_typeof(sources) = 'array'::text));
ALTER TABLE public.character_build_guides ADD CONSTRAINT character_build_guides_stat_targets_check CHECK ((jsonb_typeof(stat_targets) = 'array'::text));
ALTER TABLE public.character_build_guides ADD CONSTRAINT character_build_guides_title_check CHECK (((length(btrim(title)) >= 1) AND (length(btrim(title)) <= 120)));
ALTER TABLE public.character_evaluations ADD CONSTRAINT character_evaluations_like_level_chk CHECK (((like_level IS NULL) OR (like_level = ANY (ARRAY['极'::text, '优'::text, '良'::text, '中'::text, '差'::text]))));
ALTER TABLE public.character_evaluations ADD CONSTRAINT character_evaluations_power_rank_chk CHECK (((power_rank IS NULL) OR (power_rank = ANY (ARRAY['T0'::text, 'T1'::text, 'T2'::text, 'T3'::text, 'T4'::text]))));
ALTER TABLE public.character_names ADD CONSTRAINT character_names_lang_chk CHECK ((lang = ANY (ARRAY['zh'::text, 'en'::text, 'jp'::text, 'kr'::text])));
ALTER TABLE public.character_progress ADD CONSTRAINT character_progress_build_status_chk CHECK ((build_status = ANY (ARRAY['◯'::text, '△'::text, '✕'::text, '対象外'::text, '待养成'::text, 'DONE'::text, 'NOT'::text])));
ALTER TABLE public.character_progress ADD CONSTRAINT character_progress_research_status_chk CHECK ((research_status = ANY (ARRAY['◯'::text, '△'::text, '✕'::text, '対象外'::text, '待研究'::text, '查攻略'::text, 'OK'::text])));
ALTER TABLE public.characters ADD CONSTRAINT characters_rarity_chk CHECK (((rarity IS NULL) OR (rarity = ANY (ARRAY['4星'::text, '5星'::text, '6星'::text, 'A级'::text, 'S级'::text, 'UR'::text, 'SP'::text, 'SSR'::text, 'SR'::text, 'R'::text, 'N'::text]))));
ALTER TABLE public.characters ADD CONSTRAINT characters_sex_chk CHECK (((sex IS NULL) OR (sex = ANY (ARRAY['男'::text, '女'::text, '未定'::text]))));
ALTER TABLE public.creator_asset_coverage ADD CONSTRAINT creator_asset_coverage_status_chk CHECK ((coverage_status = ANY (ARRAY['MATCHED'::text, 'BROLL'::text, 'MISSING'::text, 'PIXEL_ANIMATION'::text, 'DIAGRAM'::text, 'ADDITIONAL_RECORDING'::text])));
ALTER TABLE public.creator_assets ADD CONSTRAINT creator_assets_key_nonempty CHECK (((length(btrim(asset_key)) >= 1) AND (length(btrim(asset_key)) <= 160)));
ALTER TABLE public.creator_assets ADD CONSTRAINT creator_assets_relative_path_chk CHECK (((relative_path IS NULL) OR ((relative_path !~ '^(?:[A-Za-z]:[\\/]|[\\/])'::text) AND (relative_path !~ '(^|[\\/])\.\.([\\/]|$)'::text))));
ALTER TABLE public.creator_channels ADD CONSTRAINT creator_channels_channel_key_nonempty CHECK (((length(btrim(channel_key)) >= 1) AND (length(btrim(channel_key)) <= 160)));
ALTER TABLE public.creator_channels ADD CONSTRAINT creator_channels_language_mode_nonempty CHECK (((length(btrim(language_mode)) >= 1) AND (length(btrim(language_mode)) <= 80)));
ALTER TABLE public.creator_channels ADD CONSTRAINT creator_channels_market_nonempty CHECK (((length(btrim(market)) >= 1) AND (length(btrim(market)) <= 120)));
ALTER TABLE public.creator_channels ADD CONSTRAINT creator_channels_name_nonempty CHECK (((length(btrim(name)) >= 1) AND (length(btrim(name)) <= 240)));
ALTER TABLE public.creator_channels ADD CONSTRAINT creator_channels_status_nonempty CHECK (((length(btrim(status)) >= 1) AND (length(btrim(status)) <= 80)));
ALTER TABLE public.creator_deliverable_records ADD CONSTRAINT creator_deliverable_records_check CHECK (((status <> 'confirmed'::text) OR ((reviewed_at IS NOT NULL) AND (COALESCE((evidence ->> 'humanConfirmed'::text), ''::text) = 'true'::text) AND (((COALESCE((evidence ->> 'confirmationMethod'::text), ''::text) = 'manual'::text) AND (COALESCE((evidence ->> 'confirmationSource'::text), ''::text) = 'human_ui'::text)) OR ((length(COALESCE((evidence ->> 'fileName'::text), ''::text)) > 0) AND (COALESCE(((evidence ->> 'sizeBytes'::text))::bigint, (0)::bigint) > 0))))));
ALTER TABLE public.creator_deliverable_records ADD CONSTRAINT creator_deliverable_records_deliverable_key_check CHECK ((deliverable_key = ANY (ARRAY['script'::text, 'subtitle'::text, 'visual'::text, 'sound'::text, 'cover'::text, 'publish'::text])));
ALTER TABLE public.creator_deliverable_records ADD CONSTRAINT creator_deliverable_records_evidence_check CHECK ((jsonb_typeof(evidence) = 'object'::text));
ALTER TABLE public.creator_deliverable_records ADD CONSTRAINT creator_deliverable_records_revision_check CHECK ((revision >= 1));
ALTER TABLE public.creator_deliverable_records ADD CONSTRAINT creator_deliverable_records_status_check CHECK ((status = ANY (ARRAY['not_started'::text, 'in_progress'::text, 'review'::text, 'confirmed'::text, 'blocked'::text])));
ALTER TABLE public.creator_devices ADD CONSTRAINT creator_devices_device_id_nonempty CHECK (((length(btrim(device_id)) >= 1) AND (length(btrim(device_id)) <= 160)));
ALTER TABLE public.creator_devices ADD CONSTRAINT creator_devices_kind_chk CHECK ((device_kind = ANY (ARRAY['web'::text, 'desktop'::text, 'agent'::text, 'unknown'::text])));
ALTER TABLE public.creator_file_locations ADD CONSTRAINT creator_file_locations_availability_chk CHECK ((availability = ANY (ARRAY['unknown'::text, 'present'::text, 'missing'::text, 'stale'::text])));
ALTER TABLE public.creator_file_locations ADD CONSTRAINT creator_file_locations_relative_path_nonempty CHECK ((length(btrim(relative_path)) > 0));
ALTER TABLE public.creator_file_locations ADD CONSTRAINT creator_file_locations_size_nonnegative CHECK (((size_bytes IS NULL) OR (size_bytes >= 0)));
ALTER TABLE public.creator_language_tracks ADD CONSTRAINT creator_language_tracks_alignment_status_chk CHECK ((alignment_status = ANY (ARRAY['PENDING'::text, 'VALID'::text, 'REVIEW_REQUIRED'::text, 'INVALID'::text])));
ALTER TABLE public.creator_language_tracks ADD CONSTRAINT creator_language_tracks_language_code_nonempty CHECK (((length(btrim(language_code)) >= 2) AND (length(btrim(language_code)) <= 80)));
ALTER TABLE public.creator_language_tracks ADD CONSTRAINT creator_language_tracks_real_timing_chk CHECK (((timing_provenance IS NULL) OR (timing_provenance = 'real_audio'::text)));
ALTER TABLE public.creator_language_tracks ADD CONSTRAINT creator_language_tracks_status_nonempty CHECK (((length(btrim(status)) >= 1) AND (length(btrim(status)) <= 80)));
ALTER TABLE public.creator_language_tracks ADD CONSTRAINT creator_language_tracks_track_key_nonempty CHECK (((length(btrim(track_key)) >= 1) AND (length(btrim(track_key)) <= 160)));
ALTER TABLE public.creator_language_tracks ADD CONSTRAINT creator_language_tracks_workflow_status_chk CHECK ((status = ANY (ARRAY['DRAFT'::text, 'SCRIPTING'::text, 'SCRIPT_LOCKED'::text, 'AUDIO_PRODUCTION'::text, 'AUDIO_LOCKED'::text, 'TIMELINE_GENERATION'::text, 'TIMELINE_LOCKED'::text, 'READY'::text])));
ALTER TABLE public.creator_learnings ADD CONSTRAINT creator_learnings_confidence_chk CHECK (((confidence IS NULL) OR ((confidence >= (0)::numeric) AND (confidence <= (1)::numeric))));
ALTER TABLE public.creator_learnings ADD CONSTRAINT creator_learnings_status_chk CHECK ((status = ANY (ARRAY['PROPOSED'::text, 'ACCEPTED'::text, 'REJECTED'::text, 'SUPERSEDED'::text])));
ALTER TABLE public.creator_os_publish_drafts ADD CONSTRAINT creator_os_publish_drafts_draft_data_check CHECK ((jsonb_typeof(draft_data) = 'object'::text));
ALTER TABLE public.creator_os_publish_drafts ADD CONSTRAINT creator_os_publish_drafts_revision_check CHECK ((revision > 0));
ALTER TABLE public.creator_os_publish_drafts ADD CONSTRAINT creator_os_publish_drafts_video_id_check CHECK (((length(video_id) >= 1) AND (length(video_id) <= 200)));
ALTER TABLE public.creator_os_publish_drafts ADD CONSTRAINT publish_draft_identity CHECK (COALESCE(((((draft_data -> 'project'::text) ->> 'creatorProjectId'::text) = project_id) AND (((draft_data -> 'project'::text) ->> 'videoId'::text) = video_id) AND ((draft_data ->> 'schemaVersion'::text) = 'gucc-publish-console-1'::text)), false));
ALTER TABLE public.creator_os_workspace_snapshots ADD CONSTRAINT creator_os_snapshot_project_data_object CHECK ((jsonb_typeof(project_data) = 'object'::text));
ALTER TABLE public.creator_os_workspace_snapshots ADD CONSTRAINT creator_os_snapshot_project_id_nonempty CHECK (((char_length(project_id) >= 1) AND (char_length(project_id) <= 200)));
ALTER TABLE public.creator_os_workspace_snapshots ADD CONSTRAINT creator_os_workspace_snapshots_revision_check CHECK ((revision > 0));
ALTER TABLE public.creator_performance_reports ADD CONSTRAINT creator_performance_reports_window_chk CHECK ((window_end >= window_start));
ALTER TABLE public.creator_project_files ADD CONSTRAINT creator_project_files_artifact_scope_type_chk CHECK ((artifact_scope_type = ANY (ARRAY['project'::text, 'language_track'::text, 'visual_master'::text, 'variant'::text])));
ALTER TABLE public.creator_project_files ADD CONSTRAINT creator_project_files_status_chk CHECK ((status = ANY (ARRAY['Missing'::text, 'Planned'::text, 'Ready'::text, 'Used'::text, 'Rejected'::text])));
ALTER TABLE public.creator_projects ADD CONSTRAINT creator_projects_revision_positive CHECK ((revision > 0));
ALTER TABLE public.creator_projects ADD CONSTRAINT creator_projects_state_chk CHECK ((current_state = ANY (ARRAY['IDEA'::text, 'PLANNING'::text, 'RESEARCHING'::text, 'RESEARCH_LOCKED'::text, 'CONTENT_LOCKED'::text, 'SCRIPTING'::text, 'SCRIPT_LOCKED'::text, 'PRE_ASSET_PREPARATION'::text, 'MUSIC_DRAFT'::text, 'MUSIC_LOCKED'::text, 'AUDIO_PRODUCTION'::text, 'AUDIO_LOCKED'::text, 'TIMELINE_GENERATION'::text, 'TIMELINE_LOCKED'::text, 'STORYBOARDING'::text, 'ASSET_COMPLETION'::text, 'PRODUCTION_READY'::text, 'CODEX_BUILD'::text, 'REVIEW'::text, 'REVISION'::text, 'FINE_EDIT'::text, 'PICTURE_LOCKED'::text, 'RELEASE_READY'::text, 'PUBLISHED'::text, 'ARCHIVED'::text])));
ALTER TABLE public.creator_projects ADD CONSTRAINT creator_projects_type_chk CHECK ((project_type = ANY (ARRAY['A_FULL_GUIDE'::text, 'B_SUNO_VIDEO'::text, 'C_GAME_SYSTEM'::text, 'D_MUSIC_RELEASE'::text, 'STANDARD_VIDEO'::text])));
ALTER TABLE public.creator_publication_metric_snapshots ADD CONSTRAINT creator_metric_snapshots_nonnegative CHECK (((COALESCE(views, (0)::bigint) >= 0) AND (COALESCE(likes, (0)::bigint) >= 0) AND (COALESCE(comments, (0)::bigint) >= 0) AND (COALESCE(shares, (0)::bigint) >= 0) AND (COALESCE(saves, (0)::bigint) >= 0) AND (COALESCE(watch_time_seconds, (0)::numeric) >= (0)::numeric) AND (COALESCE(average_view_duration_seconds, (0)::numeric) >= (0)::numeric) AND (COALESCE(followers_gained, (0)::bigint) >= 0)));
ALTER TABLE public.creator_publication_metric_snapshots ADD CONSTRAINT creator_metric_snapshots_rates CHECK ((((retention_rate IS NULL) OR ((retention_rate >= (0)::numeric) AND (retention_rate <= (1)::numeric))) AND ((ctr IS NULL) OR ((ctr >= (0)::numeric) AND (ctr <= (1)::numeric)))));
ALTER TABLE public.creator_publications ADD CONSTRAINT creator_publications_lifecycle_status_chk CHECK ((status = ANY (ARRAY['READY_TO_PUBLISH'::text, 'SCHEDULED'::text, 'PUBLISHING'::text, 'PUBLISHED'::text, 'FAILED'::text, 'RETRY'::text, 'REPOST'::text])));
ALTER TABLE public.creator_publications ADD CONSTRAINT creator_publications_mode_chk CHECK ((publication_mode = ANY (ARRAY['INITIAL'::text, 'RETRY'::text, 'REPOST'::text])));
ALTER TABLE public.creator_publications ADD CONSTRAINT creator_publications_status_nonempty CHECK (((length(btrim(status)) >= 1) AND (length(btrim(status)) <= 80)));
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_key_nonempty CHECK (((length(btrim(package_key)) >= 1) AND (length(btrim(package_key)) <= 160)));
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_qa_chk CHECK ((qa_status = ANY (ARRAY['PENDING'::text, 'PASS'::text, 'BLOCKED'::text, 'STALE'::text])));
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_validation_chk CHECK ((validation_status = ANY (ARRAY['DRAFT'::text, 'VALID'::text, 'INVALID'::text])));
ALTER TABLE public.creator_qa_reports ADD CONSTRAINT creator_qa_reports_status_chk CHECK ((status = ANY (ARRAY['PASS'::text, 'BLOCKED'::text])));
ALTER TABLE public.creator_research_sources ADD CONSTRAINT creator_research_sources_key_nonempty CHECK (((length(btrim(source_key)) >= 1) AND (length(btrim(source_key)) <= 160)));
ALTER TABLE public.creator_research_sources ADD CONSTRAINT creator_research_sources_url_chk CHECK (((source_url IS NULL) OR (source_url ~ '^https://'::text)));
ALTER TABLE public.creator_variant_language_tracks ADD CONSTRAINT creator_variant_tracks_sequence_positive CHECK ((sequence_no > 0));
ALTER TABLE public.creator_variants ADD CONSTRAINT creator_variants_status_chk CHECK ((status = ANY (ARRAY['DRAFT'::text, 'ASSEMBLING'::text, 'READY'::text, 'PLATFORM_PREPARATION'::text, 'LOCKED'::text, 'RELEASE_READY'::text])));
ALTER TABLE public.creator_variants ADD CONSTRAINT creator_variants_status_nonempty CHECK (((length(btrim(status)) >= 1) AND (length(btrim(status)) <= 80)));
ALTER TABLE public.creator_variants ADD CONSTRAINT creator_variants_variant_key_nonempty CHECK (((length(btrim(variant_key)) >= 1) AND (length(btrim(variant_key)) <= 160)));
ALTER TABLE public.creator_video_workspaces ADD CONSTRAINT creator_video_workspaces_title_check CHECK (((length(btrim(title)) >= 1) AND (length(btrim(title)) <= 240)));
ALTER TABLE public.creator_video_workspaces ADD CONSTRAINT creator_video_workspaces_video_id_check CHECK (((length(video_id) >= 1) AND (length(video_id) <= 120)));
ALTER TABLE public.creator_visual_masters ADD CONSTRAINT creator_visual_masters_key_nonempty CHECK (((length(btrim(visual_master_key)) >= 1) AND (length(btrim(visual_master_key)) <= 160)));
ALTER TABLE public.creator_visual_masters ADD CONSTRAINT creator_visual_masters_status_chk CHECK ((status = ANY (ARRAY['DRAFT'::text, 'PLANNING'::text, 'STORYBOARDING'::text, 'ASSET_COMPLETION'::text, 'READY'::text, 'LOCKED'::text])));
ALTER TABLE public.creator_visual_segment_projections ADD CONSTRAINT creator_visual_projection_timing_chk CHECK (((start_ms >= 0) AND (end_ms > start_ms)));
ALTER TABLE public.creator_visual_segments ADD CONSTRAINT creator_visual_segments_anchor_nonempty CHECK (((length(btrim(semantic_anchor)) >= 1) AND (length(btrim(semantic_anchor)) <= 240)));
ALTER TABLE public.creator_visual_segments ADD CONSTRAINT creator_visual_segments_sequence_positive CHECK ((sequence_no > 0));
ALTER TABLE public.game_play_policies ADD CONSTRAINT game_play_policies_game_kind_check CHECK ((game_kind = ANY (ARRAY['live_service'::text, 'single_player'::text])));
ALTER TABLE public.game_play_policies ADD CONSTRAINT game_play_policies_limited_event_policy_check CHECK ((limited_event_policy = ANY (ARRAY['priority'::text, 'deferred'::text, 'none'::text])));
ALTER TABLE public.game_play_policies ADD CONSTRAINT game_play_policies_play_tier_check CHECK ((play_tier = ANY (ARRAY[1, 2, 3, 4, 5])));
ALTER TABLE public.game_play_policies ADD CONSTRAINT game_play_policies_routine_policy_check CHECK ((routine_policy = ANY (ARRAY['required'::text, 'deferred'::text, 'none'::text])));
ALTER TABLE public.game_play_policies ADD CONSTRAINT game_play_policies_sort_order_check CHECK ((sort_order > 0));
ALTER TABLE public.game_status ADD CONSTRAINT game_status_content_tier_chk CHECK ((content_tier = ANY (ARRAY['创作级'::text, '兴趣级'::text, '观察级'::text, '浅尝级'::text, '抛弃级'::text])));
ALTER TABLE public.game_status ADD CONSTRAINT game_status_info_attention_chk CHECK ((info_attention = ANY (ARRAY['深'::text, '中'::text, '微'::text, '无'::text])));
ALTER TABLE public.game_status ADD CONSTRAINT game_status_login_frequency_chk CHECK ((login_frequency = ANY (ARRAY['每日'::text, '偶尔'::text, '从不'::text])));
ALTER TABLE public.game_status ADD CONSTRAINT game_status_research_depth_chk CHECK ((research_depth = ANY (ARRAY['深'::text, '中'::text, '微'::text, '无'::text])));
ALTER TABLE public.game_status ADD CONSTRAINT game_status_spending_level_chk CHECK ((spending_level = ANY (ARRAY['中'::text, '微'::text, '无'::text])));
ALTER TABLE public.game_versions ADD CONSTRAINT game_versions_date_window_chk CHECK (((end_date IS NULL) OR (start_date IS NULL) OR (end_date >= start_date)));
ALTER TABLE public.game_versions ADD CONSTRAINT game_versions_detail_review_status_check CHECK ((detail_review_status = ANY (ARRAY['pending'::text, 'partial'::text, 'reviewed'::text])));
ALTER TABLE public.game_versions ADD CONSTRAINT game_versions_player_note_clean_chk CHECK (((note IS NULL) OR ((length(note) <= 200) AND (note !~* 'https?://|G00|G03|GUCC|核验记录|维护日志|source_note|start_at|end_at|UUID|证据等级'::text))));
ALTER TABLE public.mechanisms ADD CONSTRAINT mechanisms_research_status_chk CHECK ((research_status = ANY (ARRAY['◯'::text, '△'::text, '✕'::text])));
ALTER TABLE public.parties ADD CONSTRAINT parties_hold_status_chk CHECK ((hold_status = ANY (ARRAY['YES'::text, 'NO'::text])));
ALTER TABLE public.parties ADD CONSTRAINT parties_status_chk CHECK ((status = ANY (ARRAY['◯'::text, '△'::text, '✕'::text])));
ALTER TABLE public.resources ADD CONSTRAINT resources_ingested_via_chk CHECK ((ingested_via = ANY (ARRAY['frontend'::text, 'legacy_import'::text, 'manual'::text, 'ai'::text, 'migration'::text, 'unknown'::text])));
ALTER TABLE public.resources ADD CONSTRAINT resources_source_authority_chk CHECK ((source_authority = ANY (ARRAY['official'::text, 'official_wiki'::text, 'official_community'::text, 'community'::text, 'personal'::text, 'unknown'::text])));
ALTER TABLE public.version_acquisitions ADD CONSTRAINT version_acquisitions_player_note_clean_chk CHECK (((note IS NULL) OR ((length(note) <= 120) AND (note !~* 'https?://|G00|G03|GUCC|核验记录|维护日志|source_note|start_at|end_at|UUID|证据等级'::text))));
ALTER TABLE public.version_acquisitions ADD CONSTRAINT version_acquisitions_time_window_chk CHECK (((end_at IS NULL) OR (start_at IS NULL) OR (end_at >= start_at)));
ALTER TABLE public.version_acquisitions ADD CONSTRAINT version_acquisitions_type_chk CHECK ((acquisition_type = ANY (ARRAY['login_reward'::text, 'event_reward'::text, 'mail_reward'::text, 'selector'::text, 'shop_exchange'::text, 'story_reward'::text, 'other'::text])));
ALTER TABLE public.version_banners ADD CONSTRAINT version_banners_date_window_chk CHECK (((start_date IS NULL) OR (end_date IS NULL) OR (end_date >= start_date)));
ALTER TABLE public.version_banners ADD CONSTRAINT version_banners_entry_role_chk CHECK ((entry_role = ANY (ARRAY['featured_new'::text, 'featured_rerun'::text, 'featured'::text, 'standard_addition'::text, 'pool_option'::text, 'other'::text, 'unknown'::text])));
ALTER TABLE public.version_banners ADD CONSTRAINT version_banners_phase_chk CHECK ((phase = ANY (ARRAY['first_half'::text, 'second_half'::text, 'whole_version'::text, 'independent'::text, 'standard'::text, 'other'::text, 'unknown'::text])));
ALTER TABLE public.version_banners ADD CONSTRAINT version_banners_player_note_clean_chk CHECK (((note IS NULL) OR ((length(note) <= 120) AND (note !~* 'https?://|G00|G03|GUCC|核验记录|维护日志|source_note|start_at|end_at|UUID|证据等级'::text))));
ALTER TABLE public.version_banners ADD CONSTRAINT version_banners_pool_type_chk CHECK ((pool_type = ANY (ARRAY['limited'::text, 'rerun'::text, 'collab'::text, 'standard'::text, 'restructured'::text, 'custom'::text, 'selector'::text, 'other'::text, 'unknown'::text])));
ALTER TABLE public.version_banners ADD CONSTRAINT version_banners_time_window_chk CHECK (((end_at IS NULL) OR (start_at IS NULL) OR (end_at >= start_at)));
ALTER TABLE public.version_banners ADD CONSTRAINT version_banners_type_chk CHECK ((banner_type = ANY (ARRAY['new_limited'::text, 'pickup'::text, 'rerun'::text, 'collab'::text, 'standard_addition'::text, 'standard'::text, 'other'::text, 'unknown'::text])));
ALTER TABLE gucc_private.aura_discoveries ADD CONSTRAINT aura_discoveries_pkey PRIMARY KEY (owner_id, id);
ALTER TABLE gucc_private.character_status_verifications ADD CONSTRAINT character_status_verifications_pkey PRIMARY KEY (character_id);
ALTER TABLE gucc_private.creator_workspace_checkpoints ADD CONSTRAINT creator_workspace_checkpoints_pkey PRIMARY KEY (checkpoint_id);
ALTER TABLE gucc_private.nexus_action_candidates ADD CONSTRAINT nexus_action_candidates_pkey PRIMARY KEY (candidate_key);
ALTER TABLE gucc_private.nexus_action_change_log ADD CONSTRAINT nexus_action_change_log_pkey PRIMARY KEY (change_id);
ALTER TABLE gucc_private.nexus_action_definitions ADD CONSTRAINT nexus_action_definitions_pkey PRIMARY KEY (action_id);
ALTER TABLE gucc_private.nexus_ai_content ADD CONSTRAINT nexus_ai_content_pkey PRIMARY KEY (content_key, version);
ALTER TABLE gucc_private.nexus_knowledge_documents ADD CONSTRAINT nexus_knowledge_documents_pkey PRIMARY KEY (source_path);
ALTER TABLE gucc_private.nexus_research_chats ADD CONSTRAINT nexus_research_chats_pkey PRIMARY KEY (id);
ALTER TABLE public.app_users ADD CONSTRAINT app_users_pkey PRIMARY KEY (user_id);
ALTER TABLE public.character_build_guides ADD CONSTRAINT character_build_guides_pkey PRIMARY KEY (id);
ALTER TABLE public.character_evaluations ADD CONSTRAINT character_evaluations_pkey PRIMARY KEY (id);
ALTER TABLE public.character_names ADD CONSTRAINT character_names_pkey PRIMARY KEY (id);
ALTER TABLE public.character_progress ADD CONSTRAINT character_progress_pkey PRIMARY KEY (character_id);
ALTER TABLE public.characters ADD CONSTRAINT characters_pkey PRIMARY KEY (id);
ALTER TABLE public.creator_asset_coverage ADD CONSTRAINT creator_asset_coverage_pkey PRIMARY KEY (coverage_id);
ALTER TABLE public.creator_assets ADD CONSTRAINT creator_assets_pkey PRIMARY KEY (asset_id);
ALTER TABLE public.creator_channels ADD CONSTRAINT creator_channels_pkey PRIMARY KEY (channel_id);
ALTER TABLE public.creator_deliverable_records ADD CONSTRAINT creator_deliverable_records_pkey PRIMARY KEY (project_id, video_id, deliverable_key);
ALTER TABLE public.creator_deliverable_versions ADD CONSTRAINT creator_deliverable_versions_pkey PRIMARY KEY (project_id, video_id, deliverable_key, revision);
ALTER TABLE public.creator_devices ADD CONSTRAINT creator_devices_pkey PRIMARY KEY (id);
ALTER TABLE public.creator_file_locations ADD CONSTRAINT creator_file_locations_pkey PRIMARY KEY (id);
ALTER TABLE public.creator_language_tracks ADD CONSTRAINT creator_language_tracks_pkey PRIMARY KEY (language_track_id);
ALTER TABLE public.creator_learnings ADD CONSTRAINT creator_learnings_pkey PRIMARY KEY (learning_id);
ALTER TABLE public.creator_os_publish_drafts ADD CONSTRAINT creator_os_publish_drafts_pkey PRIMARY KEY (owner_user_id, project_id, video_id);
ALTER TABLE public.creator_os_workspace_snapshots ADD CONSTRAINT creator_os_workspace_snapshots_pkey PRIMARY KEY (owner_user_id, project_id);
ALTER TABLE public.creator_performance_reports ADD CONSTRAINT creator_performance_reports_pkey PRIMARY KEY (performance_report_id);
ALTER TABLE public.creator_platform_presentations ADD CONSTRAINT creator_platform_presentations_pkey PRIMARY KEY (presentation_id);
ALTER TABLE public.creator_project_events ADD CONSTRAINT creator_project_events_pkey PRIMARY KEY (id);
ALTER TABLE public.creator_project_files ADD CONSTRAINT creator_project_files_pkey PRIMARY KEY (id);
ALTER TABLE public.creator_project_releases ADD CONSTRAINT creator_project_releases_pkey PRIMARY KEY (id);
ALTER TABLE public.creator_projects ADD CONSTRAINT creator_projects_pkey PRIMARY KEY (project_id);
ALTER TABLE public.creator_publication_metric_snapshots ADD CONSTRAINT creator_publication_metric_snapshots_pkey PRIMARY KEY (metric_snapshot_id);
ALTER TABLE public.creator_publications ADD CONSTRAINT creator_publications_pkey PRIMARY KEY (publication_id);
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_pkey PRIMARY KEY (publish_package_id);
ALTER TABLE public.creator_qa_reports ADD CONSTRAINT creator_qa_reports_pkey PRIMARY KEY (qa_report_id);
ALTER TABLE public.creator_research_sources ADD CONSTRAINT creator_research_sources_pkey PRIMARY KEY (research_source_id);
ALTER TABLE public.creator_variant_language_tracks ADD CONSTRAINT creator_variant_language_tracks_pkey PRIMARY KEY (variant_id, language_track_id);
ALTER TABLE public.creator_variants ADD CONSTRAINT creator_variants_pkey PRIMARY KEY (variant_id);
ALTER TABLE public.creator_video_workspaces ADD CONSTRAINT creator_video_workspaces_pkey PRIMARY KEY (project_id, video_id);
ALTER TABLE public.creator_visual_masters ADD CONSTRAINT creator_visual_masters_pkey PRIMARY KEY (visual_master_id);
ALTER TABLE public.creator_visual_segment_projections ADD CONSTRAINT creator_visual_segment_projections_pkey PRIMARY KEY (visual_segment_id, language_track_id);
ALTER TABLE public.creator_visual_segments ADD CONSTRAINT creator_visual_segments_pkey PRIMARY KEY (visual_segment_id);
ALTER TABLE public.game_play_policies ADD CONSTRAINT game_play_policies_pkey PRIMARY KEY (game_key);
ALTER TABLE public.game_status ADD CONSTRAINT game_status_pkey PRIMARY KEY (game_id);
ALTER TABLE public.game_versions ADD CONSTRAINT game_versions_pkey PRIMARY KEY (id);
ALTER TABLE public.games ADD CONSTRAINT games_pkey PRIMARY KEY (id);
ALTER TABLE public.gucc_character_status_backup_20261013 ADD CONSTRAINT gucc_character_status_backup_20261013_pkey PRIMARY KEY (character_id);
ALTER TABLE public.mechanisms ADD CONSTRAINT mechanisms_pkey PRIMARY KEY (id);
ALTER TABLE public.parties ADD CONSTRAINT parties_pkey PRIMARY KEY (id);
ALTER TABLE public.party_members ADD CONSTRAINT party_members_pkey PRIMARY KEY (id);
ALTER TABLE public.platforms ADD CONSTRAINT platforms_pkey PRIMARY KEY (id);
ALTER TABLE public.resource_relations ADD CONSTRAINT resource_relations_pkey PRIMARY KEY (id);
ALTER TABLE public.resources ADD CONSTRAINT resources_pkey PRIMARY KEY (id);
ALTER TABLE public.version_acquisitions ADD CONSTRAINT version_acquisitions_pkey PRIMARY KEY (id);
ALTER TABLE public.version_banners ADD CONSTRAINT version_banners_pkey PRIMARY KEY (id);
ALTER TABLE gucc_private.nexus_action_definitions ADD CONSTRAINT nexus_action_definitions_sort_order_key UNIQUE (sort_order);
ALTER TABLE gucc_private.nexus_research_chats ADD CONSTRAINT nexus_research_chats_owner_user_id_entity_type_entity_id_co_key UNIQUE (owner_user_id, entity_type, entity_id, conversation_id);
ALTER TABLE public.app_users ADD CONSTRAINT app_users_email_key UNIQUE (email);
ALTER TABLE public.character_build_guides ADD CONSTRAINT character_build_guides_character_id_guide_key_key UNIQUE (character_id, guide_key);
ALTER TABLE public.character_evaluations ADD CONSTRAINT character_evaluations_character_id_context_key UNIQUE (character_id, context);
ALTER TABLE public.character_names ADD CONSTRAINT character_names_character_id_lang_key UNIQUE (character_id, lang);
ALTER TABLE public.characters ADD CONSTRAINT characters_game_id_name_key UNIQUE (game_id, name);
ALTER TABLE public.creator_assets ADD CONSTRAINT creator_assets_asset_project_owner_key UNIQUE (asset_id, project_id, owner_user_id);
ALTER TABLE public.creator_assets ADD CONSTRAINT creator_assets_project_key UNIQUE (project_id, owner_user_id, asset_key);
ALTER TABLE public.creator_channels ADD CONSTRAINT creator_channels_channel_owner_key UNIQUE (channel_id, owner_user_id);
ALTER TABLE public.creator_channels ADD CONSTRAINT creator_channels_owner_channel_key UNIQUE (owner_user_id, channel_key);
ALTER TABLE public.creator_devices ADD CONSTRAINT creator_devices_owner_device_key UNIQUE (owner_user_id, device_id);
ALTER TABLE public.creator_file_locations ADD CONSTRAINT creator_file_locations_file_device_provider_key UNIQUE (owner_user_id, logical_file_id, device_id, storage_provider);
ALTER TABLE public.creator_language_tracks ADD CONSTRAINT creator_language_tracks_project_track_key UNIQUE (project_id, owner_user_id, track_key);
ALTER TABLE public.creator_language_tracks ADD CONSTRAINT creator_language_tracks_track_project_owner_key UNIQUE (language_track_id, project_id, owner_user_id);
ALTER TABLE public.creator_learnings ADD CONSTRAINT creator_learnings_project_key UNIQUE (project_id, owner_user_id, learning_key);
ALTER TABLE public.creator_performance_reports ADD CONSTRAINT creator_performance_reports_project_key UNIQUE (project_id, owner_user_id, report_key);
ALTER TABLE public.creator_performance_reports ADD CONSTRAINT creator_performance_reports_report_project_owner_key UNIQUE (performance_report_id, project_id, owner_user_id);
ALTER TABLE public.creator_platform_presentations ADD CONSTRAINT creator_presentations_presentation_project_owner_key UNIQUE (presentation_id, project_id, owner_user_id);
ALTER TABLE public.creator_platform_presentations ADD CONSTRAINT creator_presentations_variant_platform_key UNIQUE (variant_id, platform_id);
ALTER TABLE public.creator_project_files ADD CONSTRAINT creator_project_files_id_project_owner_key UNIQUE (id, project_id, owner_user_id);
ALTER TABLE public.creator_project_files ADD CONSTRAINT creator_project_files_scoped_file_key_key UNIQUE (project_id, artifact_scope_type, artifact_scope_id, file_key);
ALTER TABLE public.creator_project_releases ADD CONSTRAINT creator_project_releases_project_id_platform_key UNIQUE (project_id, platform);
ALTER TABLE public.creator_projects ADD CONSTRAINT creator_projects_project_owner_key UNIQUE (project_id, owner_user_id);
ALTER TABLE public.creator_publication_metric_snapshots ADD CONSTRAINT creator_metric_snapshots_identity UNIQUE (publication_id, captured_at, provider);
ALTER TABLE public.creator_publications ADD CONSTRAINT creator_publications_publication_project_owner_key UNIQUE (publication_id, project_id, owner_user_id);
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_package_project_owner_key UNIQUE (publish_package_id, project_id, owner_user_id);
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_project_key UNIQUE (project_id, owner_user_id, package_key);
ALTER TABLE public.creator_qa_reports ADD CONSTRAINT creator_qa_reports_report_project_owner_key UNIQUE (qa_report_id, project_id, owner_user_id);
ALTER TABLE public.creator_research_sources ADD CONSTRAINT creator_research_sources_project_key UNIQUE (project_id, owner_user_id, source_key);
ALTER TABLE public.creator_variants ADD CONSTRAINT creator_variants_project_variant_key UNIQUE (project_id, owner_user_id, variant_key);
ALTER TABLE public.creator_variants ADD CONSTRAINT creator_variants_variant_project_owner_key UNIQUE (variant_id, project_id, owner_user_id);
ALTER TABLE public.creator_visual_masters ADD CONSTRAINT creator_visual_masters_project_key UNIQUE (project_id, owner_user_id, visual_master_key);
ALTER TABLE public.creator_visual_masters ADD CONSTRAINT creator_visual_masters_visual_project_owner_key UNIQUE (visual_master_id, project_id, owner_user_id);
ALTER TABLE public.creator_visual_segments ADD CONSTRAINT creator_visual_segments_anchor_key UNIQUE (visual_master_id, semantic_anchor);
ALTER TABLE public.creator_visual_segments ADD CONSTRAINT creator_visual_segments_segment_project_owner_key UNIQUE (visual_segment_id, project_id, owner_user_id);
ALTER TABLE public.creator_visual_segments ADD CONSTRAINT creator_visual_segments_sequence_key UNIQUE (visual_master_id, sequence_no);
ALTER TABLE public.game_play_policies ADD CONSTRAINT game_play_policies_game_id_key UNIQUE (game_id);
ALTER TABLE public.game_versions ADD CONSTRAINT game_versions_game_id_version_no_key UNIQUE (game_id, version_no);
ALTER TABLE public.games ADD CONSTRAINT games_code_key UNIQUE (code);
ALTER TABLE public.games ADD CONSTRAINT games_short_code_key UNIQUE (short_code);
ALTER TABLE public.games ADD CONSTRAINT games_title_key UNIQUE (title);
ALTER TABLE public.mechanisms ADD CONSTRAINT mechanisms_game_title_key UNIQUE (game_id, title);
ALTER TABLE public.parties ADD CONSTRAINT parties_game_id_summary_party_type_key UNIQUE (game_id, summary, party_type);
ALTER TABLE public.party_members ADD CONSTRAINT party_members_party_id_slot_no_key UNIQUE (party_id, slot_no);
ALTER TABLE public.platforms ADD CONSTRAINT platforms_name_key UNIQUE (name);
ALTER TABLE public.resource_relations ADD CONSTRAINT resource_relations_resource_id_entity_type_entity_id_relati_key UNIQUE (resource_id, entity_type, entity_id, relation_type, source_sheet, source_field);
ALTER TABLE public.version_acquisitions ADD CONSTRAINT version_acquisitions_unique UNIQUE (version_id, acquisition_type, character_name_raw);
ALTER TABLE public.version_banners ADD CONSTRAINT version_banners_version_id_phase_banner_type_character_name_key UNIQUE (version_id, phase, banner_type, character_name_raw);

CREATE INDEX character_status_verifications_verified_by_idx ON gucc_private.character_status_verifications USING btree (verified_by);
CREATE INDEX creator_asset_coverage_asset_idx ON public.creator_asset_coverage USING btree (asset_id);
CREATE INDEX creator_asset_coverage_asset_owner_idx ON public.creator_asset_coverage USING btree (asset_id, project_id, owner_user_id);
CREATE INDEX creator_asset_coverage_owner_project_idx ON public.creator_asset_coverage USING btree (owner_user_id, project_id, coverage_status);
CREATE INDEX creator_asset_coverage_project_owner_idx ON public.creator_asset_coverage USING btree (project_id, owner_user_id);
CREATE INDEX creator_asset_coverage_segment_idx ON public.creator_asset_coverage USING btree (visual_segment_id);
CREATE INDEX creator_asset_coverage_segment_owner_idx ON public.creator_asset_coverage USING btree (visual_segment_id, project_id, owner_user_id);
CREATE INDEX creator_assets_owner_project_idx ON public.creator_assets USING btree (owner_user_id, project_id, updated_at DESC);
CREATE INDEX creator_assets_tags_idx ON public.creator_assets USING gin (semantic_tags);
CREATE INDEX creator_channels_platform_fk_idx ON public.creator_channels USING btree (platform_id);
CREATE INDEX creator_channels_platform_idx ON public.creator_channels USING btree (owner_user_id, platform_id, updated_at DESC);
CREATE INDEX creator_deliverable_records_owner_updated_idx ON public.creator_deliverable_records USING btree (owner_user_id, updated_at DESC);
CREATE INDEX creator_deliverable_versions_owner_idx ON public.creator_deliverable_versions USING btree (owner_user_id);
CREATE INDEX creator_devices_owner_last_seen_idx ON public.creator_devices USING btree (owner_user_id, last_seen_at DESC);
CREATE INDEX creator_file_locations_device_idx ON public.creator_file_locations USING btree (owner_user_id, device_id, updated_at DESC);
CREATE INDEX creator_file_locations_logical_file_idx ON public.creator_file_locations USING btree (logical_file_id, updated_at DESC);
CREATE INDEX creator_file_locations_logical_owner_fk_idx ON public.creator_file_locations USING btree (logical_file_id, project_id, owner_user_id);
CREATE INDEX creator_file_locations_project_idx ON public.creator_file_locations USING btree (owner_user_id, project_id, updated_at DESC);
CREATE INDEX creator_file_locations_project_owner_fk_idx ON public.creator_file_locations USING btree (project_id, owner_user_id);
CREATE INDEX creator_language_tracks_owner_idx ON public.creator_language_tracks USING btree (owner_user_id, project_id, updated_at DESC);
CREATE INDEX creator_language_tracks_script_locked_by_idx ON public.creator_language_tracks USING btree (script_locked_by);
CREATE INDEX creator_language_tracks_voice_timeline_locked_by_idx ON public.creator_language_tracks USING btree (voice_timeline_locked_by);
CREATE INDEX creator_learnings_owner_status_idx ON public.creator_learnings USING btree (owner_user_id, status, updated_at DESC);
CREATE INDEX creator_learnings_report_idx ON public.creator_learnings USING btree (performance_report_id);
CREATE INDEX creator_learnings_report_owner_idx ON public.creator_learnings USING btree (performance_report_id, project_id, owner_user_id);
CREATE INDEX creator_learnings_reviewed_by_idx ON public.creator_learnings USING btree (reviewed_by);
CREATE INDEX creator_learnings_supersedes_idx ON public.creator_learnings USING btree (supersedes_learning_id);
CREATE INDEX creator_metric_snapshots_owner_project_idx ON public.creator_publication_metric_snapshots USING btree (owner_user_id, project_id, captured_at DESC);
CREATE INDEX creator_metric_snapshots_publication_idx ON public.creator_publication_metric_snapshots USING btree (publication_id, captured_at DESC);
CREATE INDEX creator_metric_snapshots_publication_owner_idx ON public.creator_publication_metric_snapshots USING btree (publication_id, project_id, owner_user_id);
CREATE INDEX creator_os_publish_drafts_project_idx ON public.creator_os_publish_drafts USING btree (project_id);
CREATE INDEX creator_os_snapshots_project_owner_idx ON public.creator_os_workspace_snapshots USING btree (project_id, owner_user_id);
CREATE INDEX creator_os_snapshots_recent_idx ON public.creator_os_workspace_snapshots USING btree (owner_user_id, updated_at DESC);
CREATE INDEX creator_performance_reports_artifact_owner_idx ON public.creator_performance_reports USING btree (report_artifact_id, project_id, owner_user_id);
CREATE INDEX creator_performance_reports_owner_project_idx ON public.creator_performance_reports USING btree (owner_user_id, project_id, updated_at DESC);
CREATE INDEX creator_performance_reports_publication_idx ON public.creator_performance_reports USING btree (publication_id);
CREATE INDEX creator_performance_reports_publication_owner_idx ON public.creator_performance_reports USING btree (publication_id, project_id, owner_user_id);
CREATE INDEX creator_performance_reports_variant_idx ON public.creator_performance_reports USING btree (variant_id, window_end DESC);
CREATE INDEX creator_performance_reports_variant_owner_idx ON public.creator_performance_reports USING btree (variant_id, project_id, owner_user_id);
CREATE INDEX creator_presentations_owner_project_idx ON public.creator_platform_presentations USING btree (owner_user_id, project_id, updated_at DESC);
CREATE INDEX creator_presentations_platform_idx ON public.creator_platform_presentations USING btree (platform_id);
CREATE INDEX creator_presentations_thumbnail_idx ON public.creator_platform_presentations USING btree (thumbnail_artifact_id);
CREATE INDEX creator_presentations_thumbnail_owner_idx ON public.creator_platform_presentations USING btree (thumbnail_artifact_id, project_id, owner_user_id);
CREATE INDEX creator_presentations_variant_owner_idx ON public.creator_platform_presentations USING btree (variant_id, project_id, owner_user_id);
CREATE INDEX creator_project_events_owner_created_idx ON public.creator_project_events USING btree (owner_user_id, created_at DESC);
CREATE INDEX creator_project_events_project_created_idx ON public.creator_project_events USING btree (project_id, created_at DESC);
CREATE INDEX creator_project_events_project_owner_idx ON public.creator_project_events USING btree (project_id, owner_user_id);
CREATE INDEX creator_project_files_owner_project_idx ON public.creator_project_files USING btree (owner_user_id, project_id);
CREATE INDEX creator_project_files_project_owner_idx ON public.creator_project_files USING btree (project_id, owner_user_id);
CREATE INDEX creator_project_releases_owner_project_idx ON public.creator_project_releases USING btree (owner_user_id, project_id);
CREATE INDEX creator_project_releases_platform_id_idx ON public.creator_project_releases USING btree (platform_id);
CREATE INDEX creator_project_releases_project_owner_idx ON public.creator_project_releases USING btree (project_id, owner_user_id);
CREATE INDEX creator_projects_evidence_locked_by_idx ON public.creator_projects USING btree (evidence_locked_by);
CREATE INDEX creator_projects_game_id_idx ON public.creator_projects USING btree (game_id);
CREATE INDEX creator_projects_master_script_locked_by_idx ON public.creator_projects USING btree (master_script_locked_by);
CREATE INDEX creator_projects_owner_active_target_idx ON public.creator_projects USING btree (owner_user_id, target_publish_date, updated_at DESC) WHERE (archived_at IS NULL);
CREATE INDEX creator_projects_owner_state_idx ON public.creator_projects USING btree (owner_user_id, current_state);
CREATE INDEX creator_projects_owner_updated_idx ON public.creator_projects USING btree (owner_user_id, updated_at DESC);
CREATE INDEX creator_projects_project_scope_locked_by_idx ON public.creator_projects USING btree (project_scope_locked_by);
CREATE INDEX creator_publications_channel_idx ON public.creator_publications USING btree (channel_id, created_at DESC);
CREATE INDEX creator_publications_channel_owner_fk_idx ON public.creator_publications USING btree (channel_id, owner_user_id);
CREATE INDEX creator_publications_final_publish_confirmed_by_idx ON public.creator_publications USING btree (final_publish_confirmed_by);
CREATE INDEX creator_publications_package_idx ON public.creator_publications USING btree (publish_package_id, created_at DESC);
CREATE INDEX creator_publications_package_owner_idx ON public.creator_publications USING btree (publish_package_id, project_id, owner_user_id);
CREATE INDEX creator_publications_project_idx ON public.creator_publications USING btree (owner_user_id, project_id, created_at DESC);
CREATE INDEX creator_publications_project_owner_fk_idx ON public.creator_publications USING btree (project_id, owner_user_id);
CREATE INDEX creator_publications_repost_idx ON public.creator_publications USING btree (repost_of_publication_id);
CREATE INDEX creator_publications_retry_idx ON public.creator_publications USING btree (retry_of_publication_id);
CREATE INDEX creator_publications_status_idx ON public.creator_publications USING btree (owner_user_id, status, created_at DESC);
CREATE INDEX creator_publications_variant_idx ON public.creator_publications USING btree (variant_id, created_at DESC);
CREATE INDEX creator_publications_variant_project_owner_fk_idx ON public.creator_publications USING btree (variant_id, project_id, owner_user_id);
CREATE INDEX creator_publications_video_idx ON public.creator_publications USING btree (project_id, video_id, created_at DESC);
CREATE INDEX creator_publish_packages_channel_idx ON public.creator_publish_packages USING btree (channel_id);
CREATE INDEX creator_publish_packages_channel_owner_idx ON public.creator_publish_packages USING btree (channel_id, owner_user_id);
CREATE INDEX creator_publish_packages_human_reviewed_by_idx ON public.creator_publish_packages USING btree (human_reviewed_by);
CREATE INDEX creator_publish_packages_latest_qa_owner_idx ON public.creator_publish_packages USING btree (qa_report_id, project_id, owner_user_id);
CREATE INDEX creator_publish_packages_owner_project_idx ON public.creator_publish_packages USING btree (owner_user_id, project_id, updated_at DESC);
CREATE INDEX creator_publish_packages_platform_locked_by_idx ON public.creator_publish_packages USING btree (platform_locked_by);
CREATE INDEX creator_publish_packages_presentation_idx ON public.creator_publish_packages USING btree (presentation_id);
CREATE INDEX creator_publish_packages_presentation_owner_idx ON public.creator_publish_packages USING btree (presentation_id, project_id, owner_user_id);
CREATE INDEX creator_publish_packages_qa_idx ON public.creator_publish_packages USING btree (qa_report_id);
CREATE INDEX creator_publish_packages_release_locked_by_idx ON public.creator_publish_packages USING btree (release_locked_by);
CREATE INDEX creator_publish_packages_variant_idx ON public.creator_publish_packages USING btree (variant_id);
CREATE INDEX creator_publish_packages_variant_owner_idx ON public.creator_publish_packages USING btree (variant_id, project_id, owner_user_id);
CREATE INDEX creator_publish_packages_video_idx ON public.creator_publish_packages USING btree (project_id, video_id);
CREATE INDEX creator_qa_reports_artifact_owner_idx ON public.creator_qa_reports USING btree (report_artifact_id, project_id, owner_user_id);
CREATE INDEX creator_qa_reports_owner_idx ON public.creator_qa_reports USING btree (owner_user_id, project_id);
CREATE INDEX creator_qa_reports_package_idx ON public.creator_qa_reports USING btree (publish_package_id, package_revision, created_at DESC);
CREATE INDEX creator_qa_reports_package_owner_idx ON public.creator_qa_reports USING btree (publish_package_id, project_id, owner_user_id);
CREATE INDEX creator_research_sources_freshness_idx ON public.creator_research_sources USING btree (owner_user_id, is_stale, revalidation_required, last_checked_at);
CREATE INDEX creator_research_sources_owner_project_idx ON public.creator_research_sources USING btree (owner_user_id, project_id, updated_at DESC);
CREATE INDEX creator_variant_tracks_language_idx ON public.creator_variant_language_tracks USING btree (language_track_id);
CREATE INDEX creator_variant_tracks_language_owner_idx ON public.creator_variant_language_tracks USING btree (language_track_id, project_id, owner_user_id);
CREATE INDEX creator_variant_tracks_owner_idx ON public.creator_variant_language_tracks USING btree (owner_user_id, project_id);
CREATE INDEX creator_variant_tracks_variant_owner_idx ON public.creator_variant_language_tracks USING btree (variant_id, project_id, owner_user_id);
CREATE INDEX creator_variants_project_idx ON public.creator_variants USING btree (owner_user_id, project_id, updated_at DESC);
CREATE INDEX creator_variants_video_idx ON public.creator_variants USING btree (project_id, video_id);
CREATE INDEX creator_variants_visual_master_idx ON public.creator_variants USING btree (visual_master_id);
CREATE INDEX creator_variants_visual_master_owner_idx ON public.creator_variants USING btree (visual_master_id, project_id, owner_user_id);
CREATE INDEX creator_video_workspaces_owner_updated_idx ON public.creator_video_workspaces USING btree (owner_user_id, updated_at DESC);
CREATE INDEX creator_visual_masters_edit_plan_locked_by_idx ON public.creator_visual_masters USING btree (edit_plan_locked_by);
CREATE INDEX creator_visual_masters_master_render_locked_by_idx ON public.creator_visual_masters USING btree (master_render_locked_by);
CREATE INDEX creator_visual_masters_owner_project_idx ON public.creator_visual_masters USING btree (owner_user_id, project_id, updated_at DESC);
CREATE INDEX creator_visual_masters_visual_locked_by_idx ON public.creator_visual_masters USING btree (visual_locked_by);
CREATE INDEX creator_visual_projection_segment_owner_idx ON public.creator_visual_segment_projections USING btree (visual_segment_id, project_id, owner_user_id);
CREATE INDEX creator_visual_projection_track_owner_idx ON public.creator_visual_segment_projections USING btree (language_track_id, project_id, owner_user_id);
CREATE INDEX creator_visual_projections_owner_idx ON public.creator_visual_segment_projections USING btree (owner_user_id, project_id);
CREATE INDEX creator_visual_projections_track_idx ON public.creator_visual_segment_projections USING btree (language_track_id, start_ms);
CREATE INDEX creator_visual_segments_master_idx ON public.creator_visual_segments USING btree (visual_master_id, sequence_no);
CREATE INDEX creator_visual_segments_master_owner_idx ON public.creator_visual_segments USING btree (visual_master_id, project_id, owner_user_id);
CREATE INDEX creator_visual_segments_owner_idx ON public.creator_visual_segments USING btree (owner_user_id, project_id);
CREATE INDEX idx_character_names_name ON public.character_names USING btree (name);
CREATE INDEX idx_game_versions_game_start ON public.game_versions USING btree (game_id, start_date DESC);
CREATE INDEX idx_mechanisms_game_id ON public.mechanisms USING btree (game_id);
CREATE INDEX idx_mechanisms_type_source ON public.mechanisms USING btree (mechanism_type, source_kind);
CREATE INDEX idx_parties_game_summary ON public.parties USING btree (game_id, summary);
CREATE INDEX idx_party_members_character ON public.party_members USING btree (character_id);
CREATE INDEX idx_resource_relations_entity ON public.resource_relations USING btree (entity_type, entity_id);
CREATE INDEX idx_version_acquisitions_character_id ON public.version_acquisitions USING btree (character_id);
CREATE INDEX idx_version_acquisitions_version_id ON public.version_acquisitions USING btree (version_id);
CREATE INDEX idx_version_banners_character ON public.version_banners USING btree (character_id);
CREATE INDEX ix_characters_release_date ON public.characters USING btree (release_date DESC NULLS LAST);
CREATE UNIQUE INDEX creator_language_tracks_one_source_per_project_idx ON public.creator_language_tracks USING btree (project_id, owner_user_id) WHERE is_source;
CREATE UNIQUE INDEX creator_manual_publication_request_idx ON public.creator_publications USING btree (owner_user_id, ((metadata ->> 'requestId'::text))) WHERE ((metadata ->> 'recordSource'::text) = 'external_manual'::text);
CREATE UNIQUE INDEX nexus_ai_one_active ON gucc_private.nexus_ai_content USING btree (content_key) WHERE (state = 'active'::text);
CREATE UNIQUE INDEX resource_relations_notion_character_kind_uidx ON public.resource_relations USING btree (entity_type, entity_id, relation_type, source_sheet) WHERE ((entity_type = 'character'::text) AND (source_sheet = 'notion_ai_archive'::text));
CREATE UNIQUE INDEX resource_relations_notion_party_kind_uidx ON public.resource_relations USING btree (entity_type, entity_id, relation_type, source_sheet) WHERE ((entity_type = 'party'::text) AND (source_sheet = 'notion_ai_archive'::text));
CREATE UNIQUE INDEX ux_resource_relations_basic ON public.resource_relations USING btree (resource_id, entity_type, entity_id, relation_type);
CREATE UNIQUE INDEX ux_resources_url ON public.resources USING btree (url);

ALTER TABLE gucc_private.aura_discoveries ADD CONSTRAINT aura_discoveries_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE gucc_private.character_status_verifications ADD CONSTRAINT character_status_verifications_character_id_fkey FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE;
ALTER TABLE gucc_private.character_status_verifications ADD CONSTRAINT character_status_verifications_verified_by_fkey FOREIGN KEY (verified_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE gucc_private.nexus_action_candidates ADD CONSTRAINT nexus_action_candidates_game_key_fkey FOREIGN KEY (game_key) REFERENCES game_play_policies(game_key) ON DELETE SET NULL;
ALTER TABLE gucc_private.nexus_action_candidates ADD CONSTRAINT nexus_action_candidates_resource_id_fkey FOREIGN KEY (resource_id) REFERENCES resources(id) ON DELETE SET NULL;
ALTER TABLE gucc_private.nexus_research_chats ADD CONSTRAINT nexus_research_chats_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES app_users(user_id);
ALTER TABLE public.app_users ADD CONSTRAINT app_users_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.character_build_guides ADD CONSTRAINT character_build_guides_character_id_fkey FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE;
ALTER TABLE public.character_evaluations ADD CONSTRAINT character_evaluations_character_id_fkey FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE;
ALTER TABLE public.character_names ADD CONSTRAINT character_names_character_id_fkey FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE;
ALTER TABLE public.character_progress ADD CONSTRAINT character_progress_character_id_fkey FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE;
ALTER TABLE public.characters ADD CONSTRAINT characters_game_id_fkey FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;
ALTER TABLE public.creator_asset_coverage ADD CONSTRAINT creator_asset_coverage_asset_owner_fkey FOREIGN KEY (asset_id, project_id, owner_user_id) REFERENCES creator_assets(asset_id, project_id, owner_user_id) ON DELETE SET NULL (asset_id);
ALTER TABLE public.creator_asset_coverage ADD CONSTRAINT creator_asset_coverage_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_asset_coverage ADD CONSTRAINT creator_asset_coverage_project_owner_fkey FOREIGN KEY (project_id, owner_user_id) REFERENCES creator_projects(project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_asset_coverage ADD CONSTRAINT creator_asset_coverage_segment_owner_fkey FOREIGN KEY (visual_segment_id, project_id, owner_user_id) REFERENCES creator_visual_segments(visual_segment_id, project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_assets ADD CONSTRAINT creator_assets_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_assets ADD CONSTRAINT creator_assets_project_owner_fkey FOREIGN KEY (project_id, owner_user_id) REFERENCES creator_projects(project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_channels ADD CONSTRAINT creator_channels_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_channels ADD CONSTRAINT creator_channels_platform_id_fkey FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE RESTRICT;
ALTER TABLE public.creator_deliverable_records ADD CONSTRAINT creator_deliverable_records_project_id_video_id_fkey FOREIGN KEY (project_id, video_id) REFERENCES creator_video_workspaces(project_id, video_id) ON DELETE RESTRICT;
ALTER TABLE public.creator_deliverable_versions ADD CONSTRAINT creator_deliverable_versions_project_id_video_id_fkey FOREIGN KEY (project_id, video_id) REFERENCES creator_video_workspaces(project_id, video_id) ON DELETE RESTRICT;
ALTER TABLE public.creator_devices ADD CONSTRAINT creator_devices_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_file_locations ADD CONSTRAINT creator_file_locations_device_owner_fkey FOREIGN KEY (owner_user_id, device_id) REFERENCES creator_devices(owner_user_id, device_id) ON DELETE CASCADE;
ALTER TABLE public.creator_file_locations ADD CONSTRAINT creator_file_locations_logical_owner_fkey FOREIGN KEY (logical_file_id, project_id, owner_user_id) REFERENCES creator_project_files(id, project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_file_locations ADD CONSTRAINT creator_file_locations_project_owner_fkey FOREIGN KEY (project_id, owner_user_id) REFERENCES creator_projects(project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_language_tracks ADD CONSTRAINT creator_language_tracks_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_language_tracks ADD CONSTRAINT creator_language_tracks_project_owner_fkey FOREIGN KEY (project_id, owner_user_id) REFERENCES creator_projects(project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_language_tracks ADD CONSTRAINT creator_language_tracks_script_locked_by_fkey FOREIGN KEY (script_locked_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.creator_language_tracks ADD CONSTRAINT creator_language_tracks_voice_timeline_locked_by_fkey FOREIGN KEY (voice_timeline_locked_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.creator_learnings ADD CONSTRAINT creator_learnings_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_learnings ADD CONSTRAINT creator_learnings_project_owner_fkey FOREIGN KEY (project_id, owner_user_id) REFERENCES creator_projects(project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_learnings ADD CONSTRAINT creator_learnings_report_owner_fkey FOREIGN KEY (performance_report_id, project_id, owner_user_id) REFERENCES creator_performance_reports(performance_report_id, project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_learnings ADD CONSTRAINT creator_learnings_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.creator_learnings ADD CONSTRAINT creator_learnings_supersedes_learning_id_fkey FOREIGN KEY (supersedes_learning_id) REFERENCES creator_learnings(learning_id) ON DELETE SET NULL;
ALTER TABLE public.creator_os_publish_drafts ADD CONSTRAINT creator_os_publish_drafts_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id);
ALTER TABLE public.creator_os_publish_drafts ADD CONSTRAINT creator_os_publish_drafts_project_id_fkey FOREIGN KEY (project_id) REFERENCES creator_projects(project_id);
ALTER TABLE public.creator_os_workspace_snapshots ADD CONSTRAINT creator_os_snapshot_canonical_project_fk FOREIGN KEY (project_id, owner_user_id) REFERENCES creator_projects(project_id, owner_user_id) ON DELETE RESTRICT;
ALTER TABLE public.creator_os_workspace_snapshots ADD CONSTRAINT creator_os_workspace_snapshots_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_performance_reports ADD CONSTRAINT creator_performance_reports_artifact_owner_fkey FOREIGN KEY (report_artifact_id, project_id, owner_user_id) REFERENCES creator_project_files(id, project_id, owner_user_id) ON DELETE SET NULL (report_artifact_id);
ALTER TABLE public.creator_performance_reports ADD CONSTRAINT creator_performance_reports_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_performance_reports ADD CONSTRAINT creator_performance_reports_project_owner_fkey FOREIGN KEY (project_id, owner_user_id) REFERENCES creator_projects(project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_performance_reports ADD CONSTRAINT creator_performance_reports_publication_owner_fkey FOREIGN KEY (publication_id, project_id, owner_user_id) REFERENCES creator_publications(publication_id, project_id, owner_user_id) ON DELETE SET NULL (publication_id);
ALTER TABLE public.creator_performance_reports ADD CONSTRAINT creator_performance_reports_variant_owner_fkey FOREIGN KEY (variant_id, project_id, owner_user_id) REFERENCES creator_variants(variant_id, project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_platform_presentations ADD CONSTRAINT creator_platform_presentations_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_platform_presentations ADD CONSTRAINT creator_platform_presentations_platform_id_fkey FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE RESTRICT;
ALTER TABLE public.creator_platform_presentations ADD CONSTRAINT creator_presentations_thumbnail_owner_fkey FOREIGN KEY (thumbnail_artifact_id, project_id, owner_user_id) REFERENCES creator_project_files(id, project_id, owner_user_id) ON DELETE SET NULL (thumbnail_artifact_id);
ALTER TABLE public.creator_platform_presentations ADD CONSTRAINT creator_presentations_variant_owner_fkey FOREIGN KEY (variant_id, project_id, owner_user_id) REFERENCES creator_variants(variant_id, project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_project_events ADD CONSTRAINT creator_project_events_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_project_events ADD CONSTRAINT creator_project_events_project_owner_fkey FOREIGN KEY (project_id, owner_user_id) REFERENCES creator_projects(project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_project_files ADD CONSTRAINT creator_project_files_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_project_files ADD CONSTRAINT creator_project_files_project_owner_fkey FOREIGN KEY (project_id, owner_user_id) REFERENCES creator_projects(project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_project_releases ADD CONSTRAINT creator_project_releases_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_project_releases ADD CONSTRAINT creator_project_releases_platform_id_fkey FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE SET NULL;
ALTER TABLE public.creator_project_releases ADD CONSTRAINT creator_project_releases_project_owner_fkey FOREIGN KEY (project_id, owner_user_id) REFERENCES creator_projects(project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_projects ADD CONSTRAINT creator_projects_evidence_locked_by_fkey FOREIGN KEY (evidence_locked_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.creator_projects ADD CONSTRAINT creator_projects_game_id_fkey FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE SET NULL;
ALTER TABLE public.creator_projects ADD CONSTRAINT creator_projects_master_script_locked_by_fkey FOREIGN KEY (master_script_locked_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.creator_projects ADD CONSTRAINT creator_projects_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_projects ADD CONSTRAINT creator_projects_project_scope_locked_by_fkey FOREIGN KEY (project_scope_locked_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.creator_publication_metric_snapshots ADD CONSTRAINT creator_metric_snapshots_publication_owner_fkey FOREIGN KEY (publication_id, project_id, owner_user_id) REFERENCES creator_publications(publication_id, project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_publication_metric_snapshots ADD CONSTRAINT creator_publication_metric_snapshots_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_publications ADD CONSTRAINT creator_publications_channel_owner_fkey FOREIGN KEY (channel_id, owner_user_id) REFERENCES creator_channels(channel_id, owner_user_id) ON DELETE RESTRICT;
ALTER TABLE public.creator_publications ADD CONSTRAINT creator_publications_final_publish_confirmed_by_fkey FOREIGN KEY (final_publish_confirmed_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.creator_publications ADD CONSTRAINT creator_publications_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_publications ADD CONSTRAINT creator_publications_package_owner_fkey FOREIGN KEY (publish_package_id, project_id, owner_user_id) REFERENCES creator_publish_packages(publish_package_id, project_id, owner_user_id) ON DELETE RESTRICT;
ALTER TABLE public.creator_publications ADD CONSTRAINT creator_publications_project_owner_fkey FOREIGN KEY (project_id, owner_user_id) REFERENCES creator_projects(project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_publications ADD CONSTRAINT creator_publications_repost_of_publication_id_fkey FOREIGN KEY (repost_of_publication_id) REFERENCES creator_publications(publication_id) ON DELETE SET NULL;
ALTER TABLE public.creator_publications ADD CONSTRAINT creator_publications_retry_of_publication_id_fkey FOREIGN KEY (retry_of_publication_id) REFERENCES creator_publications(publication_id) ON DELETE SET NULL;
ALTER TABLE public.creator_publications ADD CONSTRAINT creator_publications_variant_project_owner_fkey FOREIGN KEY (variant_id, project_id, owner_user_id) REFERENCES creator_variants(variant_id, project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_publications ADD CONSTRAINT creator_publications_video_fkey FOREIGN KEY (project_id, video_id) REFERENCES creator_video_workspaces(project_id, video_id) ON DELETE RESTRICT;
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_channel_owner_fkey FOREIGN KEY (channel_id, owner_user_id) REFERENCES creator_channels(channel_id, owner_user_id) ON DELETE RESTRICT;
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_human_reviewed_by_fkey FOREIGN KEY (human_reviewed_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_latest_qa_owner_fkey FOREIGN KEY (qa_report_id, project_id, owner_user_id) REFERENCES creator_qa_reports(qa_report_id, project_id, owner_user_id) ON DELETE SET NULL (qa_report_id);
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_platform_locked_by_fkey FOREIGN KEY (platform_locked_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_presentation_owner_fkey FOREIGN KEY (presentation_id, project_id, owner_user_id) REFERENCES creator_platform_presentations(presentation_id, project_id, owner_user_id) ON DELETE RESTRICT;
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_project_owner_fkey FOREIGN KEY (project_id, owner_user_id) REFERENCES creator_projects(project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_release_locked_by_fkey FOREIGN KEY (release_locked_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_variant_owner_fkey FOREIGN KEY (variant_id, project_id, owner_user_id) REFERENCES creator_variants(variant_id, project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_publish_packages ADD CONSTRAINT creator_publish_packages_video_fkey FOREIGN KEY (project_id, video_id) REFERENCES creator_video_workspaces(project_id, video_id) ON DELETE RESTRICT;
ALTER TABLE public.creator_qa_reports ADD CONSTRAINT creator_qa_reports_artifact_owner_fkey FOREIGN KEY (report_artifact_id, project_id, owner_user_id) REFERENCES creator_project_files(id, project_id, owner_user_id) ON DELETE SET NULL (report_artifact_id);
ALTER TABLE public.creator_qa_reports ADD CONSTRAINT creator_qa_reports_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_qa_reports ADD CONSTRAINT creator_qa_reports_package_owner_fkey FOREIGN KEY (publish_package_id, project_id, owner_user_id) REFERENCES creator_publish_packages(publish_package_id, project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_research_sources ADD CONSTRAINT creator_research_sources_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_research_sources ADD CONSTRAINT creator_research_sources_project_owner_fkey FOREIGN KEY (project_id, owner_user_id) REFERENCES creator_projects(project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_variant_language_tracks ADD CONSTRAINT creator_variant_language_tracks_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_variant_language_tracks ADD CONSTRAINT creator_variant_tracks_language_owner_fkey FOREIGN KEY (language_track_id, project_id, owner_user_id) REFERENCES creator_language_tracks(language_track_id, project_id, owner_user_id) ON DELETE RESTRICT;
ALTER TABLE public.creator_variant_language_tracks ADD CONSTRAINT creator_variant_tracks_variant_owner_fkey FOREIGN KEY (variant_id, project_id, owner_user_id) REFERENCES creator_variants(variant_id, project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_variants ADD CONSTRAINT creator_variants_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_variants ADD CONSTRAINT creator_variants_project_owner_fkey FOREIGN KEY (project_id, owner_user_id) REFERENCES creator_projects(project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_variants ADD CONSTRAINT creator_variants_video_fkey FOREIGN KEY (project_id, video_id) REFERENCES creator_video_workspaces(project_id, video_id) ON DELETE RESTRICT;
ALTER TABLE public.creator_variants ADD CONSTRAINT creator_variants_visual_master_owner_fkey FOREIGN KEY (visual_master_id, project_id, owner_user_id) REFERENCES creator_visual_masters(visual_master_id, project_id, owner_user_id) ON DELETE RESTRICT;
ALTER TABLE public.creator_video_workspaces ADD CONSTRAINT creator_video_workspaces_project_id_fkey FOREIGN KEY (project_id) REFERENCES creator_projects(project_id) ON DELETE RESTRICT;
ALTER TABLE public.creator_visual_masters ADD CONSTRAINT creator_visual_masters_edit_plan_locked_by_fkey FOREIGN KEY (edit_plan_locked_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.creator_visual_masters ADD CONSTRAINT creator_visual_masters_master_render_locked_by_fkey FOREIGN KEY (master_render_locked_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.creator_visual_masters ADD CONSTRAINT creator_visual_masters_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_visual_masters ADD CONSTRAINT creator_visual_masters_project_owner_fkey FOREIGN KEY (project_id, owner_user_id) REFERENCES creator_projects(project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_visual_masters ADD CONSTRAINT creator_visual_masters_visual_locked_by_fkey FOREIGN KEY (visual_locked_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.creator_visual_segment_projections ADD CONSTRAINT creator_visual_projection_segment_owner_fkey FOREIGN KEY (visual_segment_id, project_id, owner_user_id) REFERENCES creator_visual_segments(visual_segment_id, project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_visual_segment_projections ADD CONSTRAINT creator_visual_projection_track_owner_fkey FOREIGN KEY (language_track_id, project_id, owner_user_id) REFERENCES creator_language_tracks(language_track_id, project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_visual_segment_projections ADD CONSTRAINT creator_visual_segment_projections_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.creator_visual_segments ADD CONSTRAINT creator_visual_segments_master_owner_fkey FOREIGN KEY (visual_master_id, project_id, owner_user_id) REFERENCES creator_visual_masters(visual_master_id, project_id, owner_user_id) ON DELETE CASCADE;
ALTER TABLE public.creator_visual_segments ADD CONSTRAINT creator_visual_segments_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.game_play_policies ADD CONSTRAINT game_play_policies_game_id_fkey FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE SET NULL;
ALTER TABLE public.game_status ADD CONSTRAINT game_status_game_id_fkey FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;
ALTER TABLE public.game_versions ADD CONSTRAINT game_versions_game_id_fkey FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;
ALTER TABLE public.mechanisms ADD CONSTRAINT mechanisms_game_id_fkey FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE SET NULL;
ALTER TABLE public.parties ADD CONSTRAINT parties_game_id_fkey FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;
ALTER TABLE public.party_members ADD CONSTRAINT party_members_character_id_fkey FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL;
ALTER TABLE public.party_members ADD CONSTRAINT party_members_party_id_fkey FOREIGN KEY (party_id) REFERENCES parties(id) ON DELETE CASCADE;
ALTER TABLE public.resource_relations ADD CONSTRAINT resource_relations_resource_id_fkey FOREIGN KEY (resource_id) REFERENCES resources(id) ON DELETE CASCADE;
ALTER TABLE public.version_acquisitions ADD CONSTRAINT version_acquisitions_character_id_fkey FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL;
ALTER TABLE public.version_acquisitions ADD CONSTRAINT version_acquisitions_version_id_fkey FOREIGN KEY (version_id) REFERENCES game_versions(id) ON DELETE CASCADE;
ALTER TABLE public.version_banners ADD CONSTRAINT version_banners_character_id_fkey FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL;
ALTER TABLE public.version_banners ADD CONSTRAINT version_banners_version_id_fkey FOREIGN KEY (version_id) REFERENCES game_versions(id) ON DELETE CASCADE;

CREATE VIEW public.v_character_overview AS  SELECT c.id AS character_id,
    g.title AS game_title,
    g.short_code AS game_short_code,
    c.name AS character_name,
    c.element,
    c.profession,
    c.sex,
    c.rarity,
    c.note AS character_note,
    cp.research_status,
    cp.build_status,
    cp.progress_note AS research_note,
    ce.like_level,
    ce.role_type,
    ce.power_rank,
    ce.note AS evaluation_note,
    c.created_at,
    c.updated_at,
    c.full_name AS character_full_name
   FROM (((characters c
     JOIN games g ON ((g.id = c.game_id)))
     LEFT JOIN character_progress cp ON ((cp.character_id = c.id)))
     LEFT JOIN character_evaluations ce ON (((ce.character_id = c.id) AND (ce.context = 'current'::text))));
CREATE VIEW public.v_character_progress_overview AS  WITH character_resource_links AS (
         SELECT rr.entity_id AS character_id,
            string_agg(DISTINCT r.url, '
'::text) FILTER (WHERE ((rr.relation_type = 'official_profile'::text) OR (r.resource_type = 'character_profile'::text) OR (rr.source_field = 'CHARACTER'::text))) AS official_profile_urls,
            string_agg(DISTINCT r.url, '
'::text) FILTER (WHERE ((rr.relation_type = 'research'::text) OR (r.resource_type = 'character_research'::text) OR (rr.source_field = '先行研究'::text))) AS research_urls
           FROM (resource_relations rr
             JOIN resources r ON ((r.id = rr.resource_id)))
          WHERE (rr.entity_type = 'character'::text)
          GROUP BY rr.entity_id
        )
 SELECT g.title AS game_title,
    c.name AS character_name,
    cp.research_status,
    cp.build_status,
    cp.progress_note,
    crl.official_profile_urls,
    crl.research_urls,
    c.element,
    c.profession,
    c.full_name AS character_full_name
   FROM (((characters c
     JOIN games g ON ((g.id = c.game_id)))
     LEFT JOIN character_progress cp ON ((cp.character_id = c.id)))
     LEFT JOIN character_resource_links crl ON ((crl.character_id = c.id)));
CREATE VIEW public.v_party_overview AS  SELECT g.short_code AS game_short_code,
    g.code AS game_code,
    g.title AS game_title,
    p.id AS party_id,
    p.summary,
    p.party_type,
    p.status,
    p.hold_status,
    p.description,
    string_agg(((((pm.slot_no)::text || '. '::text) || COALESCE(c.name, pm.member_name_raw)) || COALESCE((('['::text || pm.member_role) || ']'::text), ''::text)), ' / '::text ORDER BY pm.slot_no) AS members,
    p.created_at,
    p.updated_at
   FROM (((parties p
     JOIN games g ON ((g.id = p.game_id)))
     LEFT JOIN party_members pm ON ((pm.party_id = p.id)))
     LEFT JOIN characters c ON ((c.id = pm.character_id)))
  GROUP BY g.short_code, g.code, g.title, p.id, p.summary, p.party_type, p.status, p.hold_status, p.description, p.created_at, p.updated_at;
CREATE VIEW public.v_platform_resource_overview AS  SELECT p.name AS platform_name,
    r.resource_type,
    r.title AS resource_title,
    r.url,
    r.note AS resource_note,
    r.source,
    rr.entity_type,
    rr.relation_type,
    rr.source_sheet,
    rr.source_field,
    r.created_at AS resource_created_at,
    rr.created_at AS relation_created_at
   FROM ((resources r
     JOIN resource_relations rr ON ((r.id = rr.resource_id)))
     LEFT JOIN platforms p ON ((p.id = rr.entity_id)))
  WHERE (rr.entity_type = 'platform'::text);

CREATE TRIGGER creator_archive_state_guard BEFORE INSERT OR UPDATE OF current_state, project_data ON public.creator_projects FOR EACH ROW EXECUTE FUNCTION guard_creator_archive_state_transition();
CREATE TRIGGER creator_deliverable_version_history AFTER INSERT OR UPDATE ON public.creator_deliverable_records FOR EACH ROW EXECUTE FUNCTION gucc_private.creator_workspace_version_history();
CREATE TRIGGER creator_workspace_publication_receipts AFTER INSERT OR UPDATE ON public.creator_os_publish_drafts FOR EACH ROW EXECUTE FUNCTION gucc_private.creator_workspace_publication_receipts();
CREATE TRIGGER creator_workspace_snapshot_videos BEFORE INSERT OR UPDATE ON public.creator_os_workspace_snapshots FOR EACH ROW EXECUTE FUNCTION gucc_private.creator_workspace_snapshot_videos();
CREATE TRIGGER orbit_four_seat_guard BEFORE INSERT OR UPDATE OF play_tier, game_key ON public.game_play_policies FOR EACH ROW EXECUTE FUNCTION orbit_four_seat_guard();
CREATE TRIGGER trg_app_users_touch_updated_at BEFORE UPDATE ON public.app_users FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_character_evaluations_touch_updated_at BEFORE UPDATE ON public.character_evaluations FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_character_names_touch_updated_at BEFORE UPDATE ON public.character_names FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_character_progress_touch_updated_at BEFORE UPDATE ON public.character_progress FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_characters_touch_updated_at BEFORE UPDATE ON public.characters FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_asset_coverage_touch_updated_at BEFORE UPDATE ON public.creator_asset_coverage FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_assets_touch_updated_at BEFORE UPDATE ON public.creator_assets FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_channels_touch_updated_at BEFORE UPDATE ON public.creator_channels FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_devices_touch_updated_at BEFORE UPDATE ON public.creator_devices FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_file_locations_touch_updated_at BEFORE UPDATE ON public.creator_file_locations FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_human_gate_context_reset AFTER INSERT ON public.creator_project_events FOR EACH ROW WHEN ((new.event_type = 'GLOBAL_HUMAN_GATE_CHANGED'::text)) EXECUTE FUNCTION app_reset_creator_human_action_after_event();
CREATE TRIGGER trg_creator_language_tracks_global_lock_guard BEFORE UPDATE ON public.creator_language_tracks FOR EACH ROW EXECUTE FUNCTION app_guard_creator_language_track_locks();
CREATE TRIGGER trg_creator_language_tracks_touch_updated_at BEFORE UPDATE ON public.creator_language_tracks FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_learning_human_context_reset AFTER UPDATE OF status ON public.creator_learnings FOR EACH ROW WHEN ((new.status IS DISTINCT FROM old.status)) EXECUTE FUNCTION app_reset_creator_human_action_after_learning();
CREATE TRIGGER trg_creator_learnings_human_review_guard BEFORE UPDATE ON public.creator_learnings FOR EACH ROW EXECUTE FUNCTION app_guard_creator_learning_review();
CREATE TRIGGER trg_creator_learnings_touch_updated_at BEFORE UPDATE ON public.creator_learnings FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_performance_reports_touch_updated_at BEFORE UPDATE ON public.creator_performance_reports FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_platform_presentations_touch_updated_at BEFORE UPDATE ON public.creator_platform_presentations FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_presentations_invalidate_packages AFTER DELETE OR UPDATE ON public.creator_platform_presentations FOR EACH ROW EXECUTE FUNCTION app_invalidate_creator_package_dependencies();
CREATE TRIGGER trg_creator_presentations_package_lock_guard BEFORE DELETE OR UPDATE ON public.creator_platform_presentations FOR EACH ROW EXECUTE FUNCTION app_guard_creator_presentation_dependencies();
CREATE TRIGGER trg_creator_project_files_global_invalidation AFTER INSERT OR DELETE OR UPDATE ON public.creator_project_files FOR EACH ROW EXECUTE FUNCTION app_invalidate_creator_global_dependents();
CREATE TRIGGER trg_creator_project_files_scope_guard BEFORE INSERT OR UPDATE OF project_id, owner_user_id, artifact_scope_type, artifact_scope_id ON public.creator_project_files FOR EACH ROW EXECUTE FUNCTION app_guard_creator_artifact_scope();
CREATE TRIGGER trg_creator_project_files_touch_updated_at BEFORE UPDATE ON public.creator_project_files FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_project_releases_touch_updated_at BEFORE UPDATE ON public.creator_project_releases FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_projects_global_lock_guard BEFORE UPDATE ON public.creator_projects FOR EACH ROW EXECUTE FUNCTION app_guard_creator_project_global_locks();
CREATE TRIGGER trg_creator_projects_prune_files AFTER INSERT OR UPDATE OF project_data ON public.creator_projects FOR EACH ROW EXECUTE FUNCTION app_prune_creator_project_files();
CREATE TRIGGER trg_creator_projects_sync_game BEFORE INSERT OR UPDATE OF game ON public.creator_projects FOR EACH ROW EXECUTE FUNCTION app_sync_creator_project_game();
CREATE TRIGGER trg_creator_projects_touch_updated_at BEFORE UPDATE ON public.creator_projects FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_publications_distribution_gate BEFORE INSERT OR UPDATE ON public.creator_publications FOR EACH ROW EXECUTE FUNCTION app_guard_creator_publication();
CREATE TRIGGER trg_creator_publications_touch_updated_at BEFORE UPDATE ON public.creator_publications FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_publish_packages_gate_guard BEFORE UPDATE ON public.creator_publish_packages FOR EACH ROW EXECUTE FUNCTION app_guard_creator_publish_package();
CREATE TRIGGER trg_creator_publish_packages_touch_updated_at BEFORE UPDATE ON public.creator_publish_packages FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_qa_reports_apply AFTER INSERT ON public.creator_qa_reports FOR EACH ROW EXECUTE FUNCTION app_apply_creator_qa_report();
CREATE TRIGGER trg_creator_releases_sync_platform BEFORE INSERT OR UPDATE OF platform ON public.creator_project_releases FOR EACH ROW EXECUTE FUNCTION app_sync_creator_release_platform();
CREATE TRIGGER trg_creator_research_sources_touch_updated_at BEFORE UPDATE ON public.creator_research_sources FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_variant_language_tracks_touch_updated_at BEFORE UPDATE ON public.creator_variant_language_tracks FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_variant_tracks_invalidate_packages AFTER INSERT OR DELETE OR UPDATE ON public.creator_variant_language_tracks FOR EACH ROW EXECUTE FUNCTION app_invalidate_creator_package_dependencies();
CREATE TRIGGER trg_creator_variant_tracks_package_lock_guard BEFORE INSERT OR DELETE OR UPDATE ON public.creator_variant_language_tracks FOR EACH ROW EXECUTE FUNCTION app_guard_creator_variant_dependencies();
CREATE TRIGGER trg_creator_variants_invalidate_packages AFTER DELETE OR UPDATE ON public.creator_variants FOR EACH ROW EXECUTE FUNCTION app_invalidate_creator_package_dependencies();
CREATE TRIGGER trg_creator_variants_package_lock_guard BEFORE DELETE OR UPDATE ON public.creator_variants FOR EACH ROW EXECUTE FUNCTION app_guard_creator_variant_dependencies();
CREATE TRIGGER trg_creator_variants_touch_updated_at BEFORE UPDATE ON public.creator_variants FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_visual_masters_lock_guard BEFORE UPDATE ON public.creator_visual_masters FOR EACH ROW EXECUTE FUNCTION app_guard_creator_visual_master_locks();
CREATE TRIGGER trg_creator_visual_masters_touch_updated_at BEFORE UPDATE ON public.creator_visual_masters FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_visual_projections_invalidation AFTER INSERT OR DELETE OR UPDATE ON public.creator_visual_segment_projections FOR EACH ROW EXECUTE FUNCTION app_invalidate_creator_visual_timeline();
CREATE TRIGGER trg_creator_visual_projections_lock_guard BEFORE INSERT OR DELETE OR UPDATE ON public.creator_visual_segment_projections FOR EACH ROW EXECUTE FUNCTION app_guard_creator_visual_projection_rows();
CREATE TRIGGER trg_creator_visual_segment_projections_touch_updated_at BEFORE UPDATE ON public.creator_visual_segment_projections FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_creator_visual_segments_invalidation AFTER INSERT OR DELETE OR UPDATE ON public.creator_visual_segments FOR EACH ROW EXECUTE FUNCTION app_invalidate_creator_visual_timeline();
CREATE TRIGGER trg_creator_visual_segments_lock_guard BEFORE INSERT OR DELETE OR UPDATE ON public.creator_visual_segments FOR EACH ROW EXECUTE FUNCTION app_guard_creator_visual_timeline_rows();
CREATE TRIGGER trg_creator_visual_segments_touch_updated_at BEFORE UPDATE ON public.creator_visual_segments FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_game_status_touch_updated_at BEFORE UPDATE ON public.game_status FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_game_versions_touch_updated_at BEFORE UPDATE ON public.game_versions FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_games_touch_updated_at BEFORE UPDATE ON public.games FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_mechanisms_touch_updated_at BEFORE UPDATE ON public.mechanisms FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_parties_touch_updated_at BEFORE UPDATE ON public.parties FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_party_members_touch_updated_at BEFORE UPDATE ON public.party_members FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_platforms_touch_updated_at BEFORE UPDATE ON public.platforms FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_resource_relations_touch_updated_at BEFORE UPDATE ON public.resource_relations FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_resources_sync_metadata BEFORE INSERT OR UPDATE OF url, source, source_host, source_authority, ingested_via ON public.resources FOR EACH ROW EXECUTE FUNCTION app_sync_resource_metadata();
CREATE TRIGGER trg_resources_touch_updated_at BEFORE UPDATE ON public.resources FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();
CREATE TRIGGER trg_sync_character_release_date_from_acquisition AFTER INSERT OR UPDATE OF character_id, start_at ON public.version_acquisitions FOR EACH ROW EXECUTE FUNCTION sync_character_release_date_from_acquisition();
CREATE TRIGGER trg_sync_character_release_date_from_banner AFTER INSERT OR UPDATE OF character_id, start_at, banner_type, entry_role ON public.version_banners FOR EACH ROW EXECUTE FUNCTION sync_character_release_date_from_banner();
CREATE TRIGGER trg_version_banner_classification BEFORE INSERT OR UPDATE ON public.version_banners FOR EACH ROW EXECUTE FUNCTION normalize_version_banner_classification();
CREATE TRIGGER trg_version_banners_touch_updated_at BEFORE UPDATE ON public.version_banners FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at();

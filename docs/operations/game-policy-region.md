# GUCC authoritative game region contract

**Single source of truth:** GUCC `public.game_play_policies.server_scope`, nullable text. Allowed values: `CN` (mainland China), `GLOBAL` (international), and `NULL` (unconfirmed or inapplicable). These are the only game-level region values. Never infer from language or historical events.

The GUCC owner-authorized `app_list_game_server_scopes()` and `app_update_game_server_scope(game_key,server_scope,expected_updated_at)` RPCs provide authenticated read, CAS edit, and readback; they do not grant direct anonymous table access. The website's authenticated "辅助与维护 → 游戏区服配置" panel is the game-level editor. Its updates never change game tiers or archived events.

TaskRing no longer keeps `game_play_policies.server_scope`, no longer has an independent game region editor or synchronization job, and needs no cross-project synchronization service. It continues storing game tiers, routines, execution and historical `game_ops_tasks.server` values. New TaskRing activities accept an explicit GUCC-and-official-source-verified region in the event payload; this per-event historical context is not a replacement game-level configuration.

AI/Fairy game operations, announcements, version news, redemption codes, and Google Calendar scheduling look up the current canonical region from GUCC before region-specific actions. Ordinary TaskRing task execution must not depend on GUCC real-time availability. Preserve Auth, RLS, private user data, and past event regions.

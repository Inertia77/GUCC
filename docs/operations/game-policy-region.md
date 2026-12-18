# Game policy region contract

The authoritative field is public.game_play_policies.server_scope, nullable text with exactly CN (mainland China) or GLOBAL (international) as non-null values. Null means unconfirmed or not applicable. The API must not infer regions from language, historical records, or hard-coded game identities. Existing historical operations retain their recorded regions. New operations use the confirmed policy region; unknown regions require confirmation. Preserve authentication, RLS, ownership, and existing tiers.

GUCC and TaskRing use separate databases. Authorized maintenance must compare both policies by game_key, update only the confirmed region and read both back. Report differences rather than silently choosing a side. Do not expose service credentials to a browser. TaskRing's configuration UI edits only its own authenticated policy; cross-project synchronization requires the authorized maintenance workflow.

Production migrations are managed separately; this contract does not include personal region assignments or production data.

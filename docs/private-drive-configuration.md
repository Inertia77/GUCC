# Private Drive configuration

The public GUCC source must not contain a real folder ID, OAuth credentials or a private Drive link.

- Browser: use the creator panel's local Drive directory configuration. The ID is stored in this browser's localStorage; access is still enforced by Google Drive and Supabase. This is not encrypted storage or an authorization grant. Existing project root metadata is preserved. No new default folder is guessed.
- Local archive: existing authorized OAuth configuration is reused. To authorize a root on a fresh machine, set the environment variable GUCC_DRIVE_ROOT_FOLDER_ID to your authorized folder ID before running the OAuth setup. OAuth configuration is stored outside the repository. The publisher uses the folder actually recorded in that authorization file; if missing, only local archive generation is available. No service-role key or expanded Drive scope is required.
- Do not put personal links, folder IDs, tokens or local OAuth files in tracked files or CI logs.
- Migration staging only: complete regression and authorized end-to-end checks before deployment.

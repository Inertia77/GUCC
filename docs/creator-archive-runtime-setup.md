> 先按 [私有 Drive 配置](private-drive-configuration.md) 在本机设置归档目录。严禁提交 OAuth 凭据和真实目录标识。

# Creator Archive Runtime Setup (Windows)

Status: **IMPLEMENTED / ACTIVE** for the GUCC Google Drive Lightweight Project Archive.

This is the existing runtime/setup path, not a future architecture placeholder. Google Drive remains a lightweight project archive only; large media stays Local-first.

## Prerequisite

In one Google Cloud project:

- Enable Google Drive API.
- Create an OAuth 2.0 Client ID for a **Desktop app**. Use its Client ID as `GUCC_GOOGLE_CLIENT_ID`.
- Keep the OAuth client secret / refresh token out of Git and logs.

Only if setup reports that the existing GUCC root is not accessible with `drive.file` (403/404), also enable Google Picker API and prepare:

- `GUCC_GOOGLE_PICKER_API_KEY`: API key from **Google Cloud Console → APIs & Services → Credentials**.
- `GUCC_GOOGLE_APP_ID`: the Cloud **project number** from **IAM & Admin → Settings**.

Picker variables are not required when the configured GUCC root probe already succeeds.

## PowerShell

```powershell
$env:GUCC_DRIVE_ROOT_FOLDER_ID = "<authorized folder ID>"
$env:GUCC_GOOGLE_CLIENT_ID = "<OAuth Desktop Client ID>"
npm run creator:archive -- --setup-drive
```

If the command asks for Picker authorization after a 403/404:

```powershell
$env:GUCC_GOOGLE_PICKER_API_KEY = "<API key>"
$env:GUCC_GOOGLE_APP_ID = "<Cloud project number>"
npm run creator:archive -- --setup-drive
```

Select the existing **GUCC Creator Projects** folder only. Choose the same folder as the value of `GUCC_DRIVE_ROOT_FOLDER_ID` on this computer.

Successful setup prints the `drive.file` scope, confirms root authorization, and saves the local OAuth config at:

`%USERPROFILE%\.gucc\creator-archive-google-oauth.json`

Do not commit or print that file. GUCC Archive uploads lightweight `.md/.json/.srt/.csv/.txt/.vtt` knowledge files only; media files are never part of the Archive package.

## Re-authorize / revoke

To re-authorize, revoke the app grant in your Google Account, remove the local OAuth config, then run `--setup-drive` again. Keep the config after successful field acceptance for normal future Archive runs.

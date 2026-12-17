# Browser convenience lock, not authorization

GUCC is a static application. Anyone can fetch its public HTML and JavaScript. The previous shared embedded password verifier is not carried into the new repository.

The portal lets each browser set a local convenience passcode. A salted PBKDF2 verifier is stored locally and an unlock marker is stored in sessionStorage. Reloading in the same browser session keeps the UI open; closing the session requires unlocking again. This does not protect static content, localStorage, or a compromised browser, and is not encryption. Clearing browser site storage removes the convenience lock and may remove other local app data; do not clear all storage just to reset it.

Private data remains subject to Supabase Auth, RLS, and server-side checks; the existing production login code is unchanged. No production authorization or database change is performed by this migration.

The old embedded verifier is intentionally not reused. First use of the migrated portal requires a new local passcode; do not reuse account passwords.

// Session-only snapshot for the first character-list paint. Never used by
// duplicate checks, edits, authorization or server-side queries.
export const CHARACTER_SNAPSHOT_KEY = 'gucc-db-character-snapshot-v2';
const MAX_AGE_MS = 5 * 60 * 1000;
const MAX_BYTES = 1000000;

export function snapshotIdentity(session, now = Date.now()) {
  if (!session?.user?.id || !session.access_token || !(Number(session.expires_at) * 1000 > now + 60000)) return '';
  return String(session.user.id);
}

export function readCharacterSnapshot(storage, owner, query, now = Date.now()) {
  if (!owner) return null;
  try {
    const value = JSON.parse(storage.getItem(CHARACTER_SNAPSHOT_KEY) || 'null');
    if (!value || value.owner !== owner || value.query !== JSON.stringify(query)
      || !Number.isFinite(value.savedAt) || now < value.savedAt || now - value.savedAt > MAX_AGE_MS
      || !Array.isArray(value.rows) || !Array.isArray(value.games)) return null;
    return value;
  } catch { return null; }
}

export function writeCharacterSnapshot(storage, owner, query, rows, games, now = Date.now(), total = null) {
  if (!owner || !Array.isArray(rows) || !Array.isArray(games)) return;
  try {
    const raw = JSON.stringify({ owner, query: JSON.stringify(query), rows, games, total, savedAt: now });
    if (raw.length > MAX_BYTES) { clearCharacterSnapshot(storage); return; }
    storage.setItem(CHARACTER_SNAPSHOT_KEY, raw);
  } catch { /* Storage is optional. */ }
}

export function clearCharacterSnapshot(storage) {
  try { storage.removeItem(CHARACTER_SNAPSHOT_KEY); } catch { /* Storage is optional. */ }
}

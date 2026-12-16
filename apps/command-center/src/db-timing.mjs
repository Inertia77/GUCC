// Device-local, bounded, ephemeral diagnostics: no user data or external telemetry.
const recent = [];
export function recordDbTiming(label, startedAt, ok = true) {
  const duration = Math.max(0, Math.round(performance.now() - startedAt));
  recent.unshift({label, duration, ok});
  recent.length = Math.min(recent.length, 30);
  if (typeof document !== 'undefined') document.dispatchEvent(new Event('gucc:db-timing'));
}
export function dbTimings() { return recent.map(row=>({...row})); }
export function clearDbTimings() { recent.length=0; if(typeof document !== 'undefined') document.dispatchEvent(new Event('gucc:db-timing')); }

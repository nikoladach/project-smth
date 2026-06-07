import { apiCached } from './api/cached';

let inFlight: Promise<void> | null = null;

// flush any queued offline writes, single-flight so concurrent callers share the same promise so foreground + post-login triggers dont double-fire
export function triggerSync(): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      await apiCached.flushPendingCheckIns();
    } catch {
      /* best-effort */
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

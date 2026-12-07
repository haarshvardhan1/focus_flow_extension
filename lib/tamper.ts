import type { StorageV1, TamperEntry } from './storage';

/** A heartbeat alarm runs every minute; a gap longer than this means FocusFlow was not running. */
export const TAMPER_GAP_MS = 150_000;

/**
 * Was the extension off (disabled/removed) while a session was supposed to be running?
 * A browser restart also stops heartbeats, so callers pass `browserStart` to tell the two apart.
 */
export function detectTamper(
  s: Pick<StorageV1, 'session' | 'lastHeartbeat'>,
  now: number,
  browserStart: boolean,
): TamperEntry | null {
  if (!s.session.active || !s.lastHeartbeat || browserStart) return null;
  const gapMs = now - s.lastHeartbeat;
  return gapMs > TAMPER_GAP_MS ? { at: now, startedAt: s.session.startedAt, gapMs } : null;
}

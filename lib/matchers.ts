import type { AllowEntry } from './storage';

/** Classify a user-typed pattern into an AllowEntry kind + normalized pattern. */
export function parsePattern(input: string): Pick<AllowEntry, 'pattern' | 'kind'> | null {
  const p = input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  if (!p) return null;
  if (p.startsWith('*.')) {
    const host = p.slice(2);
    return isHost(host) ? { pattern: p, kind: 'wildcard' } : null;
  }
  const slash = p.indexOf('/');
  if (slash > -1) {
    return isHost(p.slice(0, slash)) ? { pattern: p, kind: 'path' } : null;
  }
  return isHost(p) ? { pattern: p, kind: 'domain' } : null;
}

function isHost(h: string): boolean {
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d+)?$/.test(h);
}

/** Does `url` match an allow entry? (used for UI checks and unit tests; DNR does the real blocking) */
export function matches(entry: Pick<AllowEntry, 'pattern' | 'kind'>, url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const host = u.hostname;
  if (entry.kind === 'path') {
    return (u.host + u.pathname).startsWith(entry.pattern);
  }
  const base = entry.kind === 'wildcard' ? entry.pattern.slice(2) : entry.pattern;
  return host === base || host.endsWith('.' + base);
}

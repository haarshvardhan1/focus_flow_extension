/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store: Record<string, unknown> = {};
vi.stubGlobal('chrome', {
  storage: {
    local: {
      get: async (k: string) => ({ [k]: store[k] }),
      set: async (o: Record<string, unknown>) => Object.assign(store, o),
    },
  },
  declarativeNetRequest: { getDynamicRules: async () => [], updateDynamicRules: async () => {} },
  alarms: { clear: async () => {}, create: async () => {} },
  action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
  notifications: { create: () => {} },
  runtime: { getURL: (p: string) => p, id: 'x' },
});

const { requestStop } = await import('./session');
const { defaultState, saveState } = await import('./storage');

async function active(lock: object, phrase = 'quit') {
  const s = defaultState();
  s.session = { active: true, presetId: 'default', startedAt: Date.now(), endsAt: null, lock: lock as never };
  s.settings.lock.phrase = phrase;
  await saveState(s);
}

describe('requestStop', () => {
  beforeEach(() => {
    for (const k in store) delete store[k];
  });
  it('no lock stops immediately', async () => {
    await active({ mode: 'none' });
    expect((await requestStop()).ok).toBe(true);
  });
  it('phrase must match', async () => {
    await active({ mode: 'phrase' });
    expect(await requestStop('nope')).toEqual({ ok: false, reason: 'phrase' });
    expect((await requestStop(' quit ')).ok).toBe(true);
  });
  it('cooldown: first call starts wait, later call after wait stops', async () => {
    await active({ mode: 'cooldown', cooldownSec: 60 });
    const r = await requestStop();
    expect(r.ok).toBe(false);
    expect((await requestStop()).ok).toBe(false);
    await active({ mode: 'cooldown', cooldownSec: 60, quitRequestedAt: Date.now() - 61000 });
    expect((await requestStop()).ok).toBe(true);
  });
});

describe('access requests', () => {
  beforeEach(() => {
    for (const k in store) delete store[k];
  });
  it('approves a due request by adding the domain to the active preset', async () => {
    const { requestAccess, processRequests } = await import('./session');
    await active({ mode: 'none' });
    expect((await requestAccess('reddit.com')).ok).toBe(true);
    const s = defaultState();
    expect(s.presets[0]!.entries.some((e) => e.pattern === 'reddit.com')).toBe(false);
    const raw = store.focusflow as any;
    raw.requests[0].readyAt = Date.now() - 1;
    await processRequests();
    const after = store.focusflow as any;
    expect(after.presets[0].entries.some((e: any) => e.pattern === 'reddit.com')).toBe(true);
    expect(after.requests).toHaveLength(0);
  });
  it('rejects requests when no session is active or the input is not a plain domain', async () => {
    const { requestAccess } = await import('./session');
    await saveState(defaultState());
    expect((await requestAccess('reddit.com')).ok).toBe(false);
    await active({ mode: 'none' });
    expect((await requestAccess('*.reddit.com')).ok).toBe(false);
  });
});

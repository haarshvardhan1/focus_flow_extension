import { buildRules, shortsRedirectRule } from './rules';
import { parsePattern } from './matchers';
import { activeWindow, nextStart } from './schedule';
import { catchUp, initPomodoro, isBlocking, studiedMs, totalMs } from './pomodoro';
import { loadState, updateState, type StorageV1 } from './storage';
import { detectTamper } from './tamper';

const ALARM = 'focusflow-end';
const POMO_ALARM = 'focusflow-pomo';
export const SCHED_ALARM = 'focusflow-schedule';
export const HEARTBEAT_ALARM = 'focusflow-badge';

async function clearBlockRules() {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const ids = existing.filter((r) => r.id < 9000).map((r) => r.id);
  if (ids.length) await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: ids });
}

export async function applyBlockRules() {
  const s = await loadState();
  const preset = s.presets.find((p) => p.id === s.session.presetId) ?? s.presets[0];
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const blocking = isBlocking(s.session);
  // one atomic call: there is never a moment with the old rules gone and the new ones missing
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existing.filter((r) => r.id < 9000).map((r) => r.id),
    addRules: blocking ? buildRules(preset?.entries ?? [], s.systemAllow, chrome.runtime.id) : [],
  });
}

export async function syncShortsRule() {
  const s = await loadState();
  const on = s.youtube.hideShorts && s.youtube.shortsLinkAction === 'redirect';
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [shortsRedirectRule().id],
    addRules: on ? [shortsRedirectRule()] : [],
  });
}

/** Toolbar badge: minutes left in the current phase (green on a Pomodoro break). */
export async function refreshBadge() {
  const { session } = await loadState();
  if (!session.active) return chrome.action.setBadgeText({ text: '' });
  const target = session.pomodoro ? session.pomodoro.phaseEndsAt : session.endsAt;
  const text = target ? String(Math.max(0, Math.ceil((target - Date.now()) / 60000))) : '∞';
  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({
    color: session.pomodoro?.phase === 'break' ? '#16a34a' : '#4f46e5',
  });
}

async function redirectOpenTabs() {
  const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
  const base = chrome.runtime.getURL('block.html');
  for (const t of tabs) {
    if (t.id != null && t.url) await chrome.tabs.update(t.id, { url: `${base}#${t.url}` });
  }
}

export type StartOptions = { pomodoro?: boolean; scheduleId?: string; until?: number };

export async function startSession(presetId: string, minutes: number | null, opts: StartOptions = {}) {
  const { settings } = await loadState();
  const lock = { mode: settings.lock.mode, cooldownSec: settings.lock.cooldownSec };
  const now = Date.now();
  const pomodoro = opts.pomodoro ? initPomodoro(now, settings.pomodoro) : undefined;
  const endsAt = pomodoro
    ? now + totalMs(pomodoro)
    : (opts.until ?? (minutes ? now + minutes * 60000 : null));
  await updateState((s) => {
    s.session = {
      active: true,
      presetId,
      startedAt: now,
      endsAt,
      lock,
      scheduleId: opts.scheduleId,
      pomodoro,
    };
    s.lastHeartbeat = now;
  });
  await applyBlockRules();
  if (endsAt) await chrome.alarms.create(ALARM, { when: endsAt });
  if (pomodoro) await chrome.alarms.create(POMO_ALARM, { when: pomodoro.phaseEndsAt });
  await chrome.alarms.create(HEARTBEAT_ALARM, { periodInMinutes: 1 });
  await refreshBadge();
  await redirectOpenTabs();
}

let stopping: Promise<void> | null = null;

/** Concurrent callers (end alarm + Pomodoro alarm + reconcile) share one stop, so a session is logged once. */
export function stopSession(completed: boolean): Promise<void> {
  return (stopping ??= doStop(completed).finally(() => (stopping = null)));
}

async function doStop(completed: boolean) {
  const s = await loadState();
  if (!s.session.active) return; // already stopped (e.g. alarm and startup reconcile raced)
  const now = Date.now();
  const studiedMsTotal = s.session.pomodoro ? studiedMs(s.session.pomodoro, now) : now - s.session.startedAt;
  const minutes = Math.round(studiedMsTotal / 60000);
  await clearBlockRules();
  await chrome.alarms.clear(ALARM);
  await chrome.alarms.clear(HEARTBEAT_ALARM);
  await chrome.alarms.clear(POMO_ALARM);
  await chrome.alarms.clear(REQ_ALARM);
  const day = new Date().toISOString().slice(0, 10);
  await updateState((st) => {
    st.session.active = false;
    st.requests = [];
    // stopping early inside a schedule window must not instantly restart the scheduled session
    if (!completed) st.scheduleSuppressedUntil = activeWindow(st.schedules, now)?.end ?? 0;
    let d = st.stats.find((x) => x.date === day);
    if (!d) st.stats.push((d = { date: day, studyMinutes: 0, sessions: 0, blocks: {} }));
    d.studyMinutes += minutes;
    d.sessions += 1;
    st.stats = st.stats.slice(-90);
  });
  if (completed) {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/128.png'),
      title: 'FocusFlow',
      message: `${minutes} minutes done. Nice work!`,
    });
  }
  await refreshBadge();
  await syncSchedule();
}

/** Heartbeat tick: proves FocusFlow is running (see lib/tamper.ts) and keeps the badge fresh. */
export async function heartbeat() {
  await updateState((st) => {
    if (st.session.active) st.lastHeartbeat = Date.now();
  });
  await refreshBadge();
}

/** On startup / worker wake: reconcile rules, timers and schedules with the stored session. */
export async function reconcile(opts: { browserStart?: boolean } = {}) {
  const now = Date.now();
  const s = await loadState();
  const tamper = detectTamper(s, now, !!opts.browserStart);
  if (tamper) {
    await updateState((st) => {
      st.tamperLog = [...st.tamperLog, tamper].slice(-50);
    });
  }
  if (s.session.active) {
    if (s.session.endsAt && s.session.endsAt <= now) await stopSession(true);
    else {
      await updateState((st) => {
        st.lastHeartbeat = now;
      });
      await applyBlockRules();
      if (s.session.endsAt) await chrome.alarms.create(ALARM, { when: s.session.endsAt });
      await chrome.alarms.create(HEARTBEAT_ALARM, { periodInMinutes: 1 });
      await processPomodoro();
      await refreshBadge();
      await processRequests();
    }
  }
  await syncSchedule();
}

/** Apply any Pomodoro phase changes that are due, then re-arm the phase alarm. */
export async function processPomodoro() {
  const s = await loadState();
  const p = s.session.pomodoro;
  if (!s.session.active || !p) return;
  const r = catchUp(p, Date.now());
  if (r.changed) {
    await updateState((st) => {
      st.session.pomodoro = r.pomo;
    });
  }
  if (r.done) return stopSession(true);
  if (r.changed) {
    await applyBlockRules(); // clears rules on a break, restores them on work
    const onBreak = r.pomo.phase === 'break';
    if (!onBreak) await redirectOpenTabs();
    chrome.notifications.create({
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/128.png'),
      title: 'FocusFlow',
      message: onBreak
        ? `Break time — ${r.pomo.breakMin} min. Study Mode is paused.`
        : 'Back to work. Study Mode is on.',
    });
  }
  await chrome.alarms.create(POMO_ALARM, { when: r.pomo.phaseEndsAt });
  await refreshBadge();
}

/** Start a scheduled session if a window is open, and arm the alarm for the next window start. */
export async function syncSchedule() {
  const s: StorageV1 = await loadState();
  const now = Date.now();
  if (!s.session.active) {
    const w = activeWindow(s.schedules, now);
    if (w && now >= s.scheduleSuppressedUntil && s.presets.some((p) => p.id === w.schedule.presetId)) {
      await startSession(w.schedule.presetId, null, { scheduleId: w.schedule.id, until: w.end });
    }
  }
  const next = nextStart(s.schedules, now);
  if (next) await chrome.alarms.create(SCHED_ALARM, { when: next });
  else await chrome.alarms.clear(SCHED_ALARM);
}

export const END_ALARM = ALARM;
export { POMO_ALARM };

export type StopResult =
  { ok: true } | { ok: false; reason: 'phrase' } | { ok: false; reason: 'cooldown'; readyAt: number };

/** Early stop, honouring the commitment lock (PRD SM-9). */
export async function requestStop(phrase?: string): Promise<StopResult> {
  const s = await loadState();
  if (!s.session.active) return { ok: true };
  const mode = s.session.lock.mode;
  if (mode === 'phrase') {
    if (phrase?.trim() !== s.settings.lock.phrase.trim()) return { ok: false, reason: 'phrase' };
  } else if (mode === 'cooldown') {
    const req = s.session.lock.quitRequestedAt;
    const wait = (s.session.lock.cooldownSec ?? 120) * 1000;
    if (!req) {
      const readyAt = Date.now() + wait;
      await updateState((st) => {
        st.session.lock.quitRequestedAt = Date.now();
      });
      return { ok: false, reason: 'cooldown', readyAt };
    }
    if (Date.now() < req + wait) return { ok: false, reason: 'cooldown', readyAt: req + wait };
  }
  await stopSession(false);
  return { ok: true };
}

export async function cancelQuit() {
  await updateState((st) => {
    delete st.session.lock.quitRequestedAt;
  });
}

export async function recordBlock(domain: string) {
  const day = new Date().toISOString().slice(0, 10);
  await updateState((st) => {
    let d = st.stats.find((x) => x.date === day);
    if (!d) st.stats.push((d = { date: day, studyMinutes: 0, sessions: 0, blocks: {} }));
    d.blocks[domain] = (d.blocks[domain] ?? 0) + 1;
  });
}

export const REQ_ALARM = 'focusflow-requests';

/** Ask for a blocked domain to be allowed; it takes effect after the configured wait (SM-8). */
export async function requestAccess(input: string): Promise<{ ok: boolean }> {
  const s = await loadState();
  const parsed = parsePattern(input);
  if (!s.session.active || !parsed || parsed.kind !== 'domain') return { ok: false };
  if (s.requests.some((r) => r.domain === parsed.pattern)) return { ok: true };
  const now = Date.now();
  const readyAt = now + s.settings.requestDelaySec * 1000;
  await updateState((st) => {
    st.requests.push({ domain: parsed.pattern, requestedAt: now, readyAt });
  });
  await chrome.alarms.create(REQ_ALARM, { when: readyAt });
  return { ok: true };
}

export async function cancelRequest(domain: string) {
  await updateState((st) => {
    st.requests = st.requests.filter((r) => r.domain !== domain);
  });
  await scheduleRequestAlarm();
}

async function scheduleRequestAlarm() {
  const { requests } = await loadState();
  if (!requests.length) return void (await chrome.alarms.clear(REQ_ALARM));
  await chrome.alarms.create(REQ_ALARM, { when: Math.min(...requests.map((r) => r.readyAt)) });
}

/** Approve every request whose wait is over, then re-apply rules and re-arm the alarm. */
export async function processRequests() {
  const s = await loadState();
  if (!s.session.active) return;
  const due = s.requests.filter((r) => r.readyAt <= Date.now());
  if (due.length) {
    await updateState((st) => {
      const preset = st.presets.find((p) => p.id === st.session.presetId) ?? st.presets[0];
      for (const r of due) {
        if (preset && !preset.entries.some((e) => e.pattern === r.domain)) {
          preset.entries.push({
            id: Math.random().toString(36).slice(2, 9),
            pattern: r.domain,
            kind: 'domain',
          });
        }
      }
      st.requests = st.requests.filter((r) => r.readyAt > Date.now());
    });
    await applyBlockRules();
  }
  await scheduleRequestAlarm();
}

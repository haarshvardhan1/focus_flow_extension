import { loadState } from '@/lib/storage';
import {
  END_ALARM,
  applyBlockRules,
  REQ_ALARM,
  cancelRequest,
  processRequests,
  requestAccess,
  cancelQuit,
  reconcile,
  recordBlock,
  requestStop,
  startSession,
  stopSession,
  syncShortsRule,
  HEARTBEAT_ALARM,
  POMO_ALARM,
  SCHED_ALARM,
  heartbeat,
  processPomodoro,
  syncSchedule,
} from '@/lib/session';

export type Msg =
  | { type: 'START_SESSION'; presetId: string; minutes: number | null; pomodoro?: boolean }
  | { type: 'SYNC_SCHEDULE' }
  | { type: 'RECONCILE'; browserStart?: boolean }
  | { type: 'STOP_SESSION'; phrase?: string }
  | { type: 'CANCEL_QUIT' }
  | { type: 'SYNC_RULES' }
  | { type: 'BLOCK_HIT'; domain: string }
  | { type: 'REQUEST_ACCESS'; domain: string }
  | { type: 'CANCEL_REQUEST'; domain: string }
  | { type: 'TOGGLE' }
  | { type: 'SYNC_YOUTUBE' };

export default defineBackground(() => {
  chrome.runtime.onInstalled.addListener(async (d) => {
    await loadState();
    await syncShortsRule();
    if (d.reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('onboarding.html') });
  });

  // The service worker can start for many reasons (browser start, idle restart, extension re-enabled);
  // reconcile on every start so an expired or interrupted session is always fixed up.
  // A browser restart also pauses the heartbeat, so onStartup marks it as "not tampering".
  let browserStart = false;
  let reconciling: Promise<void> | null = null;
  const reconcileOnce = () =>
    (reconciling ??= reconcile({ browserStart }).finally(() => (reconciling = null)));
  setTimeout(() => void reconcileOnce(), 1500); // grace period so onStartup (if any) is seen first
  chrome.runtime.onStartup.addListener(() => {
    browserStart = true;
    void reconcileOnce();
    void syncShortsRule();
  });

  chrome.alarms.onAlarm.addListener(async (a) => {
    if (a.name === END_ALARM) await stopSession(true);
    else if (a.name === REQ_ALARM) await processRequests();
    else if (a.name === POMO_ALARM) await processPomodoro();
    else if (a.name === SCHED_ALARM) await syncSchedule();
    else if (a.name === HEARTBEAT_ALARM) await heartbeat();
  });

  chrome.commands.onCommand.addListener(async (cmd) => {
    if (cmd !== 'toggle-study-mode') return;
    const s = await loadState();
    if (s.session.active) await requestStop();
    else await startSession(s.session.presetId, null);
  });

  chrome.runtime.onMessage.addListener((msg: Msg, _sender, respond) => {
    (async () => {
      if (msg.type === 'START_SESSION')
        await startSession(msg.presetId, msg.minutes, { pomodoro: msg.pomodoro });
      else if (msg.type === 'STOP_SESSION') return respond(await requestStop(msg.phrase));
      else if (msg.type === 'CANCEL_QUIT') await cancelQuit();
      else if (msg.type === 'SYNC_RULES') {
        if ((await loadState()).session.active) await applyBlockRules();
      } else if (msg.type === 'REQUEST_ACCESS') return respond(await requestAccess(msg.domain));
      else if (msg.type === 'CANCEL_REQUEST') await cancelRequest(msg.domain);
      else if (msg.type === 'BLOCK_HIT') await recordBlock(msg.domain);
      else if (msg.type === 'SYNC_YOUTUBE') await syncShortsRule();
      else if (msg.type === 'SYNC_SCHEDULE') await syncSchedule();
      else if (msg.type === 'RECONCILE') await reconcile({ browserStart: msg.browserStart });
      respond({ ok: true });
    })();
    return true;
  });
});

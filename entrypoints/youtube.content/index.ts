import { channelAllowed, parseChannelHref } from '@/lib/channels';
import { isBlocking } from '@/lib/pomodoro';
import {
  CHANNEL_LINK_SELECTORS,
  FEATURE_CLASS,
  ITEM_CONTAINERS,
  NAV_MESSAGE,
  SHORTS_LINK,
  buildCss,
  shortsVideoId,
  type YtFeature,
} from '@/lib/selectors';
import { loadState, STORAGE_KEY } from '@/lib/storage';

const FEATURES = Object.keys(FEATURE_CLASS) as YtFeature[];
const HIDDEN_ATTR = 'data-ff-hidden';
const OVERLAY_ID = 'ff-channel-overlay';
const PENDING_CLASS = 'ff-channel-pending';
const GIVE_UP_MS = 8000; // if YouTube never shows a channel, stop hiding the player

export default defineContentScript({
  matches: ['*://*.youtube.com/*'],
  runAt: 'document_start',
  async main() {
    // CSS first: injected at document_start so Shorts never flash.
    const style = document.createElement('style');
    style.textContent = buildCss();
    document.documentElement.appendChild(style);

    let shortsOn = false;
    let queued = false;
    let gate: { on: boolean; allowed: string[] } = { on: false, allowed: [] };
    let gateSince = 0;

    // ---- channel allowlist (YT-12) ----
    const removeOverlay = () => document.getElementById(OVERLAY_ID)?.remove();
    const showOverlay = (channel: string) => {
      if (document.getElementById(OVERLAY_ID)) return;
      const box = document.createElement('div');
      box.id = OVERLAY_ID;
      box.style.cssText =
        'position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;text-align:center;' +
        'background:#0f0f14;color:#f2f2f7;font:16px system-ui,sans-serif;';
      const inner = document.createElement('div');
      const h = document.createElement('h2');
      h.textContent = 'Not on your channel allowlist';
      const p = document.createElement('p');
      p.textContent = `${channel || 'This channel'} isn't one of the channels you allowed for Study Mode.`;
      const back = document.createElement('button');
      back.textContent = 'Go back';
      back.style.cssText = 'padding:8px 16px;border-radius:8px;cursor:pointer;';
      back.onclick = () => (history.length > 1 ? history.back() : location.assign('/'));
      inner.append(h, p, back);
      box.append(inner);
      document.documentElement.append(box);
    };
    const pauseVideo = () => document.querySelectorAll('video').forEach((v) => v.pause());

    const checkChannel = () => {
      const root = document.documentElement.classList;
      if (!gate.on || location.pathname !== '/watch') {
        root.remove(PENDING_CLASS);
        removeOverlay();
        gateSince = 0;
        return;
      }
      gateSince ||= Date.now();
      const link = CHANNEL_LINK_SELECTORS.map((s) => document.querySelector<HTMLAnchorElement>(s)).find(
        Boolean,
      );
      const name = link?.textContent?.trim() ?? '';
      const info = { ...parseChannelHref(link?.getAttribute('href')), name };
      if (!link || (!info.handle && !info.id && !name)) {
        if (Date.now() - gateSince > GIVE_UP_MS)
          root.remove(PENDING_CLASS); // fail open
        else {
          root.add(PENDING_CLASS);
          pauseVideo();
        }
        return;
      }
      root.remove(PENDING_CLASS);
      if (channelAllowed(gate.allowed, info)) removeOverlay();
      else {
        showOverlay(name || info.handle || '');
        pauseVideo();
      }
    };

    // ---- Shorts fallback sweep ----
    const sweep = () => {
      queued = false;
      checkChannel();
      if (!shortsOn) return;
      const sel = ITEM_CONTAINERS.join(',');
      document.querySelectorAll(SHORTS_LINK).forEach((a) => {
        const box = a.closest<HTMLElement>(sel);
        if (box && !box.hasAttribute(HIDDEN_ATTR)) {
          box.setAttribute(HIDDEN_ATTR, '');
          box.style.setProperty('display', 'none', 'important');
        }
      });
    };
    const schedule = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(sweep);
    };
    new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });

    const redirectIfShort = (target: string | null) => {
      const id = shortsVideoId(target);
      if (id) location.replace(`/watch?v=${id}`);
    };

    const apply = async (target: string | null = location.pathname) => {
      const { youtube: y, session } = await loadState();
      // "Study Mode only" features apply while blocking, i.e. not during a Pomodoro break
      const blocking = isBlocking(session);
      const on = (k: string) => (y.scope[k] ?? 'always') === 'always' || blocking;
      for (const f of FEATURES) document.documentElement.classList.toggle(FEATURE_CLASS[f], y[f] && on(f));

      gate = { on: blocking && y.channelAllowlistOn, allowed: y.allowedChannels };
      gateSince = 0;
      shortsOn = y.hideShorts && on('hideShorts');
      schedule();
      if (!shortsOn) {
        document.querySelectorAll<HTMLElement>(`[${HIDDEN_ATTR}]`).forEach((el) => {
          el.removeAttribute(HIDDEN_ATTR);
          el.style.removeProperty('display');
        });
      }
      if (shortsOn && y.shortsLinkAction === 'redirect') redirectIfShort(target);
    };

    chrome.storage.onChanged.addListener((ch) => {
      if (ch[STORAGE_KEY]) void apply();
    });
    // The MAIN-world script (youtube-main.content.ts) forwards the navigation target here.
    window.addEventListener('message', (e) => {
      const url = e.source === window ? e.data?.[NAV_MESSAGE] : undefined;
      if (typeof url === 'string') void apply(url);
    });
    window.addEventListener('yt-navigate-finish', () => void apply());

    await apply();
  },
});

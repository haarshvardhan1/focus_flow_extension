import { NAV_MESSAGE } from '@/lib/selectors';

/**
 * Runs in the page's own JS world: YouTube's `yt-navigate-start` event carries its
 * target URL in `detail`, which isolated-world content scripts cannot read.
 * We forward just the URL string via postMessage.
 */
export default defineContentScript({
  matches: ['*://*.youtube.com/*'],
  runAt: 'document_start',
  world: 'MAIN',
  main() {
    window.addEventListener('yt-navigate-start', (e) => {
      const d = (e as CustomEvent).detail;
      const url: unknown = d?.endpoint?.commandMetadata?.webCommandMetadata?.url ?? d?.url;
      if (typeof url === 'string') window.postMessage({ [NAV_MESSAGE]: url }, location.origin);
    });
  },
});

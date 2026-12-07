/**
 * Every YouTube DOM selector FocusFlow relies on lives here, so a YouTube layout
 * change is a one-file fix (PRD §5). Keep several fallbacks per feature.
 */

export type YtFeature =
  'hideShorts' | 'hideComments' | 'hideRecommendations' | 'hideHomeFeed' | 'hideEndScreen' | 'hideStats';

/** Class toggled on <html> per enabled feature. */
export const FEATURE_CLASS: Record<YtFeature, string> = {
  hideShorts: 'ff-hide-shorts',
  hideComments: 'ff-hide-comments',
  hideRecommendations: 'ff-hide-recs',
  hideHomeFeed: 'ff-hide-home',
  hideEndScreen: 'ff-hide-endscreen',
  hideStats: 'ff-hide-stats',
};

/** postMessage key used by the MAIN-world script to hand the navigation target to the isolated one. */
export const NAV_MESSAGE = 'focusflow:yt-nav';

export const SHORTS_LINK = "a[href*='/shorts/']";

/** Containers a single video/result lives in; used to hide an item that links to /shorts/. */
export const ITEM_CONTAINERS = [
  'ytd-video-renderer',
  'ytd-grid-video-renderer',
  'ytd-rich-item-renderer',
  'ytd-compact-video-renderer',
  'yt-lockup-view-model',
  'ytm-shorts-lockup-view-model',
  'ytm-shorts-lockup-view-model-v2',
];

export const SELECTORS: Record<YtFeature, string[]> = {
  hideShorts: [
    // shelves
    'ytd-reel-shelf-renderer',
    'ytd-rich-shelf-renderer[is-shorts]',
    'ytd-rich-section-renderer:has(ytd-reel-shelf-renderer)',
    // guide / mini-guide entries and the channel tab
    "ytd-guide-entry-renderer:has(a[href^='/shorts'])",
    "ytd-mini-guide-entry-renderer:has(a[href^='/shorts'])",
    "yt-tab-shape[tab-title='Shorts']",
    // individual results / grid items that link to a short
    ...ITEM_CONTAINERS.map((c) => `${c}:has(${SHORTS_LINK})`),
  ],
  hideComments: ['ytd-comments#comments'],
  hideRecommendations: ['#related', 'ytd-watch-next-secondary-results-renderer'],
  hideHomeFeed: ["ytd-browse[page-subtype='home'] #primary"],
  hideStats: [
    'ytd-watch-metadata #info-container',
    'ytd-watch-metadata like-button-view-model',
    'ytd-watch-metadata segmented-like-dislike-button-view-model',
    'ytd-video-meta-block #metadata-line',
    'ytd-video-renderer #metadata-line',
    '.yt-content-metadata-view-model__metadata-row:last-child',
  ],
  hideEndScreen: ['.ytp-endscreen-content', '.ytp-ce-element', '.ytp-autonav-endscreen-countdown-overlay'],
};

/** Thumbnails go grey with "hide stats" to reduce visual pull (YT-11). */
export const GRAYSCALE_SELECTORS = [
  'ytd-thumbnail img',
  'yt-thumbnail-view-model img',
  'ytd-playlist-thumbnail img',
  'img.yt-core-image',
];

/** Where YouTube shows the uploader of the video being watched, most specific first (YT-12). */
export const CHANNEL_LINK_SELECTORS = [
  'ytd-watch-metadata ytd-video-owner-renderer ytd-channel-name a',
  'ytd-watch-metadata ytd-video-owner-renderer a[href^="/@"]',
  '#owner ytd-channel-name a',
  '#upload-info ytd-channel-name a',
  'ytd-video-owner-renderer a[href^="/channel/"]',
];

/** Hidden until the channel of a watch page is known and allowed. */
export const PLAYER_SELECTORS = ['#movie_player', 'ytd-player'];

/** Stylesheet hiding every feature when its class is on <html>. */
export function buildCss(): string {
  return (Object.keys(SELECTORS) as YtFeature[])
    .map((f) => {
      const cls = `.${FEATURE_CLASS[f]}`;
      return `${SELECTORS[f].map((s) => `${cls} ${s}`).join(',\n')} { display: none !important; }`;
    })
    .concat(
      `.ff-hide-stats ${GRAYSCALE_SELECTORS.join(',\n.ff-hide-stats ')} { filter: grayscale(1) !important; }`,
      `.ff-channel-pending ${PLAYER_SELECTORS.join(',\n.ff-channel-pending ')} { visibility: hidden !important; }`,
    )
    .join('\n');
}

/** "/shorts/abc_123" or "https://youtube.com/shorts/abc?x=1" -> "abc_123"; otherwise null. */
export function shortsVideoId(pathOrUrl: string | undefined | null): string | null {
  if (!pathOrUrl) return null;
  const m = pathOrUrl.match(/^(?:https?:\/\/[^/]+)?\/shorts\/([\w-]+)/);
  return m ? m[1]! : null;
}

import { expect, test } from './fixtures';

const YT = 'https://www.youtube.com';

/** Serve a fake YouTube so tests need no network and no login. */
async function mockYouTube(context: import('@playwright/test').BrowserContext, body?: string) {
  await context.route(`${YT}/**`, (route) => {
    const u = new URL(route.request().url());
    const html =
      body ??
      `<body><div id="page">${u.pathname}${u.search}</div>
        <ytd-reel-shelf-renderer id="shelf">Shorts</ytd-reel-shelf-renderer>
        <ytd-video-renderer id="short-result"><a href="/shorts/s1">a short</a></ytd-video-renderer>
        <ytd-video-renderer id="normal-result"><a href="/watch?v=n1">a lecture</a></ytd-video-renderer>
        <ytd-guide-entry-renderer id="guide-shorts"><a href="/shorts">Shorts</a></ytd-guide-entry-renderer>
        <yt-tab-shape tab-title="Shorts" id="tab">Shorts</yt-tab-shape>
        <ytd-comments id="comments">comments</ytd-comments>
        <div id="related">related</div></body>`;
    return route.fulfill({ contentType: 'text/html', body: html });
  });
}

test('hides Shorts shelves, guide entry, tab and Shorts results but keeps normal videos', async ({
  context,
}) => {
  await mockYouTube(context);
  const page = await context.newPage();
  await page.goto(`${YT}/results?search_query=x`);
  for (const id of ['#shelf', '#short-result', '#guide-shorts', '#tab'])
    await expect(page.locator(id)).toBeHidden();
  await expect(page.locator('#normal-result')).toBeVisible();
  await expect(page.locator('#comments')).toBeVisible(); // off by default
});

test('toggling a feature in storage applies live, without reload', async ({ context, sw }) => {
  await mockYouTube(context);
  const page = await context.newPage();
  await page.goto(`${YT}/watch?v=a`);
  await expect(page.locator('#comments')).toBeVisible();
  await sw.evaluate(async () => {
    const s = (await chrome.storage.local.get('focusflow')).focusflow as any;
    s.youtube.hideComments = true;
    s.youtube.hideRecommendations = true;
    await chrome.storage.local.set({ focusflow: s });
  });
  await expect(page.locator('#comments')).toBeHidden();
  await expect(page.locator('#related')).toBeHidden();
});

test('"Study Mode only" scope leaves features visible until a session runs', async ({
  context,
  sw,
  extId,
}) => {
  await mockYouTube(context);
  await sw.evaluate(async () => {
    const s = (await chrome.storage.local.get('focusflow')).focusflow as any;
    s.youtube.hideComments = true;
    s.youtube.scope = { hideComments: 'studyOnly' };
    await chrome.storage.local.set({ focusflow: s });
  });
  const page = await context.newPage();
  await page.goto(`${YT}/watch?v=a`);
  await expect(page.locator('#comments')).toBeVisible();

  const ui = await context.newPage();
  await ui.goto(`chrome-extension://${extId}/popup.html`);
  await ui.evaluate(() =>
    chrome.runtime.sendMessage({ type: 'START_SESSION', presetId: 'default', minutes: null }),
  );
  await expect(page.locator('#comments')).toBeHidden();
});

test('Shorts items added later (infinite scroll) are hidden by the observer fallback', async ({
  context,
}) => {
  await mockYouTube(context, '<body><div id="list"></div></body>');
  const page = await context.newPage();
  await page.goto(`${YT}/`);
  await page.evaluate(() => {
    const el = document.createElement('ytd-some-future-renderer');
    el.innerHTML =
      '<ytd-rich-item-renderer id="late"><a href="/shorts/zzz">late short</a></ytd-rich-item-renderer>';
    document.getElementById('list')!.appendChild(el);
  });
  await expect(page.locator('#late')).toBeHidden();
});

test('Shorts redirect rule is installed and a full load of /shorts/<id> lands on /watch?v=<id>', async ({
  context,
  sw,
}) => {
  await mockYouTube(context);
  await expect
    .poll(async () =>
      (await sw.evaluate(() => chrome.declarativeNetRequest.getDynamicRules())).map((r) => r.id),
    )
    .toContain(9000);
  const page = await context.newPage();
  await page.goto(`${YT}/shorts/abc123`);
  await expect(page).toHaveURL(`${YT}/watch?v=abc123`);
});

test('in-app (SPA) navigation to a Short is redirected using the navigation target', async ({ context }) => {
  await mockYouTube(context);
  const page = await context.newPage();
  await page.goto(`${YT}/`);
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent('yt-navigate-start', {
        detail: { endpoint: { commandMetadata: { webCommandMetadata: { url: '/shorts/spa42' } } } },
      }),
    ),
  );
  await expect(page).toHaveURL(`${YT}/watch?v=spa42`);
});

test('after in-app navigation completes on a /shorts/ URL it is also redirected', async ({ context }) => {
  await mockYouTube(context);
  const page = await context.newPage();
  await page.goto(`${YT}/`);
  await page.evaluate(() => {
    history.pushState({}, '', '/shorts/fin77');
    window.dispatchEvent(new Event('yt-navigate-finish'));
  });
  await expect(page).toHaveURL(`${YT}/watch?v=fin77`);
});

test('with shortsLinkAction=block the redirect rule is removed and Shorts links are not rewritten', async ({
  context,
  sw,
}) => {
  await mockYouTube(context);
  await sw.evaluate(async () => {
    const s = (await chrome.storage.local.get('focusflow')).focusflow as any;
    s.youtube.shortsLinkAction = 'block';
    await chrome.storage.local.set({ focusflow: s });
  });
  const ui = await context.newPage();
  await ui.goto(`chrome-extension://${(await sw.evaluate(() => chrome.runtime.id)) as string}/popup.html`);
  await ui.evaluate(() => chrome.runtime.sendMessage({ type: 'SYNC_YOUTUBE' }));
  await expect
    .poll(async () =>
      (await sw.evaluate(() => chrome.declarativeNetRequest.getDynamicRules())).map((r) => r.id),
    )
    .not.toContain(9000);
  const page = await context.newPage();
  await page.goto(`${YT}/shorts/keep1`);
  await expect(page).toHaveURL(`${YT}/shorts/keep1`);
});

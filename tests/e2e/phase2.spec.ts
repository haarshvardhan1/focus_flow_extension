import type { BrowserContext, Worker } from '@playwright/test';
import { expect, send, setPreset, test } from './fixtures';

const YT = 'https://www.youtube.com';

const state = (sw: Worker) =>
  sw.evaluate(async () => (await chrome.storage.local.get('focusflow')).focusflow as any);
/** Read-modify-write the stored state (mutation runs in Node, so no eval inside the extension). */
const patch = async (sw: Worker, fn: (s: any, arg: any) => void, arg?: unknown) => {
  const st = await state(sw);
  fn(st, arg);
  await sw.evaluate((x) => chrome.storage.local.set({ focusflow: x }), st);
};
const blockRules = (sw: Worker) =>
  sw.evaluate(async () => (await chrome.declarativeNetRequest.getDynamicRules()).filter((r) => r.id < 9000));
const popup = async (context: BrowserContext, extId: string) => {
  const ui = await context.newPage();
  await ui.goto(`chrome-extension://${extId}/popup.html`);
  return ui;
};

// ---------- Pomodoro ----------
test('pomodoro: breaks lift the block, work phases restore it, and the session completes', async ({
  context,
  extId,
  sw,
  site,
}) => {
  await setPreset(sw, ['localhost']);
  await patch(sw, (s) => {
    s.settings.pomodoro = { workMin: 0.05, breakMin: 0.05, cycles: 2 };
  }); // 3 s phases
  const ui = await popup(context, extId);
  await send(ui, { type: 'START_SESSION', presetId: 'default', minutes: null, pomodoro: true });

  const page = await context.newPage();
  await page.goto(site.blocked);
  await expect(page).toHaveURL(/block\.html/); // work phase: blocked

  await expect.poll(async () => (await state(sw)).session.pomodoro?.phase, { timeout: 10_000 }).toBe('break');
  expect(await blockRules(sw)).toHaveLength(0);
  await expect(page.locator('#ok')).toBeVisible(); // block page hands back to the site on a break
  await page.goto(site.blocked);
  await expect(page.locator('#ok')).toBeVisible();

  await expect.poll(async () => (await state(sw)).session.pomodoro?.phase, { timeout: 10_000 }).toBe('work');
  expect((await blockRules(sw)).length).toBeGreaterThan(0);
  await page.goto(site.blocked);
  await expect(page).toHaveURL(/block\.html/);

  await expect.poll(async () => (await state(sw)).session.active, { timeout: 15_000 }).toBe(false);
  expect((await state(sw)).stats.reduce((n: number, d: any) => n + d.sessions, 0)).toBe(1);
});

test('popup: choosing the pomodoro option starts a focus phase and shows it', async ({ context, extId }) => {
  const ui = await popup(context, extId);
  await ui.getByRole('button', { name: 'Pomodoro' }).click();
  await expect(ui.getByText(/Breaks lift the block/)).toBeVisible();
  await ui.getByRole('button', { name: 'Start Study Mode' }).click();
  await expect(ui.getByTestId('phase')).toHaveText('Focus 1/4');
  await expect(ui.getByRole('timer')).toBeVisible();
});

// ---------- Schedules ----------
const windowAround = (fromMinAgo: number, toMinAhead: number) => {
  const f = (d: Date) =>
    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const now = Date.now();
  return { start: f(new Date(now - fromMinAgo * 60000)), end: f(new Date(now + toMinAhead * 60000)) };
};

test('a schedule window that is open starts a scheduled session; stopping early is not undone', async ({
  context,
  extId,
  sw,
}) => {
  const w = windowAround(60, 60);
  await patch(
    sw,
    (s, arg) => {
      s.schedules = [
        {
          id: 'sch1',
          days: [0, 1, 2, 3, 4, 5, 6],
          start: arg.start,
          end: arg.end,
          presetId: 'default',
          enabled: true,
        },
      ];
    },
    w,
  );
  const ui = await popup(context, extId);
  await send(ui, { type: 'SYNC_SCHEDULE' });
  await expect.poll(async () => (await state(sw)).session.active).toBe(true);
  expect((await state(sw)).session.scheduleId).toBe('sch1');
  expect((await state(sw)).session.endsAt).toBeGreaterThan(Date.now());
  await expect(ui.getByTestId('phase')).toHaveText(/Scheduled session/);

  await send(ui, { type: 'STOP_SESSION' });
  expect((await state(sw)).session.active).toBe(false);
  await send(ui, { type: 'SYNC_SCHEDULE' });
  await send(ui, { type: 'RECONCILE', browserStart: true });
  expect((await state(sw)).session.active).toBe(false); // skipped for the rest of this window
  expect((await state(sw)).scheduleSuppressedUntil).toBeGreaterThan(Date.now());
});

test('disabled or out-of-window schedules do not start anything; an alarm is armed for the next start', async ({
  context,
  extId,
  sw,
}) => {
  const later = windowAround(-120, 180); // starts in 2 h
  await patch(
    sw,
    (s, arg) => {
      s.schedules = [
        {
          id: 'later',
          days: [0, 1, 2, 3, 4, 5, 6],
          start: arg.start,
          end: arg.end,
          presetId: 'default',
          enabled: true,
        },
        {
          id: 'off',
          days: [0, 1, 2, 3, 4, 5, 6],
          start: '00:00',
          end: '23:59',
          presetId: 'default',
          enabled: false,
        },
      ];
    },
    later,
  );
  const ui = await popup(context, extId);
  await send(ui, { type: 'SYNC_SCHEDULE' });
  expect((await state(sw)).session.active).toBe(false);
  const alarm = await sw.evaluate(() => chrome.alarms.get('focusflow-schedule'));
  expect(alarm?.scheduledTime).toBeGreaterThan(Date.now() + 60 * 60000);
});

test('options: add, disable and remove a schedule', async ({ context, extId, sw }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extId}/options.html`);
  await page.getByRole('button', { name: 'Schedules' }).click();
  await page.getByRole('button', { name: 'Add schedule' }).click();
  const row = page.getByRole('listitem').filter({ hasText: '19:00–22:00' });
  await expect(row).toBeVisible();
  expect((await state(sw)).schedules).toHaveLength(1);
  await row.getByRole('switch').click();
  await expect.poll(async () => (await state(sw)).schedules[0].enabled).toBe(false);
  await row.getByRole('button', { name: 'Remove' }).click();
  await expect.poll(async () => (await state(sw)).schedules.length).toBe(0);
});

// ---------- YouTube channel allowlist + stats hiding ----------
const watchPage = (owner: string, delayMs = 0) => `<body>
  <div id="movie_player">player</div><video id="vid"></video>
  <ytd-watch-metadata>
    <div id="info-container">1.2M views</div>
    <div id="slot"></div>
  </ytd-watch-metadata>
  <ytd-thumbnail><img id="thumb" width="10" height="10" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></ytd-thumbnail>
  <script>
    const html = ${JSON.stringify(
      `<ytd-video-owner-renderer><ytd-channel-name><a href="${owner}">${owner.replace('/@', '')}</a></ytd-channel-name></ytd-video-owner-renderer>`,
    )};
    setTimeout(() => { document.getElementById('slot').innerHTML = html; }, ${delayMs});
  </script></body>`;

async function mockWatch(context: BrowserContext, owner: string, delayMs = 0) {
  await context.route(`${YT}/**`, (r) =>
    r.fulfill({ contentType: 'text/html', body: watchPage(owner, delayMs) }),
  );
}
async function startStudy(context: BrowserContext, extId: string) {
  const ui = await popup(context, extId);
  await send(ui, { type: 'START_SESSION', presetId: 'default', minutes: null });
  return ui;
}

test('channel allowlist: allowed channel plays, other channels get an overlay', async ({
  context,
  extId,
  sw,
}) => {
  await patch(sw, (s) => {
    s.youtube.channelAllowlistOn = true;
    s.youtube.allowedChannels = ['@MIT_OCW'];
  });
  await startStudy(context, extId);

  await mockWatch(context, '/@mit_ocw');
  const ok = await context.newPage();
  await ok.goto(`${YT}/watch?v=1`);
  await expect(ok.locator('#movie_player')).toBeVisible();
  await expect(ok.locator('#ff-channel-overlay')).toHaveCount(0);

  await context.unroute(`${YT}/**`);
  await mockWatch(context, '/@distraction');
  const bad = await context.newPage();
  await bad.goto(`${YT}/watch?v=2`);
  await expect(bad.locator('#ff-channel-overlay')).toBeVisible();
  await expect(bad.getByText(/isn't one of the channels you allowed/)).toBeVisible();
});

test('channel allowlist: player stays hidden until the channel is known, then shows if allowed', async ({
  context,
  extId,
  sw,
}) => {
  await patch(sw, (s) => {
    s.youtube.channelAllowlistOn = true;
    s.youtube.allowedChannels = ['slowchannel'];
  });
  await startStudy(context, extId);
  await mockWatch(context, '/@slowchannel', 1200);
  const page = await context.newPage();
  await page.goto(`${YT}/watch?v=3`);
  await expect(page.locator('#movie_player')).toBeHidden(); // pending
  await expect(page.locator('#movie_player')).toBeVisible({ timeout: 5000 });
});

test('channel allowlist does nothing outside a Study Mode session', async ({ context, sw }) => {
  await patch(sw, (s) => {
    s.youtube.channelAllowlistOn = true;
    s.youtube.allowedChannels = ['someone'];
  });
  await mockWatch(context, '/@distraction');
  const page = await context.newPage();
  await page.goto(`${YT}/watch?v=4`);
  await expect(page.locator('#movie_player')).toBeVisible();
  await expect(page.locator('#ff-channel-overlay')).toHaveCount(0);
});

test('hide stats removes view counts and greys thumbnails', async ({ context, sw }) => {
  await patch(sw, (s) => {
    s.youtube.hideStats = true;
  });
  await mockWatch(context, '/@x');
  const page = await context.newPage();
  await page.goto(`${YT}/watch?v=5`);
  await expect(page.locator('#info-container')).toBeHidden();
  await expect(page.locator('#thumb')).toHaveCSS('filter', 'grayscale(1)');
});

test('options: add/remove a channel and apply lecture-only mode', async ({ context, extId, sw }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extId}/options.html`);
  await page.getByRole('button', { name: 'YouTube', exact: true }).click();
  await page.getByPlaceholder(/@handle/).fill('@CS50');
  await page.getByRole('button', { name: 'Add channel' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: '@CS50' })).toBeVisible();
  await page.getByRole('button', { name: /Lecture-only mode/ }).click();
  await expect.poll(async () => (await state(sw)).youtube.channelAllowlistOn).toBe(true);
  expect((await state(sw)).youtube.scope.hideComments).toBe('studyOnly');
  await page
    .getByRole('listitem')
    .filter({ hasText: '@CS50' })
    .getByRole('button', { name: 'Remove' })
    .click();
  await expect.poll(async () => (await state(sw)).youtube.allowedChannels.length).toBe(0);
});

// ---------- Tamper log ----------
test('tamper log: a long heartbeat gap is logged unless the browser was restarted', async ({
  context,
  extId,
  sw,
}) => {
  const ui = await startStudy(context, extId);
  await patch(sw, (s) => {
    s.lastHeartbeat = Date.now() - 10 * 60000;
  });
  await send(ui, { type: 'RECONCILE', browserStart: true });
  expect((await state(sw)).tamperLog).toHaveLength(0); // restart: not tampering

  await patch(sw, (s) => {
    s.lastHeartbeat = Date.now() - 10 * 60000;
  });
  await send(ui, { type: 'RECONCILE', browserStart: false });
  const log = (await state(sw)).tamperLog;
  expect(log).toHaveLength(1);
  expect(log[0].gapMs).toBeGreaterThan(9 * 60000);

  await send(ui, { type: 'RECONCILE', browserStart: false }); // heartbeat refreshed: no duplicate
  expect((await state(sw)).tamperLog).toHaveLength(1);

  const opts = await context.newPage();
  await opts.goto(`chrome-extension://${extId}/options.html`);
  await opts.getByRole('button', { name: 'Stats' }).click();
  await expect(opts.getByTestId('tamper-log')).toContainText('FocusFlow was off for 10 min');
});

test('no tamper entry when no session is running', async ({ context, extId, sw }) => {
  const ui = await popup(context, extId);
  await patch(sw, (s) => {
    s.lastHeartbeat = Date.now() - 10 * 60000;
  });
  await send(ui, { type: 'RECONCILE', browserStart: false });
  expect((await state(sw)).tamperLog).toHaveLength(0);
});

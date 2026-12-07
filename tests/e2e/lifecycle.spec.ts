import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { expect, getSw, launchExt, send, setPreset, test } from './fixtures';

const rules = (sw: import('@playwright/test').Worker) =>
  sw.evaluate(() => chrome.declarativeNetRequest.getDynamicRules());
const session = (sw: import('@playwright/test').Worker) =>
  sw.evaluate(async () => ((await chrome.storage.local.get('focusflow')).focusflow as any).session);

test('a timed session ends by itself: rules removed, stats logged, browsing restored', async ({
  context,
  extId,
  sw,
  site,
}) => {
  await setPreset(sw, ['localhost']);
  const ui = await context.newPage();
  await ui.goto(`chrome-extension://${extId}/popup.html`);
  await send(ui, { type: 'START_SESSION', presetId: 'default', minutes: 0.05 }); // 3 seconds

  const page = await context.newPage();
  await page.goto(site.blocked);
  await expect(page).toHaveURL(/block\.html/);
  expect((await rules(sw)).length).toBeGreaterThan(0);

  await expect.poll(async () => (await session(sw)).active, { timeout: 15_000 }).toBe(false);
  expect((await rules(sw)).filter((r) => r.id < 9000)).toHaveLength(0);
  const stats = await sw.evaluate(
    async () => ((await chrome.storage.local.get('focusflow')).focusflow as any).stats,
  );
  expect(stats.reduce((n: number, d: { sessions: number }) => n + d.sessions, 0)).toBe(1);

  await expect(page.locator('#ok')).toBeVisible(); // block page returned us to the site
});

test('an open-ended session and its rules survive a full browser restart', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-restart-'));
  const srv = http.createServer((_, res) => {
    res.setHeader('content-type', 'text/html');
    res.end('<h1 id="ok">ok</h1>');
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const port = (srv.address() as { port: number }).port;
  try {
    let ctx = await launchExt(dir);
    let sw = await getSw(ctx);
    await expect
      .poll(() => sw.evaluate(async () => !!(await chrome.storage.local.get('focusflow')).focusflow))
      .toBe(true);
    await setPreset(sw, ['localhost']);
    const ui = await ctx.newPage();
    await ui.goto(`chrome-extension://${new URL(sw.url()).host}/popup.html`);
    await send(ui, { type: 'START_SESSION', presetId: 'default', minutes: 30 });
    await ctx.close();

    ctx = await launchExt(dir);
    sw = await getSw(ctx);
    expect((await session(sw)).active).toBe(true);
    expect((await rules(sw)).length).toBeGreaterThan(1);

    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${port}/`);
    await expect(page).toHaveURL(/block\.html/);
    await page.goto(`http://localhost:${port}/`);
    await expect(page.locator('#ok')).toBeVisible();
    await ctx.close();
  } finally {
    srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a session whose end time passed while the browser was closed is ended on next start', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-expired-'));
  try {
    let ctx = await launchExt(dir);
    let sw = await getSw(ctx);
    await expect
      .poll(() => sw.evaluate(async () => !!(await chrome.storage.local.get('focusflow')).focusflow))
      .toBe(true);
    const ui = await ctx.newPage();
    await ui.goto(`chrome-extension://${new URL(sw.url()).host}/popup.html`);
    await send(ui, { type: 'START_SESSION', presetId: 'default', minutes: 30 });
    // pretend the session ended while the browser was closed
    await sw.evaluate(async () => {
      const s = (await chrome.storage.local.get('focusflow')).focusflow as any;
      s.session.endsAt = Date.now() - 1000;
      await chrome.storage.local.set({ focusflow: s });
      await chrome.alarms.clearAll();
    });
    await ctx.close();

    ctx = await launchExt(dir);
    sw = await getSw(ctx);
    await expect.poll(async () => (await session(sw)).active, { timeout: 10_000 }).toBe(false);
    expect((await rules(sw)).filter((r) => r.id < 9000)).toHaveLength(0);
    await ctx.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

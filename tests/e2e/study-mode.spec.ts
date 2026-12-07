import { expect, send, setPreset, test } from './fixtures';

test.beforeEach(async ({ sw }) => {
  // make sure state is initialised
  await sw.evaluate(() => chrome.storage.local.get('focusflow'));
});

test('blocks non-allowlisted navigation, allows allowlisted, restores after stop', async ({
  context,
  extId,
  sw,
  site,
}) => {
  await setPreset(sw, ['localhost']);
  const ui = await context.newPage();
  await ui.goto(`chrome-extension://${extId}/popup.html`);
  await send(ui, { type: 'START_SESSION', presetId: 'default', minutes: null });

  const page = await context.newPage();
  await page.goto(site.allowed);
  await expect(page.locator('#ok')).toBeVisible();

  await page.goto(site.blocked);
  await expect(page).toHaveURL(new RegExp(`chrome-extension://${extId}/block.html`));
  await expect(page.getByText('is closed while you study')).toBeVisible();
  await expect(page.getByText('127.0.0.1').first()).toBeVisible();

  await send(ui, { type: 'STOP_SESSION' });
  // the block page sends you back to the original site once the session is over
  await expect(page.locator('#ok')).toBeVisible();
  await page.goto(site.blocked);
  await expect(page.locator('#ok')).toBeVisible();
});

test('open tabs on blocked sites are redirected when the session starts', async ({
  context,
  extId,
  sw,
  site,
}) => {
  await setPreset(sw, ['localhost']);
  const page = await context.newPage();
  await page.goto(site.blocked);
  await expect(page.locator('#ok')).toBeVisible();

  const ui = await context.newPage();
  await ui.goto(`chrome-extension://${extId}/popup.html`);
  await send(ui, { type: 'START_SESSION', presetId: 'default', minutes: null });
  await expect(page).toHaveURL(new RegExp('block.html'), { timeout: 5000 });
});

test('session state survives a service-worker reconcile and shows blocks in stats', async ({
  context,
  extId,
  sw,
  site,
}) => {
  await setPreset(sw, ['localhost']);
  const ui = await context.newPage();
  await ui.goto(`chrome-extension://${extId}/popup.html`);
  await send(ui, { type: 'START_SESSION', presetId: 'default', minutes: 25 });
  const rules = await sw.evaluate(() => chrome.declarativeNetRequest.getDynamicRules());
  expect(rules.length).toBeGreaterThanOrEqual(2);

  const page = await context.newPage();
  await page.goto(site.blocked);
  await expect(page).toHaveURL(/block\.html/);
  await expect
    .poll(() =>
      sw.evaluate(async () => {
        const s = (await chrome.storage.local.get('focusflow')).focusflow as any;
        return s.stats.flatMap((d: { blocks: Record<string, number> }) => Object.keys(d.blocks));
      }),
    )
    .toContain('127.0.0.1');
});

test('phrase lock refuses a wrong phrase and accepts the right one', async ({ context, extId, sw }) => {
  await sw.evaluate(async () => {
    const s = (await chrome.storage.local.get('focusflow')).focusflow as any;
    s.settings = { lock: { mode: 'phrase', phrase: 'let me out', cooldownSec: 120 } };
    await chrome.storage.local.set({ focusflow: s });
  });
  const ui = await context.newPage();
  await ui.goto(`chrome-extension://${extId}/popup.html`);
  await send(ui, { type: 'START_SESSION', presetId: 'default', minutes: null });
  expect(await send(ui, { type: 'STOP_SESSION', phrase: 'nope' })).toEqual({ ok: false, reason: 'phrase' });
  expect(await send(ui, { type: 'STOP_SESSION', phrase: 'let me out' })).toEqual({ ok: true });
  const active = await sw.evaluate(
    async () => ((await chrome.storage.local.get('focusflow')).focusflow as any).session.active,
  );
  expect(active).toBe(false);
});

test('cooldown lock requires waiting; popup shows countdown and cancel', async ({ context, extId, sw }) => {
  await sw.evaluate(async () => {
    const s = (await chrome.storage.local.get('focusflow')).focusflow as any;
    s.settings = { lock: { mode: 'cooldown', phrase: 'x', cooldownSec: 60 } };
    await chrome.storage.local.set({ focusflow: s });
  });
  const ui = await context.newPage();
  await ui.goto(`chrome-extension://${extId}/popup.html`);
  await send(ui, { type: 'START_SESSION', presetId: 'default', minutes: null });
  await expect(ui.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
  await ui.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(ui.getByText(/You can stop in/)).toBeVisible();
  await ui.getByRole('button', { name: 'Keep studying' }).click();
  await expect(ui.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
});

test('block page: requested access is granted after the wait and the original page opens', async ({
  context,
  extId,
  sw,
  site,
}) => {
  await setPreset(sw, ['localhost']);
  await sw.evaluate(async () => {
    const s = (await chrome.storage.local.get('focusflow')).focusflow as any;
    s.settings.requestDelaySec = 2;
    await chrome.storage.local.set({ focusflow: s });
  });
  const ui = await context.newPage();
  await ui.goto(`chrome-extension://${extId}/popup.html`);
  await send(ui, { type: 'START_SESSION', presetId: 'default', minutes: 25 });

  const page = await context.newPage();
  await page.goto(site.blocked);
  await expect(page.getByRole('timer')).toBeVisible();
  await page.getByRole('button', { name: 'Request access' }).click();
  await expect(page.getByTestId('pending')).toBeVisible();
  await expect(page.locator('#ok')).toBeVisible({ timeout: 10_000 });
});

test('block page: a pending request can be cancelled', async ({ context, extId, sw, site }) => {
  await setPreset(sw, ['localhost']);
  const ui = await context.newPage();
  await ui.goto(`chrome-extension://${extId}/popup.html`);
  await send(ui, { type: 'START_SESSION', presetId: 'default', minutes: null });
  const page = await context.newPage();
  await page.goto(site.blocked);
  await page.getByRole('button', { name: 'Request access' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: 'Request access' })).toBeVisible();
});

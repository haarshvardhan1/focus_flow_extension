import { expect, test } from './fixtures';

test('onboarding builds the first allowlist and applies the Study YouTube preset', async ({
  context,
  extId,
  sw,
}) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extId}/onboarding.html`);
  await expect(page.getByText('Welcome to FocusFlow')).toBeVisible();
  await page.getByPlaceholder(/Other sites/).fill('mycollege.edu');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('button', { name: 'mycollege.edu' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('How should YouTube behave?')).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await expect(page.getByTestId('done')).toBeVisible();

  const s = await sw.evaluate(async () => (await chrome.storage.local.get('focusflow')).focusflow as any);
  const patterns = s.presets[0].entries.map((e: { pattern: string }) => e.pattern);
  expect(patterns).toContain('youtube.com');
  expect(patterns).toContain('mycollege.edu');
  expect(s.youtube.hideComments).toBe(true);
});

test('onboarding warns when incognito access is off', async ({ context, extId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extId}/onboarding.html`);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByTestId('incognito-warning')).toBeVisible();
});

test('options: add and remove an allowlist entry; invalid input is rejected', async ({ context, extId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extId}/options.html`);
  const input = page.getByPlaceholder(/leetcode.com/);
  await input.fill('not a host');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText(/Enter a domain/)).toBeVisible();

  await input.fill('*.example.org');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const row = page.getByRole('listitem').filter({ hasText: '*.example.org' });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Remove' }).click();
  await expect(row).toHaveCount(0);
});

test('options: removal is disabled while a locked session runs', async ({ context, extId, sw }) => {
  await sw.evaluate(async () => {
    const s = (await chrome.storage.local.get('focusflow')).focusflow as any;
    s.session = {
      active: true,
      presetId: 'default',
      startedAt: Date.now(),
      endsAt: null,
      lock: { mode: 'phrase' },
    };
    await chrome.storage.local.set({ focusflow: s });
  });
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extId}/options.html`);
  await expect(page.getByText(/A locked session is running/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove' }).first()).toBeDisabled();
});

test('YouTube content script hides Shorts shelves and applies toggles (mocked page)', async ({ context }) => {
  await context.route('https://www.youtube.com/**', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<body><ytd-reel-shelf-renderer id="shelf">Shorts</ytd-reel-shelf-renderer><div id="keep">lecture</div></body>',
    }),
  );
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/');
  await expect(page.locator('#shelf')).toBeHidden();
  await expect(page.locator('#keep')).toBeVisible();
});

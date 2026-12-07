import { SELECTORS } from '../../lib/selectors';
import { expect, test } from '../e2e/fixtures';

// Weekly canary (PRD §8): confirms our selectors and redirect still work on the real site.

async function dismissConsent(page: import('@playwright/test').Page) {
  const btn = page.getByRole('button', { name: /reject all|accept all/i }).first();
  if (await btn.isVisible({ timeout: 3000 }).catch(() => false)) await btn.click();
}

test('no Shorts shelf, guide entry or Shorts result is visible on Home and Search', async ({ context }) => {
  const page = await context.newPage();
  for (const url of [
    'https://www.youtube.com/',
    'https://www.youtube.com/results?search_query=lofi+study+music',
  ]) {
    await page.goto(url);
    await dismissConsent(page);
    await page.waitForSelector('ytd-app', { timeout: 20_000 });
    await page.waitForTimeout(3000); // let shelves lazy-load
    for (const sel of SELECTORS.hideShorts) {
      const visible = await page
        .locator(sel)
        .evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).length);
      expect(visible, `${sel} visible on ${url}`).toBe(0);
    }
  }
});

test('opening a /shorts/ link plays it as a normal video', async ({ context }) => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/shorts/jNQXAC9IVRw'); // any valid id works; only the URL is checked
  await dismissConsent(page);
  await expect(page).toHaveURL(/youtube\.com\/watch\?v=jNQXAC9IVRw/, { timeout: 20_000 });
});

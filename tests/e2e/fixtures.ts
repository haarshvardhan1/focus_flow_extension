import { chromium, test as base, type BrowserContext, type Worker } from '@playwright/test';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const EXT = path.resolve('.output/chrome-mv3');

/** Launch Chromium with the built extension, using `dir` as the user-data dir. */
export function launchExt(dir: string) {
  return chromium.launchPersistentContext(dir, {
    channel: 'chromium', // new headless supports extensions
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
}

export async function getSw(ctx: BrowserContext): Promise<Worker> {
  return ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
}

export const test = base.extend<{
  context: BrowserContext;
  sw: Worker;
  extId: string;
  site: { allowed: string; blocked: string };
}>({
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-pw-'));
    const ctx = await launchExt(dir);
    await use(ctx);
    await ctx.close();
    fs.rmSync(dir, { recursive: true, force: true });
  },
  sw: async ({ context }, use) => {
    const sw = await getSw(context);
    // wait for onInstalled to seed default state
    await expect_(async () => {
      if (!(await sw.evaluate(async () => (await chrome.storage.local.get('focusflow')).focusflow)))
        throw new Error('no state');
    });
    await use(sw);
  },
  extId: async ({ sw }, use) => use(new URL(sw.url()).host),
  // Local server reachable as "localhost" (allowed) and "127.0.0.1" (blocked): no real network needed.
  // eslint-disable-next-line no-empty-pattern
  site: async ({}, use) => {
    const srv = http.createServer((_, res) => {
      res.setHeader('content-type', 'text/html');
      res.end('<h1 id="ok">site ok</h1>');
    });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    const port = (srv.address() as { port: number }).port;
    await use({ allowed: `http://localhost:${port}/`, blocked: `http://127.0.0.1:${port}/` });
    srv.close();
  },
});
export const expect = test.expect;
async function expect_(fn: () => Promise<void>) {
  await expect
    .poll(
      async () => {
        try {
          await fn();
          return true;
        } catch {
          return false;
        }
      },
      { timeout: 10_000 },
    )
    .toBe(true);
}

/** Run code inside the extension (service worker) context. */
export async function setPreset(sw: Worker, patterns: string[]) {
  await sw.evaluate(async (patterns) => {
    const k = 'focusflow';
    const s = (await chrome.storage.local.get(k))[k] as any;
    s.presets[0].entries = patterns.map((p: string, i: number) => ({
      id: 'e' + i,
      pattern: p,
      kind: 'domain',
    }));
    await chrome.storage.local.set({ [k]: s });
  }, patterns);
}

/** Send a message exactly like the popup would. */
export async function send<T = unknown>(extPage: import('@playwright/test').Page, msg: object): Promise<T> {
  return extPage.evaluate((m) => chrome.runtime.sendMessage(m), msg) as Promise<T>;
}

import { defineConfig } from '@playwright/test';

// Live-YouTube canary. Not part of the normal suite: it needs the real network and
// can break whenever YouTube changes its markup, which is exactly what it is for.
export default defineConfig({
  testDir: './tests/smoke',
  timeout: 60_000,
  retries: 1,
  workers: 1,
  reporter: 'list',
});

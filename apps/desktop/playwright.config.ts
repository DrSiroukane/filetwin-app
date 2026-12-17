import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'test',
  testMatch: 'app.spec.ts',
  workers: 1,
  timeout: 60_000,
});

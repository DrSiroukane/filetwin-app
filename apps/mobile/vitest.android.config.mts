import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/kotlin-report.test.ts', 'test/emulator.test.ts'],
    testTimeout: 240_000,
    hookTimeout: 120_000,
    // Each emulator test continues from the previous one.
    bail: 1,
  },
});

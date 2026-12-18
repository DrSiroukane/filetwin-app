import { defineConfig } from 'vitest/config';

// Only tests that need no Android tools. See vitest.android.config.mts for the others.
export default defineConfig({
  test: {
    include: [
      'test/text.test.ts',
      'test/results.test.ts',
      'test/overview.test.ts',
      'test/contrast.test.ts',
      'test/licences.test.ts',
      'test/no-english.test.ts',
    ],
  },
});

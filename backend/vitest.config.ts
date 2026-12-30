import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'integration',
          include: ['test/integration/**/*.test.ts'],
          globalSetup: ['test/global-setup.ts'],
          // All files share one database, so they must not run at the same time.
          fileParallelism: false,
          // Deadlocks and lock timeouts take seconds to surface. Waiting for them shows the real
          // error and keeps stuck requests from disturbing the next test.
          testTimeout: 30_000,
        },
      },
    ],
  },
});

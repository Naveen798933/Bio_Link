import { defineConfig } from 'vitest/config';

// Keep server tests independent of the parent frontend include patterns.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.spec.ts'],
  },
});

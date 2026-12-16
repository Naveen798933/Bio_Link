import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      react: path.resolve(__dirname, 'node_modules/react'),
      'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
    },
    dedupe: ['react', 'react-dom'],
  },
  test: {
    include: [
      'src/__tests__/**/*.test.{ts,tsx}',
      'admin/src/__tests__/**/*.test.{ts,tsx}',
    ],
    environment: 'node',
  },
});

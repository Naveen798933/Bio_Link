import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^react$/,
        replacement: path.resolve(__dirname, 'node_modules/react/index.js'),
      },
      {
        find: /^react\/jsx-runtime$/,
        replacement: path.resolve(
          __dirname,
          'node_modules/react/jsx-runtime.js'
        ),
      },
      {
        find: /^react\/jsx-dev-runtime$/,
        replacement: path.resolve(
          __dirname,
          'node_modules/react/jsx-dev-runtime.js'
        ),
      },
      {
        find: /^react-dom$/,
        replacement: path.resolve(__dirname, 'node_modules/react-dom/index.js'),
      },
      {
        find: /^react-dom\/client$/,
        replacement: path.resolve(
          __dirname,
          'node_modules/react-dom/client.js'
        ),
      },
    ],
    dedupe: ['react', 'react-dom'],
  },
  test: {
    include: [
      'pythonSandbox.test.mjs',
      'src/__tests__/**/*.test.{ts,tsx}',
      'admin/src/__tests__/**/*.test.{ts,tsx}',
    ],
    environment: 'node',
    server: {
      deps: {
        inline: ['@testing-library/react', 'react', 'react-dom'],
      },
    },
  },
});

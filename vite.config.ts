import {lessonPages} from './lessonPages';
import { copyFileSync, mkdirSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Serve the pinned interpreter from our origin in dev and production.
const runtime = 'public/python-runtime/0.27.2';
mkdirSync(runtime, { recursive: true });
for (const file of ['pyodide.mjs', 'pyodide.asm.js', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']) {
  copyFileSync('node_modules/pyodide/' + file, runtime + '/' + file);
}

export default defineConfig({
  plugins: [react(), tailwindcss(), lessonPages()],
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          // Tiny shared helpers (used by CodeMirror and Recharts) must not drag the
          // whole charts bundle into pages that only need the editor.
          if (id.includes('/@babel/runtime/') || id.includes('/tslib/') || id.includes('/clsx/')) {
            return 'react-vendor';
          }
          // Let Rollup isolate the lazy 3D scene without pulling shared React helpers into it.
          if (
            id.includes('/@uiw/react-codemirror/') ||
            id.includes('/@codemirror/') ||
            id.includes('/@lezer/')
          ) {
            return 'codemirror-vendor';
          }
          if (id.includes('/recharts/') || id.includes('/d3-') || id.includes('/victory-vendor/')) {
            return 'charts-vendor';
          }
          if (id.includes('/gsap/') || id.includes('/framer-motion/') || id.includes('/motion-dom/') || id.includes('/motion-utils/')) {
            return 'motion-vendor';
          }
          if (id.includes('/@supabase/')) {
            return 'supabase-vendor';
          }
          if (id.includes('/lucide-react/')) {
            return 'icons-vendor';
          }
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/react-router') ||
            id.includes('/scheduler/')
          ) {
            return 'react-vendor';
          }
          return undefined;
        },
      },
    },
  },
});

import { defineConfig } from 'vite';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: './',
  server: { host: true, port: 5173 },
  build: {
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      input: {
        store: resolve(root, 'index.html'),
        crm: resolve(root, 'crm/index.html'),
      },
    },
  },
});

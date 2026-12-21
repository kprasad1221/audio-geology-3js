import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  base: './',
  publicDir: 'terrabanana/public',
  server: {
    fs: { allow: [fileURLToPath(new URL('../', import.meta.url))] }
  },
  build: {
    rollupOptions: {
      input: {
        operators: fileURLToPath(new URL('./index.html', import.meta.url)),
        fold: fileURLToPath(new URL('./fold.html', import.meta.url))
      }
    }
  },
  worker: { format: 'es' }
});

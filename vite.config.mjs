import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  base: './',
  build: { rollupOptions: { input: {
    editor: fileURLToPath(new URL('./index.html', import.meta.url)),
    lettering: fileURLToPath(new URL('./lettering.html', import.meta.url)),
  } } },
});

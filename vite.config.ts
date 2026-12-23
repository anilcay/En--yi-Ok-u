import { defineConfig } from 'vite';
export default defineConfig({
  root: 'client',
  base: './', // site oyunu alt klasörde açar, yollar göreli olmalı
  build: { outDir: '../dist/client', emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 900, target: 'es2022' },
  server: { port: 5180, strictPort: true, host: '127.0.0.1', proxy: { '/ws': { target: 'ws://127.0.0.1:5190', ws: true } } },
});

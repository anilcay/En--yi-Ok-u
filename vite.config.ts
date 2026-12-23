import { defineConfig } from 'vite';
// Sporist sürümünde sitenin SDK'sı oyun kodundan önce yüklenir. Kendi klasöründe açılan sürümde SDK yoktur.
const sdk = process.env.SPORIST === '1' ? '<script src="/sporist-sdk.js"></script>' : '';
export default defineConfig({
  root: 'client',
  base: './', // site oyunu alt klasörde açar, yollar göreli olmalı
  plugins: [{ name: 'sporist-sdk', transformIndexHtml: { order: 'post', handler: (html) => html.replace('<!--SPORIST-->', sdk) } }],
  css: { postcss: {} }, // üst klasörlerdeki postcss ayarlarını yok say
  build: { outDir: '../dist/client', emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 900, target: 'es2022', modulePreload: { polyfill: false } },
  server: { port: 5180, strictPort: true, host: '127.0.0.1', proxy: { '/ws': { target: 'ws://127.0.0.1:5190', ws: true } } },
});

// Oyunu dist/client klasörüne, maç sunucusunu tek dosya olarak dist/en-iyi-okcu.mjs dosyasına derler.
import { build as vite } from 'vite';
import { build as esbuild } from 'esbuild';
export async function build(sporist = false) {
  process.env.SPORIST = sporist ? '1' : '';
  await Promise.all([
    vite({ logLevel: 'warn' }),
    esbuild({
      entryPoints: ['server/index.ts'], outfile: 'dist/en-iyi-okcu.mjs', bundle: true, platform: 'node', format: 'esm', target: 'node20', logLevel: 'warning',
      external: ['bufferutil', 'utf-8-validate'], // ws bunları varsa kullanır, gerekmez
      banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    }),
  ]);
}
if (process.argv[1]?.replaceAll('\\', '/').endsWith('scripts/build.mjs')) { await build(false); console.log('Hazır: dist/client ve dist/en-iyi-okcu.mjs'); }

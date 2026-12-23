// npm run sporist [Sporist klasörü]
// Oyunu derler ve teslim dosyalarını Sporist'e koyar. Sporist klasörü yoksa aynı düzende ./teslim klasörüne koyar.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from './build.mjs';

const GAME = 'en-iyi-okcu';
const asked = process.argv[2] ?? process.env.SPORIST_DIR;
let root = resolve(asked ?? 'C:/Users/Win10/Desktop/Sporist');
if (!existsSync(join(root, 'public', 'games'))) {
  if (asked) { console.error(`Sporist klasörü değil (public/games yok): ${root}`); process.exit(1); }
  console.log(`Sporist bu bilgisayarda yok (${root}). Dosyalar ./teslim klasörüne konuyor.`);
  root = resolve('teslim');
}
await build(true);
const out = join(root, 'public', 'games', GAME), srv = join(root, 'game-servers');
rmSync(out, { recursive: true, force: true }); // yalnızca bu oyunun kendi klasörü
mkdirSync(out, { recursive: true }); mkdirSync(srv, { recursive: true });
cpSync('dist/client', out, { recursive: true });
for (const f of ['game.json', 'cover.webp']) cpSync(join('sporist', f), join(out, f));
cpSync(`dist/${GAME}.mjs`, join(srv, `${GAME}.mjs`));

const html = readFileSync(join(out, 'index.html'), 'utf8');
const bad = [];
const at = html.indexOf('/sporist-sdk.js'), code = html.indexOf('type="module"');
if (at < 0 || at > code) bad.push('SDK oyun kodundan önce yüklenmiyor');
if (/(src|href)="\/(?!sporist-sdk\.js)/.test(html)) bad.push('kökten başlayan dosya yolu var');
JSON.parse(readFileSync(join(out, 'game.json'), 'utf8'));
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
const size = files.reduce((a, f) => a + statSync(join(f.parentPath, f.name)).size, 0);
console.log(`Kondu:\n  ${out} (${files.length} dosya, ${(size / 1e6).toFixed(1)} MB)\n  ${join(srv, `${GAME}.mjs`)}`);

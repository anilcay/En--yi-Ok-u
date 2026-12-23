// Blender'ı arka planda açıp bütün modelleri yeniden üretir. Oyunu derlemek için gerekmez.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
const places = [
  process.env.BLENDER,
  'C:/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe',
  'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe',
].filter(Boolean);
const exe = places.find((p) => existsSync(p));
if (!exe) { console.error('Blender bulunamadı. BLENDER ortam değişkenine blender.exe yolunu yaz.'); process.exit(1); }
const r = spawnSync(exe, ['-b', '--factory-startup', '--python', 'blender/uret.py', '--', 'client/public/assets', ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(r.status ?? 1);

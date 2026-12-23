// Geliştirme: oyun http://127.0.0.1:5180, maç sunucusu 5190. İki sekme aç, iki ayrı oyuncu olursun.
import { spawn } from 'node:child_process';
const run = (args, env = {}) => spawn(process.execPath, args, { stdio: 'inherit', env: { ...process.env, ...env } });
const kids = [run(['--import', 'tsx', '--watch', 'server/index.ts', '5190'], { DEV: '1' }), run(['node_modules/vite/bin/vite.js'])];
const stop = () => { kids.forEach((k) => k.kill()); process.exit(); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
kids.forEach((k) => k.on('exit', stop));

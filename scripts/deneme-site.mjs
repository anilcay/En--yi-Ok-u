// npm run site: Sporist'i taklit eden küçük deneme sitesi (http://127.0.0.1:5200/?oyuncu=Ada).
// ./teslim içindeki gerçek teslim dosyalarını açar, imzalı kimlik verir, maç sonucunu ekrana yazar.
// SDK ve biçimler Sporist'inkine göre taklit edilir (docs/mac-sunucusu.md), gerçek sitenin yerine geçmez.
import { spawn } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.PORT ?? 5200), WS = PORT + 1, GAME = 'en-iyi-okcu', SECRET = randomBytes(24).toString('hex');
const root = join('teslim', 'public', 'games', GAME);
if (!existsSync(root)) { console.error('Önce "npm run sporist" çalıştır.'); process.exit(1); }
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.woff': 'font/woff' };
// Site sıkı güvenlik başlığı kullansa da oyun çalışmalı
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self'; connect-src 'self' ws: wss:; frame-ancestors 'self'";
const SDK = `(() => { const q = new URLSearchParams(location.search), who = q.get('oyuncu') || 'Misafir'; const log = (window.sdkLog = []);
const put = (c) => { for (const w of [window, parent]) { const u = new URL(w.location.href); c ? u.searchParams.set('oda', c) : u.searchParams.delete('oda'); w.history.replaceState(null, '', u); } };
window.Sporist = { ready() { log.push('ready'); }, getTicket: async () => fetch('/bilet?oyuncu=' + encodeURIComponent(who)).then((r) => r.text()), getUser: async () => ({ name: who, guest: false }), getRoom: async () => q.get('oda'),
setRoom(c) { log.push('setRoom:' + c); put(c); }, getServer: async () => '/ws/${GAME}', getInviteLink: async (c) => location.origin + '/?oda=' + c, gameStart() { log.push('gameStart'); }, gameOver() { log.push('gameOver'); },
save(v) { localStorage.setItem('site-' + who, JSON.stringify(v)); }, load: async () => JSON.parse(localStorage.getItem('site-' + who) || 'null') }; })();`;
const results = [], users = [];
const http = createServer((q, s) => {
  const u = new URL(q.url, 'http://x'), send = (t, b, c = 200, h = {}) => s.writeHead(c, { 'content-type': t, ...h }).end(b);
  if (u.pathname === '/sonuc' && q.method === 'POST') {
    let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => {
      if (q.headers.authorization !== `Bearer ${SECRET}`) return send('text/plain', '', 401);
      results.push(JSON.parse(b)); console.log('SONUÇ', b); send('application/json', '{}');
    }); return;
  }
  if (u.pathname === '/sonuclar') return send('application/json', JSON.stringify(results));
  if (u.pathname === '/sporist-sdk.js') return send('text/javascript', SDK);
  if (u.pathname === '/bilet') {
    const name = u.searchParams.get('oyuncu') ?? 'Misafir';
    if (!users.includes(name)) users.push(name);
    const p = Buffer.from(JSON.stringify({ id: users.indexOf(name) + 1, name, game: GAME, exp: Date.now() + 60_000 })).toString('base64url');
    return send('text/plain', `${p}.${createHmac('sha256', SECRET).update(p).digest('base64url')}`);
  }
  if (u.pathname === '/') return send('text/html; charset=utf-8', `<!doctype html><title>Deneme sitesi</title><style>body{margin:0;background:#222;height:100vh;display:grid;place-content:center}iframe{border:0;width:min(100vw,177.78vh);aspect-ratio:16/9}</style><iframe src="/games/${GAME}/${u.search.replace(/"/g, '')}" allow="fullscreen; clipboard-write"></iframe>`);
  const pre = `/games/${GAME}/`;
  if (!u.pathname.startsWith(pre)) return send('text/plain', 'yok', 404);
  const f = join(root, normalize(decodeURIComponent(u.pathname.slice(pre.length)) || 'index.html'));
  if (!f.startsWith(root) || !existsSync(f)) return send('text/plain', 'yok', 404);
  send(TYPES[extname(f)] ?? 'application/octet-stream', readFileSync(f), 200, { 'content-security-policy': CSP });
});
// /ws/<oyun> → maç sunucusunun /ws yolu
http.on('upgrade', (q, sock, head) => {
  if (q.url !== `/ws/${GAME}`) { sock.destroy(); return; }
  const to = connect(WS, '127.0.0.1', () => { to.write(`GET /ws HTTP/1.1\r\n${Object.entries(q.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\nx-real-ip: ${q.socket.remoteAddress}\r\n\r\n`); to.write(head); sock.pipe(to).pipe(sock); });
  to.on('error', () => sock.destroy()); sock.on('error', () => to.destroy());
});
const srv = spawn(process.execPath, [join('teslim', 'game-servers', `${GAME}.mjs`), String(WS)], { stdio: 'inherit', env: { ...process.env, DEV: '', HOST: '127.0.0.1', GAME, TICKET_SECRET: SECRET, RESULT_URL: `http://127.0.0.1:${PORT}/sonuc`, TRUST_PROXY: '1', CHAT: 'off' } });
for (const e of ['SIGINT', 'SIGTERM', 'exit']) process.on(e, () => { srv.kill(); if (e !== 'exit') process.exit(); });
http.listen(PORT, '127.0.0.1', () => console.log(`Deneme sitesi: http://127.0.0.1:${PORT}/?oyuncu=Ada  ve  http://127.0.0.1:${PORT}/?oyuncu=Efe`));

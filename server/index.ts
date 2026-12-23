/** Maç sunucusu. Kullanım: node en-iyi-okcu.mjs <port> */
import { createServer, type IncomingMessage } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import type { ToClient } from '../shared/protocol.ts';
import { Hub } from './hub.ts';
import type { User } from './room.ts';
import { Reporter, devTicket, verifyTicket } from './sporist.ts';

const env = process.env;
const on = (v: string | undefined, d: boolean) => (v === undefined || v === '' ? d : !/^(0|false|off|no|hayir|hayır)$/i.test(v));
const PORT = Number(process.argv[2] ?? env.PORT ?? 5190);
const HOST = env.HOST || '127.0.0.1';
const GAME = env.GAME || 'en-iyi-okcu';
const SECRET = env.TICKET_SECRET ?? '';
const DEV = env.DEV === '1';
if (!SECRET && !DEV) { console.error('TICKET_SECRET tanımlı değil. Yerelde denemek için DEV=1 kullan.'); process.exit(1); }
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) { console.error('Geçersiz port.'); process.exit(1); }

const PER_IP = 20, MAX_ALL = 2000, RATE = 40, BURST = 90, HELLO_MS = 8000;
const reporter = new Reporter(env.RESULT_URL ?? '', SECRET, GAME, Number(env.RETRY_SCALE ?? 1));
const hub = new Hub((r) => reporter.send(r), on(env.CHAT, true), DEV ? Number(env.SPEED ?? 1) : 1);
const ips = new Map<string, number>();
const ipOf = (q: IncomingMessage) => {
  // Vekil sunucu kendi gördüğü adresi sona ekler; öndekileri istemci uydurabilir
  const f = on(env.TRUST_PROXY, false) ? String(q.headers['x-forwarded-for'] ?? '').split(',').pop()!.trim() : '';
  return f || q.socket.remoteAddress || '?';
};

const http = createServer((q, s) => { s.writeHead(q.url === '/saglik' ? 200 : 404, { 'content-type': 'text/plain' }).end(q.url === '/saglik' ? 'tamam' : ''); });
const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });
const sockets = new Map<User, WebSocket>();
const alive = new WeakMap<WebSocket, boolean>();

wss.on('connection', (ws, q) => {
  const ip = ipOf(q), n = (ips.get(ip) ?? 0) + 1;
  ips.set(ip, n);
  let user: User | null = null, tokens = BURST, last = Date.now();
  const send = (m: ToClient) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };
  const timer = setTimeout(() => ws.close(4001, 'kimlik yok'), HELLO_MS);
  alive.set(ws, true);
  ws.on('pong', () => alive.set(ws, true));
  ws.on('error', () => {});
  ws.on('close', () => {
    clearTimeout(timer);
    const c = (ips.get(ip) ?? 1) - 1;
    if (c) ips.set(ip, c); else ips.delete(ip);
    if (user && sockets.get(user) === ws) { sockets.delete(user); hub.drop(user, Date.now()); }
  });
  if (n > PER_IP || wss.clients.size > MAX_ALL) { ws.close(4008, 'çok bağlantı'); return; }
  ws.on('message', (data, binary) => {
    const now = Date.now();
    tokens = Math.min(BURST, tokens + ((now - last) / 1000) * RATE); last = now;
    if (--tokens < 0) { ws.close(4008, 'çok mesaj'); return; }
    if (binary) return;
    try {
      const m: unknown = JSON.parse(String(data));
      if (!m || typeof m !== 'object' || Array.isArray(m)) return;
      const msg = m as Record<string, unknown>;
      if (user) { if (sockets.get(user) === ws) hub.message(user, msg, now); return; }
      if (msg.k !== 'hello') return;
      const who = (SECRET && verifyTicket(msg.ticket, SECRET, GAME, now)) || (DEV && devTicket(msg.ticket)) || null;
      if (!who) { send({ k: 'error', code: 'kimlik', text: 'Kimlik doğrulanamadı.' }); ws.close(4003, 'kimlik geçersiz'); return; }
      clearTimeout(timer);
      const old = hub.users.get(who.id), before = old && sockets.get(old);
      user = hub.enter(who, msg, send, now);
      sockets.set(user, ws);
      before?.close(4009, 'başka yerden girildi'); // aynı kişi iki sekmede oynamasın
    } catch (e) {
      if (!(e instanceof SyntaxError)) console.error('[mesaj]', e);
    }
  });
});
setInterval(() => hub.tick(Date.now()), 40);
setInterval(() => { for (const ws of wss.clients) { if (!alive.get(ws)) { ws.terminate(); continue; } alive.set(ws, false); ws.ping(); } }, 10_000);
process.on('uncaughtException', (e) => console.error('[beklenmeyen]', e));
process.on('unhandledRejection', (e) => console.error('[beklenmeyen]', e));
http.on('error', (e) => { console.error(e.message); process.exit(1); });
http.listen(PORT, HOST, () => console.log(`${GAME} maç sunucusu ${HOST}:${PORT}/ws${DEV ? ' (deneme kipi)' : ''}`));
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => process.exit(0));

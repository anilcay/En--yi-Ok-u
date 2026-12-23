import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import WebSocket from 'ws';
import type { RoomView, ToClient } from '../shared/protocol.ts';
import { makeRound, windFor } from '../shared/duel.ts';
import { MID, SPEED } from '../shared/meter.ts';
import { posAt, solve } from '../shared/sim.ts';

// Sunucu gerçek hâliyle, ayrı bir süreçte çalışır. SPEED bekleme sürelerini kısaltır (raund süreleri aynı kalır).
const SECRET = 'deneme-anahtari', GAME = 'en-iyi-okcu', PORT = 5291, RPORT = 5292;
const results: { body: any; auth: string }[] = [];
let fail = 2, server: ChildProcess, tries: string[] = [];
const sink = createServer((q, s) => {
  let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => {
    const body = JSON.parse(b); tries.push(body.match.id);
    if (fail-- > 0) { s.writeHead(503).end(); return; }
    results.push({ body, auth: String(q.headers.authorization) }); s.writeHead(200).end('{}');
  });
});
const ticket = (id: number | null, name: string, o: { exp?: number; secret?: string; game?: string } = {}) => {
  const b = Buffer.from(JSON.stringify({ id, name, game: o.game ?? GAME, exp: o.exp ?? Date.now() + 60_000 })).toString('base64url');
  return `${b}.${createHmac('sha256', o.secret ?? SECRET).update(b).digest('base64url')}`;
};
let nextUser = 1;
class P {
  ws!: WebSocket; msgs: ToClient[] = []; room: RoomView | null = null; closed = 0; off = 0; user: number | null = nextUser++; guest = randomUUID();
  constructor(readonly name: string) {}
  async open(t = ticket(this.user, this.name)): Promise<this> {
    this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    this.ws.on('message', (d) => {
      const m = JSON.parse(String(d)) as ToClient; this.msgs.push(m);
      if (m.k === 'room') { this.room = m.room; this.off = m.now - Date.now(); }
      if (m.k === 'left') this.room = null;
    });
    this.ws.on('close', (c) => { this.closed = c; });
    await new Promise((r) => this.ws.once('open', r));
    this.send({ k: 'hello', ticket: t, guest: this.guest, char: 1, bow: 1 });
    await until(() => this.msgs.some((m) => m.k === 'welcome') || this.closed > 0, 3000);
    return this;
  }
  get id(): string { return this.has('welcome').id; }
  send(m: object): void { this.ws.send(JSON.stringify(m)); }
  get seat(): number { return this.room!.seats.findIndex((s) => s?.id === this.id); }
  has(k: string): any { return this.msgs.find((m) => m.k === k); }
  /** Raundu oynar: her fırsatta hedefin ortasından `err` kadar şaşarak atar. */
  auto(err: number, mark = MID): void {
    let last = -9;
    const it = setInterval(() => {
      const r = this.room, m = r?.match;
      if (this.ws.readyState !== WebSocket.OPEN) { clearInterval(it); return; }
      if (!r || !m || r.phase !== 'play') { last = -9; return; }
      const t = (Date.now() + this.off - m.start) / 1000, info = makeRound(m.type, m.seed);
      const used = this.msgs.filter((x) => x.k === 'shot' && x.s === this.seat).length - this.base;
      if (t - last < 1.2 || (info.arrows && used >= info.arrows)) return;
      const g = info.targets.find((x) => posAt(x, t).on && posAt(x, t + 1).on && posAt(x, t).y > 1 && !this.msgs.some((h) => h.k === 'hit' && h.h.id === x.id && info.type === 'balon'));
      if (!g) return;
      last = t;
      const s = solve(g, t, windFor(info, used));
      this.send({ k: 'shot', n: used, y: s.yaw + err, p: s.pitch, h: mark / SPEED, t });
    }, 60);
    this.timers.push(it);
  }
  timers: NodeJS.Timeout[] = [];
  /** Önceki raundlarda atılan ok sayısı */
  get base(): number {
    let i = this.msgs.length - 1;
    for (; i >= 0; i--) { const m = this.msgs[i]!; if (m.k === 'room' && m.room.phase === 'ready') break; }
    return this.msgs.slice(0, Math.max(0, i)).filter((x) => x.k === 'shot' && x.s === this.seat).length;
  }
  bye(): void { this.timers.forEach(clearInterval); this.ws.terminate(); }
}
const until = async (f: () => unknown, ms: number, what = '') => {
  const t0 = Date.now();
  while (!f()) { if (Date.now() - t0 > ms) throw new Error(`zaman aşımı ${what}`); await new Promise((r) => setTimeout(r, 15)); }
};

before(async () => {
  await new Promise<void>((r) => sink.listen(RPORT, '127.0.0.1', r));
  server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts', String(PORT)], {
    env: { ...process.env, DEV: '1', SPEED: '0.12', RETRY_SCALE: '0.1', TICKET_SECRET: SECRET, RESULT_URL: `http://127.0.0.1:${RPORT}/`, GAME }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((r) => server.stdout!.once('data', r));
});
after(() => { server.kill(); sink.close(); sink.closeAllConnections(); });

// Birbirinden bağımsız denemeler aynı sunucuda aynı anda koşar
describe('maç sunucusu', { concurrency: true }, () => {
test('geçersiz, süresi geçmiş ve başka oyuna ait kimlik reddedilir', async () => {
  const bad = [ticket(1, 'A', { secret: 'yanlis' }), ticket(1, 'A', { exp: Date.now() - 1 }), ticket(1, 'A', { game: 'voleybolist' }), 'x', '', null, `${ticket(1, 'A')}x`];
  await Promise.all(bad.map(async (t) => { const p = await new P('A').open(t as string); assert.equal(p.closed, 4003, String(t)); assert.ok(!p.has('welcome')); }));
});

test('bozuk mesajlar sunucuyu düşürmez, mesaj yağmuru bağlantıyı kapatır', async () => {
  const p = await new P('Bozuk').open();
  for (const m of ['{', '[]', 'null', '5', '{"k":"shot"}', '{"k":"shot","y":1e999,"p":null,"w":"x","t":{}}', '{"k":"join","code":{}}', '{"k":"__proto__"}', '{"k":"emote","i":99}', '{"k":"start"}', '{"k":"again"}', '{"k":"bot"}']) p.ws.send(m);
  p.send({ k: 'ping', c: 7 });
  await until(() => p.has('pong'), 2000);
  for (let i = 0; i < 300; i++) p.send({ k: 'ping', c: i });
  await until(() => p.closed === 4008, 3000);
  const q = await new P('Sağlam').open(); assert.ok(q.has('welcome')); q.bye();
});

test('misafir: ayrı oyuncu sayılır, anahtarıyla geri döner, yalnız misafirlerin maçı bildirilmez', { timeout: 20_000 }, async () => {
  const a = new P('Misafir'), b = new P('Misafir'); a.user = b.user = null; await a.open(); await b.open();
  assert.notEqual(a.id, b.id); assert.ok(!a.id.includes(a.guest)); assert.equal(a.closed, 0);
  a.send({ k: 'create' }); await until(() => a.room, 2000); b.send({ k: 'join', code: a.room!.code }); await until(() => b.room, 2000);
  a.send({ k: 'start' }); await until(() => a.room!.phase === 'play', 5000);
  const id = a.room!.match!.id; b.ws.terminate(); await until(() => a.room!.seats.some((s) => !s!.online), 2000);
  const b2 = new P('Misafir'); b2.user = null; b2.guest = b.guest; await b2.open(); await until(() => b2.room, 2000); assert.equal(b2.room!.match!.id, id);
  b2.send({ k: 'leave' }); await until(() => a.room!.phase === 'end', 2000); await new Promise((r) => setTimeout(r, 1000)); assert.ok(!tries.includes(id));
  a.bye(); b2.bye();
});

test('oda: davet koduyla girilir, tam maç oynanır, iki taraf aynı sonucu görür, sonuç yeniden denenerek bildirilir', { timeout: 110_000 }, async () => {
  const a = await new P('Ayşe').open(), b = await new P('Barış').open(), c = await new P('Can').open();
  a.send({ k: 'create' }); await until(() => a.room, 2000);
  assert.equal(a.room!.title, 'Ayşe odası'); assert.equal(a.room!.quick, false);
  b.send({ k: 'join', code: 'ZZZZZ' }); await until(() => b.has('error'), 2000);
  b.send({ k: 'join', code: a.room!.code.toLowerCase() }); await until(() => b.room, 2000);
  c.send({ k: 'join', code: a.room!.code }); await until(() => c.has('error')?.code === 'dolu', 2000);
  b.send({ k: 'start' }); await new Promise((r) => setTimeout(r, 150)); assert.equal(a.room!.phase, 'wait'); // yalnız oda sahibi başlatır
  a.send({ k: 'start' });
  a.auto(0); b.auto(0.02, 0.7); // a yeşilde, b sarıda bırakır
  await until(() => a.room?.phase === 'end' && b.room?.phase === 'end', 100_000, 'maç sonu');
  assert.deepEqual(a.room!.match, b.room!.match);
  const m = a.room!.match!; assert.equal(m.winner, 0); assert.equal(m.wins[0], 2);
  await until(() => results.some((r) => r.body.match.id === m.id), 8000, 'sonuç');
  const r = results.find((x) => x.body.match.id === m.id)!, w = r.body.match;
  assert.equal(r.body.game, GAME); assert.equal(w.quick, false); assert.equal(w.ranked, true); assert.deepEqual(w.score, m.wins); assert.ok(Number.isInteger(w.startedAt) && w.endedAt > w.startedAt);
  assert.deepEqual(w.players, [{ user: a.user, team: 0, won: true, left: false }, { user: b.user, team: 1, won: false, left: false }]);
  assert.equal(r.auth, `Bearer ${SECRET}`);
  assert.ok(tries.length >= 3, 'yeniden denendi');
  // rövanş
  a.send({ k: 'again' }); b.send({ k: 'again' }); await until(() => a.room?.phase === 'intro', 2000); assert.notEqual(a.room!.match!.id, m.id);
  // kaçan kaybeder
  b.send({ k: 'leave' }); await until(() => a.room?.phase === 'end', 2000); assert.equal(a.room!.match!.winner, 0); assert.equal(a.room!.match!.fled, 1);
  await until(() => results.some((x) => x.body.match.id === a.room!.match!.id && x.body.match.players[1].left && !x.body.match.players[1].won), 5000);
  a.bye(); b.bye(); c.bye();
});

test('hızlı maç: bot girer, gerçek rakip gelince baştan başlar, kopan geri döner, dönmeyen kaybeder', { timeout: 60_000 }, async () => {
  const a = await new P('Hızlı').open();
  a.send({ k: 'quick' }); await until(() => a.room, 1000);
  assert.ok(a.room!.until - (Date.now() + a.off) > 1500); // 20 sn × 0,12
  await until(() => a.room!.seats.some((s) => s?.bot), 6000, 'bot');
  const first = a.room!.match!.id;
  await until(() => a.room!.phase === 'play', 5000);
  await until(() => a.msgs.some((m) => m.k === 'shot' && m.s !== a.seat), 9000, 'bot atışı');
  const b = await new P('Rakip').open(); b.send({ k: 'join', code: a.room!.code }); await until(() => b.has('error')?.code === 'yok', 2000); // hızlı maça kodla girilmez
  b.send({ k: 'quick' });
  await until(() => a.room!.match?.id !== first, 2000, 'yeniden başlama');
  assert.ok(a.room!.seats.every((s) => s && !s.bot)); assert.equal(a.room!.phase, 'intro');
  await until(() => a.room!.phase === 'play', 5000);
  // kurallar: aynı anda ikinci atış ve çok hızlı atış reddedilir
  await new Promise((r) => setTimeout(r, 900));
  const t = (Date.now() + a.off - a.room!.match!.start) / 1000;
  a.send({ k: 'shot', n: 7, y: 0, p: 0.05, h: t + 2, t }); // raunttan uzun süre gerilmiş olamaz
  a.send({ k: 'shot', n: 0, y: 0, p: 0.05, h: 0.8, t }); a.send({ k: 'shot', n: 1, y: 0, p: 0.05, h: 0.8, t: t + 0.05 });
  await until(() => a.msgs.filter((m) => m.k === 'deny').length === 2, 2000); assert.equal(a.msgs.filter((m) => m.k === 'shot' && m.s === a.seat && m.n < 9).length, 1);
  // kopma ve dönüş
  const id = a.room!.match!.id;
  b.ws.terminate(); await until(() => a.room!.seats.some((s) => s && !s.online), 2000);
  const b2 = new P('Rakip'); b2.user = b.user; await b2.open(); await until(() => b2.room, 2000);
  assert.equal(b2.room!.match!.id, id); assert.ok(a.room!.seats.every((s) => s!.online));
  b2.ws.terminate(); await until(() => a.room!.phase === 'end', 6000, 'dönmeyen'); assert.equal(a.room!.match!.winner, a.seat);
  a.bye();
});
});

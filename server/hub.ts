import { randomInt } from 'node:crypto';
import { BOW_COUNT, CHAR_COUNT, EMOTES, type ToClient } from '../shared/protocol.ts';
import { Room, type User } from './room.ts';
import type { Result, Who } from './sporist.ts';

const LETTERS = 'ABCDEFGHJKLMNPRSTUVYZ23456789';
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const idx = (v: unknown, n: number) => (num(v) && Number.isInteger(v) && v >= 0 && v < n ? v : 0);

/** Oyuncular ve odalar. Bağlantı ayrıntısını (WebSocket) bilmez. */
export class Hub {
  readonly users = new Map<string, User>();
  readonly rooms = new Map<string, Room>();
  constructor(private readonly report: (r: Result) => void, private readonly speed = 1) {}

  enter(who: Who, look: { char?: unknown; bow?: unknown }, send: (m: ToClient) => void, now: number): User {
    let u = this.users.get(who.id);
    if (!u) { u = { id: who.id, user: who.user, name: who.name, char: 0, bow: 0, room: null, online: true, since: 0, send }; this.users.set(who.id, u); }
    u.send = send; u.online = true; u.name = who.name;
    u.char = idx(look.char, CHAR_COUNT); u.bow = idx(look.bow, BOW_COUNT);
    send({ k: 'welcome', id: u.id, name: u.name, now });
    u.room?.push(now); // yarım kalan maça dönüş
    return u;
  }
  drop(u: User, now: number): void {
    u.online = false; u.since = now;
    if (u.room) u.room.push(now); else this.users.delete(u.id);
  }

  message(u: User, m: Record<string, unknown>, now: number): void {
    const r = u.room;
    switch (m.k) {
      case 'quick': {
        if (r) return;
        const open = [...this.rooms.values()].filter((x) => x.quick && x.canJoin() && x.humans.some((h) => h.online));
        // Önce bekleyen oyuncu, yoksa botla oynayan
        (open.find((x) => x.phase === 'wait') ?? open[0] ?? this.make(true)).join(u, now);
        return;
      }
      case 'create': if (!r) this.make(false).join(u, now); return;
      case 'join': {
        const code = typeof m.code === 'string' ? m.code.toUpperCase().slice(0, 8) : '';
        if (r?.code === code) { r.push(now); return; }
        const to = this.rooms.get(code);
        if (r) { if (r.playing) return; r.leave(u, now); }
        // Hızlı maçta rakibi sistem seçer: kodla girilebilseydi anlaşarak sıralama puanı toplanırdı
        if (!to || to.quick) u.send({ k: 'error', code: 'yok', text: 'Bu oda artık yok.' });
        else if (!to.join(u, now)) u.send({ k: 'error', code: 'dolu', text: 'Oda dolu.' });
        return;
      }
      case 'leave': r?.leave(u, now); return;
      case 'start': r?.start(u, now); return;
      case 'bot': if (r && !r.quick && r.phase === 'wait' && r.owner === u.id) r.addBot(now); return;
      case 'again': r?.again(u, now); return;
      case 'aim':
        if (r && num(m.y) && num(m.p) && num(m.d)) r.aim(u, Math.max(-1, Math.min(1, m.y)), Math.max(-1, Math.min(1, m.p)), Math.max(0, Math.min(1, m.d)));
        return;
      case 'shot':
        if (!r || !num(m.y) || !num(m.p) || !num(m.h) || !num(m.t)) return;
        if (!r.shot(r.seatOf(u), { yaw: m.y, pitch: m.p, held: m.h }, m.t, now)) u.send({ k: 'deny', n: num(m.n) ? m.n : -1 });
        return;
      case 'emote': if (r && num(m.i) && Number.isInteger(m.i) && m.i >= 0 && m.i < EMOTES.length) r.emote(u, m.i, now); return;
      case 'ping': u.send({ k: 'pong', c: num(m.c) ? m.c : 0, now }); return;
    }
  }
  private make(quick: boolean): Room {
    let code: string;
    do code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (this.rooms.has(code));
    const r = new Room(code, quick, this.report, this.speed);
    this.rooms.set(code, r);
    return r;
  }
  tick(now: number): void {
    for (const r of this.rooms.values()) {
      try { r.tick(now); } catch (e) { console.error(`[oda ${r.code}]`, e); for (const u of r.humans) { u.room = null; u.send({ k: 'left' }); } this.rooms.delete(r.code); }
      if (r.empty) this.rooms.delete(r.code);
    }
    for (const u of this.users.values()) if (!u.online && !u.room) this.users.delete(u.id);
  }
}

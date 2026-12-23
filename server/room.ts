import { randomInt, randomUUID } from 'node:crypto';
import { ORDER, WINS_NEEDED, makeRound, windFor, type RoundInfo, type RoundType } from '../shared/duel.ts';
import { QUICK_WAIT, RETURN_TIME, type HitInfo, type Phase, type RoomView, type Seat, type ToClient } from '../shared/protocol.ts';
import { loose, powerOf, scatterRng, type Pull } from '../shared/meter.ts';
import { MIN_POWER, PITCH_MAX, PITCH_MIN, RELOAD, YAW_MAX, isLasting, missDistance, shoot, type Impact, type Shot } from '../shared/sim.ts';
import { Bot } from './bot.ts';
import type { Result } from './sporist.ts';

export interface User {
  id: string;
  /** Sitedeki üye numarası, misafirde null */
  user: number | null;
  name: string; char: number; bow: number;
  room: Room | null;
  online: boolean;
  /** Koptuğu an (ms) */
  since: number;
  send(m: ToClient): void;
}
interface Side { user: User | null; bot: Bot | null; name: string; again: boolean; lastShot: number; lastEmote: number; miss: number }
interface Pending { seat: number; n: number; shot: Shot; t: number; hit: Impact }
interface Match {
  id: string; startedAt: number; round: number; golden: number; type: RoundType; seed: number; start: number; info: RoundInfo;
  wins: [number, number]; score: [number, number]; total: [number, number]; shots: [number, number];
  dead: Map<number, number>; pending: Pending[]; hits: HitInfo[]; last: number; winner: number; fled: number; doneAt: number;
}

export const TIMES = { intro: 4200, ready: 3600, between: 4200, end: 25_000, settle: 1300 };

export class Room {
  seats: (Side | null)[] = [null, null];
  owner = '';
  title = '';
  phase: Phase = 'wait';
  until = 0;
  match: Match | null = null;
  constructor(readonly code: string, readonly quick: boolean, private readonly report: (r: Result) => void, private readonly speed = 1) {}

  // --- oyuncular
  get humans(): User[] { return this.seats.flatMap((s) => (s?.user ? [s.user] : [])); }
  get empty(): boolean { return this.humans.length === 0; }
  get playing(): boolean { return this.phase !== 'wait' && this.phase !== 'end'; }
  /** Yeni oyuncu girebilir mi: boş yer ya da hızlı maçta bot koltuğu */
  canJoin(): boolean {
    if (this.phase === 'end') return false;
    return this.seats.some((s) => !s) ? this.phase === 'wait' : this.seats.some((s) => s?.bot);
  }
  seatOf(u: User): number { return this.seats.findIndex((s) => s?.user === u); }

  join(u: User, now: number): boolean {
    if (!this.canJoin()) return false;
    let i = this.seats.findIndex((s) => !s);
    if (i < 0) i = this.seats.findIndex((s) => s?.bot);
    this.seats[i] = { user: u, bot: null, name: u.name, again: false, lastShot: -9, lastEmote: 0, miss: Infinity };
    u.room = this;
    if (!this.owner) { this.owner = u.id; this.title = `${u.name} odası`; }
    if (this.quick || this.playing) {
      // Hızlı maçta gerçek rakip gelince maç baştan başlar
      if (this.seats.every((s) => s?.user)) this.begin(now);
      else { this.phase = 'wait'; this.until = now + QUICK_WAIT * 1000 * this.speed; }
    }
    this.push(now);
    return true;
  }
  leave(u: User, now: number): void {
    const i = this.seatOf(u);
    if (i < 0) return;
    if (this.playing) this.finish(1 - i, i, now); // kaçan kaybeder
    this.seats[i] = null;
    u.room = null;
    u.send({ k: 'left' });
    const rest = this.humans[0];
    if (rest && this.owner === u.id) { this.owner = rest.id; this.title = `${rest.name} odası`; }
    if (this.phase === 'wait' && rest && this.quick) this.until = now + QUICK_WAIT * 1000 * this.speed;
    this.push(now);
  }
  addBot(now: number): void {
    const i = this.seats.findIndex((s) => !s);
    if (i < 0) return;
    const b = new Bot();
    this.seats[i] = { user: null, bot: b, name: b.name, again: false, lastShot: -9, lastEmote: 0, miss: Infinity };
    this.push(now);
  }
  start(u: User, now: number): void {
    if (this.phase === 'wait' && !this.quick && u.id === this.owner && this.seats.every((s) => s && (s.bot || s.user?.online))) { this.begin(now); this.push(now); }
  }
  again(u: User, now: number): void {
    const s = this.seats[this.seatOf(u)];
    if (this.phase !== 'end' || !s) return;
    s.again = true;
    if (this.seats.every((x) => x?.bot || x?.again)) this.begin(now);
    else if (this.seats.some((x) => !x)) this.toWait(now);
    this.push(now);
  }
  private toWait(now: number): void {
    this.phase = 'wait'; this.match = null;
    for (const s of this.seats) if (s) s.again = false;
    this.until = this.quick ? now + QUICK_WAIT * 1000 * this.speed : 0;
  }

  // --- maçın akışı
  private set(phase: Phase, until: number): void { this.phase = phase; this.until = until; }
  private begin(now: number): void {
    for (const s of this.seats) if (s) s.again = false;
    this.match = {
      id: randomUUID(), startedAt: now, round: 0, golden: 0, type: 'hedef', seed: 0, start: 0, info: makeRound('hedef', 1),
      wins: [0, 0], score: [0, 0], total: [0, 0], shots: [0, 0], dead: new Map(), pending: [], hits: [], last: -1, winner: -1, fled: -1, doneAt: 0,
    };
    this.setRound('hedef');
    this.set('intro', now + TIMES.intro * this.speed);
  }
  private setRound(type: RoundType): void {
    const m = this.match!;
    m.type = type; m.seed = randomInt(1, 2 ** 31); m.info = makeRound(type, m.seed);
    m.score = [0, 0]; m.shots = [0, 0]; m.dead = new Map(); m.pending = []; m.hits = []; m.doneAt = 0; m.start = 0;
    for (const s of this.seats) if (s) { s.lastShot = -9; s.miss = Infinity; s.bot?.reset(); }
  }

  tick(now: number): void {
    // Kopup dönmeyenler
    const lost = this.humans.filter((u) => !u.online && now - u.since > (this.phase === 'wait' && this.quick ? 8000 : RETURN_TIME * 1000) * this.speed).sort((a, b) => a.since - b.since)[0];
    if (lost) { this.leave(lost, now); return; }
    if (this.phase === 'wait') {
      if (this.quick && this.until && now >= this.until && this.humans.length === 1 && this.humans[0]!.online) { this.addBot(now); this.begin(now); this.push(now); }
      return;
    }
    if (this.phase === 'end') {
      if (now < this.until) return;
      for (const s of this.seats) if (s?.user && !s.again) this.leave(s.user, now);
      this.seats = this.seats.map((s) => (s?.bot ? null : s));
      if (!this.empty) { this.toWait(now); this.push(now); }
      return;
    }
    const m = this.match!;
    if (this.phase === 'play') { this.play(now); return; }
    if (now < this.until) return;
    if (this.phase === 'intro' || this.phase === 'between') {
      if (this.phase === 'between') { m.round++; this.setRound(m.wins[0] === m.wins[1] && m.round >= ORDER.length ? 'altin' : ORDER[m.round]!); }
      m.start = now + TIMES.ready * this.speed;
      this.set('ready', m.start);
    } else if (this.phase === 'ready') this.set('play', m.start + m.info.time * 1000);
    this.push(now);
  }

  private alive = (id: number, ht: number): boolean => { const d = this.match!.dead.get(id); return d === undefined || d > ht; };
  private play(now: number): void {
    const m = this.match!, t = (now - m.start) / 1000;
    this.seats.forEach((s, i) => s?.bot?.tick(t, m.info, m.shots[i]!, this.alive, (shot) => this.shot(i, shot, t, now), (y, p, d) => this.toOthers(i, { k: 'aim', s: i, y, p, d })));
    // İsabetleri vurma sırasına göre işle; bu arada ölen hedefin arkasından yeniden hesapla
    for (;;) {
      m.pending.sort((a, b) => a.t + a.hit.t - (b.t + b.hit.t));
      const p = m.pending[0];
      if (!p || p.t + p.hit.t > t) break;
      if (p.hit.id > 0 && !this.alive(p.hit.id, p.t + p.hit.t)) { p.hit = shoot(p.shot, windFor(m.info, p.n), p.t, m.info.targets, this.alive); if (p.t + p.hit.t > t) continue; }
      m.pending.shift();
      const g = m.info.targets.find((x) => x.id === p.hit.id);
      if (g && !isLasting(g.kind)) m.dead.set(g.id, p.t + p.hit.t);
      m.score[p.seat]! += p.hit.pts;
      m.total[p.seat]! += p.hit.pts;
      const h: HitInfo = { seat: p.seat, n: p.n, id: p.hit.id, pts: p.hit.pts, off: round(p.hit.off), x: round(p.hit.x), y: round(p.hit.y), t: round(p.t + p.hit.t) };
      m.hits.push(h);
      if (m.hits.length > 16) m.hits.shift();
      this.toAll({ k: 'hit', h, score: m.score });
    }
    const spent = m.info.arrows > 0 && m.shots.every((n) => n >= m.info.arrows);
    if (!m.doneAt && !m.pending.length && (spent || t >= m.info.time)) m.doneAt = now + TIMES.settle * this.speed;
    if (m.doneAt && now >= m.doneAt) this.endRound(now);
  }
  private endRound(now: number): void {
    const m = this.match!;
    let w = m.score[0] === m.score[1] ? -1 : m.score[0] > m.score[1] ? 0 : 1;
    if (m.type === 'altin') {
      const [a, b] = [this.seats[0]!.miss, this.seats[1]!.miss];
      w = a === b ? -1 : a < b ? 0 : 1;
      m.golden++;
      if (w < 0 && m.golden >= 3) w = m.total[0] === m.total[1] ? randomInt(2) : m.total[0] > m.total[1] ? 0 : 1;
    }
    m.last = w;
    if (w >= 0) m.wins[w]!++;
    const lead = m.wins[0] === m.wins[1] ? -1 : m.wins[0] > m.wins[1] ? 0 : 1;
    if (lead >= 0 && (m.wins[lead as 0 | 1]! >= WINS_NEEDED || m.round >= ORDER.length - 1)) this.finish(lead, -1, now);
    else this.set('between', now + TIMES.between * this.speed);
    this.push(now);
  }
  private finish(winner: number, fled: number, now: number): void {
    const m = this.match!;
    m.winner = winner; m.fled = fled;
    this.set('end', now + TIMES.end * this.speed);
    const bots = this.seats.some((s) => s?.bot);
    this.report({
      match: m.id, quick: this.quick, ranked: !bots, startedAt: m.startedAt, endedAt: now, winner: winner as 0 | 1,
      sides: this.seats.map((s, i) => ({ user: s?.user?.user ?? null, bot: !!s?.bot, rounds: m.wins[i]!, fled: i === fled })),
    });
  }

  // --- atış ve mesajlar
  /** Oyuncudan gelen atış. Sayıların geçerli olduğunu çağıran denetler; burada kurallar denetlenir. */
  shot(seat: number, raw: Pull, at: number, now: number): boolean {
    const m = this.match, s = this.seats[seat];
    if (this.phase !== 'play' || !m || !s || m.doneAt) return false;
    const live = (now - m.start) / 1000;
    const t = Math.min(live + 0.1, Math.max(live - 0.35, at)); // gecikme payı sınırlı
    if (t < 0 || t > m.info.time || (m.info.arrows && m.shots[seat]! >= m.info.arrows)) return false;
    if (Math.abs(raw.yaw) > YAW_MAX + 0.05 || raw.pitch < PITCH_MIN - 0.05 || raw.pitch > PITCH_MAX + 0.05 || powerOf(raw.held) < MIN_POWER) return false;
    // Yay bu kadar çabuk gerilemez; tutma süresi raunttan ve son atıştan eski olamaz
    if (t - s.lastShot < RELOAD + raw.held - 0.15 || raw.held > t + 0.25) return false;
    s.lastShot = t;
    const n = m.shots[seat]!;
    m.shots[seat]!++;
    const w = windFor(m.info, n);
    const { shot, grade } = loose(raw, m.info.green, w, t, m.info.targets, this.alive, scatterRng(m.seed, seat, n));
    const hit = shoot(shot, w, t, m.info.targets, this.alive);
    if (m.type === 'altin') s.miss = missDistance(shot, w, m.info.targets[0]!, t);
    m.pending.push({ seat, n, shot, t, hit });
    this.toAll({ k: 'shot', s: seat, n, y: shot.yaw, p: shot.pitch, w: shot.power, t, g: grade });
    return true;
  }
  aim(u: User, y: number, p: number, d: number): void { const i = this.seatOf(u); if (this.playing) this.toOthers(i, { k: 'aim', s: i, y, p, d }); }
  emote(u: User, i: number, now: number): void {
    const n = this.seatOf(u), s = this.seats[n];
    if (!s || now - s.lastEmote < 1200) return;
    s.lastEmote = now;
    this.toAll({ k: 'emote', s: n, i });
  }
  toAll(m: ToClient): void { for (const u of this.humans) if (u.online) u.send(m); }
  private toOthers(seat: number, m: ToClient): void { this.seats.forEach((s, i) => { if (i !== seat && s?.user?.online) s.user.send(m); }); }
  push(now: number): void { this.toAll({ k: 'room', now, room: this.view() }); }
  view(): RoomView {
    const m = this.match;
    return {
      code: this.code, quick: this.quick, title: this.title, owner: this.owner, phase: this.phase, until: this.until,
      seats: this.seats.map((s): Seat | null => s && ({
        id: s.user?.id ?? 'bot', name: s.name, char: s.user?.char ?? s.bot!.char, bow: s.user?.bow ?? s.bot!.bow,
        bot: !!s.bot, online: s.bot ? true : s.user!.online, again: s.again,
      })),
      match: m && {
        id: m.id, round: m.round, type: m.type, seed: m.seed, start: m.start, wins: m.wins, score: m.score, shots: m.shots,
        popped: [...m.dead.keys()], hits: m.hits, last: m.last, winner: m.winner, fled: m.fled,
      },
    };
  }
}
const round = (n: number) => Math.round(n * 1000) / 1000;

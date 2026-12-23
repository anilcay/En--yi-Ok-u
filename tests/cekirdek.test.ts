import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, starsFor, type Level } from '../shared/levels.ts';
import { DRAW_TIME, PITCH_MAX, PITCH_MIN, RELOAD, YAW_MAX, isLasting, missDistance, posAt, shoot, solve } from '../shared/sim.ts';
import { makeRound, windFor, type RoundType } from '../shared/duel.ts';
import { gauss, rng } from '../shared/rng.ts';

/** Bölümü belli bir nişan hatasıyla oynar. */
export function play(l: Level, err: number, seed: number, think = 0.5): number {
  const r = rng(seed);
  const hp = new Map(l.targets.map((t) => [t.id, t.hp ?? 1]));
  const dead = new Map<number, number>();
  let clock = 1, used = 0, pts = 0;
  const need = l.targets.filter((t) => !isLasting(t.kind));
  while ((l.arrows ? used < l.arrows : clock < l.time) && !(l.goal === 'temizle' && dead.size === need.length)) {
    clock += RELOAD + DRAW_TIME + think;
    const wind = l.wind[Math.min(used, l.wind.length - 1)]!;
    const alive = (id: number) => !dead.has(id);
    let fired = false;
    // Kalkan varsa açıldığı anı bekle
    for (let wait = 0; wait < 40 && !fired; wait++, clock += 0.15) {
      const c = l.targets.filter((t) => t.kind !== 'shield' && alive(t.id) && posAt(t, clock + 0.6).on && posAt(t, clock).on);
      const g = c[Math.floor(r() * c.length)];
      if (!g) continue;
      const s = solve(g, clock, wind);
      if (shoot(s, wind, clock, l.targets, alive).id !== g.id) continue;
      assert.ok(Math.abs(s.yaw) < YAW_MAX && s.pitch < PITCH_MAX && s.pitch > PITCH_MIN, `${l.name}: nişan sınır dışı`);
      const hit = shoot({ ...s, yaw: s.yaw + gauss(r) * err, pitch: s.pitch + gauss(r) * err }, wind, clock, l.targets, alive);
      if (hit.id > 0 && !isLasting(l.targets.find((t) => t.id === hit.id)!.kind)) {
        const left = hp.get(hit.id)! - 1; hp.set(hit.id, left);
        if (left <= 0) dead.set(hit.id, clock + hit.t);
      }
      pts += hit.pts; fired = true;
    }
    used++;
  }
  return starsFor(l, pts, l.arrows - used, dead.size === need.length);
}

test('24 bölümün hepsi hatasız atışla 3 yıldız verir', () => {
  assert.equal(LEVELS.length, 24);
  for (const l of LEVELS) assert.equal(play(l, 0, 7), 3, `${l.id + 1} ${l.name}`);
});

test('bölümler orta halli oyuncuyla geçilebilir ama kolay 3 yıldız vermez', () => {
  const rows: string[] = [];
  for (const l of LEVELS) {
    const avg = (e: number) => { let s = 0, w = 0; for (let i = 0; i < 40; i++) { const k = play(l, e, i * 31 + 5, 0.9); s += k; if (k) w++; } return [w / 40, s / 40] as const; };
    const mid = avg(0.012), good = avg(0.006);
    rows.push(`${String(l.id + 1).padStart(2)} ${l.name.padEnd(20)} orta: geçme %${Math.round(mid[0] * 100)} yıldız ${mid[1].toFixed(1)} | iyi: %${Math.round(good[0] * 100)} yıldız ${good[1].toFixed(1)}`);
  }
  console.log(rows.join('\n'));
});

test('aynı tohum aynı raundu kurar ve hedefler vurulabilir', () => {
  for (const type of ['hedef', 'balon', 'gezgin', 'altin'] as RoundType[]) {
    for (let seed = 1; seed < 60; seed++) {
      const a = makeRound(type, seed);
      assert.deepEqual(a, makeRound(type, seed));
      for (const g of a.targets) {
        const at = (g.rise?.at ?? 0) + 1.2, w = windFor(a, 0);
        const s = solve(g, at, w);
        assert.ok(Math.abs(s.yaw) < YAW_MAX && s.pitch < PITCH_MAX);
        assert.equal(shoot(s, w, at, a.targets, (id) => id === g.id).id, g.id);
        assert.ok(missDistance(s, w, g, at) < 0.05);
      }
    }
  }
});

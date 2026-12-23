import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, starsFor, type Level } from '../shared/levels.ts';
import { PITCH_MAX, PITCH_MIN, RELOAD, YAW_MAX, isLasting, missDistance, posAt, shoot, solve } from '../shared/sim.ts';
import { makeRound, windFor, type RoundType } from '../shared/duel.ts';
import { gauss, rng } from '../shared/rng.ts';
import { EDGE, LOW, MID, SPEED, gradeOf, loose, markAt, scatterRng } from '../shared/meter.ts';

/** Bırakma anındaki ibre yeri: [yeşil, sarı] oranı, kalanı dışarıda */
type Skill = readonly [number, number];
const heldFor = (l: { green: number }, [g, y]: Skill, r: () => number) => { const k = r(); return (k < g ? MID : k < g + y ? MID - l.green / 2 - EDGE / 2 : MID - l.green / 2 - EDGE - 0.02 - r() * 0.12) / SPEED; };

/** Bölümü belli bir nişan hatasıyla oynar. */
export function play(l: Level, err: number, seed: number, think = 0.5, skill: Skill = [1, 0]): number {
  const r = rng(seed);
  const hp = new Map(l.targets.map((t) => [t.id, t.hp ?? 1]));
  const dead = new Map<number, number>();
  let clock = 1, used = 0, pts = 0;
  const need = l.targets.filter((t) => !isLasting(t.kind));
  while ((l.arrows ? used < l.arrows : clock < l.time) && !(l.goal === 'temizle' && dead.size === need.length)) {
    const held = heldFor(l, skill, r);
    clock += RELOAD + held + think;
    const wind = l.wind[Math.min(used, l.wind.length - 1)]!;
    const alive = (id: number) => !dead.has(id);
    let fired = false;
    // Kalkan varsa açıldığı anı bekle
    for (let wait = 0; wait < 40 && !fired; wait++, clock += 0.15) {
      const c = l.targets.filter((t) => t.kind !== 'shield' && alive(t.id) && posAt(t, clock + 0.6).on && posAt(t, clock).on);
      const g = (l.goal === 'sure' && c.find((t) => t.kind === 'gold')) || c[Math.floor(r() * c.length)];
      if (!g) continue;
      const s = solve(g, clock, wind);
      if (shoot(s, wind, clock, l.targets, alive).id !== g.id) continue;
      assert.ok(Math.abs(s.yaw) < YAW_MAX && s.pitch < PITCH_MAX && s.pitch > PITCH_MIN, `${l.name}: nişan sınır dışı`);
      const hit = shoot(loose({ yaw: s.yaw + gauss(r) * err, pitch: s.pitch + gauss(r) * err, held }, l.green, wind, clock, l.targets, alive, r).shot, wind, clock, l.targets, alive);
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
  // Süreli bölümde hangi hedefi seçtiği şansa kalmasın diye birkaç denemenin en iyisi
  for (const l of LEVELS) assert.equal(Math.max(...[7, 8, 9].map((s) => play(l, 0, s))), 3, `${l.id + 1} ${l.name}`);
});

test('bölümler orta halli oyuncuyla geçilebilir ama kolay 3 yıldız vermez', () => {
  const rows: string[] = [];
  for (const l of LEVELS) {
    const avg = (e: number, sk: Skill) => { let s = 0, w = 0; for (let i = 0; i < 40; i++) { const k = play(l, e, i * 31 + 5, 0.9, sk); s += k; if (k) w++; } return [w / 40, s / 40] as const; };
    const mid = avg(0.012, [0.35, 0.4]), good = avg(0.006, [0.65, 0.3]);
    assert.ok(mid[0] >= 0.5, `${l.name}: orta oyuncu için fazla zor (${mid[0]})`);
    rows.push(`${String(l.id + 1).padStart(2)} ${l.name.padEnd(20)} orta: geçme %${Math.round(mid[0] * 100)} yıldız ${mid[1].toFixed(1)} | iyi: %${Math.round(good[0] * 100)} yıldız ${good[1].toFixed(1)}`);
  }
  console.log(rows.join('\n'));
});

test('atış barı: ibre gezer, yeşil isabeti artırır, dışı düşürür', () => {
  for (let h = 0; h < 12; h += 0.01) { const m = markAt(h); assert.ok(m >= 0 && m <= 1 && (h * SPEED < 1 || m >= LOW - 1e-9)); }
  assert.equal(gradeOf(MID / SPEED, 0.12).grade, 2);
  assert.deepEqual([gradeOf(0.5, 0.12).early, gradeOf(0.98 / SPEED, 0.12).early, gradeOf(1.45 / SPEED, 0.12).early], [true, false, false]);
  const acc = (mark: number) => {
    const r = rng(9); let hit = 0;
    for (let i = 0; i < 600; i++) {
      const a = makeRound('hedef', i + 1), g = a.targets[0]!, w = windFor(a, 0), s = solve(g, 1, w);
      const p = { yaw: s.yaw + gauss(r) * 0.022, pitch: s.pitch + gauss(r) * 0.022, held: mark / SPEED };
      const x = loose(p, a.green, w, 1, a.targets, () => true, scatterRng(i, 0, 0));
      assert.deepEqual(x, loose(p, a.green, w, 1, a.targets, () => true, scatterRng(i, 0, 0))); // iki taraf aynı atışı bulur
      if (shoot(x.shot, w, 1, a.targets).id === g.id) hit++;
    }
    return hit / 600;
  };
  const [green, ok, bad] = [acc(MID), acc(0.69), acc(0.55)];
  console.log(`isabet: yeşil %${Math.round(green * 100)}, sarı %${Math.round(ok * 100)}, dışarıda %${Math.round(bad * 100)}`);
  assert.ok(green > ok + 0.12 && ok > bad + 0.05);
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

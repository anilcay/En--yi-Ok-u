/**
 * Atış barı. Yay gerilirken ibre bar boyunca çıkar, sonra bir aşağı bir yukarı gezer.
 * Yeşilde bırakılan ok yakındaki hedefe yönelir, sarıda nişan alınan yere gider, dışında saçılır.
 * Sonucu iki taraf da bu dosyayla hesaplar; online maçta geçerli olan sunucununkidir.
 */
import { rng } from './rng.ts';
import { DRAW_TIME, posAt, solve, type Shot, type Target } from './sim.ts';

export const SPEED = 0.9; // ibrenin hızı (bar boyu / sn)
export const LOW = 0.5; // ilk dolumdan sonra ibre buranın altına inmez
export const MID = 0.8; // yeşil bölgenin ortası
export const EDGE = 0.08; // yeşilin iki yanındaki sarı pay
const CATCH = 1.7; // yeşil atış, hedefin bu kadar yarıçap yakınına nişanlıysa ona yönelir
const PULL = 0.6; // nişan hatasının ne kadarını düzeltir
const SCATTER = [0.012, 0.03] as const; // kötü bırakışta sapma (radyan)

/** 2 yeşil, 1 sarı, 0 dışarıda */
export type Grade = 0 | 1 | 2;
export interface Pull { yaw: number; pitch: number; /** Yayın gerili tutulduğu süre (sn) */ held: number }

/** İbrenin yeri (0-1) */
export function markAt(held: number): number {
  const d = Math.max(0, held) * SPEED, span = 1 - LOW;
  if (d <= 1) return d;
  const k = (d - 1) % (span * 2);
  return k < span ? 1 - k : LOW + k - span;
}
export const powerOf = (held: number) => Math.min(1, Math.max(0, held / DRAW_TIME));

export function gradeOf(held: number, green: number): { grade: Grade; early: boolean; off: number } {
  const m = markAt(held), d = Math.abs(m - MID) - green / 2;
  const up = markAt(held + 0.001) > m;
  return { grade: d <= 0 ? 2 : d <= EDGE ? 1 : 0, early: up === m < MID, off: Math.min(1, Math.max(0, (d - EDGE) / 0.3)) };
}

/** Bırakılan yaydan çıkan gerçek atış. `r` yalnızca kötü bırakışta sapmanın yönünü seçer. */
export function loose(p: Pull, green: number, wind: number, time: number, targets: Target[], alive: (id: number, t: number) => boolean, r: () => number): { shot: Shot; grade: Grade } {
  const shot: Shot = { yaw: p.yaw, pitch: p.pitch, power: powerOf(p.held) };
  const { grade, off } = gradeOf(p.held, green);
  if (grade === 0) {
    const a = r() * Math.PI * 2, d = SCATTER[0] + (SCATTER[1] - SCATTER[0]) * off;
    shot.yaw += Math.cos(a) * d; shot.pitch += Math.sin(a) * d;
  } else if (grade === 2) {
    let best = CATCH, to: Shot | null = null;
    for (const g of targets) {
      if (g.kind === 'shield' || !alive(g.id, time) || !posAt(g, time).on) continue;
      const s = solve(g, time, wind, shot.power);
      const d = Math.hypot(s.yaw - p.yaw, s.pitch - p.pitch) / (g.r / Math.abs(g.z));
      if (d < best) { best = d; to = s; }
    }
    if (to) { shot.yaw += (to.yaw - p.yaw) * PULL; shot.pitch += (to.pitch - p.pitch) * PULL; }
  }
  return { shot, grade };
}
/** Online maçta sapma yönü: iki taraf aynı sayıyı bulur */
export const scatterRng = (seed: number, seat: number, n: number) => rng((seed ^ ((seat + 1) * 7919) ^ ((n + 1) * 104729)) >>> 0);

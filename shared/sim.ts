/**
 * Atış fiziği. Hem tarayıcı hem maç sunucusu bu dosyayı kullanır.
 * Birimler metre ve saniye. Okçu -Z yönüne atar, Y yukarıdır.
 */
export const G = 6;
export const EYE = { x: 0, y: 1.7, z: 0 };
export const WIND_ACC = 0.4; // 1 birim rüzgârın yana itişi (m/s²)
export const DRAW_TIME = 0.75; // yayın tam gerilme süresi
export const RELOAD = 0.4; // iki atış arasında yeni ok takma süresi
export const MIN_POWER = 0.2; // bundan az gerilirse ok atılmaz
export const YAW_MAX = 0.36;
export const PITCH_MIN = -0.12;
export const PITCH_MAX = 0.44;
const DT = 1 / 180;
const MAX_T = 3;

export type Kind =
  | 'target' | 'gong' | 'shield' // düz yüzeyler
  | 'balloon' | 'gold' | 'lantern' | 'daruma' | 'kite' | 'snowman' | 'dango'; // küreler

export interface Target {
  id: number;
  kind: Kind;
  x: number; y: number; z: number; r: number;
  /** Sallanma: genlikler, tur süresi ve başlangıç açısı */
  mv?: { ax?: number; ay?: number; per: number; ph?: number };
  /** Yükselen balon: çıktığı an ve hızı */
  rise?: { at: number; v: number; top: number };
  /** Kırılması için gereken isabet (yoksa 1). Hedef tahtası kırılmaz. */
  hp?: number;
}
export interface Vec { x: number; y: number; z: number }
export interface Shot { yaw: number; pitch: number; power: number }
export interface Impact {
  /** Vurulan hedef, yoksa -1 */
  id: number;
  /** Atıştan isabete geçen süre */
  t: number;
  x: number; y: number; z: number;
  pts: number;
  /** Merkeze uzaklık / yarıçap (düz yüzeylerde) */
  off: number;
  ground: boolean;
}

export const isFlat = (k: Kind) => k === 'target' || k === 'gong' || k === 'shield';
export const isLasting = (k: Kind) => k === 'target' || k === 'shield';
export const speedOf = (power: number) => 20 + 30 * power;

export function posAt(t: Target, time: number): Vec & { on: boolean } {
  let { x, y } = t;
  let on = true;
  if (t.mv) {
    const a = ((time / t.mv.per) + (t.mv.ph ?? 0)) * Math.PI * 2;
    x += (t.mv.ax ?? 0) * Math.sin(a);
    y += (t.mv.ay ?? 0) * Math.sin(a * (t.mv.ax ? 2 : 1));
  }
  if (t.rise) {
    const d = time - t.rise.at;
    y += d * t.rise.v;
    on = d >= 0 && y < t.rise.top;
  }
  return { x, y, z: t.z, on };
}

export function velocity(s: Shot): Vec {
  const v = speedOf(s.power);
  const c = Math.cos(s.pitch);
  return { x: Math.sin(s.yaw) * c * v, y: Math.sin(s.pitch) * v, z: -Math.cos(s.yaw) * c * v };
}
export function arrowAt(s: Shot, wind: number, t: number): Vec {
  const v = velocity(s);
  return {
    x: EYE.x + v.x * t + 0.5 * wind * WIND_ACC * t * t,
    y: EYE.y + v.y * t - 0.5 * G * t * t,
    z: EYE.z + v.z * t,
  };
}

/** Halka puanı: ortası 10, kenarı 1 */
export const ringPoints = (off: number) => (off > 1 ? 0 : Math.max(1, 10 - Math.floor(off * 10)));

/**
 * Atışı sonuna kadar hesaplar. `time` atışın yapıldığı an (raund saati),
 * `alive` o anda duran hedefleri söyler.
 */
export function shoot(
  s: Shot, wind: number, time: number, targets: Target[], alive: (id: number, hitTime: number) => boolean = () => true,
): Impact {
  let p = arrowAt(s, wind, 0);
  const list = targets.filter((t) => alive(t.id, time));
  for (let i = 1; i * DT <= MAX_T; i++) {
    const t = i * DT;
    const q = arrowAt(s, wind, t);
    let best: Impact | null = null;
    for (const g of list) {
      if (q.z > g.z + g.r + 1 || p.z < g.z - g.r - 1) continue;
      if (isFlat(g.kind)) {
        if (!(p.z > g.z && q.z <= g.z)) continue;
        const f = (p.z - g.z) / (p.z - q.z);
        const ht = t - DT + f * DT;
        const c = posAt(g, time + ht);
        if (!c.on || !alive(g.id, time + ht)) continue;
        const x = p.x + (q.x - p.x) * f, y = p.y + (q.y - p.y) * f;
        const off = Math.hypot(x - c.x, y - c.y) / g.r;
        if (off > 1 || (best && best.t <= ht)) continue;
        best = { id: g.id, t: ht, x, y, z: g.z, off, ground: false, pts: g.kind === 'target' ? ringPoints(off) : g.kind === 'gong' ? 10 : 0 };
      } else {
        const c = posAt(g, time + t);
        if (!c.on || !alive(g.id, time + t)) continue;
        if (Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z) > g.r) continue;
        if (best && best.t <= t) continue;
        best = { id: g.id, t, x: q.x, y: q.y, z: q.z, off: 0, ground: false, pts: g.kind === 'gold' ? 3 : 1 };
      }
    }
    if (best) return best;
    if (q.y <= 0) return { id: -1, t, x: q.x, y: 0, z: q.z, pts: 0, off: 9, ground: true };
    p = q;
  }
  return { id: -1, t: MAX_T, x: p.x, y: p.y, z: p.z, pts: 0, off: 9, ground: false };
}

/** Hedefin tam ortasına giden atışı bulur (bot, yardım işareti ve testler için). */
export function solve(target: Target, time: number, wind: number, power = 1): Shot {
  const v = speedOf(power);
  let t = Math.abs(target.z) / v;
  let d = { x: 0, y: 0, z: -1 };
  for (let i = 0; i < 12; i++) {
    const c = posAt(target, time + t);
    d = {
      x: c.x - EYE.x - 0.5 * wind * WIND_ACC * t * t,
      y: c.y - EYE.y + 0.5 * G * t * t,
      z: c.z - EYE.z,
    };
    t = Math.hypot(d.x, d.y, d.z) / v;
  }
  return { yaw: Math.atan2(d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)), power };
}

/** Okun hedef düzleminden geçerken merkeze uzaklığı. Altın okta kazananı bu belirler. */
export function missDistance(s: Shot, wind: number, target: Target, time: number): number {
  const v = velocity(s);
  const t = (EYE.z - target.z) / -v.z;
  const p = arrowAt(s, wind, t);
  const c = posAt(target, time + t);
  return Math.hypot(p.x - c.x, p.y - c.y);
}

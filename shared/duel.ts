/** Online maçın raundları. Sunucu yalnızca tür, tohum ve saat yollar; iki taraf aynı raundu kurar. */
import { rng } from './rng.ts';
import type { Target } from './sim.ts';

export type RoundType = 'hedef' | 'balon' | 'gezgin' | 'altin';
export interface RoundInfo {
  type: RoundType;
  title: string;
  hint: string;
  /** Saniye */
  time: number;
  /** Ok hakkı, 0 ise sınırsız */
  arrows: number;
  targets: Target[];
  /** Her ok için rüzgâr. Süreli raundlarda tek değer. */
  wind: number[];
  /** Atış barındaki yeşil bölgenin genişliği */
  green: number;
}
export const ORDER: RoundType[] = ['hedef', 'balon', 'gezgin'];
export const WINS_NEEDED = 2;

const pickWind = (r: () => number, max: number) => {
  const w = Math.round((r() * 2 - 1) * max);
  return w === 0 ? (r() < 0.5 ? -1 : 1) : w;
};

export function makeRound(type: RoundType, seed: number): RoundInfo {
  const r = rng(seed);
  if (type === 'hedef') {
    const z = -(24 + Math.round(r() * 10));
    return {
      type, title: 'Hedef', hint: 'Üç ok at, ortaya yaklaş!', time: 40, arrows: 3,
      targets: [{ id: 1, kind: 'target', x: (r() * 2 - 1) * 2.5, y: 2.1 + r() * 0.6, z, r: 1.15 }],
      wind: [pickWind(r, 4), pickWind(r, 6), pickWind(r, 8)], green: 0.12,
    };
  }
  if (type === 'altin') {
    return {
      type, title: 'Altın Ok', hint: 'Tek ok! Ortaya en yakın olan kazanır.', time: 20, arrows: 1,
      targets: [{ id: 1, kind: 'target', x: (r() * 2 - 1) * 3, y: 2.4, z: -(32 + Math.round(r() * 8)), r: 1.2 }],
      wind: [pickWind(r, 7)], green: 0.1,
    };
  }
  if (type === 'balon') {
    const targets: Target[] = [];
    let at = 0.3;
    for (let id = 1; at < 29; id++) {
      const gold = id % 6 === 0;
      const z = -(18 + r() * 12);
      targets.push({
        id, kind: gold ? 'gold' : 'balloon',
        x: (r() * 2 - 1) * 5, y: 0.2, z, r: gold ? 0.5 : 0.65,
        mv: { ax: 0.3 + r() * 0.5, per: 3 + r() * 2, ph: r() },
        rise: { at, v: gold ? 1.9 : 1.1 + r() * 0.6, top: 8.5 },
      });
      at += 0.55 + r() * 0.75;
    }
    return { type, title: 'Balon Kapışması', hint: 'Balonu ilk patlatan kapar! Altın balon 3 puan.', time: 32, arrows: 0, targets, wind: [pickWind(r, 3)], green: 0.14 };
  }
  return {
    type, title: 'Gezgin Hedef', hint: 'Hedef durmuyor, önünü hesapla!', time: 32, arrows: 0,
    targets: [
      { id: 1, kind: 'target', x: 0, y: 2.6, z: -26, r: 1.1, mv: { ax: 4 + r(), ay: 0.5, per: 6 + r() * 2, ph: r() } },
      { id: 2, kind: 'target', x: 0, y: 5.6, z: -34, r: 0.95, mv: { ax: 5 + r(), per: 8 + r() * 2, ph: r() } },
    ],
    wind: [pickWind(r, 4)], green: 0.13,
  };
}
export const windFor = (info: RoundInfo, arrow: number) => info.wind[Math.min(arrow, info.wind.length - 1)]!;

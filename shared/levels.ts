/** Tek kişilik 24 bölüm: 4 dünya, her birinde 6 bölüm. */
import { rng } from './rng.ts';
import type { Kind, Target } from './sim.ts';

export type Goal = 'puan' | 'temizle' | 'sure';
export interface Level {
  id: number;
  world: number;
  name: string;
  hint: string;
  goal: Goal;
  /** Ok hakkı (süreli bölümde 0: sınırsız) */
  arrows: number;
  time: number;
  /** Ok başına rüzgâr, sonuncusu tekrarlanır */
  wind: number[];
  /** puan/sure: gereken puan. temizle: kalması gereken ok. */
  stars: [number, number, number];
  targets: Target[];
  /** Atış barındaki yeşil bölgenin genişliği. Dünyalar ilerledikçe daralır. */
  green: number;
}
export const WORLDS = [
  { name: 'Sakura Köyü', sub: 'Temel atışlar' },
  { name: 'Rüzgârlı Yayla', sub: 'Rüzgârı oku' },
  { name: 'Karlı Dağ', sub: 'Uzak ve hareketli' },
  { name: 'Fener Festivali', sub: 'Ustalık gecesi' },
];

let n = 0;
const T = (kind: Kind, x: number, y: number, z: number, r: number, extra: Partial<Target> = {}): Target =>
  ({ id: ++n, kind, x, y, z: -z, r, ...extra });

function rising(seed: number, kind: Kind, count: number, gap: number, far: [number, number]): Target[] {
  const r = rng(seed);
  return Array.from({ length: count }, (_, i) => {
    const gold = kind === 'balloon' && i % 6 === 5;
    return T(gold ? 'gold' : kind, (r() * 2 - 1) * 4.8, 0.2, far[0] + r() * (far[1] - far[0]), gold ? 0.5 : 0.65, {
      mv: { ax: 0.3 + r() * 0.6, per: 3 + r() * 2, ph: r() },
      rise: { at: 0.3 + i * gap, v: gold ? 1.9 : 1.1 + r() * 0.6, top: 8.5 },
    });
  });
}

type Raw = Omit<Level, 'id' | 'world' | 'time' | 'targets' | 'green'> & { time?: number; targets: () => Target[] };
const RAW: Raw[] = [
  // --- Sakura Köyü
  { name: 'İlk Ok', hint: 'Basılı tut, hedefe çevir. İbre yeşile gelince bırak!', goal: 'puan', arrows: 3, wind: [0], stars: [8, 18, 25],
    targets: () => [T('target', 0, 1.9, 14, 1)] },
  { name: 'Daruma Rafı', hint: 'Yeşilde bırakılan ok hedefe yönelir. Üç darumayı da devir!', goal: 'temizle', arrows: 6, wind: [0], stars: [0, 2, 3],
    targets: () => [T('daruma', -2.2, 1.5, 16, 0.5), T('daruma', 0, 1.5, 16, 0.5), T('daruma', 2.2, 1.5, 16, 0.5)] },
  { name: 'Biraz Uzağa', hint: 'Ok uzakta alçalır. Pembe çizgi hedefin uzaklığını gösterir.', goal: 'puan', arrows: 3, wind: [0], stars: [9, 18, 24],
    targets: () => [T('target', 1.4, 2.2, 26, 1.1)] },
  { name: 'Dango Şöleni', hint: 'Dangolar farklı uzaklıkta, her birine göre nişan al.', goal: 'temizle', arrows: 8, wind: [0], stars: [0, 2, 4],
    targets: () => [T('dango', -3, 1.6, 15, 0.45), T('dango', -1, 2.3, 21, 0.5), T('dango', 1.3, 1.4, 17, 0.45), T('dango', 3.6, 2.6, 25, 0.55)] },
  { name: 'Uzak mı Yakın mı', hint: 'İki hedef de aynı puanı verir. Hangisi kolay?', goal: 'puan', arrows: 5, wind: [0], stars: [18, 32, 41],
    targets: () => [T('target', -2.6, 1.8, 18, 0.75), T('target', 2.4, 3, 32, 1.4)] },
  { name: 'Köy Gongu', hint: 'Gonga üç kez vur, köy uyansın!', goal: 'temizle', arrows: 11, wind: [0], stars: [0, 2, 4],
    targets: () => [T('gong', 0, 3.1, 30, 1.1, { hp: 3, mv: { ax: 0.9, per: 4 } }), T('daruma', -3.4, 1.2, 20, 0.5), T('daruma', 3.4, 1.2, 20, 0.5), T('dango', -4.4, 2.8, 26, 0.55), T('dango', 4.4, 2.8, 26, 0.55)] },
  // --- Rüzgârlı Yayla
  { name: 'Esinti', hint: 'Rüzgâr oku yana iter. Ok işaretinin tersine nişan al.', goal: 'puan', arrows: 3, wind: [3, -3, 4], stars: [8, 17, 24],
    targets: () => [T('target', 0, 2.1, 22, 1.1)] },
  { name: 'Balon Bahçesi', hint: 'Bütün balonları patlat.', goal: 'temizle', arrows: 9, wind: [-3], stars: [0, 2, 4],
    targets: () => [-4, -2, 0, 2, 4].map((x, i) => T('balloon', x, 2.4 + (i % 2) * 1.4, 18 + (i % 3) * 3, 0.65, { mv: { ay: 0.5, per: 3 + i * 0.3, ph: i / 5 } })) },
  { name: 'Uçurtma Avı', hint: 'Uçurtmalar salınıyor. Gidecekleri yere at!', goal: 'temizle', arrows: 8, wind: [3], stars: [0, 2, 4],
    targets: () => [T('kite', -2, 3.4, 20, 0.7, { mv: { ax: 2, ay: 0.4, per: 5 } }), T('kite', 2, 5, 24, 0.75, { mv: { ax: 2.4, ay: 0.5, per: 6, ph: 0.4 } }), T('kite', 0, 6.4, 28, 0.8, { mv: { ax: 3, ay: 0.4, per: 7, ph: 0.7 } })] },
  { name: 'Yön Değişti', hint: 'Rüzgâr her okta değişir. Atmadan önce bak.', goal: 'puan', arrows: 4, wind: [5, -5, 7, -7], stars: [12, 23, 31],
    targets: () => [T('target', -1, 2.4, 28, 1.2)] },
  { name: 'Balon Yağmuru', hint: 'Süre bitmeden patlatabildiğini patlat. Altın balon 3 puan.', goal: 'sure', arrows: 0, time: 32, wind: [2], stars: [7, 13, 19],
    targets: () => rising(11, 'balloon', 34, 0.85, [17, 27]) },
  { name: 'Fırtına Uçurtması', hint: 'Dev uçurtmayı üç kez vur. Rüzgâr çok sert!', goal: 'temizle', arrows: 11, wind: [7, 7, -6, -6, 8], stars: [0, 2, 4],
    targets: () => [T('kite', 0, 5, 30, 1.35, { hp: 3, mv: { ax: 3.6, ay: 0.7, per: 8 } }), T('balloon', -4, 2, 20, 0.65, { mv: { ay: 0.4, per: 3 } }), T('balloon', 4, 2, 20, 0.65, { mv: { ay: 0.4, per: 3.4 } })] },
  // --- Karlı Dağ
  { name: 'Uzak Zirve', hint: 'Hedef 42 metrede. Yüksekten at.', goal: 'puan', arrows: 3, wind: [2, -2, 3], stars: [8, 16, 23],
    targets: () => [T('target', 1, 2.8, 42, 1.4)] },
  { name: 'Kardan Adamlar', hint: 'Dört kardan adamı da dağıt.', goal: 'temizle', arrows: 8, wind: [-3], stars: [0, 2, 4],
    targets: () => [T('snowman', -4, 0.9, 20, 0.75), T('snowman', -1, 0.9, 30, 0.85), T('snowman', 2.4, 0.9, 25, 0.8), T('snowman', 5, 0.9, 34, 0.9)] },
  { name: 'Kızaktaki Hedef', hint: 'Hedef kayıyor. Önüne at.', goal: 'puan', arrows: 4, wind: [2], stars: [10, 21, 30],
    targets: () => [T('target', 0, 2, 25, 1.2, { mv: { ax: 3.6, per: 7 } })] },
  { name: 'Kalkan Nöbeti', hint: 'Kalkan çekilince at!', goal: 'puan', arrows: 4, wind: [-3, 3], stars: [10, 22, 31],
    targets: () => [T('shield', 0, 2.3, 22, 1.2, { mv: { ax: 3, per: 4.4 } }), T('target', 0, 2.3, 27, 1.15)] },
  { name: 'Çifte Kızak', hint: 'İki hedef, bir süre. Hızlı ol!', goal: 'sure', arrows: 0, time: 32, wind: [3], stars: [50, 85, 120],
    targets: () => [T('target', 0, 1.9, 22, 1, { mv: { ax: 3.4, per: 6 } }), T('target', 0, 4.8, 32, 1.1, { mv: { ax: 4.4, per: 8, ph: 0.5 } })] },
  { name: 'Buz Devi', hint: 'Dev kardan adama beş isabet! Kalkanlara dikkat.', goal: 'temizle', arrows: 13, wind: [4, -4, 5, -5], stars: [0, 3, 5],
    targets: () => [T('snowman', 0, 2.6, 38, 2, { hp: 5 }), T('shield', 0, 2.2, 30, 1.1, { mv: { ax: 4, per: 5 } }), T('shield', 0, 4.2, 26, 0.9, { mv: { ax: 3.4, per: 4, ph: 0.5 } })] },
  // --- Fener Festivali
  { name: 'Fenerleri Yak', hint: 'Her fenere bir ok, gece aydınlansın.', goal: 'temizle', arrows: 9, wind: [-3, 3], stars: [0, 2, 4],
    targets: () => [-4, -2, 0, 2, 4].map((x, i) => T('lantern', x, 3 + (i % 2) * 1.2, 22 + ((i * 2) % 5) * 3, 0.6, { mv: { ax: 0.35, per: 3.4, ph: i / 5 } })) },
  { name: 'Göğe Uçanlar', hint: 'Uçan fenerler gözden kaybolmadan yetiş.', goal: 'sure', arrows: 0, time: 32, wind: [-4], stars: [7, 11, 15],
    targets: () => rising(20, 'lantern', 32, 0.9, [20, 32]) },
  { name: 'Gece Hedefi', hint: 'Uzak, hareketli ve rüzgârlı.', goal: 'puan', arrows: 4, wind: [5, -5], stars: [9, 19, 28],
    targets: () => [T('target', 0, 3, 36, 1.4, { mv: { ax: 3, ay: 0.4, per: 8 } })] },
  { name: 'Gong Korosu', hint: 'Üç gongun her biri iki isabet ister.', goal: 'temizle', arrows: 12, wind: [4, -4], stars: [0, 2, 4],
    targets: () => [T('gong', -4, 2.6, 26, 0.95, { hp: 2 }), T('gong', 0, 3.6, 34, 1.15, { hp: 2 }), T('gong', 4, 2.6, 26, 0.95, { hp: 2 }), T('shield', 0, 2.8, 22, 0.9, { mv: { ax: 4.6, per: 7 } })] },
  { name: 'Festival Telaşı', hint: 'Fener 1, altın balon 3 puan. Süre az!', goal: 'sure', arrows: 0, time: 34, wind: [4], stars: [9, 16, 22],
    targets: () => [...rising(23, 'balloon', 20, 1.6, [18, 26]), ...rising(24, 'lantern', 18, 1.75, [24, 34])] },
  { name: 'En İyi Okçu', hint: 'Son sınav. Altı ok, sert rüzgâr, uzak hedef.', goal: 'puan', arrows: 6, wind: [6, -6, 8, -8, 7, -9], stars: [18, 32, 45],
    targets: () => [T('target', 0, 3.2, 42, 1.5, { mv: { ax: 2.6, per: 9 } }), T('shield', 0, 3, 34, 0.9, { mv: { ax: 4, per: 5 } })] },
];

export const LEVELS: Level[] = RAW.map((l, i) => {
  n = 0;
  return { ...l, id: i, world: Math.floor(i / 6), time: l.time ?? 0, green: i ? [0.16, 0.14, 0.12, 0.1][Math.floor(i / 6)]! : 0.2, targets: l.targets() };
});

export function starsFor(l: Level, points: number, left: number, cleared: boolean): number {
  if (l.goal === 'temizle' && !cleared) return 0;
  const v = l.goal === 'temizle' ? left : points;
  return l.stars.filter((s) => v >= s).length;
}
/** Yıldızla açılan okçular ve yaylar. Yalnızca görünüş, güç vermez. */
export const CHARS = [
  { name: 'Kiraz', stars: 0, line: 'Güler yüzlü, tatlı düşkünü.' },
  { name: 'Rüzgar', stars: 8, line: 'Yerinde duramaz, hep acelesi var.' },
  { name: 'Kar', stars: 20, line: 'Sessiz ve sakin. Çok sakin.' },
  { name: 'Kıvılcım', stars: 36, line: 'Festivalin havai fişeği.' },
];
export const BOWS = [
  { name: 'Ahşap Yay', stars: 0 },
  { name: 'Sakura Yayı', stars: 14 },
  { name: 'Buz Yayı', stars: 28 },
  { name: 'Fener Yayı', stars: 50 },
];

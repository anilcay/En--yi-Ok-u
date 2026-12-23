import { BOWS, CHARS, LEVELS } from '../../shared/levels.ts';
import { site } from './sporist.ts';

export const store = {
  stars: LEVELS.map(() => 0), char: 0, bow: 0, music: 0.6, sfx: 0.8, sens: 1, slow: true,
  get total(): number { return this.stars.reduce((a, b) => a + b, 0); },
  async load(): Promise<void> {
    const v = (await site.load()) as Record<string, unknown> | null;
    if (!v) return;
    const n = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && x >= lo && x <= hi ? x : d);
    if (Array.isArray(v.stars)) this.stars = LEVELS.map((_, i) => Math.floor(n((v.stars as unknown[])[i], 0, 3, 0)));
    this.char = Math.floor(n(v.char, 0, CHARS.length - 1, 0)); this.bow = Math.floor(n(v.bow, 0, BOWS.length - 1, 0));
    if (CHARS[this.char]!.stars > this.total) this.char = 0;
    if (BOWS[this.bow]!.stars > this.total) this.bow = 0;
    this.music = n(v.music, 0, 1, 0.6); this.sfx = n(v.sfx, 0, 1, 0.8); this.sens = n(v.sens, 0.4, 2, 1);
    this.slow = v.slow !== false;
  },
  save(): void { site.save({ v: 1, stars: this.stars, char: this.char, bow: this.bow, music: this.music, sfx: this.sfx, sens: this.sens, slow: this.slow }); },
};

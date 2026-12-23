import { randomInt } from 'node:crypto';
import { gauss } from '../shared/rng.ts';
import { windFor, type RoundInfo } from '../shared/duel.ts';
import { EDGE, MID, SPEED, type Pull } from '../shared/meter.ts';
import { posAt, solve, type Target } from '../shared/sim.ts';

const NAMES = ['Bot Mochi', 'Bot Dango', 'Bot Pofuduk', 'Bot Fındık', 'Bot Limon'];
/** Boş yeri dolduran rakip. Aynı fiziği kullanır, nişanı bilerek biraz şaşar. */
export class Bot {
  readonly name = NAMES[randomInt(NAMES.length)]!;
  readonly char = randomInt(4);
  readonly bow = randomInt(4);
  private next = 0;
  private target: Target | null = null;
  private lastAim = 0;
  constructor(private readonly err = 0.0105) {}
  /** Yayı ne kadar tutacağı: üçte bir yeşil, yarıya yakın sarı, kalanı erken bırakış */
  private held(green: number): number {
    const k = Math.random(), r = Math.random() * 2 - 1;
    const m = k < 0.35 ? MID + r * green * 0.45 : k < 0.8 ? MID + Math.sign(r) * (green / 2 + EDGE / 2) : MID - green / 2 - EDGE - 0.03 - Math.random() * 0.06;
    return m / SPEED;
  }
  reset(): void { this.next = 1.6 + Math.random() * 1.4; this.target = null; this.lastAim = 0; }

  tick(t: number, info: RoundInfo, used: number, alive: (id: number, at: number) => boolean, fire: (s: Pull) => boolean, aim: (y: number, p: number, d: number) => void): void {
    if (t < 0.3 || t > info.time - 0.3 || (info.arrows && used >= info.arrows)) return;
    const wind = windFor(info, used);
    const lead = this.next - t;
    if (lead < 1.1 && !this.target) {
      const c = info.targets.filter((g) => alive(g.id, t) && posAt(g, t).on && posAt(g, t + 2.2).on && posAt(g, t).y > 0.8);
      if (!c.length) { this.next = t + 1.2; return; }
      this.target = c[randomInt(c.length)]!;
    }
    if (!this.target) return;
    if (!alive(this.target.id, t)) { this.target = null; this.next = t + 1.2; return; }
    const s = solve(this.target, t, wind);
    if (t - this.lastAim > 0.12) { this.lastAim = t; aim(s.yaw, s.pitch, Math.min(1, Math.max(0.05, 1.1 - lead))); }
    if (lead > 0) return;
    const e = this.err * (info.arrows ? 1.15 : 1);
    fire({ yaw: s.yaw + gauss(Math.random) * e, pitch: s.pitch + gauss(Math.random) * e, held: this.held(info.green) });
    this.target = null;
    this.next = t + (info.arrows ? 2.6 + Math.random() * 2.6 : 1.7 + Math.random() * 1.3);
  }
}

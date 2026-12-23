import { EDGE, MID, gradeOf, markAt, type Grade } from '../../../shared/meter.ts';

const INK = '#3b2a4a';
const ROWS = 50, HEIGHT = 150; // satır sayısı ve 960x540 tasarımındaki boyu
const WORDS: Record<Grade, [string, string]> = { 2: ['MÜKEMMEL!', '#8dffb0'], 1: ['İyi', '#ffe27a'], 0: ['', '#ff9db5'] };

/** Yay kıvrımı (kare sayısı) */
const bend = (v: number) => Math.round((1 - Math.sin(Math.PI * v)) * 6);

/** Nişanın solunda, yay gibi kıvrık atış barı. Durağan kısmı bir kez çizilip saklanır. */
export class MeterView {
  private readonly empty = document.createElement('canvas');
  private readonly full = document.createElement('canvas');
  private key = '';
  private shot: { mark: number; grade: Grade; word: string; left: number } | null = null;

  /** Bırakılan atışın sonucu kısa süre barda durur */
  result(held: number, green: number): void {
    const { grade, early } = gradeOf(held, green);
    this.shot = { mark: markAt(held), grade, word: WORDS[grade][0] || (early ? 'Erken' : 'Geç'), left: 0.75 };
  }
  clear(): void { this.shot = null; }
  update(dt: number): void { if (this.shot && (this.shot.left -= dt) <= 0) this.shot = null; }
  get showing(): boolean { return this.shot !== null; }

  private bake(green: number, u: number): void {
    const key = `${green}:${u}`;
    if (key === this.key) return;
    this.key = key;
    const rh = Math.max(1, Math.round((HEIGHT / ROWS) * u)), W = rh * 17, H = rh * (ROWS + 6);
    for (const c of [this.empty, this.full]) {
      c.width = W; c.height = H;
      const g = c.getContext('2d')!;
      // Üç kat: koyu kenar, beyaz çerçeve, renk
      for (const layer of [2, 1, 0]) for (let i = 0; i < ROWS; i++) {
        const v = (i + 0.5) / ROWS, d = Math.abs(v - MID), good = d <= green / 2, ok = d <= green / 2 + EDGE;
        const w = (good ? 6 : 4) * rh, x = rh * 3 + bend(v) * rh - (good ? rh : 0), y = H - rh * (i + 4), p = layer * rh;
        g.fillStyle = layer === 2 ? INK : layer === 1 ? '#ffffff' : good ? '#2fdc74' : ok ? '#ffcf3d' : c === this.full ? '#ff7f9f' : '#6d5a80';
        g.fillRect(x - p, y - p, w + p * 2, rh + p * 2);
      }
    }
  }

  /** `u` tasarım pikselinin ekrandaki karşılığı. (cx, cy) nişanın ortası. */
  draw(g: CanvasRenderingContext2D, cx: number, cy: number, u: number, held: number | null, green: number): void {
    const s = this.shot, mark = held !== null ? markAt(held) : s?.mark;
    if (mark === undefined) return;
    this.bake(green, u);
    const { width: W, height: H } = this.empty, rh = H / (ROWS + 6);
    const x = Math.round(cx - 138 * u), y = Math.round(cy - H / 2);
    const top = Math.round(H - rh * 3 - mark * ROWS * rh); // ibrenin satırı
    g.drawImage(this.empty, x, y);
    g.drawImage(this.full, 0, top, W, H - top, x, y + top, W, H - top);
    // Bara sağdan dokunan ibre
    const bx = x + rh * 7 + bend(mark) * rh, my = y + top;
    const grade = held !== null ? gradeOf(held, green).grade : s!.grade;
    const tri = (pad: number, col: string) => { g.fillStyle = col; for (let i = 0; i < 5; i++) g.fillRect(bx + i * rh - pad, my - i * rh * 0.5 - rh / 2 - pad, rh + pad * 2, (i + 1) * rh + pad * 2); };
    tri(rh, INK); tri(0, grade === 2 ? '#8dffb0' : '#ffffff');
    if (held === null && s) {
      g.font = `${Math.round((s.grade === 2 ? 28 : 23) * u)}px 'Jersey 15'`;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const tx = x + W / 2, ty = y - 11 * u - (0.75 - s.left) * 8 * u;
      g.strokeStyle = INK; g.lineWidth = 6 * u; g.strokeText(s.word, tx, ty); g.fillStyle = WORDS[s.grade][1]; g.fillText(s.word, tx, ty);
    }
  }
}

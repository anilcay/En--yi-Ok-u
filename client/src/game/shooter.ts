import * as sfxm from '../engine/audio.ts';
import { gradeOf, powerOf, type Pull } from '../../../shared/meter.ts';
import { G, MIN_POWER, PITCH_MAX, PITCH_MIN, RELOAD, YAW_MAX, speedOf } from '../../../shared/sim.ts';
import { store } from '../store.ts';
import { MeterView } from './meter.ts';
import type { Stage } from './stage.ts';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const HOLD = 1.7; // bu kadar sn'den sonra kol yorulur

/** Nişan ve atış: fare, dokunmatik ve klavyeyi tek kurala bağlar. */
export class Shooter {
  enabled = false;
  /** Atış yapılabilir mi (ok var mı, süre var mı) */
  ready: () => boolean = () => true;
  onFire: (p: Pull) => void = () => {};
  /** Atış barındaki yeşil bölgenin genişliği */
  green = 0.14;
  onWeak: () => void = () => {};
  /** Nişan çizgisinde vurgulanan uzaklık (m) */
  distance = 20;
  drawing = false;
  private heldFor = 0;
  private wait = 0;
  private yaw = 0; private pitch = 0;
  private kx = 0; private ky = 0;
  private pid = -1;
  private last = { x: 0, y: 0 };
  private readonly keys = new Set<string>();
  private readonly g: CanvasRenderingContext2D;
  private t = 0;
  private fresh = false;
  private shown = true;
  private touch = false;
  private inGreen = false;
  private drawn = '';
  private readonly meter = new MeterView();

  constructor(private readonly stage: Stage, el: HTMLElement, private readonly sight: HTMLCanvasElement) {
    this.g = sight.getContext('2d')!;
    el.addEventListener('pointerdown', (e) => {
      sfxm.unlock();
      if (!this.enabled || this.pid >= 0 || (e.pointerType === 'mouse' && e.button !== 0)) return;
      this.pid = e.pointerId; this.touch = e.pointerType === 'touch';
      try { el.setPointerCapture(e.pointerId); } catch { /* eski tarayıcı */ }
      this.last = { x: e.clientX, y: e.clientY };
      if (e.pointerType === 'mouse') this.mouse(e);
      this.press();
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'mouse') { this.mouse(e); return; }
      if (e.pointerId !== this.pid) return;
      // Dokunmatik: parmak sürüklendikçe nişan aynı oranda kayar
      const k = ((this.stage.cam.fov * Math.PI) / 180 / innerHeight) * 0.95 * store.sens;
      this.yaw = clamp(this.yaw + (e.clientX - this.last.x) * k, -YAW_MAX, YAW_MAX);
      this.pitch = clamp(this.pitch - (e.clientY - this.last.y) * k, PITCH_MIN, PITCH_MAX);
      this.last = { x: e.clientX, y: e.clientY };
    });
    const up = (e: PointerEvent) => { if (e.pointerId === this.pid) { this.pid = -1; this.release(); } };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', (e) => { if (e.pointerId === this.pid) { this.pid = -1; this.cancel(); } });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); this.cancel(); });
    addEventListener('keydown', (e) => {
      if (!this.enabled || (e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) { sfxm.unlock(); this.press(); } }
      if (/^(Arrow|Key[WASD])/.test(e.code)) { e.preventDefault(); this.keys.add(e.code); }
      if (e.code === 'Escape') this.cancel();
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'Space' && this.enabled) this.release(); });
    addEventListener('blur', () => { this.keys.clear(); this.cancel(); });
  }
  /** Bilgisayarda imlecin ekrandaki yeri doğrudan bakış yönüdür (kilit gerekmez). */
  private mouse(e: PointerEvent): void {
    const x = (e.clientX / innerWidth) * 2 - 1, y = 1 - (e.clientY / innerHeight) * 2;
    this.kx = this.ky = 0;
    this.yaw = clamp(x * 0.3 * store.sens, -YAW_MAX, YAW_MAX);
    this.pitch = clamp(0.07 + y * 0.19 * store.sens, PITCH_MIN, PITCH_MAX);
  }
  reset(): void { this.yaw = 0; this.pitch = 0; this.kx = this.ky = 0; this.wait = 0; this.meter.clear(); this.cancel(); }
  get power(): number { return powerOf(this.heldFor); }

  private press(): void { if (this.drawing) return; this.fresh = true; }
  private release(): void {
    this.fresh = false;
    if (!this.drawing) return;
    const held = this.heldFor;
    this.drawing = false; this.heldFor = 0;
    if (powerOf(held) < MIN_POWER) { this.onWeak(); return; }
    this.wait = RELOAD;
    const { grade } = gradeOf(held, this.green);
    this.meter.result(held, this.green);
    this.onFire({ yaw: this.stage.aim.yaw, pitch: this.stage.aim.pitch, held });
    sfxm.sfx.shoot();
    if (grade === 2) { sfxm.sfx.green(); if (this.touch && store.sfx > 0) navigator.vibrate?.(18); } else if (grade === 0) sfxm.sfx.sloppy();
    this.stage.shake = grade === 2 ? 0.22 : 0.35;
  }
  cancel(): void { this.fresh = false; this.drawing = false; this.heldFor = 0; }

  update(dt: number): void {
    this.t += dt;
    this.wait = Math.max(0, this.wait - dt);
    const can = this.enabled && this.ready();
    if (this.fresh && can && this.wait === 0) { this.fresh = false; this.drawing = true; this.heldFor = 0; this.inGreen = false; this.meter.clear(); sfxm.sfx.draw(); }
    if (this.drawing && !can) this.cancel();
    this.meter.update(dt);
    if (this.drawing) {
      this.heldFor += dt;
      // İbre yeşile girince kısık bir tık: göz hedefteyken de ritim tutulabilsin
      const g = gradeOf(this.heldFor, this.green).grade === 2;
      if (g && !this.inGreen) sfxm.sfx.ping();
      this.inGreen = g;
    }
    const has = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    const sp = (this.drawing ? 0.11 : 0.24) * dt * store.sens;
    this.kx += (has('ArrowRight', 'KeyD') - has('ArrowLeft', 'KeyA')) * sp;
    this.ky += (has('ArrowUp', 'KeyW') - has('ArrowDown', 'KeyS')) * sp;
    // El titremesi: az miktarda hep var, uzun gerince büyür
    const tired = Math.max(0, this.heldFor - HOLD);
    const a = this.drawing ? 0.0011 + Math.min(0.011, tired * 0.0034) : 0.0006;
    const t = this.t, s = this.stage;
    s.aim.yaw = clamp(this.yaw + this.kx + (Math.sin(t * 2.3) + Math.sin(t * 5.1 + 1) * 0.6 + Math.sin(t * 13) * Math.min(0.5, tired * 0.3)) * a, -YAW_MAX, YAW_MAX);
    s.aim.pitch = clamp(this.pitch + this.ky + (Math.sin(t * 1.9 + 2) + Math.sin(t * 4.3) * 0.6 + Math.sin(t * 15) * Math.min(0.5, tired * 0.3)) * a, PITCH_MIN, PITCH_MAX);
    s.zoom += ((this.drawing || (this.wait > 0 && this.enabled) ? 1 : 0) - s.zoom) * Math.min(1, dt * 8);
    const me = s.archers[0];
    if (me && me.mood === 'aim') { me.yaw = s.aim.yaw; me.pitch = s.aim.pitch; me.draw = this.power; me.loaded = this.wait < 0.12 && can; }
  }

  /** Nişan işareti ve uzaklık çizgileri */
  draw(): void {
    const c = this.sight, g = this.g, dpr = Math.min(2, devicePixelRatio || 1), show = this.enabled && this.stage.mode === 'aim';
    if (show !== this.shown) { this.shown = show; c.style.display = show ? '' : 'none'; }
    if (!show) return;
    // Yalnızca ekranın ortasındaki küçük alan çizilir (23 x 14,5 rem)
    const u = (parseFloat(document.documentElement.style.fontSize) / 16) * dpr;
    const w = Math.round(368 * u), h = Math.round(232 * u);
    // Boştayken değişen bir şey yoksa yeniden çizme
    const sig = this.drawing || this.meter.showing ? '' : `${w}:${Math.round(this.distance)}:${this.stage.cam.fov.toFixed(1)}`;
    if (sig && sig === this.drawn) return;
    this.drawn = sig;
    if (c.width !== w) { c.width = w; c.height = h; }
    g.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, p = this.power, px = Math.max(1, Math.round(2 * u));
    const f = (innerHeight * dpr) / 2 / Math.tan((this.stage.cam.fov * Math.PI) / 360);
    const box = (x: number, y: number, bw: number, bh: number, col: string) => {
      g.fillStyle = '#3b2a4a'; g.fillRect(Math.round(x) - px, Math.round(y) - px, bw + px * 2, bh + px * 2);
      g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), bw, bh);
    };
    // Gerdikçe daralan dört köşe
    const r = (30 - 17 * p) * u, L = 5 * px, tired = this.heldFor > HOLD + 0.6;
    const col = !this.drawing ? '#ffffff' : this.inGreen ? '#8dffb0' : tired ? '#ff5d86' : '#ffffff';
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      box(cx + sx * r - (sx < 0 ? 0 : L), cy + sy * r - (sy < 0 ? 0 : px), L, px, col);
      box(cx + sx * r - (sx < 0 ? 0 : px), cy + sy * r - (sy < 0 ? 0 : L), px, L, col);
    }
    box(cx - px / 2, cy - px / 2, px, px, col);
    // Tam gerili okun düşüşü: hangi çizgi hedefteyse ok oraya gider
    const v = speedOf(1);
    g.font = `${Math.round(19 * u)}px 'Jersey 15'`;
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round';
    const mark = (d: number) => {
      const tt = d / v, y = cy + ((0.5 * G * tt * tt) / d) * f;
      const lw = Math.round(13 * u);
      box(cx - lw, y - px / 2, lw * 2, px, '#ff5d86');
      const s = `${Math.round(d)} m`;
      g.strokeStyle = '#3b2a4a'; g.lineWidth = 5 * u; g.strokeText(s, cx + lw + 8 * u, y); g.fillStyle = '#fff'; g.fillText(s, cx + lw + 8 * u, y);
    };
    mark(this.distance);
    this.meter.draw(g, cx, cy, u, this.drawing ? this.heldFor : null, this.green);
  }
}

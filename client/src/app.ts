import * as THREE from 'three';
import { model } from './engine/assets.ts';
import type { PixelRenderer } from './engine/pixel.ts';
import type { Shooter } from './game/shooter.ts';
import type { Stage } from './game/stage.ts';
import { h, icon, IC } from './ui/dom.ts';
import type { Impact } from '../../shared/sim.ts';

/** Ekranda çalışan kip: menü, tek kişilik bölüm ya da online maç */
export interface Mode { time: number; scale: number; update(dt: number): void; leave?(): void }
export interface Pops { el: HTMLElement; add(at: { x: number; y: number; z: number }, text: string, cls?: string): void }

export const app = {
  ui: null as unknown as HTMLElement,
  stage: null as unknown as Stage,
  shooter: null as unknown as Shooter,
  mode: null as Mode | null,
  faces: [] as HTMLCanvasElement[],
  owlFace: null as unknown as HTMLCanvasElement,
  /** Ekrandaki arayüzü değiştirir */
  show(...kids: Node[]): void { this.ui.replaceChildren(...kids); },
  /** Kipi değiştirir. Kurulurken atışı açan kipler işlevle verilir: önce eskisi kapanır, sonra yenisi kurulur. */
  to(next: Mode | (() => Mode)): void {
    if (next === this.mode) return;
    this.mode?.leave?.();
    this.mode = typeof next === 'function' ? next() : next;
  },
  toast(text: string, ms = 2200): void {
    document.querySelector('.toast')?.remove();
    const t = h('div', { class: 'box toast' }, text);
    this.ui.append(t);
    setTimeout(() => t.remove(), ms);
  },
  pops(): Pops {
    const el = h('div', { class: 'pops' });
    return {
      el,
      add: (at, text, cls = '') => {
        const p = app.stage.project(at);
        const e = h('div', { class: `pop ${cls}`, style: `left:${Math.min(92, Math.max(8, p.x * 100))}%;top:${Math.min(88, Math.max(14, p.y * 100 - 5))}%` }, text);
        el.append(e);
        setTimeout(() => e.remove(), 1150);
      },
    };
  },
  face(i: number): HTMLCanvasElement { return copy(this.faces[i]!); },
  owl(): HTMLCanvasElement { return copy(this.owlFace); },
};
function copy(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = h('canvas', { width: src.width, height: src.height });
  c.getContext('2d')!.drawImage(src, 0, 0);
  return c;
}

/** Okçuların ve baykuşun küçük portreleri, modellerden çizilir */
export function portraits(px: PixelRenderer): void {
  const N = 40;
  const rt = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, colorSpace: THREE.SRGBColorSpace });
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 0.1, 20);
  const sun = new THREE.DirectionalLight('#fff3dc', 2.2);
  sun.position.set(-2, 4, 5);
  scene.add(sun, new THREE.HemisphereLight('#ffffff', '#e0d0c8', 1.9));
  const snap = (name: string, y: number, d: number): HTMLCanvasElement => {
    const o = model(name), lids = o.getObjectByName('owl_lids');
    if (lids) lids.visible = false;
    scene.add(o);
    cam.position.set(d * 0.22, y + 0.03, d); cam.lookAt(0, y, 0);
    const clear = px.gl.getClearAlpha();
    px.gl.setClearColor(0x000000, 0);
    px.gl.setRenderTarget(rt); px.gl.clear(); px.gl.render(scene, cam);
    const b = new Uint8Array(N * N * 4);
    px.gl.readRenderTargetPixels(rt, 0, 0, N, N, b);
    px.gl.setRenderTarget(null); px.gl.setClearColor(0x000000, clear);
    scene.remove(o);
    const c = h('canvas', { width: N, height: N }), g = c.getContext('2d')!, im = g.createImageData(N, N);
    for (let j = 0; j < N; j++) im.data.set(b.subarray((N - 1 - j) * N * 4, (N - j) * N * 4), j * N * 4);
    g.putImageData(im, 0, 0);
    return c;
  };
  app.faces = [0, 1, 2, 3].map((i) => snap(`c${i}`, 1.13, 3.3));
  app.owlFace = snap('owl', 0.46, 2.4);
  rt.dispose();
}

export const stars = (n: number, max = 3): HTMLElement =>
  h('span', { class: 'stars', title: `${n} yıldız` }, ...Array.from({ length: max }, (_, i) => icon(IC.star, i < n ? '#ffb41f' : '#dccfc6')));

export class WindBox {
  readonly el = h('div', { class: 'box wind' });
  private last = NaN;
  set(w: number): void {
    app.stage.world.wind = w;
    if (w === this.last) return;
    this.last = w;
    const n = Math.abs(w), a = icon(IC.arrow, n >= 6 ? '#ff5d86' : n >= 3 ? '#e09a1f' : '#3f9a6b', '#fff', 1.1 + n * 0.09);
    if (w > 0) a.style.transform = 'scaleX(-1)';
    this.el.replaceChildren(...(w === 0 ? ['Rüzgâr yok'] : [w < 0 ? a : '', `Rüzgâr ${n}`, w > 0 ? a : '']));
  }
}

/** Hedefin neresine vurulduğunu gösteren küçük kart */
export class HitCard {
  readonly el = h('div', { class: 'box hitcard' });
  private readonly svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  constructor() {
    this.svg.setAttribute('viewBox', '-1.08 -1.08 2.16 2.16');
    for (const [r, c] of [[1, '#fffaf0'], [0.8, '#4b4463'], [0.6, '#55b7e8'], [0.4, '#ff5a6e'], [0.2, '#ffd84d']] as const) this.dot(0, 0, r, c, r === 1);
    this.el.append(this.svg);
  }
  private dot(x: number, y: number, r: number, c: string, line = false): SVGCircleElement {
    const e = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    for (const [k, v] of Object.entries({ cx: x, cy: y, r, fill: c })) e.setAttribute(k, String(v));
    if (line) { e.setAttribute('stroke', '#3b2a4a'); e.setAttribute('stroke-width', '.06'); }
    this.svg.append(e);
    return e;
  }
  add(dx: number, dy: number, mine = true): void {
    const d = this.dot(dx, -dy, 0.095, mine ? '#ff2f6e' : '#2f7fc0', true);
    d.setAttribute('stroke', '#fff');
  }
}

/** Kalan ok: azsa tek tek, çoksa sayıyla */
export function quiver(total: number, used: number): (Node | string)[] {
  const one = () => icon(IC.ok, '#8a5a3c', '#ff5d86');
  if (!total) return [one(), 'Sınırsız ok'];
  if (total > 6) return [one(), `${total - used} ok`];
  return Array.from({ length: total }, (_, i) => { const a = one(); if (i >= total - used) a.classList.add('used'); return a; });
}

/** Puanın sözü */
export function praise(h: Impact): [string, string] {
  if (h.pts >= 10) return ['TAM İSABET!', 'big'];
  if (h.pts >= 8) return [`+${h.pts} Harika!`, ''];
  if (h.pts > 0) return [`+${h.pts}`, ''];
  return ['Kaçtı', 'bad'];
}

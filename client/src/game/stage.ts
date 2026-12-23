import * as THREE from 'three';
import { model, solid } from '../engine/assets.ts';
import { Bursts } from '../engine/particles.ts';
import type { PixelRenderer } from '../engine/pixel.ts';
import { Archer } from './archer.ts';
import { Owl, Visitors } from './critters.ts';
import { World } from './world.ts';
import { EYE, arrowAt, isLasting, posAt, type Impact, type Shot, type Target } from '../../../shared/sim.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Okçuların yeri: ben solda, rakip sağda */
export const SPOTS = [V(-1.75, 0, -4.6), V(1.75, 0, -4.6)];

export type CamMode = 'aim' | 'menu' | 'pick' | 'versus' | 'result' | 'follow';
interface Flying {
  seat: number; shot: Shot; wind: number; at: number; hit: Impact; obj: THREE.Object3D; from: THREE.Vector3; done: boolean; green: boolean;
  onHit?: (h: Impact) => void;
}
interface View { t: Target; obj: THREE.Group; body: THREE.Object3D; tail: THREE.Object3D | null; legs: THREE.Object3D[]; shake: number; hp: number; dead: boolean }

/** 3 boyutlu sahne: dünya, okçular, hedefler, oklar ve kamera. Oyun kurallarını bilmez. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(46, 16 / 9, 0.2, 260);
  readonly bursts = new Bursts();
  readonly owl = new Owl();
  private readonly visitors = new Visitors();
  private readonly perch = model('stump');
  world!: World;
  archers: (Archer | null)[] = [null, null];
  targets = new Map<number, View>();
  private flying: Flying[] = [];
  mode: CamMode = 'menu';
  aim = { yaw: 0, pitch: 0 };
  zoom = 0; // 0 geniş, 1 nişan
  aimFov = 28;
  flash = 0;
  shake = 0;
  time = 0;
  private light = false;
  private readonly look = V(0, 1.2, -4);
  private readonly pos = V(0, 1.7, 0);
  private fov = 46;
  private cut = true;
  private ease = 1;
  private clock = 0;
  private follow: Flying | null = null;

  constructor(readonly px: PixelRenderer) {
    this.scene.add(this.bursts.obj, this.owl.root, this.visitors.root, this.perch);
    this.setWorld(0);
  }

  setWorld(i: number): void {
    if (this.world?.index === i) return;
    if (this.world) { this.scene.remove(this.world.root); this.world.dispose(); }
    this.world = new World(i);
    this.scene.add(this.world.root);
    this.world.light(this.light);
    this.scene.fog = new THREE.Fog(this.world.theme.sky[2], ...this.world.theme.fog);
    this.placeOwl(false);
  }
  /** Baykuş tek kişilikte sağda kütükte, düelloda ikisinin ortasında durur. */
  placeOwl(duel: boolean): void {
    const p = duel ? V(0, 0, -6.8) : V(1.95, 0, -5.2);
    this.perch.position.copy(p);
    this.owl.home.copy(p).add(V(0, 0.44, 0));
  }

  setArcher(seat: number, char: number, bow: number): Archer {
    const old = this.archers[seat];
    if (old) this.scene.remove(old.root);
    const a = new Archer(char, bow);
    a.root.position.copy(SPOTS[seat]!);
    a.root.rotation.y = Math.PI;
    this.scene.add(a.root);
    this.archers[seat] = a;
    return a;
  }
  clearArcher(seat: number): void {
    const a = this.archers[seat];
    if (a) this.scene.remove(a.root);
    this.archers[seat] = null;
  }

  setCam(mode: CamMode, cut = false): void {
    this.mode = mode;
    if (cut) this.cut = true;
    this.ease = cut ? 1 : 0;
    const front = mode === 'menu' || mode === 'pick' || mode === 'versus' || mode === 'result';
    this.archers.forEach((a, i) => { if (a) {
      a.root.rotation.y = front ? (i ? -0.18 : 0.18) : Math.PI;
      a.root.position.copy(SPOTS[i]!);
      if (mode === 'versus') a.root.position.x = i ? 0.95 : -0.95;
      a.side = i ? 1 : -1;
    } });
  }

  // --- hedefler
  setTargets(list: Target[]): void {
    for (const v of this.targets.values()) this.scene.remove(v.obj);
    this.targets.clear();
    this.clearArrows();
    for (const t of list) {
      const g = new THREE.Group();
      const name = t.kind === 'balloon' ? `balloon${t.id % 4}` : t.kind;
      const body = model(name);
      body.name = 'body';
      body.scale.setScalar(t.r);
      g.add(body);
      if (t.kind === 'kite') { const k = model('kitetail'); k.name = 'tail'; k.position.y = -t.r; k.scale.setScalar(t.r * 0.9); g.add(k); }
      const stand = (dx: number, col: string) => {
        const m = solid(new THREE.BoxGeometry(0.14, 1, 0.12), col);
        m.name = 'post'; m.position.x = dx; g.add(m);
      };
      if (t.kind === 'target' || t.kind === 'shield') {
        if (t.y - (t.mv?.ay ?? 0) < 4.2) { stand(-t.r * 0.55, '#8a5a3c'); stand(t.r * 0.55, '#8a5a3c'); }
        else for (const s of [-1, 1]) { // yüksekteki hedefi balonlar taşır
          const b = model(`balloon${s < 0 ? 0 : 1}`);
          b.scale.setScalar(0.62); b.position.set(s * t.r * 0.7, t.r + 1.05, 0.1); g.add(b);
        }
      }
      if (t.kind === 'gong') { const f = model('gate'); f.scale.setScalar(t.r); f.position.z = -0.1; g.add(f); stand(-1.35 * t.r, '#c23b3b'); stand(1.35 * t.r, '#c23b3b'); }
      if (t.kind === 'daruma') { const m = solid(new THREE.CylinderGeometry(t.r * 0.8, t.r * 0.95, 1, 9), '#c98556'); m.name = 'table'; g.add(m); }
      if (t.kind === 'dango') stand(0, '#8a5a3c');
      this.scene.add(g);
      this.targets.set(t.id, { t, obj: g, body, tail: g.getObjectByName('tail') ?? null, legs: g.children.filter((c) => c.name === 'post' || c.name === 'table'), shake: 0, hp: t.hp ?? 1, dead: false });
    }
    this.moveTargets(0);
  }
  private moveTargets(dt: number): void {
    for (const v of this.targets.values()) {
      const p = posAt(v.t, this.time);
      v.obj.visible = !v.dead && p.on;
      if (!v.obj.visible) continue;
      v.obj.position.set(p.x, p.y, p.z);
      v.shake = Math.max(0, v.shake - dt * 1.7);
      const { body, tail } = v;
      const w = Math.sin(this.clock * 38) * v.shake * 0.16;
      body.rotation.x = -v.shake * 0.12 + (v.t.kind === 'gong' ? Math.sin(this.clock * 14) * v.shake * 0.35 : 0);
      body.rotation.z = w + (v.t.kind === 'kite' || v.t.kind === 'balloon' || v.t.kind === 'gold' || v.t.kind === 'lantern' ? Math.sin(this.clock * 1.8 + v.t.id) * 0.1 : 0);
      if (tail) tail.rotation.z = Math.sin(this.clock * 3 + v.t.id) * 0.35 - this.world.wind * 0.05;
      for (const c of v.legs) {
        if (c.name === 'post') { const top = v.t.kind === 'gong' ? -v.t.r * 2 : v.t.kind === 'dango' ? -v.t.r * 2 : 0; const h = p.y + top; c.visible = h > 0.05; c.scale.y = Math.max(0.05, h); c.position.y = top - h / 2; if (v.t.kind !== 'gong') c.position.z = -0.12; }
        if (c.name === 'table') { const h = p.y - v.t.r * 0.95; c.scale.y = Math.max(0.05, h); c.position.y = -v.t.r * 0.95 - h / 2; }
      }
    }
  }
  /** Hedefi vurulmuş gösterir. `kill` ise kırılır. */
  strike(id: number, kill: boolean): void {
    const v = this.targets.get(id);
    if (!v || v.dead) return;
    v.shake = 1;
    const p = v.obj.position.clone();
    const col: Record<string, string[]> = {
      balloon: [['#ff6f91', '#ffd0dc'], ['#5cc8f2', '#d4f3ff'], ['#7ed67a', '#e0ffd9'], ['#b48cf2', '#ecdfff']][id % 4]!, gold: ['#ffc53d', '#fff7c4', '#ffffff'],
      lantern: ['#ffb13d', '#fff3c4', '#ff6a4d'], daruma: ['#e8433f', '#ffe9d2', '#ffd34d'], dango: ['#ffa3bd', '#fff6e6', '#a5d66f'],
      kite: ['#ff6f91', '#fff3c4', '#5cc8f2'], snowman: ['#ffffff', '#e4f0ff', '#c6d8f0'], gong: ['#ffd15c', '#fff0a8'],
    };
    const c = col[v.t.kind];
    if (c) this.bursts.boom(p, c, kill ? 26 : 12, kill ? 4 : 2.6, 3, v.t.kind === 'lantern' ? -0.6 : 5);
    if (kill && !isLasting(v.t.kind)) { v.dead = true; v.obj.visible = false; }
  }

  // --- oklar
  clearArrows(): void { for (const f of this.flying) f.obj.removeFromParent(); this.flying = []; this.follow = null; }
  fire(seat: number, shot: Shot, wind: number, at: number, hit: Impact, onHit?: (h: Impact) => void, cinema = false, green = false): void {
    const a = this.archers[seat];
    const obj = model('arrow');
    obj.scale.setScalar(1.15);
    this.scene.add(obj);
    a?.release();
    const f: Flying = { seat, shot, wind, at, hit, obj, from: a ? a.muzzle() : V(0, 1.2, -4), done: false, green, onHit };
    this.flying.push(f);
    if (cinema) { this.follow = f; this.mode = 'follow'; }
    const stuck = this.flying.filter((x) => x.done);
    if (stuck.length > 14) { stuck[0]!.obj.removeFromParent(); this.flying.splice(this.flying.indexOf(stuck[0]!), 1); }
  }
  get inAir(): boolean { return this.flying.some((f) => !f.done); }
  private moveArrows(): void {
    for (const f of this.flying) {
      if (f.done) continue;
      const t = Math.min(this.time - f.at, f.hit.t);
      if (t < 0) { f.obj.visible = false; continue; }
      f.obj.visible = true;
      // Fizik göz hizasından başlar; görüntü yaydan çıkıp ilk anda o yola oturur.
      const at = (s: number) => {
        const p = arrowAt(f.shot, f.wind, s), k = Math.max(0, 1 - s / Math.min(0.4, f.hit.t));
        const e = arrowAt(f.shot, f.wind, 0);
        const lead = V(f.from.x - e.x, f.from.y - e.y, 0).multiplyScalar(k * k);
        return V(p.x, p.y, p.z).add(lead).add(V(0, 0, Math.min(0, f.from.z) * k * k * 0.9));
      };
      const p = at(t), q = at(Math.max(0, t - 0.02));
      f.obj.position.copy(p);
      const d = p.clone().sub(q);
      if (d.lengthSq() > 1e-8) f.obj.lookAt(p.clone().add(d));
      // Yeşil atış ışıltılı iz bırakır
      if (f.green) this.bursts.add(q, V(), Math.random() < 0.3 ? '#ffffff' : '#7dffab', 0.42, 3, 0, 0);
      else if (Math.random() < 0.7) this.bursts.add(q, V(), f.seat ? '#bfe6ff' : '#fff6c8', 0.22, 2, 0, 0);
      if (this.time - f.at >= f.hit.t) {
        f.done = true;
        const v = this.targets.get(f.hit.id);
        if (v && !v.dead) {
          f.obj.position.addScaledVector(d.clone().normalize(), -0.35);
          v.obj.updateMatrixWorld(true);
          if (isLasting(v.t.kind) || v.t.kind === 'gong') v.obj.attach(f.obj); else f.obj.visible = false;
        } else if (f.hit.ground) {
          f.obj.position.addScaledVector(d.clone().normalize(), -0.3);
          this.bursts.boom(p, [this.world.theme.ground[2], this.world.theme.lane[0]], 8, 1.6, 2);
        } else f.obj.visible = false;
        f.onHit?.(f.hit);
      }
    }
  }

  /** Ekrandaki yeri (0-1), yazı ve puan balonları için */
  project(p: { x: number; y: number; z: number }): { x: number; y: number } {
    const v = V(p.x, p.y, p.z).project(this.cam);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
  }

  update(dt: number, time: number): void {
    this.clock += dt;
    this.time = time;
    this.flash = Math.max(0, this.flash - dt * 3);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    for (const a of this.archers) a?.update(dt);
    this.owl.update(dt, this.mode === 'aim' ? Math.PI * 0.8 * (this.zoom > 0.3 ? 1 : 0) : 0);
    this.visitors.root.visible = this.mode !== 'versus';
    this.visitors.update(dt);
    this.moveTargets(dt);
    this.moveArrows();
    this.world.update(dt, this.bursts);
    this.bursts.update(dt);
    this.camera(dt);
  }

  private camera(dt: number): void {
    const p = V(), l = V();
    let fov = 46, k = 5;
    const t = this.clock, asp = this.cam.aspect;
    const s = SPOTS[0]!;
    switch (this.mode) {
      case 'menu': // okçu solda, düğmeler sağda
        p.set(s.x + 0.95 + Math.sin(t * 0.25) * 0.12, 1.22 + Math.sin(t * 0.4) * 0.03, s.z + 3.0); l.set(s.x + 0.62, 0.93, s.z); fov = 34; break;
      case 'pick': p.set(s.x + 0.52, 1.15, s.z + 2.9); l.set(s.x + 0.46, 0.82, s.z); fov = 34; break;
      case 'versus': p.set(Math.sin(t * 0.5) * 0.12, 1.2, s.z + 3.7); l.set(0, 0.86, s.z); fov = 40; break;
      case 'result': p.set(s.x + 0.75, 1.0, s.z + 3.1); l.set(s.x + 0.72, 0.92, s.z); fov = 36; break;
      case 'follow': {
        const f = this.follow;
        if (f) {
          const q = f.obj.getWorldPosition(V());
          const side = f.hit.x > 0 ? -1 : 1;
          p.copy(q).add(V(side * 0.9, 0.42, 1.9)); l.copy(q).add(V(0, 0.05, -1.4)); fov = 46; k = f.done ? 3 : 9;
          p.y = Math.max(0.35, p.y);
          break;
        }
      } // falls through
      default: {
        p.set(EYE.x, EYE.y, EYE.z);
        const c = Math.cos(this.aim.pitch);
        l.set(Math.sin(this.aim.yaw) * c, Math.sin(this.aim.pitch), -Math.cos(this.aim.yaw) * c).multiplyScalar(20).add(p);
        fov = 46 + (this.aimFov - 46) * this.zoom;
        this.ease += dt;
        k = this.ease > 0.5 ? 1e6 : 5 + this.ease * 40; // takip kamerasından yumuşak dönüş
      }
    }
    // Dar ekranlarda yatay alan korunur
    if (this.mode !== 'aim' && asp < 1.7) fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * 1.7 / asp));
    const a = this.cut ? 1 : Math.min(1, dt * k);
    this.pos.lerp(p, a); this.look.lerp(l, a);
    this.fov += (fov - this.fov) * (this.cut || this.mode === 'aim' ? 1 : a);
    this.cut = false;
    this.cam.position.copy(this.pos);
    if (this.shake > 0) this.cam.position.add(V((Math.random() - 0.5) * this.shake * 0.06, (Math.random() - 0.5) * this.shake * 0.06, 0));
    this.cam.lookAt(this.look);
    this.cam.fov = this.fov;
    this.cam.updateProjectionMatrix();
  }

  /** Yavaş cihazda: gölge seyrek, çözünürlük biraz düşük, ufak süsler gizli */
  setLight(on: boolean): void { this.light = on; this.world.light(on); this.px.shadowEvery = on ? 6 : 2; this.px.rows = on ? 220 : 290; }
  resize(w: number, h: number): void { this.px.resize(w, h); this.cam.aspect = w / h; }
  draw(): void { this.px.render(this.scene, this.cam, this.flash * 0.5); }
}

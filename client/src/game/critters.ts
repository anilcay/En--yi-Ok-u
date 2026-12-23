import * as THREE from 'three';
import { model } from '../engine/assets.ts';

/** Maskot baykuş: Pofuduk */
export class Owl {
  readonly root = model('owl');
  private readonly head = this.root.getObjectByName('owl_head')!;
  private readonly lids = this.root.getObjectByName('owl_lids')!;
  private readonly wl = this.root.getObjectByName('owl_wingL')!;
  private readonly wr = this.root.getObjectByName('owl_wingR')!;
  private t = Math.random() * 5;
  private hop = 0; private flap = 0; private tilt = 0; private tiltTo = 0; private next = 2; private sleep = 0;
  readonly home = new THREE.Vector3();
  joy(n = 1): void { this.hop = 0.62 * n; this.flap = 1.1 * n; this.sleep = 0; }
  oops(): void { this.tiltTo = 0.55; this.next = 1.6; }
  update(dt: number, look: number): void {
    this.t += dt;
    this.hop = Math.max(0, this.hop - dt); this.flap = Math.max(0, this.flap - dt);
    this.next -= dt; this.sleep += dt;
    if (this.next < 0) { this.next = 1.2 + Math.random() * 2.6; this.tiltTo = Math.random() < 0.5 ? 0 : (Math.random() - 0.5) * 0.9; }
    this.tilt += (this.tiltTo - this.tilt) * Math.min(1, dt * 9);
    const j = Math.abs(Math.sin(this.hop * Math.PI / 0.31));
    this.root.position.copy(this.home).add(new THREE.Vector3(0, j * 0.28, 0));
    const sq = 1 + Math.sin(this.t * 2.4) * 0.018 - (this.hop > 0 ? (1 - j) * 0.12 : 0);
    this.root.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    const f = this.flap > 0 ? 0.9 + Math.sin(this.t * 34) * 0.7 : 0.04 + Math.sin(this.t * 2.4) * 0.03;
    this.wl.rotation.z = f; this.wr.rotation.z = -f;
    this.head.rotation.set(0, look, this.tilt);
    const nap = this.sleep > 22;
    this.lids.visible = nap || this.t % 3.7 < 0.13;
    if (nap) this.head.rotation.x = 0.25 + Math.sin(this.t * 1.2) * 0.06;
  }
}

/** Ara sıra sahneden geçen tavşan ve kuşlar */
export class Visitors {
  readonly root = new THREE.Group();
  private readonly bunny = model('bunny');
  private readonly birds = [0, 1, 2].map(() => model('bird'));
  private bt = -4; private ft = -9; private dir = 1; private t = 0;
  constructor() { this.root.add(this.bunny, ...this.birds); this.bunny.visible = false; this.birds.forEach((b) => { b.visible = false; }); }
  update(dt: number): void {
    this.t += dt;
    this.bt += dt; this.ft += dt;
    if (this.bt > 0) {
      const hop = this.bt * 1.5, i = Math.floor(hop), f = hop - i;
      const stop = i % 5 === 4; // arada durup etrafa bakar
      const steps = i - Math.floor(i / 5) + (stop ? 0 : f);
      const x = -11 + steps * 0.8;
      this.bunny.visible = true;
      this.bunny.position.set(x * this.dir, stop ? 0 : Math.sin(f * Math.PI) * 0.34, -11.5);
      this.bunny.rotation.y = stop ? (f < 0.8 ? 0.2 * this.dir : 0) : (this.dir * Math.PI) / 2;
      if (x > 11) { this.bt = -14 - Math.random() * 14; this.dir *= -1; this.bunny.visible = false; }
    }
    if (this.ft > 0) {
      this.birds.forEach((b, i) => {
        b.visible = true;
        b.position.set(-26 + this.ft * 5 - i * 1.3, 7.5 + Math.sin(this.ft * 1.4 + i) * 0.5 + i * 0.4, -26 - i * 1.6);
        b.rotation.y = Math.PI / 2;
        const f = Math.sin(this.t * 15 + i) * 0.7;
        b.getObjectByName('bird_wingL')!.rotation.z = f; b.getObjectByName('bird_wingR')!.rotation.z = -f;
      });
      if (this.ft > 11) { this.ft = -12 - Math.random() * 12; this.birds.forEach((b) => { b.visible = false; }); }
    }
  }
}

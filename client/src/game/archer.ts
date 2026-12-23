import * as THREE from 'three';
import { faceMats, model, solid } from '../engine/assets.ts';

export type Mood = 'idle' | 'aim' | 'cheer' | 'sad' | 'wave' | 'shock' | 'walk';
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const DOWN = V(0, -1, 0);
const UPPER = 0.145, LOWER = 0.155;
const S_L = V(0.165, 0.34, 0), S_R = V(-0.165, 0.34, 0); // omuzlar, gövde uzayında

/** Duruş: ellerin yeri ve gövde açıları. Aradaki geçişi yumuşatma yapar. */
interface Pose {
  lh: THREE.Vector3; rh: THREE.Vector3;
  yaw: number; lean: number; roll: number; y: number;
  hy: number; hp: number; hr: number;
  ll: number; lr: number;
}
const pose = (): Pose => ({ lh: V(0.24, 0.07, 0.05), rh: V(-0.24, 0.07, 0.05), yaw: 0, lean: 0, roll: 0, y: 0, hy: 0, hp: 0, hr: 0, ll: 0, lr: 0 });

export class Archer {
  readonly root = new THREE.Group();
  private readonly inner: THREE.Object3D;
  private readonly part = (n: string) => this.inner.getObjectByName(`c${this.char}_${n}`)!;
  private readonly body; private readonly head;
  private readonly armL; private readonly armR; private readonly foreL; private readonly foreR;
  private readonly legL; private readonly legR;
  private readonly tails: THREE.Object3D[] = [];
  private readonly face: THREE.Mesh;
  private readonly bow: THREE.Object3D;
  private readonly strings: THREE.Mesh[];
  private readonly nocked: THREE.Object3D;
  private readonly now = pose();
  private readonly mat: THREE.MeshToonMaterial;
  mood: Mood = 'idle';
  /** Nişan: yön ve gerginlik (0-1) */
  yaw = 0; pitch = 0; draw = 0;
  /** Ok takılı mı */
  loaded = true;
  /** Sahnenin solunda -1, sağında 1 */
  side = -1;
  private aimW = 0;
  private t = Math.random() * 10;
  private blink = 2;
  private moodAt = 0;
  private recoil = 0;
  private wob = 0; private wobV = 0; private lastX = 0;

  constructor(readonly char: number, bow: number) {
    this.inner = model(`c${char}`);
    this.root.add(this.inner);
    this.body = this.part('body'); this.head = this.part('head');
    this.armL = this.part('armL'); this.armR = this.part('armR');
    this.foreL = this.part('foreL'); this.foreR = this.part('foreR');
    this.legL = this.part('legL'); this.legR = this.part('legR');
    this.head.traverse((o) => { if (/_tail/.test(o.name)) this.tails.push(o); });
    // Her okçunun ifadesi kendine ait olsun diye yüz malzemesi kopyalanır
    this.mat = faceMats[char]!.clone();
    this.mat.map = faceMats[char]!.map!.clone();
    this.face = this.part('face').children[0] as THREE.Mesh;
    this.face.material = this.mat;
    this.bow = new THREE.Group();
    this.bow.add(model(`bow${bow}`));
    this.strings = [0, 1].map(() => {
      const m = solid(new THREE.BoxGeometry(0.012, 1, 0.012), '#fffaf0');
      this.bow.add(m);
      return m;
    });
    this.bow.scale.setScalar(1.2);
    this.nocked = model('arrow');
    this.bow.add(this.nocked);
    this.body.add(this.bow);
  }

  set(mood: Mood): void {
    if (mood === this.mood) return;
    this.mood = mood;
    this.moodAt = this.t;
  }
  release(): void { this.recoil = 1; }
  /** Ok ucunun dünyadaki yeri: uçan ok buradan çıkıyormuş gibi görünür. */
  muzzle(): THREE.Vector3 { return this.bow.localToWorld(V(0, 0, 0.3)); }

  private reach(arm: THREE.Object3D, fore: THREE.Object3D, shoulder: THREE.Vector3, hand: THREE.Vector3, pole: THREE.Vector3): void {
    const d = hand.clone().sub(shoulder);
    const len = THREE.MathUtils.clamp(d.length(), 0.03, UPPER + LOWER - 0.002);
    d.normalize();
    const a = (UPPER * UPPER + len * len - LOWER * LOWER) / (2 * len);
    const h = Math.sqrt(Math.max(0, UPPER * UPPER - a * a));
    const p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const elbow = d.clone().multiplyScalar(a).addScaledVector(p, h);
    const q = new THREE.Quaternion().setFromUnitVectors(DOWN, elbow.clone().normalize());
    const f = d.clone().multiplyScalar(len).sub(elbow).normalize();
    arm.quaternion.copy(q);
    fore.quaternion.copy(q.clone().invert().multiply(new THREE.Quaternion().setFromUnitVectors(DOWN, f)));
  }

  update(dt: number): void {
    this.t += dt;
    const t = this.t, m = t - this.moodAt;
    const k = pose();
    let expr = 0;
    const breath = Math.sin(t * 2.1);
    k.y = breath * 0.008;
    k.lh.y += breath * 0.008; k.rh.y += breath * 0.008;
    k.hr = Math.sin(t * 0.7) * 0.04;
    switch (this.mood) {
      case 'idle': k.hy = Math.sin(t * 0.45) * 0.22; break;
      case 'cheer': {
        const j = Math.abs(Math.sin(m * 6.2));
        k.y = j * 0.2; k.yaw = Math.sin(m * 3.1) * 0.35;
        k.lh.set(0.27, 0.62 + j * 0.05, 0.06); k.rh.set(-0.27, 0.62 + j * 0.05, 0.06);
        k.ll = j * 0.5; k.lr = -j * 0.35; k.hr = Math.sin(m * 6.2) * 0.14; k.hp = -0.1;
        expr = 2; break;
      }
      case 'sad':
        k.lean = 0.16; k.hp = 0.28; k.y = -0.012; k.hy = Math.sin(m * 1.6) * 0.12;
        k.lh.set(0.18, 0.05, 0.1); k.rh.set(-0.18, 0.05, 0.1);
        expr = 3; break;
      case 'wave':
        k.rh.set(-0.30 + Math.sin(m * 9) * 0.07, 0.60, 0.1); k.hr = 0.13; k.roll = 0.05;
        expr = m % 2.4 > 1.2 ? 2 : 0;
        if (m > 2.6) this.set('idle');
        break;
      case 'shock':
        k.y = Math.max(0, 0.16 - Math.abs(m - 0.14) * 1.1); k.hp = -0.12;
        k.lh.set(0.13, 0.42, 0.24); k.rh.set(-0.13, 0.42, 0.24); expr = 3;
        if (m > 1.1) this.set('idle');
        break;
      case 'walk': {
        const s = Math.sin(t * 9);
        k.ll = s * 0.6; k.lr = -s * 0.6; k.lh.z += s * 0.12; k.rh.z -= s * 0.12; k.y = Math.abs(s) * 0.03;
        break;
      }
    }
    const aiming = this.mood === 'aim';
    this.aimW += ((aiming ? 1 : 0) - this.aimW) * Math.min(1, dt * 9);
    this.recoil = Math.max(0, this.recoil - dt * 3.2);
    const pull = this.draw;
    const bowPos = V(0, 0, 0);
    const bowQ = new THREE.Quaternion();
    if (aiming) {
      // Gövde yan döner: sol omuz hedefe bakar, gövde uzayında hedef yönü +X olur
      // (biraz da ekranın ortasına döner ki yay başın arkasında kalmasın)
      k.yaw = -1.38 - this.yaw + this.side * 0.72;
      k.hy = 1.35; k.hp = -this.pitch * 0.9 + 0.02; k.hr = 0.05 * pull;
      k.lean = -0.03 * pull; k.roll = this.pitch * 0.35;
      const up = this.pitch;
      k.lh.set(S_L.x + Math.cos(up) * 0.295, S_L.y + 0.05 + Math.sin(up) * 0.295, 0.05);
      const nock = 0.13 - pull * 0.36;
      k.rh.set(k.lh.x + Math.cos(up) * (nock - 0.2), k.lh.y + Math.sin(up) * (nock - 0.2), 0.05);
      if (this.recoil > 0) { k.rh.x -= this.recoil * 0.12; k.rh.y += this.recoil * 0.05; }
      if (!this.loaded) k.rh.set(-0.02, 0.5, -0.17); // sadaktan ok alır
      k.ll = 0.16; k.lr = -0.16;
    }
    const n = this.now;
    const s = Math.min(1, dt * (aiming ? 16 : 12));
    n.lh.lerp(k.lh, s); n.rh.lerp(k.rh, s);
    for (const f of ['yaw', 'lean', 'roll', 'hy', 'hp', 'hr', 'll', 'lr'] as const) n[f] += (k[f] - n[f]) * s;
    n.y += (k.y - n.y) * Math.min(1, dt * 26);

    this.inner.position.y = n.y;
    this.body.rotation.set(n.lean, n.yaw, n.roll, 'YXZ');
    this.legL.rotation.set(n.ll, n.yaw * 0.7, 0, 'YXZ'); this.legR.rotation.set(n.lr, n.yaw * 0.7, 0, 'YXZ');
    this.head.rotation.set(n.hp, n.hy, n.hr, 'YXZ');
    this.reach(this.armL, this.foreL, S_L, n.lh, V(0.2, -1, -0.5));
    this.reach(this.armR, this.foreR, S_R, n.rh, aiming ? V(-1, 0.1, -0.4) : V(-0.3, -0.6, -1));

    // Yay sol elde durur
    const w = this.aimW;
    bowPos.copy(n.lh).sub(S_L);
    if (bowPos.length() > UPPER + LOWER) bowPos.setLength(UPPER + LOWER);
    bowPos.add(S_L);
    const rest = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0.4, -0.25));
    const aimQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, this.pitch, 'ZYX'))
      .multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 0.5)); // yay hafif yatar, üst ucu başın yanından görünür
    bowQ.copy(rest).slerp(aimQ, w);
    this.bow.quaternion.copy(bowQ);
    this.bow.position.copy(bowPos).add(V(0, 0, -0.24).applyQuaternion(bowQ));
    const nz = 0.07 - (this.loaded && aiming ? pull * 0.36 : 0) + Math.sin(this.recoil * 40) * this.recoil * 0.05;
    this.strings.forEach((m, i) => {
      const tip = V(0, i ? 0.6 : -0.6, 0.07), nk = V(0, 0, nz), d = tip.clone().sub(nk);
      m.position.copy(nk).addScaledVector(d, 0.5);
      m.scale.set(1, d.length(), 1);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
    });
    this.nocked.visible = aiming && this.loaded && w > 0.5;
    this.nocked.position.set(0, 0, nz + 0.42);

    // Saç uçları gövdeyi biraz geriden izler
    const x = n.yaw + n.y * 4 + n.lean;
    this.wobV += ((this.lastX - x) * 14 - this.wob * 70) * dt - this.wobV * 6 * dt;
    this.lastX += (x - this.lastX) * Math.min(1, dt * 7);
    this.wob += this.wobV * dt * 5;
    this.tails.forEach((o, i) => { o.rotation.x = this.wob * 0.5 + Math.sin(t * 1.7 + i) * 0.05; o.rotation.z = Math.sin(t * 1.3 + i * 2) * 0.05 + this.wob * 0.3; });

    this.blink -= dt;
    if (this.blink < 0) this.blink = 1.6 + Math.random() * 3.2;
    if (expr === 0 && this.blink < 0.12) expr = 1;
    this.mat.map!.offset.x = expr * 0.25;
  }
}

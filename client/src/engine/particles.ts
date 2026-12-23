import * as THREE from 'three';

/** Sahnede süzülen yaprak, kar, tohum, ateş böceği */
export type DriftKind = 'petal' | 'seed' | 'snow' | 'firefly';
const DRIFT = {
  petal: { n: 170, c: ['#ffc2d4', '#ff9dbb', '#ffffff'], fall: 0.55, size: 3, sway: 0.9 },
  seed: { n: 110, c: ['#ffffff', '#fff6c8', '#b9e88a'], fall: 0.12, size: 2, sway: 0.6 },
  snow: { n: 380, c: ['#ffffff', '#e4f0ff'], fall: 0.9, size: 2, sway: 0.5 },
  firefly: { n: 90, c: ['#ffe97a', '#ffc24d', '#c8ff8a'], fall: -0.12, size: 2, sway: 0.8 },
} as const;

export class Drift {
  readonly obj: THREE.Points;
  private readonly mat: THREE.ShaderMaterial;
  constructor(kind: DriftKind) {
    const d = DRIFT[kind];
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(d.n * 3), c = new Float32Array(d.n * 3), s = new Float32Array(d.n * 2);
    for (let i = 0; i < d.n; i++) {
      p.set([Math.random() * 40 - 20, Math.random() * 12, -Math.random() * 38 + 1], i * 3);
      new THREE.Color(d.c[i % d.c.length]!).toArray(c, i * 3);
      s.set([Math.random() * 6.28, 0.6 + Math.random() * 0.8], i * 2);
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(s, 2));
    this.mat = new THREE.ShaderMaterial({
      depthWrite: false,
      uniforms: { t: { value: 0 }, wx: { value: 0 }, fall: { value: d.fall }, size: { value: d.size }, sway: { value: d.sway }, blink: { value: kind === 'firefly' ? 1 : 0 } },
      vertexShader: `
        attribute vec2 seed; attribute vec3 color; varying vec3 vc; varying float a;
        uniform float t, wx, fall, size, sway, blink;
        void main(){
          vec3 p = position;
          p.x += wx * seed.y + sin(t * .9 + seed.x) * sway;
          p.y -= t * fall * seed.y;
          p.z += cos(t * .6 + seed.x * 2.) * sway * .6;
          p.x = mod(p.x + 20., 40.) - 20.; p.y = mod(p.y, 12.);
          vc = color; a = blink > .5 ? step(.1, sin(t * 2.2 * seed.y + seed.x * 3.)) : 1.;
          vec4 m = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * m;
          gl_PointSize = max(1., floor(size * clamp(7. / -m.z, .34, 1.4) + .5));
        }`,
      fragmentShader: 'varying vec3 vc; varying float a; void main(){ if (a < .5) discard; gl_FragColor = vec4(vc, 1.); }',
    });
    this.obj = new THREE.Points(g, this.mat);
    this.obj.frustumCulled = false;
  }
  private wx = 0;
  thin(on: boolean): void { const g = this.obj.geometry; g.setDrawRange(0, Math.ceil(g.getAttribute('position').count * (on ? 0.4 : 1))); }
  update(t: number, dt: number, wind: number): void {
    this.wx += wind * 0.35 * dt;
    this.mat.uniforms.t!.value = t;
    this.mat.uniforms.wx!.value = this.wx;
  }
}

interface Bit { p: THREE.Vector3; v: THREE.Vector3; life: number; g: number; drag: number }
const MAX = 420;
const paints = new Map<string, THREE.Color>();
const paintOf = (c: string) => { let k = paints.get(c); if (!k) paints.set(c, (k = new THREE.Color(c))); return k; };
/** Patlama, konfeti, havai fişek gibi anlık parçacıklar */
export class Bursts {
  readonly obj: THREE.Points;
  private readonly bits: (Bit | null)[] = Array(MAX).fill(null);
  private readonly pos = new Float32Array(MAX * 3).fill(-999);
  private readonly col = new Float32Array(MAX * 3);
  private readonly siz = new Float32Array(MAX);
  private next = 0;
  private dirty = true;
  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('siz', new THREE.BufferAttribute(this.siz, 1));
    this.obj = new THREE.Points(g, new THREE.ShaderMaterial({
      depthWrite: false,
      vertexShader: 'attribute vec3 color; attribute float siz; varying vec3 vc; void main(){ vc = color; vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = siz; }',
      fragmentShader: 'varying vec3 vc; void main(){ gl_FragColor = vec4(vc, 1.); }',
    }));
    this.obj.frustumCulled = false;
  }
  add(p: THREE.Vector3, v: THREE.Vector3, color: string, life: number, size = 2, g = 5, drag = 1): void {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    this.bits[i] = { p: p.clone(), v, life, g, drag };
    paintOf(color).toArray(this.col, i * 3);
    this.siz[i] = size;
    this.dirty = true;
  }
  boom(p: THREE.Vector3, colors: string[], n = 18, speed = 3, size = 3, g = 5, life = 0.7): void {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(speed * (0.5 + Math.random() * 0.6));
      this.add(p, v, colors[i % colors.length]!, life * (0.6 + Math.random() * 0.6), size, g, 1.5);
    }
  }
  confetti(p: THREE.Vector3, n = 70): void {
    const c = ['#ff6f91', '#ffd34d', '#5cc8f2', '#7ed67a', '#b48cf2', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3((Math.random() - 0.5) * 3.4, 2.5 + Math.random() * 3, (Math.random() - 0.5) * 2);
      this.add(p, v, c[i % c.length]!, 1.6 + Math.random(), 3, 2.6, 1.2);
    }
  }
  update(dt: number): void {
    let live = 0;
    for (let i = 0; i < MAX; i++) {
      const b = this.bits[i];
      if (!b) continue;
      live++;
      b.life -= dt;
      if (b.life <= 0) { this.bits[i] = null; this.pos[i * 3 + 1] = -999; continue; }
      b.v.y -= b.g * dt;
      b.v.multiplyScalar(Math.max(0, 1 - b.drag * dt));
      b.p.addScaledVector(b.v, dt);
      b.p.toArray(this.pos, i * 3);
    }
    // Uçuşan parça yoksa ne çizilir ne de ekran kartına yollanır
    this.obj.visible = live > 0;
    if (!live) return;
    if (this.dirty) { this.dirty = false; for (const k of ['color', 'siz']) this.obj.geometry.getAttribute(k).needsUpdate = true; }
    this.obj.geometry.getAttribute('position').needsUpdate = true;
  }
}

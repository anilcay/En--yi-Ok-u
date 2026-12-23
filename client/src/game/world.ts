import * as THREE from 'three';
import { SUN, SUN_AT, SUN_BOX, Swarm, bake, model, scatter, solid, type Spot } from '../engine/assets.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Drift, type Bursts, type DriftKind } from '../engine/particles.ts';
import { rng } from '../../../shared/rng.ts';

interface Theme {
  sky: [string, string, string];
  ground: [string, string, string];
  lane: [string, string];
  sun: string; sunI: number; amb: [string, string]; ambI: number;
  fog: [number, number];
  drift: DriftKind;
  night: boolean;
}
const THEMES: Theme[] = [
  { sky: ['#5fb7f0', '#a8e0fb', '#ffeef0'], ground: ['#8fd47a', '#7fc96c', '#a3e08a'], lane: ['#ecd3a0', '#dfc28a'], sun: '#fff3dc', sunI: 2.3, amb: ['#dff1ff', '#d8c8b8'], ambI: 1.75, fog: [45, 150], drift: 'petal', night: false },
  { sky: ['#3fa2f0', '#8fd6ff', '#eefcd8'], ground: ['#9bdc6c', '#8acf5e', '#b7ea7e'], lane: ['#b7e58a', '#a6da78'], sun: '#fffbe0', sunI: 2.5, amb: ['#d8f0ff', '#cfe0a8'], ambI: 1.7, fog: [55, 170], drift: 'seed', night: false },
  { sky: ['#7fa9e8', '#bcd6f8', '#f6f4ff'], ground: ['#f4f8ff', '#e4edfb', '#ffffff'], lane: ['#d4e2f6', '#c6d8f0'], sun: '#fff0e8', sunI: 1.7, amb: ['#dce8ff', '#c8d4ee'], ambI: 1.75, fog: [40, 140], drift: 'snow', night: false },
  { sky: ['#17153f', '#39276e', '#a04f8c'], ground: ['#3f6f63', '#386459', '#4a7d6c'], lane: ['#7d6a86', '#6f5d78'], sun: '#f0dcff', sunI: 2.0, amb: ['#a79cf0', '#9a6a92'], ambI: 2.0, fog: [45, 150], drift: 'firefly', night: true },
];

function pixelTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
function speckle(cols: string[], seed: number, n = 90) {
  return (g: CanvasRenderingContext2D) => {
    const r = rng(seed), s = g.canvas.width;
    g.fillStyle = cols[0]!; g.fillRect(0, 0, s, s);
    for (let i = 0; i < n; i++) {
      g.fillStyle = cols[1 + (i % (cols.length - 1))]!;
      const x = Math.floor(r() * s), y = Math.floor(r() * s);
      g.fillRect(x, y, 1 + Math.floor(r() * 3), 1);
      if (r() < 0.4) g.fillRect(x + 1, y - 1, 1, 1);
    }
  };
}
const GLYPH: Record<string, string[]> = {
  0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'], 2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '111', '001', '111'], 4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
};

export class World {
  readonly root = new THREE.Group();
  readonly theme: Theme;
  readonly drift: Drift;
  wind = 0;
  private readonly blades: THREE.Object3D[] = [];
  private readonly koi: THREE.Object3D[] = [];
  private readonly clouds: { x: number; y: number; z: number; s: number }[] = [];
  private cloudSet: Swarm | null = null;
  private readonly lamps: { x: number; y: number; z: number }[] = [];
  private lampSet: Swarm | null = null;
  /** Hafif görünümde gizlenen ufak süsler */
  private readonly decor: THREE.Object3D[] = [];
  private readonly baked: THREE.Mesh[];
  private readonly flag: THREE.Mesh[] = [];
  private t = 0;
  private boomIn = 3;

  constructor(readonly index: number) {
    const th = (this.theme = THEMES[index]!);
    this.drift = new Drift(th.drift);
    this.root.add(this.drift.obj);
    this.sky();
    this.ground();
    const sun = new THREE.DirectionalLight(th.sun, th.sunI);
    sun.position.copy(SUN);
    sun.target.position.copy(SUN_AT);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -SUN_BOX, right: SUN_BOX, top: SUN_BOX, bottom: -SUN_BOX, near: 1, far: 34 });
    sun.shadow.bias = -0.002; sun.shadow.normalBias = 0.03;
    this.root.add(sun, sun.target, new THREE.HemisphereLight(th.amb[0], th.amb[1], th.ambI));
    this.markers();
    [this.sakura, this.yayla, this.kar, this.festival][index]!.call(this);
    this.baked = bake(this.root, new Set([...this.blades, ...this.koi]));
    this.update(0, null);
  }

  private sky(): void {
    const th = this.theme;
    const m = new THREE.Mesh(new THREE.SphereGeometry(190, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { a: { value: new THREE.Color(th.sky[0]) }, b: { value: new THREE.Color(th.sky[1]) }, c: { value: new THREE.Color(th.sky[2]) }, night: { value: th.night ? 1 : 0 }, t: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 a, b, c; uniform float night;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.7, 78.2))) * 43758.5); }
        void main(){ vec3 n = normalize(d); float y = clamp(n.y, 0., 1.);
          vec3 k = mix(c, b, smoothstep(0., .22, y)); k = mix(k, a, smoothstep(.16, .62, y));
          vec2 g = vec2(atan(n.x, -n.z) * 60., n.y * 60.); vec2 q = floor(g);
          if (night > .5 && h(q) > .982 && y > .06) { vec2 f = fract(g) - .5; if (max(abs(f.x), abs(f.y)) < .13 + .1 * h(q + 3.)) k = vec3(1., .96, .85); }
          vec3 s = night > .5 ? normalize(vec3(.28, .30, -1.)) : normalize(vec3(-.42, .40, -1.));
          float r = distance(n, s);
          if (r < (night > .5 ? .062 : .05)) k = night > .5 ? vec3(1., .93, .70) : vec3(1., .98, .80);
          else if (r < .085) k = mix(k, vec3(1., .95, .8), .28);
          gl_FragColor = vec4(k, 1.); }`,
    }));
    m.renderOrder = -10;
    this.root.add(m);
    if (!th.night) {
      const r = rng(5 + this.index);
      for (let i = 0; i < 11; i++) { const s = 3 + r() * 4; this.clouds.push({ s, x: r() * 190 - 95, y: 24 + r() * 26, z: -85 - r() * 35 }); }
      this.cloudSet = new Swarm('cloud', this.clouds.length, () => cloudMat);
      this.root.add(this.cloudSet.obj);
    }
  }

  private ground(): void {
    const th = this.theme;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), new THREE.MeshLambertMaterial({ map: pixelTex(32, 32, speckle(th.ground, 3), [160, 160]) }));
    g.rotation.x = -Math.PI / 2;
    g.receiveShadow = true;
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(9, 58), new THREE.MeshLambertMaterial({ map: pixelTex(32, 32, speckle(th.lane, 8, 60), [4.5, 29]) }));
    lane.rotation.x = -Math.PI / 2;
    lane.position.set(0, 0.012, -29);
    lane.receiveShadow = true;
    this.root.add(g, lane);
  }

  /** 10 metrede bir uzaklık tabelası ve rüzgâr bayrakları */
  private markers(): void {
    const white = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 });
    const lines: THREE.BufferGeometry[] = [];
    for (let d = 10; d <= 50; d += 10) {
      lines.push(new THREE.PlaneGeometry(9, 0.14).rotateX(-Math.PI / 2).translate(0, 0.02, -d));
      const tex = pixelTex(13, 9, (g) => {
        g.fillStyle = '#fff6e0'; g.fillRect(0, 0, 13, 9);
        g.fillStyle = '#7a4a35'; g.strokeStyle = '#7a4a35';
        String(d).split('').forEach((ch, i) => GLYPH[ch]!.forEach((row, y) => [...row].forEach((b, x) => { if (b === '1') g.fillRect(3 + i * 4 + x, 2 + y, 1, 1); })));
        g.fillRect(0, 0, 13, 1); g.fillRect(0, 8, 13, 1); g.fillRect(0, 0, 1, 9); g.fillRect(12, 0, 1, 9);
      });
      const s = 0.7 + d * 0.012;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.3 * s, 0.9 * s), new THREE.MeshBasicMaterial({ map: tex }));
      sign.position.set(-5.9, 0.55 + 0.45 * s, -d);
      const post = solid(new THREE.BoxGeometry(0.12, 0.7, 0.1), '#8a5a3c');
      post.position.set(-5.9, 0.35, -d - 0.06);
      this.root.add(sign, post);
    }
    this.root.add(new THREE.Mesh(mergeGeometries(lines), white));
    for (const [x, z] of [[4.9, -9], [5.4, -24], [5.8, -40]] as const) {
      const pole = solid(new THREE.CylinderGeometry(0.05, 0.06, 3, 6), '#fff6e0');
      pole.position.set(x, 1.5, z);
      const g = new THREE.PlaneGeometry(1.5, 0.6, 6, 1);
      g.translate(0.75, 0, 0);
      const f = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: '#ff5d86', side: THREE.DoubleSide }));
      f.position.set(x, 2.65, z);
      this.flag.push(f);
      this.root.add(pole, f);
    }
  }

  private put(name: string, x: number, z: number, s = 1, r = 0, y = 0): THREE.Object3D {
    const o = model(name);
    o.position.set(x, y, z); o.rotation.y = r; o.scale.setScalar(s);
    this.root.add(o);
    return o;
  }
  /** Atış yolunun iki yanına ve arkasına serpilmiş noktalar */
  private around(seed: number, n: number, x0: number, x1: number, z0: number, z1: number, s0: number, s1: number) {
    const r = rng(seed);
    return Array.from({ length: n }, () => ({ x: (x0 + r() * (x1 - x0)) * (r() < 0.5 ? -1 : 1), z: -(z0 + r() * (z1 - z0)), s: s0 + r() * (s1 - s0), r: r() * 6.28 }));
  }
  private back(seed: number, n: number, w: number, z0: number, z1: number, s0: number, s1: number) {
    const r = rng(seed);
    return Array.from({ length: n }, (_, i) => ({ x: ((i + 0.5) / n * 2 - 1) * w + (r() - 0.5) * 4, z: -(z0 + r() * (z1 - z0)), s: s0 + r() * (s1 - s0), r: r() * 6.28 }));
  }

  /** Ağaçlar: 34 metreden uzaktakiler sade modelle çizilir */
  private trees(name: string, spots: Spot[]): void {
    this.root.add(scatter(name, spots.filter((p) => p.z > -34)), scatter(`${name}far`, spots.filter((p) => p.z <= -34)));
  }
  /** Ot ve çiçek: gölge düşürmez, hafif görünümde gizlenir */
  private small(name: string, spots: Spot[]): void {
    const g = scatter(name, spots, false);
    this.decor.push(g);
    this.root.add(g);
  }
  private sakura(): void {
    this.trees('sakura0', [...this.around(1, 9, 8, 20, 8, 56, 1.2, 1.9), ...this.back(2, 8, 48, 60, 74, 1.7, 2.6)]);
    this.trees('sakura1', [...this.around(3, 8, 8, 22, 6, 58, 1.2, 1.8), ...this.back(4, 7, 52, 62, 78, 1.7, 2.6)]);
    this.small('flower0', this.around(6, 40, 5, 11, 3, 40, 0.9, 1.4));
    this.small('flower1', this.around(7, 40, 5, 11, 3, 40, 0.9, 1.4));
    this.small('grass', this.around(8, 90, 4.8, 14, 2, 46, 0.8, 1.5));
    this.root.add(
      scatter('bush', this.around(5, 26, 5.8, 14, 5, 58, 0.8, 1.6)),
      scatter('fence', Array.from({ length: 22 }, (_, i) => ({ x: i % 2 ? 6.6 : -6.6, z: -5 - Math.floor(i / 2) * 2.05, r: Math.PI / 2 }))),
    );
    this.put('house', -13.5, -27, 1.8, 0.85); this.put('house2', 14, -36, 1.9, -0.8); this.put('house', 12, -56, 1.8, -0.4);
    this.put('torii', 0, -56, 2.1); this.put('mountain', -26, -125, 4.2);
    this.put('stonelamp', -6, -14, 1.2); this.put('stonelamp', 6, -14, 1.2); this.put('stonelamp', -6, -34, 1.5); this.put('stonelamp', 6, -34, 1.5);
    this.put('bamboo', 9.5, -14, 1.3); this.put('bamboo', -10, -40, 1.6); this.put('bench', -8.2, -10, 1.2, 1.2);
    this.put('koi', 9, -21, 1.7);
    for (let i = 0; i < 3; i++) this.koi.push(this.put(`koifish${i}`, 9.1, -21, 1.5, 0, 6.6 - i * 1.1));
  }
  private yayla(): void {
    this.trees('tree', [...this.around(3, 11, 9, 26, 10, 60, 1.2, 2), ...this.back(4, 9, 60, 62, 76, 1.7, 2.6)]);
    this.small('grass', this.around(8, 150, 4.8, 18, 2, 55, 0.9, 1.9));
    this.small('flower0', this.around(6, 70, 5, 16, 3, 50, 0.9, 1.6));
    this.small('flower2', this.around(7, 70, 5, 16, 3, 50, 0.9, 1.6));
    this.root.add(
      scatter('hill', [...this.back(1, 9, 95, 78, 105, 2, 3.8)]),
      scatter('rock', this.around(9, 12, 6, 16, 6, 55, 0.8, 1.7)),
      scatter('bush', this.around(5, 16, 6.5, 18, 5, 58, 0.8, 1.6)),
    );
    for (const [x, z, s] of [[-13, -38, 2.2], [15, -52, 2.6], [-24, -66, 2.8], [10.5, -27, 1.5]] as const) {
      this.put('windmill', x, z, s, x > 0 ? -0.25 : 0.25);
      const b = this.put('blades', x + Math.sin(x > 0 ? -0.25 : 0.25) * 0.98 * s, z + 0.98 * s, s, x > 0 ? -0.25 : 0.25, 3.05 * s);
      b.rotation.order = 'YXZ';
      this.blades.push(b);
    }
    this.put('fence', -7, -8, 1, 1.4); this.put('fence', 7.4, -13, 1, 1.7);
  }
  private kar(): void {
    this.root.add(
      scatter('snowpine', [...this.around(1, 20, 8, 24, 6, 60, 1.2, 2.3), ...this.back(2, 17, 60, 60, 78, 2, 3.4)]),
      scatter('snowpile', this.around(5, 28, 5.6, 16, 4, 58, 0.8, 1.8)),
      scatter('rock', this.around(9, 9, 6.5, 16, 6, 55, 0.8, 1.6)),
      scatter('mountain', [{ x: -70, z: -140, s: 5 }, { x: -14, z: -150, s: 6 }, { x: 52, z: -135, s: 5 }, { x: 96, z: -130, s: 4 }]),
    );
    this.put('snowhouse', -13, -30, 1.9, 0.8); this.put('snowhouse', 14, -42, 2, -0.8);
    this.put('torii', 0, -58, 2); this.put('stonelampon', -6, -14, 1.2); this.put('stonelampon', 6, -14, 1.2);
    this.put('snowman', 8.3, -12, 0.9, -0.7, 0.9); this.put('snowman', -8.6, -22, 1.2, 0.6, 1.2);
  }
  private festival(): void {
    this.trees('maple', [...this.around(1, 14, 10, 24, 8, 60, 1.3, 2.1), ...this.back(2, 13, 56, 62, 76, 1.8, 2.8)]);
    this.small('grass', this.around(8, 60, 4.8, 14, 2, 46, 0.8, 1.5));
    this.root.add(
      scatter('bush', this.around(5, 18, 6.5, 14, 5, 58, 0.8, 1.5)),
      scatter('stonelampon', Array.from({ length: 8 }, (_, i) => ({ x: i % 2 ? 6 : -6, z: -8 - Math.floor(i / 2) * 11, s: 1.25 }))),
    );
    this.put('stall', -8.8, -16, 1.5, 1.0); this.put('stall', 8.8, -20, 1.5, -1.0); this.put('stall', -9.4, -31, 1.6, 0.9); this.put('stall', 9.6, -36, 1.6, -0.9);
    this.put('nighthouse', -15, -46, 2, 0.6); this.put('nighthouse', 15, -54, 2, -0.6); this.put('torii', 0, -57, 2.2);
    for (const z of [-13, -30, -48]) {
      for (let i = 0; i < 8; i++) {
        const f = i / 7;
        this.lamps.push({ x: -10 + f * 20, y: 8.6 + z * -0.035 - Math.sin(f * Math.PI) * 1.5, z });
      }
    }
    this.lampSet = new Swarm('lantern', this.lamps.length, (m) => (m.type === 'MeshBasicMaterial' ? lampMat : m));
    this.root.add(this.lampSet.obj);
  }

  /** Yavaş cihazlar için hafif görünüm */
  light(on: boolean): void { for (const o of this.decor) o.visible = !on; this.drift.thin(on); }

  update(dt: number, bursts: Bursts | null): void {
    this.t += dt;
    const t = this.t;
    this.drift.update(t, dt, this.wind + (this.index === 1 ? 2 : 0.6));
    this.blades.forEach((b, i) => { b.rotation.z -= dt * (0.7 + Math.abs(this.wind) * 0.16) * (i % 2 ? 1 : 1.15); });
    this.koi.forEach((k, i) => { k.rotation.y = (this.wind < 0 ? Math.PI : 0) + Math.sin(t * 2 + i) * 0.22; k.rotation.z = Math.sin(t * 2.6 + i * 1.4) * 0.1; });
    if (this.cloudSet) {
      this.clouds.forEach((c, i) => { c.x += dt * (0.5 + (i % 3) * 0.25); if (c.x > 105) c.x = -105; this.cloudSet!.set(i, place.makeScale(c.s, c.s, c.s).setPosition(c.x, c.y, c.z)); });
      this.cloudSet.flush();
    }
    if (this.lampSet) {
      this.lamps.forEach((l, i) => { this.lampSet!.set(i, place.makeRotationZ(Math.sin(t * 1.6 + i * 0.9) * 0.09).scale(third).setPosition(l.x, l.y, l.z)); });
      this.lampSet.flush();
    }
    const s = Math.min(1, Math.abs(this.wind) / 5);
    this.flag.forEach((f, k) => {
      f.rotation.y = this.wind < 0 ? Math.PI : 0;
      f.rotation.z = -(1 - s) * 1.15 * (this.wind < 0 ? 1 : 1);
      const p = f.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(t * (4 + s * 7) - p.getX(i) * 4 + k) * 0.13 * p.getX(i) * (0.35 + s));
      p.needsUpdate = true;
    });
    if (this.theme.night && bursts) {
      this.boomIn -= dt;
      if (this.boomIn < 0) {
        this.boomIn = 1.6 + Math.random() * 4;
        const c = [['#ff6f91', '#ffd0dc'], ['#ffd34d', '#fff7c4'], ['#5cc8f2', '#ffffff'], ['#7ed67a', '#fff7c4']][Math.floor(Math.random() * 4)]!;
        bursts.boom(new THREE.Vector3(Math.random() * 90 - 45, 26 + Math.random() * 14, -92), c, 34, 13, 2, 2.5, 1.5);
      }
    }
  }

  dispose(): void {
    for (const m of this.baked) m.geometry.dispose();
    this.drift.obj.geometry.dispose();
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if ((m as unknown as THREE.InstancedMesh).isInstancedMesh) (m as unknown as THREE.InstancedMesh).dispose();
      const mt = m.material as THREE.MeshLambertMaterial | undefined;
      if (mt?.map) { mt.map.dispose(); mt.dispose(); }
    });
  }
}
const place = new THREE.Matrix4(), third = new THREE.Vector3(0.42, 0.42, 0.42);
/** Süs fenerleri hedef fenerlerden ayrılsın diye soluk mordur */
const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: '#8f9cff' });
const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
export { THEMES };

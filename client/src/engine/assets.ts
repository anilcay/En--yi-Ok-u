import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const lib = new Map<string, THREE.Object3D>();

/** Üç basamaklı çizgi film gölgesi */
const steps = new THREE.DataTexture(new Uint8Array([150, 205, 255]), 3, 1, THREE.RedFormat);
steps.minFilter = steps.magFilter = THREE.NearestFilter;
steps.needsUpdate = true;

export const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: steps });
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
export const faceMats: THREE.MeshToonMaterial[] = [];

/** Köşeleri ortak kullanan, sıkı paketli geometri: konum 12, yön 4, renk 8 bayt */
function paint(g: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry(), p = g.getAttribute('position'), n = g.getAttribute('normal'), m = p.count;
  const pos = new Float32Array(m * 3), nor = new Int8Array(m * 4), col = new Uint16Array(m * 4);
  const rgb = [c.r, c.g, c.b, 1].map((v) => Math.round(Math.min(1, v) * 65535));
  for (let i = 0; i < m; i++) {
    pos[i * 3] = p.getX(i); pos[i * 3 + 1] = p.getY(i); pos[i * 3 + 2] = p.getZ(i);
    nor[i * 4] = Math.round(n.getX(i) * 127); nor[i * 4 + 1] = Math.round(n.getY(i) * 127); nor[i * 4 + 2] = Math.round(n.getZ(i) * 127);
    col.set(rgb, i * 4);
  }
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  out.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  out.setIndex(g.index ? Array.from(g.index.array) : Array.from({ length: m }, (_, i) => i));
  return out;
}

// --- gölge alanı: güneşin gölge kutusuna girmeyen nesne gölge çizimine hiç katılmaz
export const SUN = new THREE.Vector3(-7, 12, 5), SUN_AT = new THREE.Vector3(0, 0, -7), SUN_BOX = 11;
const sunView = new THREE.Matrix4().lookAt(SUN, SUN_AT, new THREE.Vector3(0, 1, 0)).setPosition(SUN).invert();
const probe = new THREE.Vector3();
export function inSun(p: THREE.Vector3, r: number): boolean {
  probe.copy(p).applyMatrix4(sunView);
  return Math.abs(probe.x) < SUN_BOX + r && Math.abs(probe.y) < SUN_BOX + r;
}

/** Aynı nesnenin renk parçalarını tek çizime indirir. */
function flatten(src: THREE.Object3D): THREE.Object3D {
  const out = new THREE.Group();
  out.name = src.name;
  out.position.copy(src.position);
  out.quaternion.copy(src.quaternion);
  out.scale.copy(src.scale);
  const meshes: THREE.Mesh[] = [];
  if ((src as THREE.Mesh).isMesh) meshes.push(src as THREE.Mesh);
  for (const c of src.children) {
    // GLTFLoader çok malzemeli nesneyi adı "x_1", "x_2" olan parçalara böler
    if ((c as THREE.Mesh).isMesh && c.children.length === 0 && new RegExp(`^${src.name}_\\d+$`).test(c.name)) meshes.push(c as THREE.Mesh);
    else out.add(flatten(c));
  }
  const groups: [THREE.BufferGeometry[], THREE.Material][] = [[[], toon], [[], glow]];
  for (const m of meshes) {
    const mt = m.material as THREE.MeshStandardMaterial;
    if (mt.name.startsWith('face')) {
      const f = new THREE.Mesh(m.geometry, faceMats[Number(mt.name.slice(4))]);
      out.add(f);
      continue;
    }
    groups[mt.name.startsWith('glow') ? 1 : 0]![0].push(paint(m.geometry, mt.color));
  }
  for (const [g, mt] of groups) {
    if (!g.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(g), mt);
    mesh.castShadow = mt === toon;
    mesh.receiveShadow = mt === toon;
    out.add(mesh);
  }
  return out;
}

export async function loadAssets(progress: (f: number) => void): Promise<void> {
  const tex = await new THREE.TextureLoader().loadAsync('assets/yuzler.png');
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.repeat.set(0.25, 0.25);
  for (let i = 0; i < 4; i++) {
    const t = tex.clone();
    t.offset.set(0, i * 0.25);
    t.needsUpdate = true;
    faceMats.push(new THREE.MeshToonMaterial({ map: t, alphaTest: 0.5, gradientMap: steps }));
  }
  const gltf = await new GLTFLoader().loadAsync('assets/modeller.glb', (e) => progress(e.total ? e.loaded / e.total : 0.5));
  for (const o of [...gltf.scene.children]) lib.set(o.name, flatten(o));
  progress(1);
}

/** Kütüphaneden bir kopya. Geometri ve malzeme paylaşılır. */
export function model(name: string): THREE.Object3D {
  const o = lib.get(name);
  if (!o) throw new Error(`Model yok: ${name}`);
  return o.clone();
}

export interface Spot { x: number; y?: number; z: number; s?: number; r?: number }
/** Çok tekrar eden süsleri tek çizimde basar. */
export function scatter(name: string, list: Spot[], cast = true): THREE.Group {
  const g = new THREE.Group();
  const src = lib.get(name)!;
  src.updateMatrixWorld(true);
  // Gölge kutusundakiler başa alınır; gölge çiziminde yalnızca onlar basılır
  const ball = new THREE.Box3().setFromObject(src).getBoundingSphere(new THREE.Sphere());
  const near = cast ? list.filter((p) => inSun(new THREE.Vector3(p.x, (p.y ?? 0) + ball.center.y * (p.s ?? 1), p.z), ball.radius * (p.s ?? 1))) : [];
  const spots = [...near, ...list.filter((p) => !near.includes(p))];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  src.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, spots.length);
    spots.forEach((p, i) => {
      const s = p.s ?? 1;
      m.compose(new THREE.Vector3(p.x, p.y ?? 0, p.z), q.setFromAxisAngle(up, p.r ?? 0), new THREE.Vector3(s, s, s));
      im.setMatrixAt(i, m.multiply(mesh.matrixWorld));
    });
    im.castShadow = mesh.castShadow && near.length > 0;
    im.onBeforeShadow = () => { im.count = near.length; };
    im.onAfterShadow = () => { im.count = spots.length; };
    im.receiveShadow = mesh.receiveShadow;
    im.computeBoundingSphere();
    g.add(im);
  });
  return g;
}

/** Kıpırdayan ama aynı modelden olan nesneler (bulut, fener): her biri ayrı oynar, hepsi tek çizimde basılır. */
export class Swarm {
  readonly obj = new THREE.Group();
  private readonly parts: { im: THREE.InstancedMesh; base: THREE.Matrix4 }[] = [];
  private readonly m = new THREE.Matrix4();
  constructor(name: string, count: number, mat: (m: THREE.Material) => THREE.Material) {
    const src = lib.get(name)!;
    src.updateMatrixWorld(true);
    src.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const im = new THREE.InstancedMesh(mesh.geometry, mat(mesh.material as THREE.Material), count);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      this.parts.push({ im, base: mesh.matrixWorld.clone() });
      this.obj.add(im);
    });
  }
  set(i: number, at: THREE.Matrix4): void { for (const p of this.parts) p.im.setMatrixAt(i, this.m.multiplyMatrices(at, p.base)); }
  flush(): void { for (const p of this.parts) p.im.instanceMatrix.needsUpdate = true; }
}

/** Hiç kıpırdamayan parçaları malzemeye göre tek geometride toplar. `skip` içindekiler ayrı kalır. */
export function bake(root: THREE.Object3D, skip: Set<THREE.Object3D>): THREE.Mesh[] {
  root.updateMatrixWorld(true);
  const sets = new Map<string, { mat: THREE.Material; cast: boolean; list: THREE.BufferGeometry[] }>();
  const gone: THREE.Mesh[] = [];
  const visit = (o: THREE.Object3D): void => {
    if (skip.has(o)) return;
    const m = o as THREE.Mesh;
    if (m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && (m.material === toon || m.material === glow)) {
      const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
      g.computeBoundingSphere();
      const cast = m.castShadow && inSun(g.boundingSphere!.center, g.boundingSphere!.radius);
      const key = `${(m.material as THREE.Material).uuid}${cast}`;
      if (!sets.has(key)) sets.set(key, { mat: m.material as THREE.Material, cast, list: [] });
      sets.get(key)!.list.push(g);
      gone.push(m);
    }
    o.children.forEach(visit);
  };
  visit(root);
  for (const m of gone) m.removeFromParent();
  for (const c of [...root.children]) if (!skip.has(c) && c.type === 'Group') { let used = false; c.traverse((o) => { if ((o as THREE.Mesh).isMesh) used = true; }); if (!used) c.removeFromParent(); }
  return [...sets.values()].map(({ mat, cast, list }) => {
    const m = new THREE.Mesh(mergeGeometries(list), mat);
    list.forEach((g) => g.dispose());
    m.castShadow = cast; m.receiveShadow = mat === toon;
    root.add(m);
    return m;
  });
}

/** Kutu, silindir gibi basit parçalar için renkli geometri */
export function solid(g: THREE.BufferGeometry, color: string, lit = true): THREE.Mesh {
  const m = new THREE.Mesh(paint(g, new THREE.Color(color)), lit ? toon : glow);
  m.castShadow = m.receiveShadow = lit;
  return m;
}

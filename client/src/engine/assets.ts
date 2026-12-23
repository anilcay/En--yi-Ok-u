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

function paint(g: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry {

  const out = g.index ? g.toNonIndexed() : g.clone();
  const m = out.getAttribute('position').count;
  const b = new Float32Array(m * 3);
  for (let i = 0; i < m; i++) c.toArray(b, i * 3);
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal') out.deleteAttribute(k);
  out.setAttribute('color', new THREE.BufferAttribute(b, 3));
  return out;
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

/** Çok tekrar eden süsleri tek çizimde basar. */
export function scatter(name: string, spots: { x: number; y?: number; z: number; s?: number; r?: number }[]): THREE.Group {
  const g = new THREE.Group();
  const src = lib.get(name)!;
  src.updateMatrixWorld(true);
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
    im.castShadow = mesh.castShadow;
    im.receiveShadow = mesh.receiveShadow;
    im.computeBoundingSphere();
    g.add(im);
  });
  return g;
}

/** Kutu, silindir gibi basit parçalar için renkli geometri */
export function solid(g: THREE.BufferGeometry, color: string, lit = true): THREE.Mesh {
  const m = new THREE.Mesh(paint(g, new THREE.Color(color)), lit ? toon : glow);
  m.castShadow = m.receiveShadow = lit;
  return m;
}

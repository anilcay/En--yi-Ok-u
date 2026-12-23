// Model dosyasını küçültür: yüzey yönleri 12 yerine 4 bayt, kullanılmayan doku koordinatları ve uzun sayılar atılır.
import { readFileSync, writeFileSync } from 'node:fs';

export function shrink(file) {
  const src = readFileSync(file), jl = src.readUInt32LE(12);
  const j = JSON.parse(src.subarray(20, 20 + jl)), bin = src.subarray(28 + jl);
  const chunks = [], views = [], accs = [], seen = new Map();
  let at = 0;
  const add = (buf, view, acc) => {
    const pad = (4 - (buf.length % 4)) % 4;
    views.push({ buffer: 0, byteOffset: at, byteLength: buf.length, ...view });
    chunks.push(buf, Buffer.alloc(pad)); at += buf.length + pad;
    accs.push({ ...acc, bufferView: views.length - 1 });
    return accs.length - 1;
  };
  const take = (i, normal) => {
    const key = `${i}:${normal}`;
    if (seen.has(key)) return seen.get(key);
    const { bufferView, byteOffset = 0, ...a } = j.accessors[i], v = j.bufferViews[bufferView];
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type] * a.count, size = { 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
    if (!size || v.byteStride) throw new Error('Beklenmeyen model biçimi');
    const start = (v.byteOffset ?? 0) + byteOffset, raw = bin.subarray(start, start + n * size), target = v.target ? { target: v.target } : {};
    let id;
    if (normal) {
      const out = Buffer.alloc(a.count * 4);
      for (let k = 0; k < a.count; k++) for (let c = 0; c < 3; c++) out.writeInt8(Math.round(Math.max(-1, Math.min(1, raw.readFloatLE((k * 3 + c) * 4))) * 127), k * 4 + c);
      id = add(out, { byteStride: 4, ...target }, { componentType: 5120, normalized: true, count: a.count, type: 'VEC3' });
    } else id = add(Buffer.from(raw), target, a);
    seen.set(key, id);
    return id;
  };
  for (const m of j.meshes) for (const p of m.primitives) {
    const face = j.materials[p.material]?.name?.startsWith('face'), a = p.attributes;
    p.attributes = { POSITION: take(a.POSITION, false), NORMAL: take(a.NORMAL, true), ...(face ? { TEXCOORD_0: take(a.TEXCOORD_0, false) } : {}) };
    p.indices = take(p.indices, false);
  }
  j.accessors = accs; j.bufferViews = views; j.buffers = [{ byteLength: at }];
  for (const k of ['extensionsUsed', 'extensionsRequired']) j[k] = [...new Set([...(j[k] ?? []), 'KHR_mesh_quantization'])];
  // Konum sınırları tam kalsın, geri kalan sayılar altı basamakla yetinir
  let text = JSON.stringify(j, (k, v) => (typeof v === 'number' && !Number.isInteger(v) && k !== 'min' && k !== 'max' ? Number(v.toPrecision(7)) : v));
  text += ' '.repeat((4 - (Buffer.byteLength(text) % 4)) % 4);
  const json = Buffer.from(text), head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + at, 8); head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  mid.writeUInt32LE(at, 0); mid.writeUInt32LE(0x004e4942, 4);
  const out = Buffer.concat([head, json, mid, ...chunks]);
  writeFileSync(file, out);
  console.log(`Model dosyası: ${(src.length / 1e6).toFixed(2)} → ${(out.length / 1e6).toFixed(2)} MB`);
}

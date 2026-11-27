// Pack a GLB smaller for the web, losslessly enough for the eye (KHR_mesh_quantization):
//   normals  float x3 -> signed byte x3 (normalized, padded to 4 bytes)
//   uvs in [0, 1] (the baked atlas) -> unsigned short x2 (normalized)
//   indices  uint32 -> uint16 where the mesh is small enough
// Positions, node transforms, names, materials, extras and images are left as they are.
// Usage: node tools/packglb.mjs in.glb out.glb   (also exported as packGLB(buffer) -> buffer)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CS = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

function read(json, bin, acc) {
  const view = json.bufferViews[acc.bufferView], cs = CS[acc.componentType], nc = NC[acc.type];
  const stride = view.byteStride || cs * nc, base = (view.byteOffset || 0) + (acc.byteOffset || 0);
  const out = new Float64Array(acc.count * nc);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  for (let i = 0; i < acc.count; i++) for (let k = 0; k < nc; k++) {
    const o = base + i * stride + k * cs;
    let v;
    switch (acc.componentType) {
      case 5120: v = dv.getInt8(o); break; case 5121: v = dv.getUint8(o); break;
      case 5122: v = dv.getInt16(o, true); break; case 5123: v = dv.getUint16(o, true); break;
      case 5125: v = dv.getUint32(o, true); break; default: v = dv.getFloat32(o, true);
    }
    out[i * nc + k] = v;
  }
  return out;
}

export function packGLB(buf) {
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString());
  const binStart = 20 + jsonLen;
  const bin = buf.slice(binStart + 8, binStart + 8 + buf.readUInt32LE(binStart));
  // how each accessor is used
  const role = new Map();
  for (const m of json.meshes || []) for (const p of m.primitives) {
    for (const [k, a] of Object.entries(p.attributes)) role.set(a, k);
    if (p.indices != null) role.set(p.indices, 'INDEX');
    for (const t of p.targets || []) for (const a of Object.values(t)) role.set(a, 'TARGET');
  }
  const chunks = [], views = [];
  let off = 0;
  const put = (bytes, stride, target) => {
    const pad = (4 - (off % 4)) % 4;
    if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; }
    const v = { buffer: 0, byteOffset: off, byteLength: bytes.length };
    if (stride) v.byteStride = stride;
    if (target) v.target = target;
    chunks.push(bytes); off += bytes.length;
    views.push(v);
    return views.length - 1;
  };
  // images (and anything else not an accessor) keep their bytes
  const imgViews = new Map();
  for (const im of json.images || []) {
    if (im.bufferView == null) continue;
    if (!imgViews.has(im.bufferView)) {
      const v = json.bufferViews[im.bufferView];
      imgViews.set(im.bufferView, put(bin.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)));
    }
    im.bufferView = imgViews.get(im.bufferView);
  }
  let saved = 0;
  json.accessors.forEach((acc, i) => {
    if (acc.bufferView == null) return;
    const r = role.get(i), data = read(json, bin, acc), nc = NC[acc.type];
    const before = acc.count * nc * CS[acc.componentType];
    if (r === 'NORMAL' && acc.componentType === 5126) {
      const b = Buffer.alloc(acc.count * 4);
      for (let k = 0; k < acc.count; k++) {
        let x = data[k * 3], y = data[k * 3 + 1], z = data[k * 3 + 2];
        const L = Math.hypot(x, y, z) || 1;
        x /= L; y /= L; z /= L;
        b.writeInt8(Math.round(x * 127), k * 4); b.writeInt8(Math.round(y * 127), k * 4 + 1); b.writeInt8(Math.round(z * 127), k * 4 + 2);
      }
      acc.bufferView = put(b, 4, 34962); acc.byteOffset = 0; acc.componentType = 5120; acc.normalized = true;
      delete acc.min; delete acc.max;
    } else if (/^TEXCOORD_/.test(r || '') && acc.componentType === 5126 && data.every((v) => v >= -1e-4 && v <= 1 + 1e-4)) {
      const b = Buffer.alloc(acc.count * 4);
      for (let k = 0; k < acc.count * 2; k++) b.writeUInt16LE(Math.round(Math.min(1, Math.max(0, data[k])) * 65535), k * 2);
      acc.bufferView = put(b, 0, 34962); acc.byteOffset = 0; acc.componentType = 5123; acc.normalized = true;
      delete acc.min; delete acc.max;
    } else if (r === 'INDEX' && acc.componentType === 5125 && data.every((v) => v < 65536)) {
      const b = Buffer.alloc(acc.count * 2);
      for (let k = 0; k < acc.count; k++) b.writeUInt16LE(data[k], k * 2);
      acc.bufferView = put(b, 0, 34963); acc.byteOffset = 0; acc.componentType = 5123;
    } else {
      const cs = CS[acc.componentType], b = Buffer.alloc(acc.count * nc * cs);
      for (let k = 0; k < acc.count * nc; k++) {
        switch (acc.componentType) {
          case 5120: b.writeInt8(data[k], k); break; case 5121: b.writeUInt8(data[k], k); break;
          case 5122: b.writeInt16LE(data[k], k * 2); break; case 5123: b.writeUInt16LE(data[k], k * 2); break;
          case 5125: b.writeUInt32LE(data[k], k * 4); break; default: b.writeFloatLE(data[k], k * 4);
        }
      }
      acc.bufferView = put(b, 0, r === 'INDEX' ? 34963 : r ? 34962 : undefined); acc.byteOffset = 0;
    }
    saved += before - views[acc.bufferView].byteLength;
  });
  json.bufferViews = views;
  const body = Buffer.concat(chunks);
  const binPad = Buffer.concat([body, Buffer.alloc((4 - (body.length % 4)) % 4)]);
  json.buffers = [{ byteLength: binPad.length }];
  for (const k of ['extensionsUsed', 'extensionsRequired']) json[k] = [...new Set([...(json[k] || []), 'KHR_mesh_quantization'])];
  let js = Buffer.from(JSON.stringify(json));
  js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + binPad.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(binPad.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return { glb: Buffer.concat([head, jh, js, bh, binPad]), saved };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [i, o] = process.argv.slice(2);
  const src = readFileSync(i), { glb } = packGLB(src);
  writeFileSync(o, glb);
  console.log(`${i}: ${(src.length / 1048576).toFixed(2)} MB -> ${(glb.length / 1048576).toFixed(2)} MB`);
}

// Tripo에서 내려받은 GLB(Mixamo 뼈대, 그림 1장)를 게임용으로 가볍게: node tools/tripo-convert.js <원본.glb> <이름> [그림 크기=1024]
//  → models_src/<이름>.glb (그다음 node tools/pack-models.js 로 묶음). ffmpeg 필요(그림을 webp로).
//  법선 int8 · UV uint16 · 뼈 비중 uint8 · 인덱스 uint16 으로 줄인다(위치는 float 그대로)
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const [, , src, name, size = '1024'] = process.argv;
if (!src || !/^[a-z0-9_]+$/.test(name || '') || !/^\d+$/.test(size)) { console.error('사용: node tools/tripo-convert.js <원본.glb> <이름> [크기]'); process.exit(1); }
const b = fs.readFileSync(src), jl = b.readUInt32LE(12), j = JSON.parse(b.slice(20, 20 + jl)), bin = b.slice(20 + jl + 8);
const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function read(ai) {
  const a = j.accessors[ai], bv = j.bufferViews[a.bufferView], n = N[a.type], out = new Float64Array(a.count * n);
  const sz = { 5126: 4, 5123: 2, 5121: 1, 5125: 4 }[a.componentType], st = bv.byteStride || sz * n, o0 = (bv.byteOffset || 0) + (a.byteOffset || 0);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) { const o = o0 + i * st + c * sz; out[i * n + c] = a.componentType === 5126 ? bin.readFloatLE(o) : a.componentType === 5123 ? bin.readUInt16LE(o) : a.componentType === 5125 ? bin.readUInt32LE(o) : bin.readUInt8(o); }
  return { d: out, count: a.count, n, a };
}
const parts = [], views = [], acc = []; let off = 0;
function addBuf(buf, extra) { const v = Object.assign({ buffer: 0, byteOffset: off, byteLength: buf.length }, extra); parts.push(buf); off += buf.length; const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } views.push(v); return views.length - 1; }
function addAcc(buf, o, extra) { acc.push(Object.assign({ bufferView: addBuf(buf, extra) }, o)); return acc.length - 1; }
const prim = j.meshes[0].primitives[0], A = prim.attributes, pos = read(A.POSITION), nor = read(A.NORMAL), uv = read(A.TEXCOORD_0), jo = read(A.JOINTS_0), we = read(A.WEIGHTS_0), idx = read(prim.indices), cnt = pos.count;
if (cnt > 65535) throw new Error('정점이 너무 많음: ' + cnt);
const pb = Buffer.alloc(cnt * 12), nb = Buffer.alloc(cnt * 4), ub = Buffer.alloc(cnt * 4), jb = Buffer.alloc(cnt * 4), wb = Buffer.alloc(cnt * 4), ib = Buffer.alloc(idx.count * 2);
const mn = [9, 9, 9], mx = [-9, -9, -9];
for (let i = 0; i < cnt; i++) {
  for (let c = 0; c < 3; c++) { const v = Math.fround(pos.d[i * 3 + c]); pb.writeFloatLE(v, i * 12 + c * 4); mn[c] = Math.min(mn[c], v); mx[c] = Math.max(mx[c], v); nb.writeInt8(Math.max(-127, Math.min(127, Math.round(nor.d[i * 3 + c] * 127))), i * 4 + c); }
  for (let c = 0; c < 2; c++) ub.writeUInt16LE(Math.max(0, Math.min(65535, Math.round(uv.d[i * 2 + c] * 65535))), i * 4 + c * 2);
  const w = [0, 1, 2, 3].map((c) => we.d[i * 4 + c]), s = w.reduce((p, q) => p + q, 0) || 1, q = w.map((x) => Math.round(x / s * 255)); q[w.indexOf(Math.max(...w))] += 255 - q.reduce((p, r) => p + r, 0);
  for (let c = 0; c < 4; c++) { wb.writeUInt8(q[c], i * 4 + c); jb.writeUInt8(q[c] ? jo.d[i * 4 + c] : 0, i * 4 + c); }
}
for (let i = 0; i < idx.count; i++) ib.writeUInt16LE(idx.d[i], i * 2);
const attributes = {
  POSITION: addAcc(pb, { componentType: 5126, count: cnt, type: 'VEC3', min: mn, max: mx }, { target: 34962 }),
  NORMAL: addAcc(nb, { componentType: 5120, normalized: true, count: cnt, type: 'VEC3' }, { target: 34962, byteStride: 4 }),
  TEXCOORD_0: addAcc(ub, { componentType: 5123, normalized: true, count: cnt, type: 'VEC2' }, { target: 34962, byteStride: 4 }),
  JOINTS_0: addAcc(jb, { componentType: 5121, count: cnt, type: 'VEC4' }, { target: 34962, byteStride: 4 }),
  WEIGHTS_0: addAcc(wb, { componentType: 5121, normalized: true, count: cnt, type: 'VEC4' }, { target: 34962, byteStride: 4 }),
};
const indices = addAcc(ib, { componentType: 5123, count: idx.count, type: 'SCALAR' }, { target: 34963 });
const ibm = read(j.skins[0].inverseBindMatrices), mb = Buffer.alloc(ibm.d.length * 4); ibm.d.forEach((v, i) => mb.writeFloatLE(v, i * 4));
const inv = addAcc(mb, { componentType: 5126, count: ibm.count, type: 'MAT4' });
const im = j.images[j.textures[j.materials[prim.material].pbrMetallicRoughness.baseColorTexture.index].source], iv = j.bufferViews[im.bufferView];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tripo-')), t0 = path.join(tmp, 'a.img'), t1 = path.join(tmp, 'b.webp');
fs.writeFileSync(t0, bin.slice(iv.byteOffset || 0, (iv.byteOffset || 0) + iv.byteLength));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', t0, '-vf', `scale=${size}:${size}:flags=lanczos`, '-c:v', 'libwebp', '-quality', '88', t1]);
const img = addBuf(fs.readFileSync(t1)); fs.rmSync(tmp, { recursive: true });
const nodes = j.nodes.map((n) => { const o = Object.assign({}, n); if (o.mesh != null) o.name = 'tripo_body'; return o; });
const out = { asset: { version: '2.0', generator: 'Tripo + hoop-duel tripo-convert' }, extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'], extensionsRequired: ['KHR_mesh_quantization', 'EXT_texture_webp'], scene: 0, scenes: j.scenes, nodes,
  meshes: [{ name: 'tripo_body', primitives: [{ attributes, indices, material: 0 }] }], materials: [{ name: 'tripo_mat', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.6 } }],
  textures: [{ sampler: 0, extensions: { EXT_texture_webp: { source: 0 } } }], images: [{ mimeType: 'image/webp', bufferView: img }], samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
  skins: [Object.assign({}, j.skins[0], { inverseBindMatrices: inv })], accessors: acc, bufferViews: views, buffers: [{ byteLength: off }] };
let js = Buffer.from(JSON.stringify(out)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]);
const body = Buffer.concat(parts), hd = Buffer.alloc(12), h1 = Buffer.alloc(8), h2 = Buffer.alloc(8);
hd.write('glTF', 0); hd.writeUInt32LE(2, 4); hd.writeUInt32LE(28 + js.length + body.length, 8); h1.writeUInt32LE(js.length, 0); h1.write('JSON', 4); h2.writeUInt32LE(body.length, 0); h2.write('BIN\0', 4);
const dst = path.join(__dirname, '..', 'models_src', name + '.glb'); fs.writeFileSync(dst, Buffer.concat([hd, h1, js, h2, body]));
console.log(name, cnt + '점', idx.count / 3 + '면', (fs.statSync(dst).size / 1024).toFixed(0) + 'KB');

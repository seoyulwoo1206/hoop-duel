// 사람 모델(믹사모 캐릭터)을 게임 전용 형식으로 묶는다: models_src/*.glb → assets/models/<id>.hdm
// 실행: node tools/pack-models.js
//  - 원본 GLB(models_src/)는 저장소에 올리지 않는다(.gitignore). 게임 안에서만 풀어 쓰는 형태로 배포.
//    믹사모 이용 조건: 게임 안에 넣어 쓰는 것은 허용, 모델 파일만 따로 나눠 주는 것은 금지 → 파일째 받아 바로 쓸 수 없게 함.
//  - 형식: 'HDM1'(4바이트) + 본문. 본문은 xorshift32 키 흐름으로 섞음(이름마다 다른 씨앗). 보안용이 아니라 "그대로 꺼내 쓰기 어렵게".
//  - 이 파일들이 없으면 게임은 코드로 만든 3D 선수로 그린다(사이트에서 지우기만 하면 되돌릴 수 있음).
const fs = require('fs'), path = require('path');
// [2026-12-23] HDM2: 압축해서 묶음(src3d/hdm.js가 풀음). 'HDM2' + 섞은 deflate 본문. 받는 양이 절반 아래로 줄었다
const zlib = require('zlib');
const SRC = path.join(__dirname, '..', 'models_src'), OUT = path.join(__dirname, '..', 'assets', 'models');
function seedOf(name) { let h = 2166136261; for (const c of 'hoopduel:' + name) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) || 1; }
function fileId(name) { return (seedOf('file:' + name) >>> 0).toString(36); }
function mix(buf, name) {
  let s = seedOf(name); const out = Buffer.from(buf);
  for (let i = 0; i < out.length; i++) { if ((i & 3) === 0) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; } out[i] ^= (s >>> ((i & 3) * 8)) & 255; }
  return out;
}
const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, SZ = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
// 면을 이웃끼리 모으고(부채꼴로 이어 가기) 점 번호를 처음 쓰는 순서로 다시 매긴다. 모양은 똑같고, 앞 값과의 차이가 작아져 훨씬 잘 줄어든다
function reorder(src) {
  const g = Buffer.from(src), jl = g.readUInt32LE(12), j = JSON.parse(g.slice(20, 20 + jl)), base = 28 + jl, P = j.meshes.flatMap((m) => m.primitives);
  if (P.length !== 1 || j.accessors[P[0].indices].componentType !== 5123) return g;
  const at = (a) => base + (j.bufferViews[a.bufferView].byteOffset || 0) + (a.byteOffset || 0), IA = j.accessors[P[0].indices], io = at(IA), nt = IA.count / 3, nv = j.accessors[P[0].attributes.POSITION].count;
  const T = new Uint16Array(IA.count); for (let i = 0; i < IA.count; i++) T[i] = g.readUInt16LE(io + i * 2);
  const adj = Array.from({ length: nv }, () => []); for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) adj[T[t * 3 + k]].push(t);
  const used = new Uint8Array(nt), out = [], left = adj.map((a) => a.length), stack = []; let cur = 0, scan = 0;
  while (out.length < nt) {
    while (cur < 0 || !left[cur]) { cur = stack.length ? stack.pop() : -1; if (cur < 0) { while (scan < nv && !left[scan]) scan++; cur = scan; } }
    for (const t of adj[cur]) { if (used[t]) continue; used[t] = 1; out.push(t); for (let k = 0; k < 3; k++) { const v = T[t * 3 + k]; left[v]--; stack.push(v); } }
    cur = -1;
  }
  const map = new Int32Array(nv).fill(-1); let n = 0; const I = new Uint16Array(IA.count);
  out.forEach((t, q) => { for (let k = 0; k < 3; k++) { const v = T[t * 3 + k]; if (map[v] < 0) map[v] = n++; I[q * 3 + k] = map[v]; } });
  for (let v = 0; v < nv; v++) if (map[v] < 0) map[v] = n++;
  for (let i = 0; i < I.length; i++) g.writeUInt16LE(I[i], io + i * 2);
  for (const k in P[0].attributes) { const a = j.accessors[P[0].attributes[k]], v = j.bufferViews[a.bufferView], st = v.byteStride || SZ[a.componentType] * N[a.type], o = at(a); for (let i = 0; i < nv; i++) src.copy(g, o + map[i] * st, o + i * st, o + i * st + st); }
  return g;
}
function squeeze(glb) {
  if (!JSON.parse(glb.slice(20, 20 + glb.readUInt32LE(12))).extensionsUsed.includes('EXT_meshopt_compression')) glb = reorder(glb);
  const jl = glb.readUInt32LE(12), j = JSON.parse(glb.slice(20, 20 + jl)), idxAcc = new Set(j.meshes.flatMap((m) => m.primitives.map((p) => j.accessors[p.indices]))), base = 20 + jl + 8, parts = [], data = []; let at = 0;
  const raw = (o, l) => { if (l > 0) { parts.push([o, l, 0]); data.push(glb.subarray(o, o + l)); } };
  const plain = j.buffers.length === 1 && !(j.extensionsUsed || []).includes('EXT_meshopt_compression'); // 이미 다른 방식으로 압축된 옛 모델은 그대로 deflate만
  const views = !plain ? [] : (j.bufferViews || []).map((v, i) => ({ v, i, o: base + (v.byteOffset || 0), l: v.byteLength, acc: (j.accessors || []).filter((a) => a.bufferView === i) })).sort((a, b) => a.o - b.o);
  const posAcc = new Set(j.meshes.flatMap((m) => m.primitives.map((p) => p.attributes.POSITION)).map((i) => j.accessors[i]));
  for (const { v, o, l, acc } of views) {
    raw(at, o - at); at = o + l; const a = acc[0], sz = a && SZ[a.componentType], n = a && (v.byteStride ? v.byteStride / sz : N[a.type]);
    const simple = acc.length === 1 && !a.byteOffset && Number.isInteger(n) && l % (n * sz) === 0 && !(v.extensions && v.extensions.EXT_meshopt_compression);
    if (simple && idxAcc.has(a) && sz === 2) { // 면 번호: '지금까지 나온 가장 큰 번호 + 1'에서 얼마나 뒤인지(새 점이면 0)
      const c = l / 2, b = Buffer.alloc(l); let hw = 0; for (let i = 0; i < c; i++) { const z = hw - glb.readUInt16LE(o + i * 2); if (z === 0) hw++; b[i] = z & 255; b[c + i] = z >> 8; }
      parts.push([o, l, 3, 1]); data.push(b);
    } else if (simple && sz <= 2) {
      const c = l / sz / n, b = Buffer.alloc(l);
      for (let k = 0; k < n; k++) { let prev = 0; for (let i = 0; i < c; i++) {
        if (sz === 1) { const x = glb[o + i * n + k]; b[k * c + i] = (x - prev) & 255; prev = x; }
        else { const x = glb.readUInt16LE(o + (i * n + k) * 2), d = ((x - prev) << 16) >> 16, z = ((d << 1) ^ (d >> 31)) & 65535; prev = x; b[k * c + i] = z & 255; b[c * n + k * c + i] = z >> 8; } } }
      parts.push([o, l, sz, n]); data.push(b);
    } else if (simple && posAcc.has(a) && a.componentType === 5126 && n === 3) {
      const c = l / 12, b = Buffer.alloc(c * 6), q = [], s = [];
      for (let k = 0; k < 3; k++) { let mn = 1e9, mx = -1e9; for (let i = 0; i < c; i++) { const x = glb.readFloatLE(o + (i * 3 + k) * 4); mn = Math.min(mn, x); mx = Math.max(mx, x); } q[k] = mn; s[k] = (mx - mn) / 65535 || 1; }
      for (let k = 0; k < 3; k++) { let prev = 0; for (let i = 0; i < c; i++) { const x = Math.round((glb.readFloatLE(o + (i * 3 + k) * 4) - q[k]) / s[k]), d = ((x - prev) << 16) >> 16, z = ((d << 1) ^ (d >> 31)) & 65535; prev = x; b[k * c + i] = z & 255; b[c * 3 + k * c + i] = z >> 8; } }
      parts.push([o, l, 4, 3, [...q, ...s]]); data.push(b);
    } else raw(o, l);
  }
  raw(at, glb.length - at);
  const m = Buffer.from(JSON.stringify({ size: glb.length, parts })), h = Buffer.alloc(4); h.writeUInt32LE(m.length);
  return zlib.deflateRawSync(Buffer.concat([h, m, ...data]), { level: 9 });
}
module.exports = { squeeze, reorder, fileId, mix }; if (require.main !== module) return;
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (f.endsWith('.hdm')) fs.unlinkSync(path.join(OUT, f));
const list = {};
const HAVE = /const HAVE = \[([^\]]*)\]/.exec(fs.readFileSync(path.join(__dirname, '..', 'src3d', 'player3d.js'), 'utf8'))[1]; // 게임이 쓰는 모델만 묶는다
for (const f of fs.readdirSync(SRC).filter((x) => x.endsWith('.glb') && HAVE.includes(`'${x.slice(0, -4)}'`))) {
  const name = f.slice(0, -4), id = fileId(name);
  fs.writeFileSync(path.join(OUT, id + '.hdm'), Buffer.concat([Buffer.from('HDM2'), mix(squeeze(fs.readFileSync(path.join(SRC, f))), name)]));
  list[name] = id;
}
console.log(JSON.stringify(list));

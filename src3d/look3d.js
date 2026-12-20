// 3D 선수 개성: 가닥 머리카락·눈썹·수염·소품 + 얼굴형·눈 모양 다듬기
// [사용자 피드백 2026-12-19] "머리카락 디테일 살리고, 선수마다 눈 같은 이목구비도 개성 있게"
//  - 사람 모델의 실제 머리(두피) 모양을 재서 그 위에 머리카락을 가닥(가는 관) 단위로 심는다
//  - 눈 위치는 속눈썹 메시로 찾고, 머리뼈에 붙은 얼굴 정점을 살짝 옮겨 눈 크기·눈꼬리·턱·얼굴 길이·코 폭을 선수마다 다르게
//  좌표: 머리 받침(PV) 공간, 단위 R(머리 반지름). +y 정수리, +z 얼굴 앞, +x 모델의 왼쪽
import {
  BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial, MeshPhysicalMaterial, Color, Vector3, Matrix4,
  CanvasTexture, SRGBColorSpace, RepeatWrapping, DoubleSide, SphereGeometry,
} from 'three';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function hashStr(t) { let h = 2166136261; for (const c of t) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// ── 선수별 얼굴 다듬기·눈썹 ──────────────────────────────
//  eyeS 눈 크기, tilt 눈꼬리(+ 올라감), gap 눈 사이(+ 넓게), jaw 턱 폭, len 아래 얼굴 길이, noseW 코 폭, chin 턱 앞으로, cheek 광대
//  brow: 눈썹 모양(straight 일자, arched 아치, angry 치켜올라감, thick 진하고 굵게, soft 가늘고 부드럽게, bushy 덥수룩)
export const FACE = {
  jun:  { eyeS: 1.06, tilt: 0.04, jaw: 1.03, len: 0.98, noseW: 1.0, chin: 0, brow: 'straight', browW: 1.1 },
  max:  { eyeS: 1.12, tilt: -0.07, jaw: 0.93, len: 1.06, noseW: 0.9, chin: 0.03, brow: 'arched', browW: 0.8, freckles: true },
  dre:  { eyeS: 0.94, tilt: 0.1, jaw: 1.12, len: 1.0, noseW: 1.12, chin: 0.02, brow: 'angry', browW: 1.2 },
  kofi: { eyeS: 1.1, tilt: 0, jaw: 1.06, len: 0.97, noseW: 1.1, chin: 0, brow: 'thick', browW: 1.15 },
  leo:  { eyeS: 1.0, tilt: -0.03, jaw: 0.94, len: 1.07, noseW: 0.94, chin: 0.04, brow: 'arched', browW: 1.0 },
  tae:  { eyeS: 0.86, tilt: 0.07, jaw: 1.12, len: 0.95, noseW: 1.06, chin: -0.01, brow: 'thick', browW: 1.2, gap: 0.02 },
  ray:  { eyeS: 1.0, tilt: 0.12, jaw: 0.96, len: 1.05, noseW: 1.0, chin: 0.02, brow: 'angry', browW: 1.05 },
  sol:  { eyeS: 0.94, tilt: -0.02, jaw: 1.12, len: 1.0, noseW: 1.1, chin: 0, brow: 'bushy', browW: 1.1 },
  zion: { eyeS: 1.07, tilt: 0.07, jaw: 0.95, len: 1.06, noseW: 1.05, chin: 0.02, brow: 'arched', browW: 0.95 },
  mina: { eyeS: 1.16, tilt: -0.03, jaw: 0.94, len: 0.95, noseW: 0.92, chin: 0, brow: 'soft', browW: 0.75 },
  kai:  { eyeS: 0.98, tilt: 0.07, jaw: 1.0, len: 1.04, noseW: 1.0, chin: 0.02, brow: 'straight', browW: 1.0 },
  yuna: { eyeS: 1.12, tilt: 0.08, jaw: 0.94, len: 0.96, noseW: 0.92, chin: 0, brow: 'soft', browW: 0.8 },
  coach:{ eyeS: 0.95, tilt: -0.04, jaw: 1.05, len: 1.02, noseW: 1.05, chin: 0, brow: 'bushy', browW: 1.2 },
};

// ── 머리 재기(모델마다 한 번): 두피 반지름표·코끝·턱·눈 위치 ─────────
const SCAN = {};
const EYE_FIX = { lewis: [0.3, 0.04, 0.78] };
// 몸 메시에 붙어 있는 소품 잘라내기(머리 공간 기준): 코피 모델의 헤드폰
const CUT = { james: (x, y, z) => (Math.abs(x) > 0.66 && y > -0.62 && y < 1.2) || (Math.abs(x) > 0.58 && z < 0.35 && y > -0.3) }; // 코피 모델의 헤드폰
function cutParts(name, G, B, PV, R) {
  const fn = CUT[name]; if (!fn) return;
  G.updateMatrixWorld(true); const v = new Vector3();
  G.traverse((o) => {
    if (!o.isSkinnedMesh || !o.geometry.index) return;
    const ids = headBoneIdx(o); if (!ids.length) return;
    const g = o.geometry, pos = g.attributes.position, cut = new Uint8Array(pos.count);
    let any = 0; for (let i = 0; i < pos.count; i++) { if (headWeight(g, i, ids) < 0.3) continue; v.fromBufferAttribute(pos, i); o.applyBoneTransform(i, v); o.localToWorld(v); PV.worldToLocal(v); if (fn(v.x / R, v.y / R, v.z / R)) { cut[i] = 1; any++; } }
    if (!any) return;
    const idx = g.index, keep = [];
    for (let t = 0; t < idx.count; t += 3) { const p = idx.getX(t), q = idx.getX(t + 1), r = idx.getX(t + 2); if (cut[p] && cut[q] && cut[r]) continue; keep.push(p, q, r); }
    o.geometry = g.clone(); o.geometry.setIndex(keep);
  });
} // 속눈썹 메시가 없는 모델의 눈 위치(왼쪽 눈 x, y, z)
const TH = 36, PH = 18;
// 모델에 같은 이름 뼈대가 여러 벌 들어 있을 수 있어서 이름으로 찾는다
const HEADISH = { Head: 1, HeadTop_End: 1, LeftEye: 1, RightEye: 1 };
function headBoneIdx(o) { const out = []; o.skeleton.bones.forEach((b, i) => { if (HEADISH[b.name.replace(/^mixamorig\d*:?/, '').replace(/_\d+$/, '')]) out.push(i); }); return out; }
function headIdx(o) { return o.skeleton.bones.findIndex((b) => b.name.replace(/^mixamorig\d*:?/, '').replace(/_\d+$/, '') === 'Head'); }
function headWeight(g, i, ids) { const si = g.attributes.skinIndex, sw = g.attributes.skinWeight; let w = 0; for (let c = 0; c < 4; c++) if (ids.indexOf(si.getComponent(i, c)) >= 0) w += sw.getComponent(i, c); return w; }
function scanHead(name, G, B, PV, R) {
  if (SCAN[name]) return SCAN[name];
  G.updateMatrixWorld(true);
  const pts = [], lash = [], hair = [], v = new Vector3();
  G.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const nm = (o.name + ' ' + (o.material.name || '')).toLowerCase(), isLash = /lash/.test(nm);
    if (!o.visible && !isLash && !/hair/.test(nm)) return;
    const isHair = /hair/.test(nm) && !isLash;
    const ids = headBoneIdx(o); if (!ids.length) return;
    const g = o.geometry, pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (!isLash && headWeight(g, i, ids) < 0.6) continue;
      v.fromBufferAttribute(pos, i); o.applyBoneTransform(i, v); o.localToWorld(v); PV.worldToLocal(v);
      (isLash ? lash : isHair ? hair : pts).push(v.x / R, v.y / R, v.z / R);
    }
  });
  // 두피 반지름표: 방향(θ: 0 = 얼굴 앞, φ: 0 = 정수리)별 가장 바깥 점
  const tab = radTable(pts), htab = hair.length ? radTable(pts.concat(hair)) : tab;
  // 얼굴 높이 지도(앞에서 본 z): 눈썹·수염 가닥을 피부 위에 붙일 때 씀
  const FG = 48, fz = new Float32Array(FG * FG).fill(-9);
  for (let i = 0; i < pts.length; i += 3) { const x = pts[i], y = pts[i + 1], z = pts[i + 2]; if (z < 0) continue; const a = Math.floor((x + 1.2) / 2.4 * FG), b = Math.floor((y + 1.2) / 2.4 * FG); if (a < 0 || b < 0 || a >= FG || b >= FG) continue; if (z > fz[b * FG + a]) fz[b * FG + a] = z; }
  // 눈 = 속눈썹 점들의 가운데(왼쪽·오른쪽). 속눈썹이 없는 모델은 EYE_FIX
  const eye = (sg) => { let sx = 0, sy = 0, sz = 0, n = 0; for (let i = 0; i < lash.length; i += 3) if (Math.sign(lash[i]) === sg) { sx += lash[i]; sy += lash[i + 1]; sz += lash[i + 2]; n++; } return n > 10 ? [sx / n, sy / n, sz / n] : null; };
  let E = [eye(1), eye(-1)];
  if (!E[0] || !E[1]) { const fx0 = EYE_FIX[name] || [0.31, 0.05, 0.75]; E = [[fx0[0], fx0[1], fx0[2]], [-fx0[0], fx0[1], fx0[2]]]; }
  const ey = (E[0][1] + E[1][1]) / 2;
  // 코끝 = 눈 아래 가운데에서 가장 앞, 턱 끝 = 그 아래 가운데에서 가장 아래(옷깃·후드는 너무 앞이라 뺌)
  let N = [0, ey - 0.32, E[0][2] + 0.25], C = [0, ey - 0.95, E[0][2] - 0.1];
  for (let i = 0; i < pts.length; i += 3) { const x = pts[i], y = pts[i + 1], z = pts[i + 2]; if (Math.abs(x) < 0.1 && y < ey - 0.12 && y > ey - 0.5 && z > N[2] && z < E[0][2] + 0.5) N = [x, y, z]; }
  let cmin = 9; for (let i = 0; i < pts.length; i += 3) { const x = pts[i], y = pts[i + 1], z = pts[i + 2]; if (Math.abs(x) < 0.14 && y < N[1] - 0.25 && y > ey - 1.35 && z > N[2] - 0.5 && z < N[2] - 0.1 && y < cmin) { cmin = y; C = [x, y, z]; } }
  const out = { tab, htab, fz, FG, N, C, E, mouthY: N[1] + (C[1] - N[1]) * 0.4, npts: pts.length / 3, nlash: lash.length / 3 };
  SCAN[name] = out; return out;
}
function scalpR(S, th, ph, useHair) {
  const fa = ((th / TAU + 1) * TH) % TH, fb = clamp(ph / Math.PI * PH - 0.5, 0, PH - 1.001);
  const a0 = Math.floor(fa), a1 = (a0 + 1) % TH, b0 = Math.floor(fb), b1 = Math.min(PH - 1, b0 + 1), ta = fa - a0, tb = fb - b0;
  const t = useHair ? S.htab : S.tab, v = (a, b) => t[b * TH + a];
  return (v(a0, b0) * (1 - ta) + v(a1, b0) * ta) * (1 - tb) + (v(a0, b1) * (1 - ta) + v(a1, b1) * ta) * tb;
}
function faceZ(S, x, y) { const a = clamp(Math.floor((x + 1.2) / 2.4 * S.FG), 0, S.FG - 1), b = clamp(Math.floor((y + 1.2) / 2.4 * S.FG), 0, S.FG - 1); let z = S.fz[b * S.FG + a]; if (z < -1) { for (let d = 1; d < 4 && z < -1; d++) for (const [da, db] of [[d, 0], [-d, 0], [0, d], [0, -d]]) { const q = S.fz[clamp(b + db, 0, S.FG - 1) * S.FG + clamp(a + da, 0, S.FG - 1)]; if (q > z) z = q; } } return z < -1 ? 0.8 : z; }
function radTable(pts) {
  const tab = new Float32Array(TH * PH).fill(0);
  for (let i = 0; i < pts.length; i += 3) {
    const x = pts[i], y = pts[i + 1], z = pts[i + 2], r = Math.hypot(x, y, z); if (r < 0.2) continue;
    const th = Math.atan2(x, z), ph = Math.acos(clamp(y / r, -1, 1));
    const a = ((Math.floor((th / TAU + 1) * TH)) % TH), b = clamp(Math.floor(ph / Math.PI * PH), 0, PH - 1);
    if (r > tab[b * TH + a]) tab[b * TH + a] = r;
  }
  for (let it = 0; it < 30; it++) { let empty = 0; for (let b = 0; b < PH; b++) for (let a = 0; a < TH; a++) { const k = b * TH + a; if (tab[k]) continue; empty++; let s = 0, n = 0; for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const bb = b + db; if (bb < 0 || bb >= PH) continue; const q = tab[bb * TH + ((a + da + TH) % TH)]; if (q) { s += q; n++; } } if (n) tab[k] = s / n; } if (!empty) break; }
  for (let k = 0; k < tab.length; k++) if (!tab[k]) tab[k] = 1;
  return tab;
}
const dirOf = (th, ph) => new Vector3(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th));
const onScalp = (S, th, ph, k) => dirOf(th, ph).multiplyScalar(scalpR(S, th, ph) * (k || 1));

// 머리선(이마·귀·뒷목): 방향 θ에서 머리카락이 나는 가장 아래 φ
function hairline(S, th, front) {
  const f0 = front != null ? front : S.front, a = Math.abs(th) / Math.PI;
  return Math.PI * (f0 + (0.74 - f0) * (1 - Math.cos(th)) / 2 - 0.09 * Math.exp(-(((a - 0.55) / 0.11) ** 2)));
}

// ── 가닥(관) 만들기 ───────────────────────────────────
class GB {
  constructor() { this.p = []; this.c = []; this.i = []; this.uv = []; }
  tube(path, radii, c0, c1, sides) {
    sides = sides || 4; const n = path.length, base = this.p.length / 3;
    const t = new Vector3(), nrm = new Vector3(1, 0, 0), bn = new Vector3(), tmp = new Vector3();
    for (let k = 0; k < n; k++) {
      t.subVectors(path[Math.min(n - 1, k + 1)], path[Math.max(0, k - 1)]).normalize();
      if (k === 0) { tmp.set(0, 1, 0); if (Math.abs(t.dot(tmp)) > 0.9) tmp.set(1, 0, 0); nrm.crossVectors(t, tmp).normalize(); }
      else { nrm.addScaledVector(t, -nrm.dot(t)).normalize(); }
      bn.crossVectors(t, nrm);
      const col = c0.clone().lerp(c1, k / (n - 1));
      for (let s = 0; s < sides; s++) { const a = (s / sides) * TAU, r = radii[k]; const q = path[k]; this.p.push(q.x + (nrm.x * Math.cos(a) + bn.x * Math.sin(a)) * r, q.y + (nrm.y * Math.cos(a) + bn.y * Math.sin(a)) * r, q.z + (nrm.z * Math.cos(a) + bn.z * Math.sin(a)) * r); this.c.push(col.r, col.g, col.b, 1); this.uv.push(s / sides, k / (n - 1)); }
    }
    for (let k = 0; k < n - 1; k++) for (let s = 0; s < sides; s++) { const a = base + k * sides + s, b = base + k * sides + ((s + 1) % sides), c = a + sides, d = b + sides; this.i.push(a, c, b, b, c, d); }
  }
  // 두피 덮개(머리선 안쪽 격자)
  shell(S, k, front, col, fade, colFn) {
    const NA = 48, NU = 14, base = this.p.length / 3;
    for (let ia = 0; ia <= NA; ia++) for (let iu = 0; iu <= NU; iu++) {
      const th = (ia / NA) * TAU - Math.PI, u = iu / NU, ph = Math.max(0.001, u * hairline(S, th, front));
      const q = onScalp(S, th, ph, typeof k === 'function' ? k(th, ph, u) : k); this.p.push(q.x, q.y, q.z);
      const cc = colFn ? colFn(th, ph, u) : col; this.c.push(cc.r, cc.g, cc.b, fade ? 1 - smooth((u - 0.78) / 0.22) * fade : 1); this.uv.push(ia / NA * 8, u * 2);
    }
    for (let ia = 0; ia < NA; ia++) for (let iu = 0; iu < NU; iu++) { const a = base + ia * (NU + 1) + iu, b = a + 1, c = a + NU + 1, d = c + 1; this.i.push(a, b, c, b, d, c); }
  }
  geo() {
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.c, 4)); // 색 + 투명도
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2)); g.setIndex(this.i); g.computeVertexNormals(); return g;
  }
}

// 짧은 털 질감(점 무늬) 텍스처
let NOISE = null;
function noiseTex() {
  if (NOISE) return NOISE;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, 256, 256);
  const r = rng(99); for (let i = 0; i < 9000; i++) { const v = (r() * 255) | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(r() * 256, r() * 256, 1 + r() * 1.5, 2 + r() * 3); }
  NOISE = new CanvasTexture(c); NOISE.wrapS = NOISE.wrapT = RepeatWrapping; NOISE.colorSpace = SRGBColorSpace; return NOISE;
}
function hairMat(color, rough, opt) {
  return new MeshPhysicalMaterial(Object.assign({ color: new Color('#ffffff'), vertexColors: true, roughness: rough != null ? rough : 0.5, metalness: 0, sheen: 0.7, sheenColor: new Color(color).lerp(new Color('#ffffff'), 0.5), sheenRoughness: 0.35, side: DoubleSide }, opt || {}));
}

// ── 머리 모양별 생성 ───────────────────────────────────
function cols(ch) { const h = new Color(ch.hair), hi = new Color(ch.hairHi || ch.hair); return { root: h.clone().multiplyScalar(0.55), mid: h, tip: hi.clone().lerp(h, 0.35), hi }; }
function rootOn(S, r, maxU, front, filter) { // 머리선 안쪽 아무 점(면적에 고르게)
  for (let t = 0; t < 40; t++) { const th = r() * TAU - Math.PI, u = Math.sqrt(r()) * (maxU || 1), ph = u * hairline(S, th, front); if (filter && !filter(th, ph, u)) continue; return { th, ph, u, p: onScalp(S, th, ph, 1.0), n: dirOf(th, ph) }; }
  return null;
}
function grow(S, p0, d0, len, segs, bend) { // 가닥 경로: bend(k, dir) 로 방향을 바꾸고 두피 안으로 들어가지 않게
  const path = [p0.clone()], d = d0.clone().normalize(), p = p0.clone(), st = len / segs, q = new Vector3();
  for (let k = 1; k <= segs; k++) {
    if (bend) bend(k / segs, d, p); d.normalize(); p.addScaledVector(d, st);
    const r = p.length(), th = Math.atan2(p.x, p.z), ph = Math.acos(clamp(p.y / r, -1, 1)), sr = scalpR(S, th, ph) * 1.03;
    if (r < sr && ph < 2.2) { p.multiplyScalar(sr / r); q.copy(p).normalize(); d.addScaledVector(q, 0.4).normalize(); }
    path.push(p.clone());
  }
  return path;
}
const taper = (n, r0, r1, pw) => Array.from({ length: n }, (_, k) => r0 + (r1 - r0) * Math.pow(k / (n - 1), pw || 1));

function buildHair(S, ch, seed) {
  const st = ch.style, r = rng(seed), C = cols(ch), gb = new GB(), out = [];
  const shellMat = (o) => new MeshStandardMaterial(Object.assign({ color: new Color('#ffffff'), vertexColors: true, roughness: 0.92, map: noiseTex(), transparent: true, depthWrite: true, alphaTest: 0.02 }, o || {}));
  const add = (g, m) => { const x = new Mesh(g, m); x.userData.hair = true; x.castShadow = true; x.receiveShadow = true; x.frustumCulled = false; out.push(x); };
  if (st === 'buzz') { // 짧게 민 머리: 털 질감 덮개, 머리선은 흐리게
    const s = new GB(); s.shell(S, 1.012, S.front + 0.02, C.mid.clone().multiplyScalar(0.9), 0.9); add(s.geo(), shellMat({ opacity: 0.94 }));
  }
  if (st === 'spiky') { // 삐죽 머리: 바닥 덮개 + 덩어리째 뻗은 가닥(앞쪽은 앞으로, 위는 위로)
    const s = new GB(); s.shell(S, 1.02, S.front - 0.02, C.root, 0.6); add(s.geo(), shellMat());
    for (let i = 0; i < 300; i++) {
      const R0 = rootOn(S, r, 0.9); if (!R0) continue;
      const fwd = Math.max(0, Math.cos(R0.th)) * (1 - R0.u * 0.5), side = R0.u > 0.6 ? 1 : 0;
      const d = R0.n.clone().multiplyScalar(0.7).add(new Vector3(0, 0.8 - side * 0.5, -0.25 + 0.35 * fwd)).normalize();
      const len = (0.16 + r() * 0.1 + (1 - R0.u) * 0.14) * (side ? 0.55 : 1), seg = 6;
      const path = grow(S, R0.p, d, len, seg, (t, dd) => { dd.z -= 0.12 * t; dd.y -= 0.03 * t; });
      gb.tube(path, taper(seg + 1, 0.034 + r() * 0.014, 0.003, 0.8), C.root, C.tip, 4);
    }
  }
  if (st === 'mohawk') { // 모히칸: 옆은 아주 짧게, 가운데 띠만 높이 뻗어 뒤로 넘어감
    const s = new GB(); s.shell(S, 1.008, S.front + 0.03, C.mid.clone().multiplyScalar(0.85), 0.95); add(s.geo(), shellMat({ opacity: 0.8 }));
    for (let i = 0; i < 170; i++) {
      const R0 = rootOn(S, r, 0.95, S.front - 0.02, (th, ph) => Math.abs(Math.sin(ph) * Math.sin(th)) < 0.16); if (!R0) continue;
      const back = 0.5 - 0.5 * Math.cos(R0.th); // 0 앞 → 1 뒤
      const d = R0.n.clone().multiplyScalar(0.6).add(new Vector3(0, 1.0, 0.15 - back * 0.7)).normalize();
      const len = 0.42 + r() * 0.2 - back * 0.12, seg = 7;
      const path = grow(S, R0.p, d, len, seg, (t, dd) => { dd.z -= 0.08 * t; dd.x *= 0.6; });
      gb.tube(path, taper(seg + 1, 0.055 + r() * 0.025, 0.002, 0.9), C.root, C.tip, 4);
    }
  }
  if (st === 'afro') { // 아프로: 둥근 머리숱 덩어리(울퉁불퉁) + 표면의 작은 곱슬 뭉치
    const out1 = (th, ph, u) => { const top = Math.cos(ph), v = 1.18 + 0.32 * clamp(top + 0.3, 0, 1) * (1 - smooth((u - 0.7) / 0.3)) + 0.05 * Math.sin(th * 9 + ph * 7) * Math.sin(ph * 11); const w = v - 0.12 * Math.max(0, Math.cos(th)); return w + (1.05 - w) * Math.pow(smooth((u - 0.55) / 0.45), 1.6); }; // 머리선 쪽은 두피로 둥글게 말려 들어감
    const s = new GB(); s.shell(S, out1, S.front + 0.05, C.mid, 0, (th, ph, u) => C.root.clone().lerp(C.mid, 0.6 + 0.4 * Math.sin(th * 13) * Math.sin(ph * 17)));
    add(s.geo(), shellMat({ map: noiseTex(), roughness: 1, transparent: false, alphaTest: 0, side: DoubleSide })); // 안쪽도 머리색(모자를 빼서 빈 정수리를 가림)
    for (let i = 0; i < 520; i++) { // 곱슬 뭉치: 짧은 나선
      const R0 = rootOn(S, r, 0.98, S.front + 0.05); if (!R0) continue;
      const base = onScalp(S, R0.th, R0.ph, out1(R0.th, R0.ph, R0.u) - 0.04), ax = R0.n.clone(), pth = [], tw = r() * TAU;
      const u1 = new Vector3().crossVectors(ax, new Vector3(0, 1, 0.01)).normalize(), u2 = new Vector3().crossVectors(ax, u1);
      for (let k = 0; k <= 8; k++) { const a = tw + k * 0.9, h = k * 0.012; pth.push(base.clone().addScaledVector(ax, h).addScaledVector(u1, Math.cos(a) * 0.035).addScaledVector(u2, Math.sin(a) * 0.035)); }
      gb.tube(pth, taper(9, 0.022, 0.012), C.mid, C.hi.clone().lerp(C.mid, 0.6), 3);
    }
  }
  if (st === 'curly') { // 곱슬: 덮개 + 나선형 컬 가닥
    const s = new GB(); s.shell(S, 1.05, S.front - 0.02, C.root, 0.5); add(s.geo(), shellMat());
    for (let i = 0; i < 260; i++) {
      const R0 = rootOn(S, r, 0.95); if (!R0) continue;
      const ax = R0.n.clone().add(new Vector3(0, 0.35, 0)).normalize(), len = 0.22 + r() * 0.16 + (1 - R0.u) * 0.1, turns = 2.2 + r(), rad = 0.045 + r() * 0.02, seg = 16;
      const u1 = new Vector3().crossVectors(ax, new Vector3(0.3, 1, 0.2)).normalize(), u2 = new Vector3().crossVectors(ax, u1), tw = r() * TAU, pth = [];
      for (let k = 0; k <= seg; k++) { const t = k / seg, a = tw + t * turns * TAU; pth.push(R0.p.clone().addScaledVector(ax, t * len).addScaledVector(u1, Math.cos(a) * rad * t).addScaledVector(u2, Math.sin(a) * rad * t)); }
      gb.tube(pth, taper(seg + 1, 0.024, 0.012), C.root, C.tip, 3);
    }
  }
  if (st === 'dreads') { // 드레드: 굵게 꼰 가닥이 어깨까지, 얼굴 앞은 옆으로 넘김
    const s = new GB(); s.shell(S, 1.02, S.front - 0.02, C.root, 0.5); add(s.geo(), shellMat());
    for (let i = 0; i < 86; i++) {
      const R0 = rootOn(S, r, 0.95); if (!R0) continue;
      const front = Math.max(0, Math.cos(R0.th)), side = Math.sign(Math.sin(R0.th) || (r() - 0.5));
      const d = R0.n.clone().add(new Vector3(side * front * 0.9, 0.2, -0.5 * front)).normalize();
      const len = 1.1 + r() * 0.7 - front * 0.25, seg = 12;
      const path = grow(S, R0.p, d, len, seg, (t, dd, p) => { dd.y -= 0.22 + t * 0.1; if (p.z > 0.2) dd.z -= 0.15; dd.x += side * front * 0.05; });
      const rad = Array.from({ length: seg + 1 }, (_, k) => (0.046 + 0.01 * Math.sin(k * 2.6 + i)) * (k === seg ? 0.6 : 1));
      gb.tube(path, rad, C.root, C.mid.clone().lerp(C.hi, 0.3), 6);
    }
  }
  if (st === 'bun' || st === 'twin') { // 올림머리·양갈래: 둥글게 감아 올린 가닥 뭉치
    const spots = st === 'bun' ? [[Math.PI, 0.3, 0.3]] : [[-0.62 * Math.PI, 0.28, 0.27], [0.62 * Math.PI, 0.28, 0.27]];
    for (const [th, phk, br] of spots) {
      const cen = onScalp(S, th, phk * Math.PI, 1.0 + br * 0.9);
      for (let i = 0; i < 46; i++) { // 공 둘레를 감는 호
        const ax = new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), u1 = new Vector3().crossVectors(ax, new Vector3(0, 1, 0.2)).normalize(), u2 = new Vector3().crossVectors(ax, u1), a0 = r() * TAU, span = 2 + r() * 2.5, rr = br * (0.86 + r() * 0.18), pth = [];
        for (let k = 0; k <= 12; k++) { const a = a0 + (k / 12) * span; pth.push(cen.clone().addScaledVector(u1, Math.cos(a) * rr).addScaledVector(u2, Math.sin(a) * rr)); }
        gb.tube(pth, taper(13, 0.03, 0.022), C.mid, C.tip, 4);
      }
      add(new SphereGeometry(br * 0.86, 16, 12).translate(cen.x, cen.y, cen.z), new MeshStandardMaterial({ color: C.root, roughness: 0.9 })); // 속 채움(어두운 공)
    }
  }
  if (st === 'ponytail') { // 포니테일: 뒤통수에서 묶어 아래로 흘러내림
    const g0 = onScalp(S, Math.PI, 0.42 * Math.PI, 1.04);
    for (let i = 0; i < 90; i++) {
      const sp = new Vector3((r() - 0.5) * 0.12, (r() - 0.5) * 0.12, 0), d = new Vector3((r() - 0.5) * 0.3, -0.15, -1).normalize(), len = 1.0 + r() * 0.5, seg = 10;
      const path = grow(S, g0.clone().add(sp), d, len, seg, (t, dd) => { dd.y -= 0.25 + t * 0.15; dd.x += (r() - 0.5) * 0.08; });
      gb.tube(path, taper(seg + 1, 0.04, 0.006, 1.2), C.mid, C.tip, 4);
    }
  }
  if (gb.p.length) add(gb.geo(), hairMat(ch.hair, st === 'afro' ? 0.85 : st === 'dreads' ? 0.75 : 0.5));
  return out;
}

// 머리띠: 이마 위 → 뒤통수로 두피를 따라 감기는 띠
const HAIR_GROWN = { buzz: 1, spiky: 1, mohawk: 1, afro: 1, curly: 1, dreads: 1, bald: 1 }; // 원래 머리를 숨기고 새로 심는 모양
function buildBand(S, color, under, overHair) {
  const gb = new GB(), NA = 64, col = new Color(color);
  const base = gb.p.length / 3;
  for (let ia = 0; ia <= NA; ia++) {
    const th = (ia / NA) * TAU - Math.PI, pc = (under ? hairline(S, th) * 1.1 : Math.PI * (S.front + 0.045 + 0.16 * (1 - Math.cos(th)) / 2));
    for (const [dp, k] of [[-0.065, 1.0], [-0.065, 1.035], [0.065, 1.035], [0.065, 1.0]]) { const rr = Math.max(scalpR(S, th, pc + dp) * 1.025, overHair ? scalpR(S, th, pc + dp, true) * 1.01 : 0), q = dirOf(th, pc + dp).multiplyScalar(rr * k); gb.p.push(q.x, q.y, q.z); gb.c.push(col.r, col.g, col.b, 1); gb.uv.push(ia / NA, 0); }
  }
  for (let ia = 0; ia < NA; ia++) for (let s = 0; s < 4; s++) { const a = base + ia * 4 + s, b = base + ia * 4 + ((s + 1) % 4), c = a + 4, d = b + 4; gb.i.push(a, c, b, b, c, d); }
  const m = new Mesh(gb.geo(), new MeshPhysicalMaterial({ color: new Color('#ffffff'), vertexColors: true, roughness: 0.75, sheen: 0.6, sheenColor: new Color('#ffffff') })); m.userData.hair = true; m.castShadow = true; m.frustumCulled = false; return m;
}

// ── 얼굴 그림(텍스처)에 직접 그리기: 눈썹 모양·수염·주근깨·눈동자 색 ─────────
//  얼굴 삼각형을 텍스처 위에서 한 칸씩 칠하면서, 그 칸이 머리 공간 어디인지(P)로 무엇을 칠할지 정한다
const PAINTED = {};
function hexRGB(h) { const c = new Color(h); return [c.r * 255, c.g * 255, c.b * 255]; }
function hash2(x, y) { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function browShape(kind, t) { // 눈썹 가운데 높이(눈 기준)·두께
  let y = 0.155, h = 0.032;
  if (kind === 'arched') { y += Math.sin(t * Math.PI) * 0.035 - t * 0.01; h = 0.03 * (1 - t * 0.5); }
  else if (kind === 'angry') { y += (t - 0.45) * 0.035 - (t < 0.2 ? (0.2 - t) * 0.05 : 0); h = 0.034 * (1 - t * 0.4); }
  else if (kind === 'thick') { y += Math.sin(t * Math.PI) * 0.012; h = 0.044 * (1 - t * 0.35); }
  else if (kind === 'soft') { y += Math.sin(t * Math.PI) * 0.03 - t * 0.02; h = 0.02 * (1 - t * 0.6); }
  else if (kind === 'bushy') { y += Math.sin(t * Math.PI) * 0.015; h = 0.05 * (1 - t * 0.3); }
  else { y += Math.sin(t * Math.PI) * 0.01; h = 0.03 * (1 - t * 0.45); }
  return [y, h];
}
function paintFace(name, look, G, B, PV, R, S, F, ch) {
  if (!F) return;
  G.updateMatrixWorld(true);
  const v = new Vector3(), q = new Vector3();
  const [El, Er] = S.E, my = S.mouthY, N = S.N, eyeY = (El[1] + Er[1]) / 2;
  const hairC = hexRGB(ch.hair), browC = hexRGB(ch.brow || ch.hair), eyeC = hexRGB(ch.eye || '#3b2414');
  G.traverse((o) => {
    if (!o.isSkinnedMesh || !o.visible) return;
    const m = o.material, nm = (o.name + ' ' + (m.name || '')).toLowerCase();
    if (!m.map || !m.map.image || /hair|lash/.test(nm)) return;
    const ids = headBoneIdx(o); if (!ids.length) return;
    const g = o.geometry, pos = g.attributes.position, uvA = g.attributes.uv, idx = g.index; if (!uvA || !idx) return;
    const key = look + '|' + name + '|' + m.map.uuid;
    if (PAINTED[key]) { m.map = PAINTED[key]; return; }
    // 머리에 붙은 정점의 머리 공간 위치
    const P = new Float32Array(pos.count * 3).fill(NaN);
    for (let k = 0; k < pos.count; k++) { if (headWeight(g, k, ids) < 0.3) continue; v.fromBufferAttribute(pos, k); o.applyBoneTransform(k, v); o.localToWorld(v); PV.worldToLocal(v); P[k * 3] = v.x / R; P[k * 3 + 1] = v.y / R; P[k * 3 + 2] = v.z / R; }
    const img = m.map.image, W = img.width, H = img.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); const D = x.getImageData(0, 0, W, H), px = D.data;
    let SRC = null; const src = m.map.userData && m.map.userData.src;
    if (src && src.width === W) { const c2 = document.createElement('canvas'); c2.width = W; c2.height = H; const x2 = c2.getContext('2d', { willReadFrequently: true }); x2.drawImage(src, 0, 0); SRC = x2.getImageData(0, 0, W, H).data; }
    const tris = [];
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
      if (isNaN(P[a * 3]) || isNaN(P[b * 3]) || isNaN(P[c * 3])) continue;
      if (P[a * 3 + 2] < -0.3 && P[b * 3 + 2] < -0.3) continue; // 뒤통수는 건너뜀
      tris.push(a, b, c);
    }
    const each = (fn) => { // 삼각형마다 텍스처 칸을 돌며 fn(i, X, Y, Z)
      for (let t = 0; t < tris.length; t += 3) {
        const a = tris[t], b = tris[t + 1], c = tris[t + 2];
        const ax = uvA.getX(a) * W, ay = uvA.getY(a) * H, bx = uvA.getX(b) * W, by = uvA.getY(b) * H, cx = uvA.getX(c) * W, cy = uvA.getY(c) * H;
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
        const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-6 || (x1 - x0) * (y1 - y0) > 40000) continue;
        for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
          const pxx = xx + 0.5, pyy = yy + 0.5, w0 = ((by - cy) * (pxx - cx) + (cx - bx) * (pyy - cy)) / den, w1 = ((cy - ay) * (pxx - cx) + (ax - cx) * (pyy - cy)) / den, w2 = 1 - w0 - w1;
          if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
          fn((yy * W + xx) * 4, P[a * 3] * w0 + P[b * 3] * w1 + P[c * 3] * w2, P[a * 3 + 1] * w0 + P[b * 3 + 1] * w1 + P[c * 3 + 1] * w2, P[a * 3 + 2] * w0 + P[b * 3 + 2] * w1 + P[c * 3 + 2] * w2, xx, yy);
        }
      }
    };
    // 1차: 얼굴 칸은 원래 그림으로(옷 색 바꾸기 되돌림) + 이마 피부색 평균(원래 눈썹 지우기용)
    const acc = [0, 0, 0, 0], FM = new Uint8Array(W * H);
    each((i, X, Y, Z) => { if (Z > -0.05 && Y > S.C[1] - 0.03) FM[i >> 2] = 1; if (SRC && Z > -0.2 && Y > S.C[1] - 0.05) { px[i] = SRC[i]; px[i + 1] = SRC[i + 1]; px[i + 2] = SRC[i + 2]; } if (Z > 0.3 && Math.abs(X) < 0.32 && Y > eyeY + 0.24 && Y < eyeY + 0.4) { acc[0] += px[i]; acc[1] += px[i + 1]; acc[2] += px[i + 2]; acc[3]++; } });
    if (!acc[3]) return;
    const skin = [acc[0] / acc[3], acc[1] / acc[3], acc[2] / acc[3]], skinL = (skin[0] + skin[1] + skin[2]) / 3;
    const mix = (i, c, a) => { if (a <= 0) return; a = Math.min(1, a); px[i] += (c[0] - px[i]) * a; px[i + 1] += (c[1] - px[i + 1]) * a; px[i + 2] += (c[2] - px[i + 2]) * a; };
    // ── 미화 ── [사용자 피드백] "사람들 좀 미화, 너무 직설적으로 생김"
    // (1) 피부 결 매끈하게: 비슷한 색 이웃끼리만 평균(눈·눈썹·입술 경계는 지킴)
    { const src = new Uint8ClampedArray(px), r2 = Math.max(2, Math.round(W / 400));
      for (let yy = r2; yy < H - r2; yy++) for (let xx = r2; xx < W - r2; xx++) {
        const q = yy * W + xx; if (!FM[q]) continue; const i = q * 4, r0 = src[i], g0 = src[i + 1], b0 = src[i + 2];
        let sr = 0, sg = 0, sb = 0, n = 0;
        for (let dy = -r2; dy <= r2; dy++) for (let dx = -r2; dx <= r2; dx++) { const j = ((yy + dy) * W + xx + dx) * 4, d = Math.abs(src[j] - r0) + Math.abs(src[j + 1] - g0) + Math.abs(src[j + 2] - b0); if (d < 40) { sr += src[j]; sg += src[j + 1]; sb += src[j + 2]; n++; } }
        if (n > 4) { px[i] = r0 + (sr / n - r0) * 0.92; px[i + 1] = g0 + (sg / n - g0) * 0.92; px[i + 2] = b0 + (sb / n - b0) * 0.92; }
      } }
    // (1b) 만화풍: 피부 결·잡티·그늘을 평평한 피부색으로(눈·입술 둘레는 남김). 명암은 툰 재료가 단계로 그림
    each((i, X, Y, Z) => {
      if (Z < -0.2 || Y < S.C[1] - 0.05) return;
      let keep = 0; for (const E of S.E) { const de = Math.hypot(X - E[0], (Y - (E[1] - 0.02)) * 1.25); keep = Math.max(keep, smooth((0.13 - de) / 0.04)); }
      keep = Math.max(keep, Math.abs(X) < 0.19 && Math.abs(Y - my) < 0.06 ? 1 : 0);
      const d = Math.abs(px[i] - skin[0]) + Math.abs(px[i + 1] - skin[1]) + Math.abs(px[i + 2] - skin[2]); if (d > 110) return;
      const L = (px[i] + px[i + 1] + px[i + 2]) / 3, k = 0.82 + 0.18 * L / Math.max(1, skinL);
      mix(i, [skin[0] * k, skin[1] * k, skin[2] * k], 0.9 * (1 - keep) * smooth((110 - d) / 30));
    });
    // (2) 혈색·맑은 눈: 볼 홍조, 입술 색, 눈 밑 그늘 밝게, 흰자 밝게, 피부 톤 살짝 환하게
    { const blush = [236, 128, 128], lipC = [196, 86, 96];
      each((i, X, Y, Z) => {
        if (Z < 0) return;
        const L = (px[i] + px[i + 1] + px[i + 2]) / 3;
        if (Y > S.C[1] - 0.03) { px[i] = Math.min(255, px[i] * 1.03 + 3); px[i + 1] = Math.min(255, px[i + 1] * 1.03 + 2); px[i + 2] = Math.min(255, px[i + 2] * 1.02 + 1); }
        for (const E of S.E) {
          const cb = Math.hypot(X - E[0] * 1.08, (Y - (E[1] - 0.24)) * 1.3); if (cb < 0.15) mix(i, blush, 0.16 * smooth(1 - cb / 0.15)); // 볼
          const ue = Math.abs(X - E[0]) < 0.13 && Y < E[1] - 0.045 && Y > E[1] - 0.12; if (ue && L < skinL) mix(i, skin, 0.35 * smooth((0.13 - Math.abs(X - E[0])) / 0.04)); // 눈 밑 그늘
          const de = Math.hypot(X - E[0], (Y - (E[1] - 0.03)) * 1.1), mx = Math.max(px[i], px[i + 1], px[i + 2]), mn = Math.min(px[i], px[i + 1], px[i + 2]);
          if (de < 0.09 && L > 100 && mx - mn < 45) mix(i, [250, 250, 253], 0.7); // 흰자
        }
        const lip = Math.abs(X) < 0.17 && Math.abs(Y - my) < 0.05; if (lip && px[i] - px[i + 1] > skin[0] - skin[1] + 8) mix(i, lipC, 0.22); // 입술
      }); }
    const done = new Uint8Array(W * H); // 같은 칸을 두 번 칠하지 않게
    each((i, X, Y, Z, xx, yy) => {
      if (done[i >> 2]) return; done[i >> 2] = 1;
      if (Z < -0.1) return;
      const L = (px[i] + px[i + 1] + px[i + 2]) / 3;
      for (const E of S.E) {
        const sg = Math.sign(E[0]) || 1, bx = sg * (X - E[0]), dy = Y - E[1];
        // 원래 눈썹 지우기: 눈썹 띠에서 피부보다 어두운 칸을 피부색으로
        if (bx > -0.18 && bx < 0.22 && dy > 0.085 && dy < 0.26 && L < skinL * 0.92) { const edge = smooth((0.22 - Math.abs(bx - 0.02)) / 0.06) * smooth(Math.min(dy - 0.085, 0.26 - dy) / 0.03); mix(i, [skin[0] * (0.96 + 0.06 * hash2(xx, yy)), skin[1] * 0.97, skin[2] * 0.97], edge * 0.92); }
        // 새 눈썹: 모양대로, 털 결(바깥쪽으로 비스듬한 줄무늬)
        const t = (bx + 0.13) / 0.3;
        if (t > -0.05 && t < 1.05) {
          const [cy, h] = browShape(F.brow, clamp(t, 0, 1)), hh = h * Math.min(1.1, F.browW || 1) * (skinL < 120 ? 1.15 : 0.95), d = Math.abs(dy - cy);
          if (d < hh * 1.4) {
            const streak = 0.55 + 0.45 * Math.sin((bx * 0.9 + dy * 0.45) * 520 + hash2(xx >> 1, yy >> 1) * 3);
            const a = smooth((hh * 1.1 - d) / (hh * 0.25)) * smooth(Math.min(t + 0.05, 1.05 - t) / 0.08) * (0.92 + 0.08 * streak); // 만화 눈썹: 붓으로 그은 듯 또렷하게
            mix(i, skinL < 120 ? [8, 5, 5] : browC.map((c) => c * 0.6), a * (skinL < 120 ? 1 : 0.92));
          }
        }
        // 눈동자 색: 눈 가운데 근처에서 흰자·피부가 아닌 중간 밝기 칸만
        const de = Math.hypot(X - E[0], (Y - (E[1] - 0.03)) * 1.1);
        if (de < 0.042 && Z > E[2] - 0.08) {
          const r0 = px[i], g0 = px[i + 1], b0 = px[i + 2], mx = Math.max(r0, g0, b0), mn = Math.min(r0, g0, b0);
          const skinD = Math.abs(r0 - skin[0]) + Math.abs(g0 - skin[1]) + Math.abs(b0 - skin[2]);
          if (L > 40 && L < 140 && mx - mn > 22 && skinD > 80) { const k = L / 100; mix(i, [eyeC[0] * k, eyeC[1] * k, eyeC[2] * k], 0.85 * smooth((0.042 - de) / 0.012)); }
        }
      }
      // 수염
      const kind = ch.beard;
      const jaw = S.C[1] + (eyeY - 0.42 - S.C[1]) * smooth(Math.abs(X) / 0.72) - 0.03; // 턱선: 이 아래는 목
      if (kind && Y < N[1] - 0.04 && Y > jaw && Z > -0.05) {
        const ax = Math.abs(X), lip = ax < 0.17 && Math.abs(Y - my) < 0.05 - ax * 0.08;
        let a = 0;
        if (kind === 'goatee') { if (!lip) { const chinA = ax < 0.16 && Y < my - 0.03 ? smooth((my - 0.03 - Y) / 0.03) : 0, mus = 0; a = Math.max(chinA * smooth((0.16 - ax) / 0.05), mus) * smooth((Y - jaw) / 0.04); } }
        else if (!lip) {
          const side = ax > 0.55 ? smooth((0.78 - ax) / 0.08) * (Y < eyeY - 0.1 ? 1 : 0) : 1;
          const mTop = my + 0.035 + 0.055 - ax * 0.12; // 콧수염 윗선(가운데가 높고 양끝으로 내려감)
          const upper = Y > my + 0.035 ? (ax < 0.24 ? smooth((mTop - Y) / 0.02) : smooth((ax - 0.3) / 0.12) * smooth((my + 0.2 - Y) / 0.06)) : 1;
          const cheek = Y > my + 0.06 && ax > 0.22 ? smooth((my + 0.16 - Y) / 0.08) : 1;
          a = side * upper * cheek * smooth((Z + 0.05) / 0.15) * smooth((Y - jaw) / 0.09);
        }
        if (a > 0) {
          const n = hash2(xx, yy);
          const hairDot = hash2(xx >> 0, yy >> 0) > 0.45 ? 1 : 0.4; // 털 한 올 한 올 느낌
          if (kind === 'stubble') mix(i, hairC.map((c, k) => c * 0.7 + skin[k] * 0.3), a * (0.06 + 0.16 * n) * hairDot);
          else mix(i, hairC.map((c, k) => (c * (0.8 + 0.3 * n)) * 0.75 + skin[k] * 0.25), a * (0.36 + 0.14 * n) * (0.85 + 0.15 * hairDot));
        }
      }
      // 주근깨: 코·볼에 작은 점
      if (F.freckles && Z > 0.35 && Math.abs(X) < 0.46 && Y < eyeY - 0.08 && Y > N[1] - 0.06) {
        const gx = Math.floor(X / 0.035), gy = Math.floor(Y / 0.035), r = hash2(gx + 50, gy + 90);
        if (r < 0.45) { const cx0 = (gx + 0.2 + 0.6 * hash2(gx, gy)) * 0.035, cy0 = (gy + 0.2 + 0.6 * hash2(gy, gx)) * 0.035, dd = Math.hypot(X - cx0, Y - cy0); if (dd < 0.008) mix(i, [skin[0] * 0.68, skin[1] * 0.52, skin[2] * 0.4], 0.6 * (1 - dd / 0.008)); }
      }
    });
    // 만화 눈매: 눈 둘레의 어두운 선(속눈썹·쌍꺼풀 자리)을 먹선처럼 진하게
    each((i, X, Y, Z) => { if (Z < 0) return; const L = (px[i] + px[i + 1] + px[i + 2]) / 3; for (const E of S.E) { const de = Math.hypot(X - E[0], (Y - (E[1] - 0.02)) * 1.25); if (de > 0.045 && de < 0.12 && L < skinL * 0.78) mix(i, [28, 18, 16], 0.75 * smooth((0.12 - de) / 0.03) * smooth((skinL * 0.78 - L) / 25)); } });
    each((i, X, Y, Z) => { const L = (px[i] + px[i + 1] + px[i + 2]) / 3; if (L > 130 || Math.abs(px[i] - skin[0]) + Math.abs(px[i + 1] - skin[1]) + Math.abs(px[i + 2] - skin[2]) < 70) return; for (const E of S.E) { const d = Math.hypot(X - (E[0] + 0.014), Y - (E[1] - 0.01)); if (d < 0.012 && Z > E[2] - 0.08) mix(i, [255, 255, 255], 0.9 * smooth((0.012 - d) / 0.005)); } }); // 눈빛(만화처럼 큰 점 + 작은 점)
    x.putImageData(D, 0, 0);
    const tex = new CanvasTexture(cv); tex.flipY = m.map.flipY; tex.colorSpace = SRGBColorSpace; tex.wrapS = m.map.wrapS; tex.wrapT = m.map.wrapT; tex.channel = m.map.channel || 0; tex.anisotropy = 4;
    PAINTED[key] = tex; m.map = tex;
  });
}

// 안경: 눈 앞 테 + 코받침 다리 + 귀로 가는 다리
function buildGlasses(S, color, goggle) {
  const gb = new GB(), c = new Color(color), out = [];
  const rims = [];
  for (const E of S.E) {
    const cx = E[0], cy = E[1] + (goggle ? 0.02 : 0), z = faceZ(S, cx, E[1] + 0.05) + (goggle ? 0.1 : 0.07), w = goggle ? 0.2 : 0.17, h = goggle ? 0.14 : 0.12, pth = [];
    for (let k = 0; k <= 28; k++) { const a = (k / 28) * TAU, ca = Math.cos(a), sa = Math.sin(a); pth.push(new Vector3(cx + Math.sign(ca) * Math.pow(Math.abs(ca), 0.6) * w, cy + Math.sign(sa) * Math.pow(Math.abs(sa), 0.7) * h, z - Math.abs(ca) * 0.03)); }
    gb.tube(pth, pth.map(() => (goggle ? 0.03 : 0.018)), c, c, 5); rims.push({ cx, cy, z, w });
  }
  const [A, B2] = rims[0].cx > rims[1].cx ? [rims[1], rims[0]] : rims;
  gb.tube([new Vector3(A.cx + A.w, A.cy + 0.02, A.z), new Vector3(0, A.cy + 0.05, A.z + 0.02), new Vector3(B2.cx - B2.w, B2.cy + 0.02, B2.z)], [0.016, 0.016, 0.016], c, c, 4);
  for (const R0 of [A, B2]) { const sg = Math.sign(R0.cx); const ex = R0.cx + sg * R0.w; const ear = onScalp(S, sg * 0.5 * Math.PI, 0.53 * Math.PI, 1.02); gb.tube([new Vector3(ex, R0.cy + 0.04, R0.z - 0.03), new Vector3(sg * 0.82, R0.cy + 0.05, 0.2), new Vector3(ear.x, ear.y, ear.z - 0.05)], [0.016, 0.016, 0.014], c, c, 4); }
  const fr = new Mesh(gb.geo(), new MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.3, clearcoat: 0.8 })); fr.frustumCulled = false; fr.castShadow = true; out.push(fr);
  if (goggle) { const lg = new GB(); for (const R0 of rims) { const p = []; for (let k = 0; k <= 20; k++) { const a = (k / 20) * TAU; p.push(new Vector3(R0.cx + Math.cos(a) * R0.w * 0.95, R0.cy + Math.sin(a) * 0.13, R0.z + 0.01)); } lg.tube([new Vector3(R0.cx, R0.cy, R0.z + 0.02), new Vector3(R0.cx, R0.cy, R0.z + 0.025)], [R0.w * 0.92, R0.w * 0.92], new Color('#7fd6ff'), new Color('#7fd6ff'), 18); }
    const lm = new Mesh(lg.geo(), new MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, transparent: true, opacity: 0.45, roughness: 0.05, clearcoat: 1 })); lm.frustumCulled = false; out.push(lm); }
  return out;
}

// ── 얼굴 정점 옮기기(선수마다 한 번, 머리 메시만 복제해서) ──────────
function warpFace(G, B, PV, R, S, F) {
  if (!F) return;
  G.updateMatrixWorld(true);
  const pvInv = new Matrix4().copy(PV.matrixWorld).invert(), v = new Vector3(), p = new Vector3(), M = new Matrix4(), Mi = new Matrix4(), d = new Vector3();
  const [E1, E2] = S.E, eyeY = (E1[1] + E2[1]) / 2, N = S.N, my = S.mouthY, Cy = S.C[1];
  G.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const nm = (o.name + ' ' + (o.material.name || '')).toLowerCase(); if (/hair/.test(nm) && !/lash/.test(nm)) return;
    const ids = headBoneIdx(o); if (!ids.length) return;
    const hi = headIdx(o); if (hi < 0) return;
    // 묶음 자리(bind) → 머리 받침(PV) 선형 변환
    M.copy(pvInv).multiply(o.matrixWorld).multiply(o.bindMatrixInverse).multiply(o.skeleton.bones[hi].matrixWorld).multiply(o.skeleton.boneInverses[hi]).multiply(o.bindMatrix);
    Mi.copy(M).invert(); const e = Mi.elements;
    let g = o.geometry, cloned = false; const pos = () => g.attributes.position;
    for (let i = 0; i < g.attributes.position.count; i++) {
      const w = headWeight(g, i, ids); if (w < 0.05) continue;
      v.fromBufferAttribute(pos(), i); p.copy(v); o.applyBoneTransform(i, p); o.localToWorld(p); PV.worldToLocal(p); p.divideScalar(R);
      const x0 = p.x, y0 = p.y, z0 = p.z; if (z0 < -0.35) continue;
      // 눈: 크기·눈꼬리·간격
      for (const E of S.E) {
        const sg = Math.sign(E[0]) || 1, dx = p.x - E[0], dy = p.y - E[1], dd = Math.hypot(dx, dy * 1.25);
        if (dd < 0.3 && p.z > E[2] - 0.25) {
          const k = smooth(1 - dd / 0.3), s = 1 + (clamp(F.eyeS * 1.14, 1.1, 1.26) - 1) * k, a = (F.tilt || 0) * 0.5 * sg * k, ca = Math.cos(a), sa = Math.sin(a);
          const nx = dx * s, ny = dy * s; p.x = E[0] + nx * ca - ny * sa + sg * (F.gap || 0) * k; p.y = E[1] + nx * sa + ny * ca; p.z = E[2] + (p.z - E[2]) * s;
        }
      }
      // 코 폭
      if (Math.abs(x0) < 0.24 && y0 < eyeY - 0.05 && y0 > N[1] - 0.14 && z0 > N[2] - 0.4) { const k = smooth(1 - Math.abs(x0) / 0.24) * smooth((y0 - (N[1] - 0.14)) / 0.08); p.x += x0 * (F.noseW * 0.86 - 1) * k; p.z -= 0.025 * k * smooth((z0 - (N[2] - 0.2)) / 0.2); } // 코: 조금 좁고 낮게
      // 턱 폭(입 아래로 갈수록)
      if (y0 < my + 0.12) { const t = smooth((my + 0.12 - y0) / Math.max(0.1, my + 0.12 - Cy)); p.x += x0 * (Math.min(1.04, F.jaw) * 0.92 - 1) * t; }
      // 입꼬리 살짝 올리기(편안한 표정)
      { const ax = Math.abs(x0), dm = Math.abs(y0 - my); if (ax > 0.05 && ax < 0.26 && dm < 0.07 && z0 > 0) p.y += 0.026 * smooth((ax - 0.05) / 0.1) * smooth((0.26 - ax) / 0.06) * smooth(1 - dm / 0.07); } // 턱선: 조금 갸름하게
      // 아래 얼굴 길이(눈 아래부터)
      if (y0 < eyeY - 0.05 && z0 > -0.2) { const t = smooth((eyeY - 0.05 - y0) / 0.35); p.y += (y0 - (eyeY - 0.05)) * (F.len - 1) * t; }
      // 턱 끝 앞으로
      if (y0 < my && Math.abs(x0) < 0.4 && z0 > 0) { const t = smooth((my - y0) / Math.max(0.1, my - Cy)) * smooth(1 - Math.abs(x0) / 0.4); p.z += (F.chin || 0) * t; }
      if (p.x === x0 && p.y === y0 && p.z === z0) continue;
      if (!cloned) { g = o.geometry = o.geometry.clone(); cloned = true; }
      d.set((p.x - x0) * R * w, (p.y - y0) * R * w, (p.z - z0) * R * w);
      const bx = e[0] * d.x + e[4] * d.y + e[8] * d.z, by = e[1] * d.x + e[5] * d.y + e[9] * d.z, bz = e[2] * d.x + e[6] * d.y + e[10] * d.z;
      pos().setXYZ(i, v.x + bx, v.y + by, v.z + bz);
    }
    if (cloned) { pos().needsUpdate = true; g.computeBoundingSphere(); }
  });
}

// ── 공개: 머리에 개성 입히기 ─────────────────────────────
//  PV: 머리 받침(Head 뼈 아래), R: 머리 반지름. 반환: 붙인 것들
export function decorateHead(name, look, G, B, PV, R, ch) {
  cutParts(name, G, B, PV, R);
  const S = scanHead(name, G, B, PV, R);
  if (S.front == null) { const E = S.E, ey = (E[0][1] + E[1][1]) / 2, rf = scalpR(S, 0, 0.35 * Math.PI); S.front = clamp(Math.acos(clamp((ey + 0.44) / rf, -1, 1)) / Math.PI, 0.25, 0.45); }
  const F = FACE[look] || null, seed = hashStr(look + name);
  paintFace(name, look, G, B, PV, R, S, F, ch); // 그림은 정점을 옮기기 전(원래 위치)에 칠한다
  warpFace(G, B, PV, R, S, F);
  const put = (m) => { m.scale.setScalar(R); m.castShadow = true; m.receiveShadow = true; PV.add(m); };
  for (const m of buildHair(S, ch, seed)) put(m);
  if (ch.band && ch.style !== 'afro') put(buildBand(S, ch.band, false, !HAIR_GROWN[ch.style])); // 아프로 위 머리띠는 챙처럼 보여서 3D에서는 뺌
  if (ch.glasses) for (const m of buildGlasses(S, '#1c1230', false)) put(m);
  if (ch.goggles) for (const m of buildGlasses(S, '#ffd23f', true)) { m.position.set(0, 0.62 * R, -0.2 * R); m.rotation.x = -0.5; put(m); } // 고글은 이마 위(머리 위)로 올려 씀
  if (ch.earring) { for (const sg of [-1, 1]) { const q = onScalp(S, sg * 0.52 * Math.PI, 0.64 * Math.PI, 1.0), gb = new GB(), pth = []; for (let k = 0; k <= 16; k++) { const a = (k / 16) * TAU; pth.push(new Vector3(q.x + sg * 0.02, q.y - 0.07 + Math.cos(a) * 0.05, q.z + Math.sin(a) * 0.05)); } gb.tube(pth, pth.map(() => 0.01), new Color('#ffd23f'), new Color('#fff0a0'), 4); const m = new Mesh(gb.geo(), new MeshStandardMaterial({ color: '#ffffff', vertexColors: true, metalness: 1, roughness: 0.2 })); m.frustumCulled = false; put(m); } }
  if (typeof window !== 'undefined' && window.__LOOKMARK) { // 점검용: 눈·코·입·턱 위치 표시
    for (const [p, c] of [[S.E[0], '#00ff00'], [S.E[1], '#00ff00'], [S.N, '#ff0000'], [S.C, '#0000ff'], [[0, S.mouthY, S.N[2] - 0.1], '#ffff00']]) { const m = new Mesh(new SphereGeometry(0.035, 8, 6), new MeshStandardMaterial({ color: c, emissive: c })); m.position.set(p[0] * R, p[1] * R, (p[2] + 0.06) * R); PV.add(m); }
  }
  return S;
}
export const DEBUG = { SCAN };

// ── 농구선수 체형: 뼈 길이를 바꾸고 몸 정점도 같이 옮겨 다시 묶는다(선수마다 한 번) ──────────
// [사용자 피드백] "좀 더 잘생기게, 농구선수 외형 참고" → 특정 선수를 따라 하지 않고 일반적인 운동선수 비율:
//  긴 다리·긴 팔·넓은 어깨·조금 작은 머리(키 큰 선수는 더 길쭉, 덩치 큰 선수는 어깨를 더 넓게)
const AXIS = { Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head', LeftShoulder: 'LeftArm', RightShoulder: 'RightArm', LeftArm: 'LeftForeArm', RightArm: 'RightForeArm', LeftForeArm: 'LeftHand', RightForeArm: 'RightHand', LeftUpLeg: 'LeftLeg', RightUpLeg: 'RightLeg', LeftLeg: 'LeftFoot', RightLeg: 'RightFoot' };
const baseName = (n) => n.replace(/^mixamorig\d*:?/, '').replace(/_\d+$/, '');
export function athleteBody(G, B, look, ch) {
  if (!B.Hips || !B.Head || !B.LeftUpLeg) return;
  const fem = look === 'mina' || look === 'yuna', h = ch.h || 1, w = ch.w || 1;
  const leg = 1.07 + (h - 1) * 0.7, arm = 1.05 + (h - 1) * 0.5, sh = (fem ? 1.03 : 1.12) + (w - 1) * 0.7, torso = 1.0 + (h - 1) * 0.3, neck = fem ? 1.0 : 1.06, head = fem ? 0.95 : 0.92;
  const SC = { Spine: torso, Spine1: torso, Spine2: torso, Neck: neck, LeftShoulder: sh, RightShoulder: sh, LeftArm: arm, RightArm: arm, LeftForeArm: arm, RightForeArm: arm, LeftUpLeg: leg, RightUpLeg: leg, LeftLeg: leg, RightLeg: leg };
  // 복제 모델은 원본과 boneInverses 배열을 같이 쓴다 → 다시 묶기 전에 따로 떼어 냄(안 그러면 원본이 망가짐)
  G.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.boneInverses = o.skeleton.boneInverses.map((m) => m.clone()); });
  G.updateMatrixWorld(true);
  const P = {}, P2 = {}, A = {}, bases = [];
  G.traverse((o) => { if (o.isBone && B[baseName(o.name)] === o) { const k = baseName(o.name); P[k] = o.getWorldPosition(new Vector3()); bases.push(o); } });
  for (const k in AXIS) if (P[k] && P[AXIS[k]]) A[k] = P[AXIS[k]].clone().sub(P[k]).normalize();
  // 새 뼈 위치(위에서 아래로)
  const walk = (bone, parentKey) => {
    const k = baseName(bone.name);
    if (B[k] === bone) {
      if (!parentKey) P2[k] = P[k].clone();
      else { const d = P[k].clone().sub(P[parentKey]); if (parentKey === 'Head') d.multiplyScalar(head); else if (SC[parentKey] && A[parentKey]) d.addScaledVector(A[parentKey], (SC[parentKey] - 1) * d.dot(A[parentKey])); P2[k] = P2[parentKey].clone().add(d); }
      parentKey = k;
    }
    for (const c of bone.children) if (c.isBone) walk(c, parentKey);
  };
  walk(B.Hips, null);
  const T = (k, v, out) => { // 뼈 k가 옮기는 대로 점 v를 옮김
    const p = P[k], p2 = P2[k]; if (!p || !p2) return out.copy(v);
    const d = v.clone().sub(p);
    if (k === 'Head' || k === 'HeadTop_End' || k === 'LeftEye' || k === 'RightEye') d.multiplyScalar(head);
    else if (SC[k] && A[k]) d.addScaledVector(A[k], (SC[k] - 1) * d.dot(A[k]));
    return out.copy(p2).add(d);
  };
  // 몸 정점 옮기기(메시마다 복제): 지금 서 있는 자세(rest)의 위치로 굳힌 뒤 옮기고, 압축 정수 대신 실수로 저장
  const v = new Vector3(), n = new Vector3(), acc = new Vector3(), tmp = new Vector3(), M = new Matrix4(), Ms = new Matrix4();
  G.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const g0 = o.geometry, g = o.geometry = g0.clone(), pos0 = g0.attributes.position, nor0 = g0.attributes.normal;
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = o.skeleton.bones, inv = o.skeleton.boneInverses;
    const keys = bones.map((bb) => baseName(bb.name)), bm = o.bindMatrix, bmi = o.bindMatrixInverse, NM = new Matrix4();
    const P3 = new Float32Array(pos0.count * 3), N3 = nor0 ? new Float32Array(pos0.count * 3) : null;
    for (let i = 0; i < pos0.count; i++) {
      v.fromBufferAttribute(pos0, i); o.applyBoneTransform(i, v); v.applyMatrix4(bm); // 지금 자세의 월드 위치
      acc.set(0, 0, 0); let ws = 0; Ms.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
      for (let c = 0; c < 4; c++) { const wt = sw.getComponent(i, c); if (!wt) continue; const bi = si.getComponent(i, c); T(keys[bi], v, tmp); acc.addScaledVector(tmp, wt); ws += wt;
        if (N3) { M.multiplyMatrices(bones[bi].matrixWorld, inv[bi]); for (let e = 0; e < 16; e++) Ms.elements[e] += M.elements[e] * wt; } }
      if (ws > 0) acc.multiplyScalar(1 / ws).applyMatrix4(bmi); else acc.copy(v).applyMatrix4(bmi);
      P3[i * 3] = acc.x; P3[i * 3 + 1] = acc.y; P3[i * 3 + 2] = acc.z;
      if (N3) { NM.copy(bmi).multiply(Ms).multiply(bm); n.fromBufferAttribute(nor0, i).transformDirection(NM); N3[i * 3] = n.x; N3[i * 3 + 1] = n.y; N3[i * 3 + 2] = n.z; }
    }
    g.setAttribute('position', new Float32BufferAttribute(P3, 3)); if (N3) g.setAttribute('normal', new Float32BufferAttribute(N3, 3));
    g.computeBoundingSphere();
  });
  // 뼈 옮기기(부모부터) → 다시 묶기
  for (const b of bases) { const k = baseName(b.name); if (!P2[k] || !b.parent) continue; b.parent.updateMatrixWorld(true); b.position.copy(b.parent.worldToLocal(P2[k].clone())); b.updateMatrixWorld(true); }
  G.updateMatrixWorld(true);
  G.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.calculateInverses(); });
}

// ── 농구 유니폼 무늬: 상의에 앞·뒤 번호, 가슴 팀 이름, 옆줄, 목·밑단 테두리 / 하의에 옆줄·허리띠 ──────────
// [사용자 피드백] "옷에 등번호와 유니폼 무늬를 넣어 줘" → 옷 메시 삼각형을 그림(텍스처) 위에서 칠하면서
//  그 칸이 몸 어디인지(가슴 앞·등·옆구리·목)로 무늬를 정한다. 옷 주름(노멀맵)은 그대로
const KITTEX = {};
function glyphCanvas(text, fill, edge, font) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d');
  x.font = font || '900 200px "Black Han Sans","Malgun Gothic",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const w = x.measureText(text).width; if (w > 240) { x.save(); x.translate(128, 0); x.scale(240 / w, 1); x.translate(-128, 0); }
  x.lineJoin = 'round'; x.lineWidth = 26; x.strokeStyle = edge; x.strokeText(text, 128, 140); x.fillStyle = fill; x.fillText(text, 128, 140);
  if (w > 240) x.restore();
  return x.getImageData(0, 0, 256, 256).data;
}
const rgb255 = (h) => { const c = new Color(h); return [c.r * 255, c.g * 255, c.b * 255]; };
export function paintKit(name, look, G, B, ch, T, isTop, isBottom, mergedClothes) {
  if (!B.Hips || !B.Neck || !B.Spine2 || !B.LeftArm || !B.RightArm) return;
  G.updateMatrixWorld(true);
  const wp = (k) => (B[k] ? B[k].getWorldPosition(new Vector3()) : null);
  const hip = wp('Hips'), sp2 = wp('Spine2'), nk = wp('Neck'), la = wp('LeftArm'), ra = wp('RightArm');
  const Ht = nk.y - hip.y, shX = Math.abs(la.x - ra.x) / 2, cz = (hip.z + sp2.z) / 2;
  const legs = ['Left', 'Right'].map((s) => [wp(s + 'UpLeg'), wp(s + 'Leg'), wp(s + 'Foot')]);
  const cMain = rgb255(T.main), cDark = rgb255(T.dark), cTrim = rgb255(T.trim || '#ffffff'), cLight = rgb255(T.light || T.main);
  const num = String(ch.num || '0');
  const front = glyphCanvas(num, T.trim || '#ffffff', T.dark), back = front, tag = T.tag ? glyphCanvas(T.tag, T.trim || '#ffffff', T.dark, '900 120px "Black Han Sans","Malgun Gothic",sans-serif') : null;
  const sample = (D, u, v) => { if (u < 0 || v < 0 || u >= 1 || v >= 1) return null; const i = ((v * 256) | 0) * 1024 + ((u * 256) | 0) * 4; return D[i + 3] > 20 ? [D[i], D[i + 1], D[i + 2], D[i + 3] / 255] : null; };
  const v = new Vector3();
  G.traverse((o) => {
    if (!o.isSkinnedMesh || !o.visible) return;
    const n = (o.name + ' ' + (o.material.name || '')).toLowerCase(), m = o.material;
    const top = isTop(n), bot = isBottom(n), merged = mergedClothes && /body/.test(n) && !/lash/.test(n) && m.map && m.map.image;
    if (!top && !bot && !merged) return;
    const g = o.geometry, pos = g.attributes.position, uvA = g.attributes.uv, idx = g.index; if (!uvA || !idx) return;
    const key = [look, name, o.name, T.main, T.dark, T.trim, merged ? m.map.uuid : ''].join('|');
    if (KITTEX[key]) { m.map = KITTEX[key]; m.color = new Color('#ffffff'); return; }
    const W = merged ? m.map.image.width : 1024, H = merged ? m.map.image.height : 1024;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d', { willReadFrequently: true });
    if (merged) x.drawImage(m.map.image, 0, 0); else { x.fillStyle = top ? T.main : T.dark; x.fillRect(0, 0, W, H); }
    const D = x.getImageData(0, 0, W, H), px = D.data;
    const P = new Float32Array(pos.count * 3);
    const hw = merged ? new Float32Array(pos.count) : null, hid = merged ? headBoneIdx(o) : null;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); o.applyBoneTransform(i, v); o.localToWorld(v); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; if (hw) hw[i] = headWeight(g, i, hid); }
    // 상의 밑단 높이(몸통 부분의 가장 아래)
    let hemY = Infinity; if (top) for (let i = 0; i < pos.count; i++) if (Math.abs(P[i * 3]) < shX * 0.8 && P[i * 3 + 1] < hemY) hemY = P[i * 3 + 1];
    const mix = (i, c, a) => { if (a <= 0) return; a = Math.min(1, a); px[i] += (c[0] - px[i]) * a; px[i + 1] += (c[1] - px[i + 1]) * a; px[i + 2] += (c[2] - px[i + 2]) * a; };
    // 합쳐진 그림(코피·시온)은 원래 명암을 살려서 칠함
    const shade = (i, c) => { if (!merged) return c; const L = (px[i] + px[i + 1] + px[i + 2]) / 3, base = (cMain[0] + cMain[1] + cMain[2]) / 3 || 1, k = clamp(L / base, 0.45, 1.3); return [c[0] * k, c[1] * k, c[2] * k]; };
    const done = new Uint8Array(W * H);
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
      if (hw && (hw[a] > 0.3 || hw[b] > 0.3 || hw[c] > 0.3)) continue; // 머리·얼굴은 건드리지 않음
      const ax = uvA.getX(a) * W, ay = uvA.getY(a) * H, bx = uvA.getX(b) * W, by = uvA.getY(b) * H, cx = uvA.getX(c) * W, cy = uvA.getY(c) * H;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
      const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-6 || (x1 - x0) * (y1 - y0) > 60000) continue;
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
        const q = yy * W + xx; if (done[q]) continue;
        const w0 = ((by - cy) * (xx + 0.5 - cx) + (cx - bx) * (yy + 0.5 - cy)) / den, w1 = ((cy - ay) * (xx + 0.5 - cx) + (ax - cx) * (yy + 0.5 - cy)) / den, w2 = 1 - w0 - w1;
        if (w0 < -0.03 || w1 < -0.03 || w2 < -0.03) continue; done[q] = 1;
        const X = P[a * 3] * w0 + P[b * 3] * w1 + P[c * 3] * w2, Y = P[a * 3 + 1] * w0 + P[b * 3 + 1] * w1 + P[c * 3 + 1] * w2, Z = P[a * 3 + 2] * w0 + P[b * 3 + 2] * w1 + P[c * 3 + 2] * w2, i = q * 4;
        const torso = Math.abs(X) < shX * 0.92 && Y > hip.y - Ht * 0.1 && Y < nk.y;
        if (top || (merged && Y > hip.y - Ht * 0.05)) {
          if (merged && !torso) continue;
          const ang = Math.atan2(X, Z - cz), side = Math.abs(Math.sin(ang));
          if (torso && side > 0.955 && Y < sp2.y + Ht * 0.05) mix(i, shade(i, side > 0.975 ? cTrim : cDark), 1); // 옆줄(가운데 흰 줄 + 테두리)
          if (top && Y > nk.y - Ht * 0.08 && Math.hypot(X - nk.x, Z - nk.z) < shX * 0.36) mix(i, shade(i, cTrim), smooth((Y - (nk.y - Ht * 0.08)) / (Ht * 0.015)) * smooth((shX * 0.36 - Math.hypot(X - nk.x, Z - nk.z)) / (shX * 0.04))); // 목 테두리(목 둘레만)
          if (top && Y < hemY + Ht * 0.06 && Math.abs(X) < shX * 0.9) mix(i, shade(i, cDark), 1); // 밑단 띠
          if (torso) {
            if (Z > cz) { // 앞: 팀 이름 + 번호
              const nh = Ht * 0.34, ncy = sp2.y - Ht * 0.12, s1 = sample(front, X / nh + 0.5, (ncy - Y) / nh + 0.5); if (s1) mix(i, shade(i, s1), s1[3]);
              if (tag) { const th = Ht * 0.2, tcy = sp2.y + Ht * 0.12, s2 = sample(tag, X / (th * 2) + 0.5, (tcy - Y) / th + 0.5); if (s2) mix(i, shade(i, s2), s2[3]); }
            } else { // 등: 큰 번호(뒤에서 보면 좌우가 반대)
              const nh = Ht * 0.46, ncy = sp2.y - Ht * 0.02, s1 = sample(back, -X / nh + 0.5, (ncy - Y) / nh + 0.5); if (s1) mix(i, shade(i, s1), s1[3]);
            }
          }
        }
        if (bot || (merged && Y < hip.y - Ht * 0.05 && !(Math.abs(X) < shX * 0.92 && Y > hip.y - Ht * 0.05))) {
          if (merged) continue; // 합쳐진 그림의 바지는 그대로
          for (const [U, K, F] of legs) { // 바지 옆줄: 다리 바깥쪽 세로 줄
            if (!U || !K || !F) continue; const sg = Math.sign(U.x) || 1; if (Math.sign(X) !== sg) continue;
            const t1 = clamp((U.y - Y) / Math.max(1e-3, U.y - K.y), 0, 1), t2 = clamp((K.y - Y) / Math.max(1e-3, K.y - F.y), 0, 1), lx = Y > K.y ? U.x + (K.x - U.x) * t1 : K.x + (F.x - K.x) * t2, lz = Y > K.y ? U.z + (K.z - U.z) * t1 : K.z + (F.z - K.z) * t2;
            const dx = X - lx, dz = Z - lz, out = (dx * sg) / (Math.hypot(dx, dz) || 1);
            if (out > 0.9) mix(i, out > 0.96 ? cTrim : cMain, 1);
          }
          if (bot && Y > hip.y - Ht * 0.02) mix(i, cMain, smooth((Y - (hip.y - Ht * 0.02)) / (Ht * 0.02))); // 허리띠
        }
      }
    }
    x.putImageData(D, 0, 0);
    const tex = new CanvasTexture(cv); tex.flipY = false; tex.colorSpace = SRGBColorSpace; tex.anisotropy = 4;
    if (merged) { tex.flipY = m.map.flipY; tex.wrapS = m.map.wrapS; tex.wrapT = m.map.wrapT; }
    KITTEX[key] = tex; m.map = tex; m.color = new Color('#ffffff');
  });
}

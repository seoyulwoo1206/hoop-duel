// 3D 선수 그리기(시험판). 빌드: npm run build3d → src/player3d.bundle.js
// [사용자 피드백 2026-12-19] "캐릭터를 입체적으로(진짜 3D)" → three.js로 선수·공만 3D로 그린다.
//  - 동작은 2D와 똑같은 관절 계산(render.js joints)을 그대로 따라간다. 3D 모델 파일 없이 코드로 만든 독자 디자인.
//  - 선수 한 명 둘레의 작은 상자만 렌더링해서 2D 화면 속 같은 자리에 붙인다(배경·골대·이펙트·HUD는 2D 그대로).
//  - 좌표: 3D x = 화면 x(논리 픽셀), 3D y = -화면 y, z = 화면 앞쪽(+)
import {
  WebGLRenderer, Scene, OrthographicCamera, PerspectiveCamera, Group, Mesh, MeshStandardMaterial, MeshPhysicalMaterial, SphereGeometry, CylinderGeometry,
  CapsuleGeometry, BoxGeometry, TorusGeometry, ConeGeometry, LatheGeometry, PlaneGeometry, IcosahedronGeometry, Vector2, Vector3, Matrix4, Quaternion,
  DirectionalLight, HemisphereLight, AmbientLight, Color, MeshToonMaterial, MeshBasicMaterial, SkinnedMesh, DataTexture, NearestFilter, BackSide, RGBAFormat, CanvasTexture, PMREMGenerator, NeutralToneMapping, SRGBColorSpace, PCFSoftShadowMap, DoubleSide,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { inflateSync } from 'three/examples/jsm/libs/fflate.module.js';
import { unpack } from './hdm.js';
import { decorateHead, athleteBody, paintKit, DEBUG as LOOKDBG } from './look3d.js';

window.BB = window.BB || {};
const LITE = !!window.BB.lite, KMAX = LITE ? 1.1 : window.BB.touch ? 1.2 : 1.5, /* 태블릿 1.2: 캔버스가 클수록 옮기는 값이 커서 1.5로는 60장이 안 나옴 */ BOX_W = 300, BOX_H = 330; // 선수 한 명을 그리는 상자(논리 픽셀)
const SLOT = Math.round(BOX_W * KMAX), BALL_BOX = 15.5 * 2.6; // 3D 캔버스에서 선수 칸 너비 / 공 상자 크기
let renderer = null, scene = null, cam = null, key = null, rim = null, hemi = null, fill = null, cvs = null, curK = 0;
const figs = {}; // 모양 키 → 3D 선수
const UP = new Vector3(0, 1, 0), tmpV = new Vector3(), tmpQ = new Quaternion(), tmpM = new Matrix4();

function init() {
  cvs = document.createElement('canvas');
  try { renderer = new WebGLRenderer({ canvas: cvs, antialias: true, alpha: true, preserveDrawingBuffer: false }); } catch (e) { renderer = null; return false; }
  renderer.setPixelRatio(1);
  // [사용자 피드백] "혼자 해도 엄청 끊김" → WebGL 캔버스 크기를 바꾸는 한 번에 0.3~0.9초가 걸려 화면이 멈췄다.
  //  처음에 가장 큰 크기로 한 번만 만들고, 품질(해상도)은 그리는 영역(viewport) 크기로만 조절한다
  // 칸 셋: [선수 0][선수 1][떠 있는 공]. 한 프레임을 모두 그린 뒤에 옮기면 복사가 한 번이면 된다(render.js의 pics 설명)
  renderer.setSize(SLOT * 2 + Math.ceil(BALL_BOX * KMAX) + 2, Math.round(BOX_H * KMAX), false);
  renderer.toneMapping = NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = SRGBColorSpace;
  // [사용자 피드백] "전체적으로 좀 느림" → 3D 그림자는 끔(선수마다 한 번 더 그리는 비용, 바닥 그림자는 2D로 따로 그림)
  renderer.shadowMap.enabled = false;
  scene = new Scene();
  const pm = new PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.28;
  cam = new OrthographicCamera(-150, 150, 165, -165, 1, 3000); cam.position.set(0, 0, 1000);
  hemi = new HemisphereLight(0xdfe8ff, 0x3a2a20, 0.4); scene.add(hemi);
  scene.add(new AmbientLight(0xffffff, 0.3));
  key = new DirectionalLight(0xfff4e6, 1.9); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.6; key.shadow.radius = 3;
  Object.assign(key.shadow.camera, { left: -170, right: 170, top: 190, bottom: -190, near: 1, far: 2000 });
  scene.add(key); scene.add(key.target);
  rim = new DirectionalLight(0xffffff, 1.6); scene.add(rim); scene.add(rim.target);
  fill = new DirectionalLight(0xfff1e8, 0.8); scene.add(fill); scene.add(fill.target); // 정면 보조광: 얼굴 그늘을 부드럽게(미화)
  return true;
}

// ── 재료 ────────────────────────────────────────────
const mat = (color, o) => new MeshStandardMaterial(Object.assign({ color: new Color(color) }, o || {}));
function skinMat(c, bald) { return new MeshPhysicalMaterial({ color: new Color(c), roughness: bald ? 0.38 : 0.52, metalness: 0, sheen: 0.25, sheenColor: new Color('#ffd6c2'), sheenRoughness: 0.6, clearcoat: bald ? 0.35 : 0.08, clearcoatRoughness: 0.5 }); }
function fabric(c) { return new MeshPhysicalMaterial({ color: new Color(c), roughness: 0.62, sheen: 0.8, sheenColor: new Color('#ffffff'), sheenRoughness: 0.45 }); }

// ── 도형 ────────────────────────────────────────────
const GEO = {
  sphere: new SphereGeometry(1, 28, 20),
  lowSphere: new SphereGeometry(1, 12, 9),
  // 가는 쪽(위)/굵은 쪽(아래) 비율이 다른 원기둥들: 아래(-Y)가 굵은 쪽
  taper85: new CylinderGeometry(0.85, 1, 1, 20, 1, true),
  taper75: new CylinderGeometry(0.75, 1, 1, 20, 1, true),
  taper70: new CylinderGeometry(0.7, 1, 1, 20, 1, true),
  shorts: new CylinderGeometry(0.88, 1, 1, 22, 1, false),
  cyl: new CylinderGeometry(1, 1, 1, 20, 1, false),
  shoe: new CapsuleGeometry(1, 1.6, 8, 16),
  box: new BoxGeometry(1, 1, 1),
  cone: new ConeGeometry(1, 1, 10),
  torus: new TorusGeometry(1, 0.09, 10, 36),
  afro: (() => { const gm = new IcosahedronGeometry(1, 3), p = gm.attributes.position; for (let i = 0; i < p.count; i++) { tmpV.fromBufferAttribute(p, i); const n = 1 + 0.06 * Math.sin(tmpV.x * 11) * Math.sin(tmpV.y * 13) * Math.sin(tmpV.z * 9); tmpV.multiplyScalar(n); p.setXYZ(i, tmpV.x, tmpV.y, tmpV.z); } gm.computeVertexNormals(); return gm; })(),
  // 몸통: 엉덩이(0) → 허리 → 가슴 → 어깨 → 목(1)
  torso: new LatheGeometry([[0, 0], [11.4, 0], [11.8, 0.12], [10.8, 0.3], [13.2, 0.52], [14.6, 0.72], [14.8, 0.84], [12.5, 0.95], [7, 1], [0, 1.01]].map(([r, y]) => new Vector2(r / 14.6, y)), 28),
  cap: (th) => new SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, th),
  beard: new SphereGeometry(1, 24, 12, Math.PI * 0.1, Math.PI * 0.8, Math.PI * 0.64, Math.PI * 0.27), // 얼굴 앞·아래쪽 띠(턱수염)
};
GEO.cap50 = GEO.cap(Math.PI * 0.5); GEO.cap42 = GEO.cap(Math.PI * 0.42); GEO.cap56 = GEO.cap(Math.PI * 0.56);
function mesh(geo, m, shadow) { const x = new Mesh(geo, m); x.castShadow = shadow !== false; x.receiveShadow = true; return x; }

// 두 점 사이를 잇는 원기둥(굵은 쪽 a → 가는 쪽 b), r = 굵은 쪽 반지름
function span(m, a, b, r) {
  tmpV.subVectors(b, a); const len = tmpV.length() || 0.001;
  m.position.copy(a).addScaledVector(tmpV, 0.5);
  m.quaternion.setFromUnitVectors(UP, tmpV.divideScalar(len));
  m.scale.set(r, len, r);
}

// 등번호 텍스처
function numberTex(num, trim, dark) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d');
  x.font = '900 84px "Noto Sans KR","Malgun Gothic",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 10; x.strokeStyle = dark; x.strokeText(num, 64, 70); x.fillStyle = trim; x.fillText(num, 64, 70);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}
function ballTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#e07a2c'); gr.addColorStop(1, '#c75e18'); x.fillStyle = gr; x.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; x.fillRect(Math.random() * 512, Math.random() * 256, 2, 2); }
  x.strokeStyle = '#1c1008'; x.lineWidth = 7;
  x.beginPath(); x.moveTo(0, 128); x.lineTo(512, 128); x.stroke();
  for (const cx of [128, 384]) { x.beginPath(); x.moveTo(cx, 0); x.lineTo(cx, 256); x.stroke(); }
  for (const cx of [0, 256, 512]) { x.beginPath(); x.ellipse(cx, 128, 70, 128, 0, 0, Math.PI * 2); x.stroke(); }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}
let BALL = null;

// ── 선수 한 명 만들기(모양별 1번) ───────────────────────
function build(ch, T) {
  const G = new Group(), P = {};
  const skin = skinMat(ch.skin, ch.style === 'bald'), hairM = mat(ch.hair, { roughness: 0.82 }), hairHi = mat(ch.hairHi || ch.hair, { roughness: 0.7 });
  const jersey = fabric(T.main), shortsM = fabric(T.dark), trimM = mat(T.trim, { roughness: 0.6 }), sock = mat('#f4f4f6', { roughness: 0.8 });
  const shoeM = new MeshPhysicalMaterial({ color: new Color(T.shoe), roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 }), soleM = mat(T.sole || '#ffffff', { roughness: 0.6 });
  const add = (k, m) => { G.add(m); P[k] = m; return m; };
  // 몸
  add('torso', mesh(GEO.torso, jersey));
  add('waist', mesh(GEO.shorts, shortsM));
  add('neck', mesh(GEO.taper85, skin));
  for (const s of ['N', 'F']) {
    add('delt' + s, mesh(GEO.sphere, skin));
    add('uarm' + s, mesh(GEO.taper85, skin)); add('elb' + s, mesh(GEO.sphere, skin));
    add('farm' + s, mesh(GEO.taper75, skin)); add('band' + s, mesh(GEO.cyl, mat(T.main, { roughness: 0.7 }))); add('hand' + s, mesh(GEO.sphere, skin));
    add('thigh' + s, mesh(GEO.taper75, skin)); add('short' + s, mesh(GEO.shorts, shortsM)); add('strim' + s, mesh(GEO.cyl, trimM));
    add('knee' + s, mesh(GEO.sphere, skin)); add('shin' + s, mesh(GEO.taper70, skin)); add('sock' + s, mesh(GEO.cyl, sock));
    add('shoe' + s, mesh(GEO.shoe, shoeM)); add('sole' + s, mesh(GEO.box, soleM));
  }
  add('ntrim', mesh(GEO.torus, trimM)); add('atrimN', mesh(GEO.torus, trimM)); add('atrimF', mesh(GEO.torus, trimM));
  add('collarN', mesh(GEO.cyl, shoeM)); add('collarF', mesh(GEO.cyl, shoeM));
  // 등번호(가슴 앞)
  const num = new Mesh(new PlaneGeometry(1, 1), new MeshStandardMaterial({ map: numberTex(ch.num || '0', T.trim, T.dark), transparent: true, roughness: 0.6 }));
  add('num', num);
  // 머리
  const H = new Group(); add('head', H);
  const R = 1; // 머리 안의 단위(나중에 크기 조절)
  const hm = (geo, m, x, y, z, sx, sy, sz, sh) => { const o = mesh(geo, m, sh); o.position.set(x, y, z); o.scale.set(sx, sy, sz); H.add(o); return o; };
  const jawW = ch.face === 'square' ? 0.86 : ch.face === 'long' ? 0.7 : 0.78, jawH = ch.face === 'long' ? 0.72 : 0.6;
  hm(GEO.sphere, skin, 0, 0.12, 0, 0.92, 1.0, 0.98);                      // 머리통
  hm(GEO.sphere, skin, 0, -0.38, 0.14, jawW, jawH, 0.82);                 // 턱·볼
  const nk = ch.nose === 'wide' ? 1.25 : ch.nose === 'long' ? 1.15 : ch.nose === 'small' ? 0.8 : 1;
  hm(GEO.sphere, skin, 0, -0.08, 0.9, 0.13 * nk, 0.24, 0.2 * nk);         // 코
  hm(GEO.sphere, skin, 0, -0.22, 0.92, 0.17 * nk, 0.09, 0.12);           // 콧방울
  for (const sx of [-1, 1]) {
    hm(GEO.sphere, skin, sx * 0.9, -0.05, -0.04, 0.13, 0.26, 0.19);       // 귀
    hm(GEO.sphere, mat('#f6f2ea', { roughness: 0.25 }), sx * 0.33, 0.08, 0.74, 0.2, 0.15, 0.13, false);   // 흰자
    hm(GEO.sphere, mat(ch.eye || '#3b2414', { roughness: 0.15 }), sx * 0.33, 0.08, 0.85, 0.11, 0.11, 0.05, false); // 눈동자
    hm(GEO.sphere, mat('#0c0806', { roughness: 0.1 }), sx * 0.33, 0.08, 0.89, 0.055, 0.055, 0.03, false); // 동공
    hm(GEO.sphere, mat('#ffffff', { emissive: new Color('#ffffff'), emissiveIntensity: 0.6 }), sx * 0.33 + 0.04, 0.12, 0.91, 0.022, 0.022, 0.015, false); // 눈빛
    hm(GEO.sphere, mat('#1c1230', { roughness: 0.6 }), sx * 0.33, 0.165, 0.8, 0.2, 0.025, 0.1, false);   // 윗눈꺼풀 선
    const bw = hm(GEO.box, mat(ch.brow || ch.hair, { roughness: 0.9 }), sx * 0.34, 0.31, 0.84, 0.34, 0.09, 0.09, false); bw.rotation.z = sx * -0.12; // 눈썹
  }
  P.mouth = hm(GEO.sphere, mat('#4a141c', { roughness: 0.5 }), 0, -0.48, 0.84, 0.22, 0.06, 0.06, false);
  hm(GEO.sphere, mat(ch.shade, { roughness: 0.5 }), 0, -0.58, 0.78, 0.13, 0.04, 0.05, false); // 아랫입술
  if (ch.earring) hm(GEO.sphere, mat('#ffd23f', { metalness: 1, roughness: 0.2 }), 0.92, -0.32, 0.02, 0.06, 0.06, 0.06);
  // 머리 모양
  const st = ch.style;
  if (st === 'short' || st === 'ponytail' || st === 'bun' || st === 'twin' || st === 'long' || st === 'dreads') { const c = hm(GEO.cap50, hairM, 0, 0.16, -0.06, 1.0, 1.06, 1.04); c.rotation.x = -0.25; }
  if (st === 'buzz') { const c = hm(GEO.cap50, hairM, 0, 0.14, -0.03, 0.95, 1.02, 1.0); c.rotation.x = -0.2; }
  if (st === 'curly') { const c = hm(GEO.cap56, hairM, 0, 0.16, -0.04, 1.0, 1.06, 1.04); c.rotation.x = -0.2; for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, rr = 0.75; hm(GEO.lowSphere, k % 2 ? hairM : hairHi, Math.cos(a) * rr, 0.85 + (k % 3) * 0.05, Math.sin(a) * rr * 0.9 - 0.08, 0.3, 0.28, 0.3); } }
  if (st === 'afro') { hm(GEO.afro, hairM, 0, 0.42, -0.18, 1.42, 1.3, 1.36); }
  if (st === 'mohawk') { const c = hm(GEO.cap42, mat(ch.hair, { roughness: 0.9, transparent: true, opacity: 0.55 }), 0, 0.16, -0.04, 0.96, 1.03, 1.0); c.rotation.x = -0.2; for (let k = 0; k < 6; k++) { const t = k / 5, o = hm(GEO.cone, k % 2 ? hairM : hairHi, 0, 0.95 + Math.sin(t * Math.PI) * 0.18, 0.6 - t * 1.2, 0.16, 0.6, 0.16); o.rotation.x = -0.5 + t * 1.0; } }
  if (st === 'spiky') { const c = hm(GEO.cap50, hairM, 0, 0.18, -0.05, 1.0, 1.04, 1.04); c.rotation.x = -0.25; for (let k = 0; k < 11; k++) { const a = (k / 11) * Math.PI * 2, o = hm(GEO.cone, hairM, Math.cos(a) * 0.55, 0.95, Math.sin(a) * 0.55 - 0.05, 0.2, 0.55, 0.2); o.rotation.z = -Math.cos(a) * 0.8; o.rotation.x = Math.sin(a) * 0.8; } }
  if (st === 'bun') hm(GEO.sphere, hairM, 0, 1.0, -0.45, 0.34, 0.32, 0.34);
  if (st === 'twin') { hm(GEO.sphere, hairM, -0.55, 0.92, -0.2, 0.3, 0.3, 0.3); hm(GEO.sphere, hairM, 0.55, 0.92, -0.2, 0.3, 0.3, 0.3); }
  if (st === 'ponytail') { const o = hm(GEO.shoe, hairM, 0, 0.2, -1.15, 0.2, 0.42, 0.2); o.rotation.x = 0.7; P.tail = o; }
  if (st === 'long') { hm(GEO.sphere, hairM, 0, -0.3, -0.45, 0.95, 1.05, 0.6); }
  if (st === 'dreads') for (let k = 0; k < 9; k++) { const a = Math.PI * 0.55 + (k / 8) * Math.PI * 0.9, o = hm(GEO.shoe, k % 3 ? hairM : hairHi, Math.cos(a) * 0.85, -0.25, Math.sin(a) * -0.75 - 0.15, 0.12, 0.42, 0.12); o.rotation.x = Math.sin(a) * 0.3; }
  // 수염
  if (ch.beard === 'full') hm(GEO.sphere, hairM, 0, -0.5, 0.2, jawW * 1.06, jawH * 0.95, 0.86);
  if (ch.beard === 'goatee') hm(GEO.sphere, hairM, 0, -0.68, 0.74, 0.2, 0.16, 0.14);
  if (ch.beard === 'stubble') hm(GEO.sphere, mat(ch.hair, { transparent: true, opacity: 0.32, roughness: 1 }), 0, -0.44, 0.15, jawW * 1.03, jawH * 0.96, 0.85, false);
  // 소품
  if (ch.band) { const b = hm(GEO.torus, mat(ch.band, { roughness: 0.7 }), 0, 0.4, 0.02, 1.0, 1.0, 1.0); b.rotation.x = Math.PI / 2 - 0.25; b.scale.set(0.97, 0.99, 2.2); }
  if (ch.glasses) for (const sx of [-1, 1]) { const o = hm(GEO.torus, mat('#1c1230', { roughness: 0.4 }), sx * 0.32, 0.1, 0.92, 0.2, 0.2, 0.4, false); }
  if (ch.goggles) { for (const sx of [-1, 1]) hm(GEO.sphere, new MeshPhysicalMaterial({ color: new Color('#7fd6ff'), transparent: true, opacity: 0.45, roughness: 0.05, clearcoat: 1 }), sx * 0.32, 0.1, 0.86, 0.24, 0.2, 0.1, false); const s2 = hm(GEO.torus, mat('#ffd23f'), 0, 0.1, 0, 1.02, 1.02, 1.6); s2.rotation.x = Math.PI / 2; }
  const gear = ch.gear || {};
  if (gear.chain) { const c = mesh(GEO.torus, new MeshStandardMaterial({ color: new Color(gear.chain), metalness: 1, roughness: 0.25 })); add('chain', c); }
  G.traverse((o) => { if (o.isMesh && o.material.transparent) o.castShadow = false; });
  scene.add(G);
  return { G, P, headR: 15 };
}

// ── 한 프레임: 관절(J, 화면 좌표)에 맞춰 선수를 놓기 ─────────
const W3 = (p, z) => new Vector3(p[0], -p[1], z || 0);
function pose(F, J) {
  const P = F.P, s = J.scale, w = J.WK, f = J.f;
  const zN = 8.5 * s * w, zF = -8.5 * s * w; // 앞쪽(카메라 쪽)·뒤쪽 팔다리 깊이
  const turn = 0.95; // 3/4 방향: 몸이 진행 방향에서 카메라 쪽으로 돌아선 정도(라디안)
  const fwd = new Vector3(f * Math.cos(turn), 0, Math.sin(turn));
  const hip = W3(J.hip), neck = W3(J.neck);
  const up = new Vector3().subVectors(neck, hip).normalize();
  const fw = fwd.clone().addScaledVector(up, -fwd.dot(up)).normalize();
  const side = new Vector3().crossVectors(up, fw).normalize(); // 몸의 좌우(폭) 방향
  // 몸통
  const tl = hip.distanceTo(neck) * 1.08;
  tmpM.makeBasis(side, up, fw); P.torso.quaternion.setFromRotationMatrix(tmpM);
  P.torso.position.copy(hip).addScaledVector(up, -tl * 0.06); P.torso.scale.set(14.6 * s * w * 1.02, tl, 14.6 * s * w * 0.74);
  P.waist.quaternion.copy(P.torso.quaternion); P.waist.position.copy(hip).addScaledVector(up, 2 * s); P.waist.scale.set(12.6 * s * w, 15 * s, 12.6 * s * w * 0.72);
  P.num.quaternion.copy(P.torso.quaternion); P.num.position.copy(hip).addScaledVector(up, tl * 0.55).addScaledVector(fw, 14.6 * s * w * 0.74 * 0.95 + 1.2); P.num.scale.set(15 * s, 15 * s, 1);
  // 목·소매 테두리
  P.ntrim.position.copy(neck).addScaledVector(up, -3.5 * s); P.ntrim.quaternion.copy(P.torso.quaternion); P.ntrim.rotateX(Math.PI / 2 - 0.35); P.ntrim.scale.set(6.5 * s, 5.5 * s, 3 * s);
  for (const [k, z] of [['N', zN], ['F', zF]]) { const sh = W3(J['sh' + k], z * 0.9), el = W3(J['el' + k], z); tmpV.subVectors(el, sh).normalize(); const t = P['atrim' + k]; t.position.copy(sh).addScaledVector(tmpV, 1.5 * s); t.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), tmpV); t.scale.set(6.6 * s, 6.6 * s, 3 * s); }
  // 목·머리
  const head = W3(J.head);
  span(P.neck, neck.clone().addScaledVector(up, -3 * s), head.clone().addScaledVector(up, -8 * s), 4.8 * s);
  const H = P.head, hr = 16.2 * s * (J.ch.headK ? J.ch.headK / 0.56 : 1);
  H.position.copy(head); H.scale.setScalar(hr);
  const hf = new Vector3(f * Math.cos(1.0), 0, Math.sin(1.0));
  tmpM.lookAt(new Vector3(0, 0, 0), hf, UP); H.quaternion.setFromRotationMatrix(tmpM);
  H.rotateOnWorldAxis(new Vector3(0, 0, 1), -J.headAng * 0.9);
  H.rotateY(Math.PI); // lookAt은 -Z가 앞 → 얼굴(+Z)을 앞으로
  // 표정: 입
  const fc = J.face; P.mouth.scale.set(fc === 'happy' || fc === 'roar' ? 0.26 : 0.22, fc === 'happy' || fc === 'roar' ? 0.13 : fc === 'effort' ? 0.08 : 0.055, 0.06);
  if (P.chain) { P.chain.position.copy(neck).addScaledVector(up, -5 * s).addScaledVector(fw, 3 * s); P.chain.quaternion.copy(P.torso.quaternion); P.chain.rotateX(Math.PI / 2 - 0.5); P.chain.scale.set(8.5 * s, 8.5 * s, 6 * s); }
  // 팔
  for (const [k, z] of [['N', zN], ['F', zF]]) {
    const sh = W3(J['sh' + k], z * 0.9), el = W3(J['el' + k], z), ha = W3(J['ha' + k], z * 1.05);
    P['delt' + k].position.copy(sh); P['delt' + k].scale.set(6.2 * s * w, 6.6 * s, 6.2 * s * w);
    span(P['uarm' + k], sh, el, 5.3 * s * w); P['elb' + k].position.copy(el); P['elb' + k].scale.setScalar(4.3 * s);
    span(P['farm' + k], el, ha, 4.5 * s);
    const wr = el.clone().lerp(ha, 0.8), wr2 = el.clone().lerp(ha, 0.93); span(P['band' + k], wr, wr2, 3.9 * s);
    P['hand' + k].position.copy(ha); P['hand' + k].scale.set(4.8 * s, 4.4 * s, 3.8 * s);
  }
  // 다리
  for (const [k, z] of [['N', zN * 0.75], ['F', zF * 0.75]]) {
    const hp = W3(J['hp' + k], z), kn = W3(J['kn' + k], z), an = W3(J['an' + k], z);
    span(P['thigh' + k], hp, kn, 7.6 * s * w); P['knee' + k].position.copy(kn); P['knee' + k].scale.setScalar(5.3 * s);
    const sk = hp.clone().lerp(kn, 0.72); span(P['short' + k], hp.clone().addScaledVector(up, 3 * s), sk, 10.2 * s * w);
    span(P['strim' + k], sk.clone().lerp(hp, 0.06), sk, 9.3 * s * w);
    span(P['shin' + k], kn, an, 5.4 * s);
    const s0 = kn.clone().lerp(an, 0.58); span(P['sock' + k], s0, an, 4.3 * s);
    const toe = J['toe' + k] || 0, dir = new Vector3(f * Math.cos(toe), -f * Math.sin(toe), 0).normalize();
    const sc = an.clone().add(new Vector3(f * 5 * s, -6 * s, 0));
    P['shoe' + k].position.copy(sc); P['shoe' + k].quaternion.setFromUnitVectors(UP, dir); P['shoe' + k].scale.set(5.6 * s, 6.2 * s, 5.8 * s);
    span(P['collar' + k], an.clone().add(new Vector3(0, -3 * s, 0)), an.clone().add(new Vector3(0, 3.5 * s, 0)), 5 * s);
    P['sole' + k].position.copy(sc).add(new Vector3(0, -4.6 * s, 0)); P['sole' + k].quaternion.setFromUnitVectors(new Vector3(1, 0, 0), dir); P['sole' + k].scale.set(26 * s, 2.6 * s, 11 * s);
  }
}

// ══ 사실적인 사람 모델(믹사모 캐릭터: Remy·Bryce·Shannon, assets/models/*.glb) ══════════════
// 뼈대(mixamorig)를 2D 관절 방향에 맞춰 매 프레임 돌린다. 옷은 팀 색(주름 노멀맵은 그대로), 피부·머리색은 선수마다 물들임.
// 선수 → 믹사모 캐릭터(얼굴·체격). 파일이 아직 없으면 FALLBACK 모델을 쓴다
const MODEL_OF = { jun: 'tjun', max: 'tmax', dre: 'tdre', kofi: 'tkofi', leo: 'tleo', tae: 'ttae', ray: 'tray', yuna: 'tyuna', sol: 'tsol', zion: 'tzion', mina: 'tmina', kai: 'tkai', coach: 'tcoach' };
const FALLBACK = {};
// [사용자 요청 2026-12-22] "Tripo AI로 캐릭터를 더 디테일하게" → Tripo로 만든 완성형 모델(머리·얼굴·유니폼이 한 그림에 다 그려져 있음)
//  머리카락·얼굴·체형을 덧붙이지 않고, 유니폼 색(kit: 원래 유니폼의 색상·채도 범위)만 팀 색으로 바꾼다. 준비: tools/tripo-convert.js
//  준호는 주황 유니폼, 나머지는 초록 유니폼으로 만들어 둠(갈색 피부·금발과 색이 겹치지 않게)
const GREEN = { hue: [85, 170], s0: 0.3, s1: 0.5, v0: 0.12, base: 0.72, sFull: 0.72, all: 0.07 }; // all: 초록은 몸·머리에 없는 색이라 옅은 초록빛까지 모두 바꿈
const TRIPO = { tjun: { hue: [4, 36], s0: 0.62, s1: 0.76, v0: 0.3, base: 0.9, sFull: 0.9, edgeV: 0.86 }, tmax: GREEN, tdre: GREEN, tkofi: GREEN, tleo: GREEN, ttae: GREEN, tray: GREEN, tyuna: GREEN, tsol: GREEN, tzion: GREEN, tmina: GREEN, tkai: GREEN, tcoach: GREEN };
function tripoMap(name, map, T) {
  const K = TRIPO[name], key = name + '|' + map.uuid + '|' + T.main; if (TEXC[key]) return TEXC[key];
  const img = map.image, q0 = LITE ? 0.5 : 1, w = img.width * q0 | 0, h = img.height * q0 | 0, c = document.createElement('canvas'); c.width = w; c.height = h; // 휴대폰은 그림을 반으로 줄여 메모리를 아낀다
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h); const D = x.getImageData(0, 0, w, h), p = D.data;
  const m = [1, 3, 5].map((i) => parseInt(T.main.slice(i, i + 2), 16));
  // 1) 유니폼 픽셀(진한 원래 색) 찾기 → 2) 둘레 4칸 안의 밝은 픽셀은 흰 테두리와 섞인 가장자리이므로 섞인 만큼만 바꿈(원래 색이 테두리에 남지 않게)
  const near = new Uint8Array(w * h), sat = (i) => {
    const r = p[i], g = p[i + 1], b = p[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), dl = mx - mn; if (mx < K.v0 * 255 || !dl) return 0;
    let hh = mx === r ? ((g - b) / dl) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4; hh = (hh * 60 + 360) % 360; return hh < K.hue[0] || hh > K.hue[1] ? 0 : dl / mx; };
  if (K.all) { // 채도만큼 '원래 회색 ↔ 팀 색'을 섞음
    for (let i = 0; i < p.length; i += 4) { const s = sat(i); if (s < K.all) continue; const mx = Math.max(p[i], p[i + 1], p[i + 2]), f = Math.min(1, s / K.sFull), k = mx / 255 / K.base; for (let c = 0; c < 3; c++) p[i + c] = Math.min(255, mx * (1 - f) + Math.min(255, m[c] * k) * f); }
  } else {
  for (let q = 0; q < w * h; q++) if (sat(q * 4) > K.s1) near[q] = 5;
  for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { const q = y * w + X; if (near[q] < 5) near[q] = Math.max(near[q], X ? near[q - 1] - 1 : 0, y ? near[q - w] - 1 : 0, 0); }
  for (let y = h - 1; y >= 0; y--) for (let X = w - 1; X >= 0; X--) { const q = y * w + X; if (near[q] < 5) near[q] = Math.max(near[q], X < w - 1 ? near[q + 1] - 1 : 0, y < h - 1 ? near[q + w] - 1 : 0, 0); }
  for (let i = 0; i < p.length; i += 4) {
    const s = sat(i); if (!s) continue; const r = p[i], g = p[i + 1], b = p[i + 2], mx = Math.max(r, g, b);
    if (s <= K.s1 && near[i / 4] && mx > K.edgeV * 255) { const f = Math.min(1, s / K.sFull); p[i] = mx * (1 - f) + m[0] * f; p[i + 1] = mx * (1 - f) + m[1] * f; p[i + 2] = mx * (1 - f) + m[2] * f; continue; }
    if (s <= K.s0) continue;
    const a = Math.min(1, (s - K.s0) / (K.s1 - K.s0)), k = mx / 255 / K.base; // 원래 명암(주름)은 남김
    p[i] += (Math.min(255, m[0] * k) - r) * a; p[i + 1] += (Math.min(255, m[1] * k) - g) * a; p[i + 2] += (Math.min(255, m[2] * k) - b) * a;
  }
  }
  x.putImageData(D, 0, 0);
  const t = new CanvasTexture(c); t.flipY = map.flipY; t.colorSpace = SRGBColorSpace; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.anisotropy = 4;
  TEXC[key] = t; return t;
}
const HAVE = ['remy', 'bryce', 'shannon', 'leonard', 'josh', 'lewis', 'sophie', 'brian', 'megan', 'james', 'david', 'tjun', 'tmax', 'tdre', 'tkofi', 'tleo', 'ttae', 'tray', 'tyuna', 'tsol', 'tzion', 'tmina', 'tkai', 'tcoach']; // assets/models 에 있는 것
// 옷과 몸이 한 장의 그림(텍스처)으로 합쳐진 모델: 옷 색 픽셀을 찾아 팀 색으로 바꾼다
//  hue: 이 색상 범위(도)인 픽셀 / dark: 채도·밝기가 낮은(검은 옷) 픽셀. split보다 밝으면 상의(main), 어두우면 하의(dark)
const RECOLOR = { lewis: { hue: [165, 265], sMin: 0.05, split: 0.4, alsoDark: { cMax: 0.1, vMax: 0.42 } }, james: { dark: true, cMax: 0.08, vMax: 0.36, split: -1 } };
const TEXC = {};
const HIDE = { james: /body1/ }; // 한 메시에 섞여 이름이 없는 소품(코피 모델의 모자·헤드폰): 재료 이름으로 숨김
function recolorMap(name, map, T) {
  const R = RECOLOR[name], key = name + '|' + map.uuid + '|' + T.main + T.dark;
  if (TEXC[key]) return TEXC[key];
  const img = map.image, w = img.width, h = img.height, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, w, h), p = d.data;
  const A = new Color(T.main), Bc = new Color(T.dark); A.convertLinearToSRGB && 0;
  const ca = [parseInt(T.main.slice(1, 3), 16), parseInt(T.main.slice(3, 5), 16), parseInt(T.main.slice(5, 7), 16)], cb = [parseInt(T.dark.slice(1, 3), 16), parseInt(T.dark.slice(3, 5), 16), parseInt(T.dark.slice(5, 7), 16)];
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i] / 255, g = p[i + 1] / 255, b = p[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dl = mx - mn;
    const sat = dl === 0 ? 0 : dl / (1 - Math.abs(2 * l - 1));
    let hit = false;
    if (R.hue) { let hh = 0; if (dl) { hh = mx === r ? ((g - b) / dl) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4; hh = (hh * 60 + 360) % 360; } hit = (sat >= R.sMin && hh >= R.hue[0] && hh <= R.hue[1]) || (R.alsoDark && dl <= R.alsoDark.cMax && mx <= R.alsoDark.vMax); }
    else if (R.dark) hit = dl <= R.cMax && mx <= R.vMax; // 거의 무채색에 어두운 픽셀(검은 옷). 갈색 피부는 색 차이가 커서 빠짐
    if (!hit) continue;
    const col = l > R.split ? ca : cb, k = R.dark ? 0.6 + l * 2.2 : 0.45 + l * 1.0; // 원래 명암(주름)은 남기고 색만 바꿈
    p[i] = Math.min(255, col[0] * k); p[i + 1] = Math.min(255, col[1] * k); p[i + 2] = Math.min(255, col[2] * k);
  }
  x.putImageData(d, 0, 0);
  const t = new CanvasTexture(c); t.flipY = map.flipY; t.colorSpace = SRGBColorSpace; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.channel = map.channel || 0;
  t.userData.src = img; // 얼굴은 원래 그림으로 되돌릴 수 있게
  TEXC[key] = t; return t;
}
const BASE = {}, LOAD = {}; // 이름 → 불러온 gltf.scene(원본, 복제해서 씀) / 불러오는 중
let loader = null;
function modelName(look) { const m = MODEL_OF[look] || 'remy'; return HAVE.indexOf(m) >= 0 ? m : (FALLBACK[look] || 'remy'); }
// 모델은 게임 전용 형식(assets/models/<id>.hdm, tools/pack-models.js)으로만 배포한다: 받아서 풀어 GLTF로 읽음
function seedOf(name) { let h = 2166136261; for (const c of 'hoopduel:' + name) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) || 1; }
function unmix(u8, name) {
  let s = seedOf(name); const out = new Uint8Array(u8.length);
  for (let i = 0; i < u8.length; i++) { if ((i & 3) === 0) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; } out[i] = u8[i] ^ ((s >>> ((i & 3) * 8)) & 255); }
  return out.buffer;
}
function loadModel(n) { // 경기에 나오는 선수 것만 그때 불러온다. 파일이 없거나 실패하면 코드로 만든 3D 선수로 그림
  if (LOAD[n]) return; LOAD[n] = true;
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  const id = (seedOf('file:' + n) >>> 0).toString(36);
  fetch('assets/models/' + id + '.hdm?v=4').then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((ab) => {
    const u = new Uint8Array(ab); if (String.fromCharCode(u[0], u[1], u[2], u[3]) !== 'HDM2') throw new Error('bad');
    loader.parse(unpack(inflateSync(new Uint8Array(unmix(u.subarray(4), n)))), '', (g) => { BASE[n] = g.scene; }, () => { BASE[n] = null; });
  }).catch(() => { BASE[n] = null; setTimeout(() => { LOAD[n] = false; }, 15000); }); // 잠깐 끊긴 것일 수 있으니 15초 뒤에는 다시 받아 본다
}
// 모델 준비 상태: ok(그릴 수 있음) / wait(받는 중, 안 받았으면 지금 시작) / fail(파일이 없거나 실패)
function has(look) { return !!LOAD[modelName(look)]; } // 이미 받았거나 받는 중(새로 받기 시작하지 않음)
function state(look) { const n = modelName(look); loadModel(n); return BASE[n] ? 'ok' : BASE[n] === null ? 'fail' : 'wait'; }
const boneKey = (n) => n.replace(/^mixamorig\d*:?/, '');
function hexMul(hex, k) { const c = new Color(hex); c.multiplyScalar(k); return c; }
function buildModel(ch, T) {
  const base = BASE[modelName(ch.__key)]; if (!base) return null;
  const G = cloneSkinned(base), B = {};
  G.traverse((o) => {
    if (o.isBone) B[boneKey(o.name)] = o;
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    if (TRIPO[modelName(ch.__key)]) { o.material = o.material.clone(); if (o.material.map && o.material.map.image) o.material.map = tripoMap(modelName(ch.__key), o.material.map, T); return; }
    const n = (o.name + ' ' + (o.material.name || '')).toLowerCase(), m = o.material.clone(); o.material = m;
    const mname = modelName(ch.__key);
    if (RECOLOR[mname] && m.map && m.map.image && /body/.test(n) && !/lash/.test(n)) m.map = recolorMap(mname, m.map, T);
    if (/collar|trim/.test(n)) { m.map = null; m.color = new Color(T.trim); m.roughness = 0.7; }               // 깃·테두리
    else if (/top|shirt|sweater|hood|jacket|tee|polo|coat|vest|sweat|suit|cloth/.test(n)) { m.map = null; m.color = new Color(T.main); m.roughness = 0.72; } // 상의: 팀 색 + 원래 주름
    else if (/bottom|short|pant|jean|trouser|jogger|belt/.test(n)) { m.map = null; m.color = new Color(T.dark); m.roughness = 0.75; }  // 하의
    else if (/glass|cap|hat|headphone|helmet|mask/.test(n) || (HIDE[mname] && HIDE[mname].test(n))) { o.visible = false; }                                // 원래 모자·안경·헤드폰은 숨김(선수 소품을 따로 씀)
    else if (/shoe|sneaker/.test(n)) { m.map = null; m.color = new Color(T.shoe); m.roughness = 0.4; }
    else if (/sock/.test(n)) { m.map = null; m.color = new Color('#f2f2f4'); }
    else if (/hair|lash|brow/.test(n)) { m.color = hexMul(ch.hair, 2.2); if (/lash/.test(n)) { m.color = new Color('#2a1c14'); m.transparent = true; m.alphaTest = 0.35; m.depthWrite = false; if (mname === 'remy') o.visible = false; /* Remy 속눈썹은 투명도가 없어 검은 테처럼 보임 */ } if (ch.style === 'bald' && /hair/.test(n) && !/lash/.test(n)) o.visible = false; }
    else if (/body|eye/.test(n) && !/eye(?!lash)/.test(n) && !RECOLOR[mname]) { m.color = skinTint(ch.skin); m.roughness = 0.56; }
  });
  if (!TRIPO[modelName(ch.__key)]) {
  athleteBody(G, B, ch.__key, ch); // 농구선수 비율(긴 팔다리·넓은 어깨·작은 머리)
  dressUp(G, B, ch);
  // 유니폼 무늬: 등번호·팀 이름·옆줄·테두리
  const isTop = (n) => !/collar|trim/.test(n) && /top|shirt|sweater|hood|jacket|tee|polo|coat|vest|sweat|suit|cloth/.test(n), isBot = (n) => /bottom|short|pant|jean|trouser|jogger/.test(n);
  paintKit(modelName(ch.__key), ch.__key, G, B, ch, T, isTop, isBot, !!RECOLOR[modelName(ch.__key)]);
  }
  toonify(G, ch);
  const rest = {}; for (const k in B) rest[k] = B[k].quaternion.clone();
  scene.add(G);
  // 다리 길이(엉덩이→발목)로 크기 맞추기
  G.updateMatrixWorld(true);
  const p = (k) => B[k].getWorldPosition(new Vector3());
  let legLen = p('LeftUpLeg').distanceTo(p('LeftLeg')) + p('LeftLeg').distanceTo(p('LeftFoot'));
  const tripo = !!TRIPO[modelName(ch.__key)]; if (tripo) legLen = (p('HeadTop_End').y - p('LeftFoot').y) * 0.477; // 머리가 큰 선수(미나)도 키가 맞게: 다리 대신 전체 키로 맞춤(0.477 = 준호의 다리/키)
  return { G, B, rest, legLen, real: true, tripo };
}
// ── 선수 개성: 2D 그림의 머리 모양·수염·소품을 사람 모델 머리(Head 뼈)에 붙인다 ──
//  Head 뼈 기준: +Y = 정수리 쪽, +Z = 얼굴 앞쪽. 크기는 Head→HeadTop_End 길이(hl)로 맞춤
const HAIR_REPLACE = { mohawk: 1, afro: 1, dreads: 1, bald: 1, curly: 1, spiky: 1, buzz: 1 }; // 원래 머리카락을 숨기고 새로 붙이는 모양
function dressUp(G, B, ch) {
  const H = B.Head, top = B.HeadTop_End; if (!H || !top) return;
  // 실제 모델에서 머리 크기·방향을 잰다(뼈마다 축·단위가 달라서): Head 뼈 공간에서 정수리 쪽 = up, 얼굴 쪽 = +Z
  G.updateMatrixWorld(true);
  const tl = H.worldToLocal(top.getWorldPosition(new Vector3())), hl = tl.length(), upL = tl.clone().normalize();
  const fwL = new Vector3(0, 0, 1).addScaledVector(upL, -upL.z).normalize(), sdL = new Vector3().crossVectors(upL, fwL).normalize();
  const PV = new Group(); PV.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(sdL, upL, fwL)); PV.position.copy(upL).multiplyScalar(hl * 0.5); H.add(PV);
  const R = hl * 0.5;
  if (HAIR_REPLACE[ch.style]) G.traverse((o) => { if (o.isMesh && /hair/i.test(o.name + ' ' + (o.material.name || '')) && !/lash/i.test(o.name)) o.visible = false; }); // 속눈썹(재료 이름이 hair인 모델도 있음)은 남김
  // [사용자 피드백] "머리카락 디테일, 선수마다 이목구비 개성" → 가닥 머리카락·눈썹·수염·소품, 얼굴형·눈 모양 (look3d.js)
  decorateHead(modelName(ch.__key), ch.__key, G, B, PV, R, ch);
  const gear = ch.gear || {};
  if (gear.chain && B.Neck) { const c = new Mesh(GEO.torus, new MeshStandardMaterial({ color: new Color(gear.chain), metalness: 1, roughness: 0.25 })); const nl = B.Head.position.length(); c.position.set(0, -nl * 0.2, nl * 0.25); c.scale.set(nl * 1.3, nl * 1.3, nl * 2); c.rotation.x = Math.PI / 2 - 0.6; c.castShadow = true; B.Neck.add(c); }
}
// ── 만화풍 ── [사용자 피드백 2026-12-20] "미화… 너무 직설적이게 생김" → "만화풍으로 해 줘"
//  재료를 단계 명암(툰)으로 바꾸고, 몸 둘레에 외곽선(뒤집은 껍질)을 그린다
let GRAD = null;
function gradTex() {
  if (GRAD) return GRAD;
  const v = [160, 255] /* [사용자 피드백] "슬램덩크 느낌" → 90년대 스포츠 만화처럼 명암 두 단계(그늘/밝음) */, d = new Uint8Array(v.length * 4); v.forEach((x, i) => d.set([x, x, x, 255], i * 4));
  GRAD = new DataTexture(d, v.length, 1, RGBAFormat); GRAD.minFilter = GRAD.magFilter = NearestFilter; GRAD.generateMipmaps = false; GRAD.needsUpdate = true; return GRAD;
}
function toonOf(m, hair) {
  if (!m || m.isMeshToonMaterial || (m.transparent && m.opacity < 0.9) || m.metalness > 0.5) return m; // 유리·금속(안경알·목걸이)은 그대로
  const t = new MeshToonMaterial({ color: m.color ? m.color.clone() : new Color(1, 1, 1), map: m.map || null, gradientMap: gradTex(), vertexColors: !!m.vertexColors,
    transparent: m.transparent, alphaTest: m.alphaTest, depthWrite: m.depthWrite, side: m.side, alphaMap: m.alphaMap || null });
  t.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec3 vd = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition); float rf = 1.0 - max(dot(normal, vd), 0.0); float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); totalEmissiveRadiance += diffuseColor.rgb * (0.03 + 0.22 * (1.0 - smoothstep(0.08, 0.45, lum)) + smoothstep(0.55, 0.8, rf) * 0.22) + vec3(smoothstep(0.7, 0.88, rf) * 0.06); }'); }; // 바탕을 살짝 밝히고 윤곽 안쪽에 빛 테두리(게임 캐릭터처럼 또렷하게)
  if (hair) { // 만화 머리카락: 결 무늬 없이 단색(투명도만 남김) + 위쪽에 반짝이는 광택 띠
    const base = t.onBeforeCompile;
    t.onBeforeCompile = (sh) => { base(sh); sh.fragmentShader = sh.fragmentShader.replace('0.03 + 0.22 * (1.0 - smoothstep(0.08, 0.45, lum))', '0.0').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = diffuse;').replace('#include <lights_fragment_begin>', '{ float ring = smoothstep(0.3, 0.45, normal.y) * (1.0 - smoothstep(0.6, 0.75, normal.y)) * smoothstep(0.05, 0.35, normal.z); totalEmissiveRadiance += vec3(0.9, 0.93, 1.0) * ring * 0.22; }\n#include <lights_fragment_begin>'); };
    t.customProgramCacheKey = () => 'toonhair';
  } else t.customProgramCacheKey = () => 'toonrim';
  t.name = m.name; return t;
}
const OLM = {};
function outlineMat(w) {
  const k = Math.round(w * 1000); if (OLM[k]) return OLM[k];
  const m = new MeshBasicMaterial({ color: new Color('#140c0c'), side: BackSide });
  m.onBeforeCompile = (sh) => { sh.uniforms.uOut = { value: w }; sh.vertexShader = 'uniform float uOut;\n' + sh.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n#ifdef USE_SKINNING\ntransformed += normalize(objectNormal) * uOut;\n#endif').replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z += 0.008 * gl_Position.w;'); }; // 껍질을 조금 뒤로 밀어 얼굴 안쪽(코·입)엔 선이 안 비치고 바깥 윤곽만 남게
  m.customProgramCacheKey = () => 'ol' + k; return (OLM[k] = m);
}
function toonify(G, ch) {
  const outs = [];
  G.traverse((o) => {
    if (!o.isMesh) return;
    const nm0 = (o.name + ' ' + (o.material.name || '')).toLowerCase(), hair = (!!o.userData.hair || (/hair/.test(nm0) && !/lash/.test(nm0))) && !(ch && o.userData.hair && /afro|curly|dreads/.test(ch.style)); // 아프로·곱슬·드레드는 가닥 결을 살려 둠(단색이면 헬멧처럼 보임)
    o.material = Array.isArray(o.material) ? o.material.map((m) => toonOf(m, hair)) : toonOf(o.material, hair);
    if (hair && !o.userData.hair && ch && !Array.isArray(o.material) && o.material.isMeshToonMaterial) o.material.color = new Color(ch.hair).multiplyScalar(0.55); // 모델 머리카락: 결 그림 없이 선수 머리색
    if (!o.isSkinnedMesh || !o.visible) return;
    const n = (o.name + ' ' + (o.material.name || '')).toLowerCase(); if (/lash|eye|teeth|tongue|brow/.test(n) || o.material.transparent) return;
    outs.push(o);
  });
  let maxR = 0; for (const o of outs) { o.geometry.computeBoundingSphere(); maxR = Math.max(maxR, o.geometry.boundingSphere.radius); }
  for (const o of outs) {
    if (o.geometry.boundingSphere.radius < maxR * 0.2) continue;
    const ol = new SkinnedMesh(o.geometry, outlineMat(maxR * 0.0062)); ol.bind(o.skeleton, o.bindMatrix); ol.bindMode = o.bindMode;
    ol.position.copy(o.position); ol.quaternion.copy(o.quaternion); ol.scale.copy(o.scale); ol.frustumCulled = false; ol.castShadow = false; ol.renderOrder = -1;
    o.parent.add(ol);
  }
}
// 모델 피부(밝은 편)를 선수 피부색 쪽으로 물들이는 곱셈 색
function skinTint(hex) { const c = new Color(hex), base = new Color('#e6b48e'); return new Color(Math.min(1.25, c.r / base.r), Math.min(1.25, c.g / base.g), Math.min(1.25, c.b / base.b)); }

const qA = new Quaternion(), qB = new Quaternion(), qC = new Quaternion(), vA = new Vector3(), vB = new Vector3();
// 뼈 bone을 돌려서 bone→child 방향이 want(월드)가 되게
function aim(bone, child, want) {
  if (!bone || !child || want.lengthSq() < 1e-6) return;
  bone.getWorldPosition(vA); child.getWorldPosition(vB); vB.sub(vA).normalize();
  qA.setFromUnitVectors(vB, want.clone().normalize());
  bone.getWorldQuaternion(qB); qA.multiply(qB);                 // 새 월드 회전
  bone.parent.getWorldQuaternion(qC).invert();
  bone.quaternion.copy(qC.multiply(qA));
  bone.updateMatrixWorld(true);
}
const SMOOTH = ['Hips', 'Spine2', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
function poseModel(F, J0, dtIn, opt) {
  opt = opt || {};
  let J = J0;
  // 2D 관절은 옆에서 본 그림이다: 화면 가로(진행 방향) 성분 → 몸의 앞뒤 방향, 세로 → 위아래.
  // (화면 평면 그대로 쓰면 몸이 비스듬히 서 있어서 팔다리가 옆으로 벌어지고 다리가 꼬였다)
  const B = F.B, f = J.f;
  const face = opt.face || f; // 도는 동안 2D 그림은 좌우가 뒤집히지만(f) 3D는 spin으로 돌므로, 보는 방향은 그대로 둔다
  const turn = 0.5, yawT = Math.atan2(face * Math.cos(turn), Math.sin(turn)) + (opt.spin || 0) * Math.PI * 2; // 스핀 무브: 몸을 한 바퀴
  // [사용자 피드백] "자세가 팔딱거림" → 2D 자세가 순간적으로 바뀌어도 3D는 직전 자세에서 짧게(약 0.07~0.1초) 따라간다
  const now = performance.now(), dtS = dtIn != null ? dtIn : F.lastT ? (now - F.lastT) / 1000 : 1; F.lastT = now; // 게임이 준 프레임 시간(없으면 실제 시계)
  const fresh = !(dtS < 0.12) || !!opt.fast; // [사용자 피드백] "대시 모션이 안 보임" → 대시·스핀처럼 짧고 빠른 동작은 부드럽게 늦추지 않고 그대로
  if (F.yaw == null || fresh) F.yaw = yawT; else { const dy = Math.atan2(Math.sin(yawT - F.yaw), Math.cos(yawT - F.yaw)); F.yaw += dy * (1 - Math.exp(-dtS * 12)); }
  const yaw = F.yaw;
  const FWD = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)), LEFT = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)); // 모델의 앞, 모델의 왼쪽
  // [사용자 피드백] "자세가 쭈그려 앉은 것 같다" → 2D 그림은 서 있어도 무릎이 56도쯤 굽어 있다.
  //  3D에서는 엉덩이→발목 거리를 1.13배(최대 거의 곧게)로 늘리고 무릎은 몸 앞쪽으로 다시 계산한다.
  const LEG = 60 * J.scale, Jx = Object.assign({}, J);
  for (const k of ['N', 'F']) {
    const h = J['hp' + k], a = J['an' + k]; let vx = a[0] - h[0], vy = a[1] - h[1]; const L = Math.hypot(vx, vy) || 1;
    const want = Math.min(LEG * 0.985, L * (J0.legK || 1.2)); /* legK: 슛에서 무릎을 일부러 굽힐 때 1 */ // [사용자 피드백] "아직 구부정" → 1.13 → 1.2(수비 자세도 덜 주저앉게)
    vx *= want / L; vy *= want / L; // [2026-12-28] 이 줄이 윗줄 주석에 묻혀 빠져 있었다
    const hgt = Math.sqrt(Math.max(0, LEG * LEG / 4 - want * want / 4)); let px = -vy / want, py = vx / want; if (px * f < 0) { px = -px; py = -py; }
    Jx['an' + k] = [h[0] + vx, h[1] + vy]; Jx['kn' + k] = [h[0] + vx / 2 + px * hgt, h[1] + vy / 2 + py * hgt];
  }
  J = Jx;
  const d = (a, b, out) => { const dx = (J[b][0] - J[a][0]) * f, dy = -(J[b][1] - J[a][1]); const v = FWD.clone().multiplyScalar(dx).addScaledVector(UP, dy); if (out) v.addScaledVector(LEFT, out * Math.hypot(dx, dy)); return v; };
  for (const k in F.rest) B[k].quaternion.copy(F.rest[k]);
  const G = F.G, s = (J.scale * (30 + 30) * 1.0) / F.legLen; // 2D 다리 길이(L1+L2)×배율에 맞춤
  const wk = F.tripo ? 1 : J.WK; G.scale.set(s * wk, s, s * wk); // Tripo 모델은 체격이 이미 들어 있음
  G.position.set(0, 0, 0);
  G.quaternion.setFromAxisAngle(UP, yaw); // 모델 정면(+Z)을 진행 방향 쪽으로, 카메라 쪽으로 조금
  G.updateMatrixWorld(true);
  // 몸통 기울기: 엉덩이→목 방향. 2D의 앞숙임을 그대로 따르면 구부정해 보여서 3D는 더 곧게 세우고(35%),
  //  가슴(Spine2)은 한 번 더 세워 등이 굽지 않게, 목·머리는 앞으로 빠지지 않게 위쪽으로
  const ub = J0.spin ? 0 : 1 - (J0.bend || 0); // 공중에서 뒤집을 때도 세우지 않음(몸이 접혔다)
  const spC = Math.cos(J0.spin || 0), spS = Math.sin(J0.spin || 0); // bend: 세리머니에서 엎드리거나 고개를 푹 숙일 때는 곧게 세우지 않음
  const tdir = d('hip', 'neck').normalize().lerp(UP, 0.35 * ub).normalize();
  aim(B.Hips, B.Neck, tdir);
  if (B.Spine2) aim(B.Spine2, B.Neck, tdir.clone().lerp(UP, 0.45 * ub).normalize());
  aim(B.Neck, B.Head, d('neck', 'head').normalize().lerp(UP, 0.55 * ub).normalize());
  if (B.Head) { // 얼굴은 카메라 쪽으로 조금 더, 고개 기울기
    B.Head.getWorldQuaternion(qB);
    qA.setFromAxisAngle(new Vector3(0, 0, 1), -J.headAng * 0.6); qA.multiply(qB);
    qC.setFromAxisAngle(UP, -f * 0.35); qC.multiply(qA);
    B.Head.parent.getWorldQuaternion(qA).invert(); B.Head.quaternion.copy(qA.multiply(qC)); B.Head.updateMatrixWorld(true);
  }
  // 팔다리: 앞쪽(카메라 쪽)은 진행 방향 오른쪽 몸(f>0이면 Right)
  const near = face > 0 ? 'Right' : 'Left', far = face > 0 ? 'Left' : 'Right';
  for (const [side, k] of [[near, 'N'], [far, 'F']]) {
    const o = side === 'Left' ? 1 : -1; // 몸 바깥쪽(왼팔은 모델 왼쪽으로)
    aim(B[side + 'Arm'], B[side + 'ForeArm'], d('sh' + k, 'el' + k, (0.22 + (J0.outU || 0)) * o));
    aim(B[side + 'ForeArm'], B[side + 'Hand'], d('el' + k, 'ha' + k, (0.08 + (J0.outF || 0)) * o));
    const wr = J0['wr' + k]; // 손목 꺾기(+ 앞으로, − 뒤로 젖힘): 팔뚝 방향을 앞뒤로 돌린 쪽으로 손을 향하게
    if (wr && B[side + 'Hand'] && B[side + 'HandMiddle1']) { B[side + 'ForeArm'].getWorldPosition(vA); const fd = B[side + 'Hand'].getWorldPosition(new Vector3()).sub(vA).normalize().applyAxisAngle(LEFT, wr); aim(B[side + 'Hand'], B[side + 'HandMiddle1'], fd); }
    aim(B[side + 'UpLeg'], B[side + 'Leg'], d('hp' + k, 'kn' + k, 0.1 * o));
    aim(B[side + 'Leg'], B[side + 'Foot'], d('kn' + k, 'an' + k, 0.04 * o));
    const toe = (J['toe' + k] || 0) * f, tx = Math.cos(toe), ty = Math.sin(toe) + 0.2; /* 2D 각도는 왼쪽을 볼 때 부호가 뒤집혀 있다 */ aim(B[side + 'Foot'], B[side + 'ToeBase'], FWD.clone().multiplyScalar(tx * spC - ty * spS).addScaledVector(UP, -(tx * spS + ty * spC)).addScaledVector(LEFT, 0.12 * o));
  }
  // 뼈 회전 이어 붙이기(팔은 빠르게, 몸통·다리는 조금 천천히)
  F.pq = F.pq || {};
  const kArm = 1 - Math.exp(-dtS * 24), kBody = 1 - Math.exp(-dtS * 15);
  for (const bk of SMOOTH) { const b = B[bk]; if (!b) continue; const prev = F.pq[bk]; if (prev && !fresh) { const t = b.quaternion.clone(); b.quaternion.copy(prev).slerp(t, /Arm|Hand/.test(bk) ? kArm : kBody); } F.pq[bk] = (prev || new Quaternion()).copy(b.quaternion); }
  // 자리 맞추기: 엉덩이를 2D 엉덩이 위치로, 그다음 낮은 쪽 발목을 2D 발목 높이에
  G.updateMatrixWorld(true);
  B.Hips.getWorldPosition(vA); const tgt = W3(J.hip);
  G.position.add(new Vector3(tgt.x - vA.x, tgt.y - vA.y, 0)); G.updateMatrixWorld(true);
  const fy = Math.min(B.LeftFoot.getWorldPosition(vA).y, B.RightFoot.getWorldPosition(vB).y), ty = Math.min(-J0.anN[1], -J0.anF[1]);
  G.position.y += ty - fy; G.updateMatrixWorld(true);
  const palm = (side) => { const h = B[side + 'Hand'], m = B[side + 'HandMiddle1']; if (!h) return null; const p = h.getWorldPosition(new Vector3()); if (m) p.lerp(m.getWorldPosition(new Vector3()), 0.55); return p; };
  return { N: palm(near), F: palm(far) };
}

// ── 공개: 선수 한 명을 그려서 { canvas, x, y, w, h }(논리 좌표 상자) 돌려주기 ──
// 자동 화질: 실제 프레임 간격(중앙값)이 느리면 3D 해상도를 낮추고, 여유가 생기면 다시 올림
let QS = 1, lastF = 0, ftimes = [];
function autoQuality() {
  const now = performance.now(); if (lastF) { const d = now - lastF; if (d < 120) ftimes.push(d); } lastF = now;
  if (ftimes.length >= 90) { ftimes.sort((a, b) => a - b); const med = ftimes[45]; if (med > 21 && QS > 0.6) QS = +(QS - 0.15).toFixed(2); else if (med < 17.6 && QS < 1) QS = Math.min(1, +(QS + 0.05).toFixed(2)); ftimes = []; }
}
const pixK = (k) => Math.max(0.6, Math.min(KMAX, k || 1) * QS); // 3D 해상도 배율: 화면 배율이 커도 1.5까지
function renderPlayer(idx, J, T, ball, opt) {
  if (!renderer && !init()) return null;
  if (idx === 0) autoQuality();
  const K = pixK(opt.K);
  const pw = Math.round(BOX_W * K), ph = Math.round(BOX_H * K);
  const ox = idx === 1 ? SLOT : 0;
  renderer.setViewport(ox, 0, pw, ph); renderer.setScissor(ox, 0, pw, ph); renderer.setScissorTest(true);
  const kitKey = J.look + '|' + T.main + T.dark + T.trim + T.shoe;
  const mn = modelName(J.look); if (opt.real !== false) loadModel(mn);
  const useReal = opt.real !== false && BASE[mn];
  const fk = (useReal ? 'R|' : 'P|') + kitKey;
  if (!figs[fk]) { J.ch.__key = J.look; figs[fk] = useReal ? buildModel(J.ch, T) : build(J.ch, T); }
  for (const k in figs) if (figs[k]) figs[k].G.visible = false;
  const F = figs[fk]; F.G.visible = true;
  let hand = null;
  if (F.real) hand = poseModel(F, J, opt.dt, opt); else pose(F, J);
  // 공
  ensureBall();
  BALL.visible = !!ball;
  if (ball && hand && hand.N) {
    // [사용자 피드백] "공이 선수 손에 좀 더 잘 붙게" → 2D에서 공이 손에 닿아 있으면(들기·슛 자세) 3D 손바닥에 붙이고,
    //  드리블처럼 떨어져 있으면 3D 손바닥에서 2D와 같은 거리만큼 떨어뜨린다(공이 손을 따라다님)
    const R = 15.5, dN = Math.hypot(ball.at[0] - J.haN[0], ball.at[1] - J.haN[1]), dF = Math.hypot(ball.at[0] - J.haF[0], ball.at[1] - J.haF[1]);
    const H = dF < dN && hand.F ? hand.F : hand.N, h2 = dF < dN ? J.haF : J.haN, dd = Math.min(dN, dF);
    if (dN < R * 2.2 && dF < R * 2.2 && hand.F) { // 두 손으로 잡음: 두 손바닥 가운데
      vA.copy(hand.N).add(hand.F).multiplyScalar(0.5);
      const away = new Vector3(ball.at[0] - (J.haN[0] + J.haF[0]) / 2, -(ball.at[1] - (J.haN[1] + J.haF[1]) / 2), 0); if (away.lengthSq() > 1) away.normalize().multiplyScalar(R * 0.55); vA.add(away);
    } else if (dd < R * 1.9) { // 한 손으로 받침: 손바닥에서 2D 방향으로 공 반지름만큼
      const dir = new Vector3(ball.at[0] - h2[0], -(ball.at[1] - h2[1]), 0); if (dir.lengthSq() < 0.01) dir.set(0, 1, 0); dir.normalize();
      vA.copy(H).addScaledVector(dir, R * 0.76);
    } else { // 드리블 등: 손바닥에서 2D와 같은 거리만큼
      vA.copy(H).add(new Vector3(ball.at[0] - h2[0], -(ball.at[1] - h2[1]), 0));
    }
    BALL.position.set(vA.x, vA.y, ball.behind ? vA.z - R * 0.8 : Math.max(vA.z, H.z) + R * 0.35);
    BALL.scale.setScalar(R); BALL.rotation.set(0.3, ball.ang * 0.7, -ball.ang);
  } else if (ball) { BALL.position.set(ball.at[0], -ball.at[1], ball.behind ? -16 * J.scale : 14 * J.scale); BALL.scale.setScalar(15.5); BALL.rotation.set(0.3, ball.ang * 0.7, -ball.ang); }
  // 상자: 발 위쪽으로 선수 몸 전체가 들어가게
  const bx = J.x - BOX_W / 2, by = J.feet - BOX_H + 30;
  cam.left = bx; cam.right = bx + BOX_W; cam.top = -by; cam.bottom = -(by + BOX_H); cam.updateProjectionMatrix();
  const cx = J.x, cy = -(J.feet - 110);
  key.position.set(cx + J.f * 260, cy + 420, 520); key.target.position.set(cx, cy, 0);
  fill.position.set(cx + J.f * 120, cy + 140, 900); fill.target.position.set(cx, cy, 0);
  const L = (opt.light || '255,250,235').split(',').map((v) => +v / 255);
  rim.color.setRGB(L[0], L[1], L[2]); rim.intensity = 2.2; rim.position.set(cx - J.f * 400, cy + 200, -380); rim.target.position.set(cx, cy, 0);
  hemi.color.setRGB(0.75 + L[0] * 0.25, 0.75 + L[1] * 0.25, 0.75 + L[2] * 0.25);
  renderer.render(scene, cam);
  return { canvas: cvs, sx: ox, sy: cvs.height - ph, sw: pw, sh: ph, x: bx, y: by, w: BOX_W, h: BOX_H, ball: ball ? [BALL.position.x, -BALL.position.y] : null };
}
function ensureBall() { if (!BALL) { BALL = mesh(new SphereGeometry(1, 32, 24), new MeshPhysicalMaterial({ map: ballTex(), roughness: 0.62, clearcoat: 0.15 })); scene.add(BALL); } }
// ── 날아가는 공도 3D로: [사용자 피드백] "공이 2D랑 3D를 왔다갔다 함" → 손을 떠난 공도 같은 3D 공으로 그린다 ──
//  캔버스 왼쪽 아래 작은 칸에만 그려서 { canvas, sx, sy, sw, sh(원본 칸), x, y, w, h(화면 자리) } 돌려줌
function renderBall(x, y, ang, opt) {
  if (!renderer && !init()) return null;
  const K = pixK(opt && opt.K);
  ensureBall();
  for (const k in figs) if (figs[k]) figs[k].G.visible = false;
  const R = 15.5, half = R * 1.3, px = Math.ceil(half * 2 * K);
  BALL.visible = true; BALL.position.set(x, -y, 0); BALL.scale.setScalar(R); BALL.rotation.set(0.3, ang * 0.7, -ang);
  cam.left = x - half; cam.right = x + half; cam.top = -y + half; cam.bottom = -y - half; cam.updateProjectionMatrix();
  key.position.set(x + 260, -y + 420, 520); key.target.position.set(x, -y, 0);
  const L = ((opt && opt.light) || '255,250,235').split(',').map((v) => +v / 255);
  rim.color.setRGB(L[0], L[1], L[2]); rim.position.set(x - 400, -y + 200, -380); rim.target.position.set(x, -y, 0);
  renderer.setViewport(SLOT * 2, 0, px, px); renderer.setScissor(SLOT * 2, 0, px, px); renderer.setScissorTest(true);
  renderer.render(scene, cam);
  renderer.setScissorTest(false);
  return { canvas: cvs, sx: SLOT * 2, sy: cvs.height - px, sw: px, sh: px, x: x - half, y: y - half, w: half * 2, h: half * 2 };
}

// ── 얼굴 사진(점수판·메뉴용): 사람 모델 머리를 3/4 정면에서 한 번 찍어 캔버스로 보관 ──
// [사용자 피드백] "캐릭터를 바꾸면 점수판 얼굴도 바꾸면 좋겠다"
const SHOTS = {};
function portrait(look, T, size, zoom) {
  size = size || 256; zoom = zoom || 1;
  const sk = look + '|' + (T ? T.main + T.dark : '') + '|' + size + '|' + zoom;
  if (SHOTS[sk]) return SHOTS[sk];
  if (!renderer && !init()) return null;
  const mn = modelName(look); loadModel(mn); if (!BASE[mn]) return null;
  const ch = Object.assign({}, (BB.Render && BB.AppR ? BB.AppR.CHARS : {})[look] || {}, { __key: look });
  if (!ch.skin) return null;
  const F = buildModel(ch, T || { main: '#ff7a1a', dark: '#c24d06', trim: '#fff3df', shoe: '#ff7a1a', sole: '#ffffff' }); if (!F) return null;
  for (const k in figs) if (figs[k]) figs[k].G.visible = false; if (BALL) BALL.visible = false;
  const G = F.G, B = F.B; G.visible = true; G.position.set(0, 0, 0); G.scale.setScalar(100 / F.legLen);
  G.quaternion.setFromAxisAngle(UP, 0.5); G.updateMatrixWorld(true);
  for (const side of ['Left', 'Right']) aim(B[side + 'Arm'], B[side + 'ForeArm'], new Vector3(0, -1, 0)); // 팔 내리기
  G.updateMatrixWorld(true);
  const hc = B.Head.getWorldPosition(new Vector3()), ht = B.HeadTop_End.getWorldPosition(new Vector3()), hh = hc.distanceTo(ht);
  const cx = hc.x, cy = hc.y + hh * (zoom < 1 ? 0.05 : 0.35), half = hh * 1.25 * zoom;
  const old = [cam.left, cam.right, cam.top, cam.bottom];
  cam.left = cx - half; cam.right = cx + half; cam.top = cy + half; cam.bottom = cy - half; cam.updateProjectionMatrix();
  key.position.set(cx + 200, cy + 300, 500); key.target.position.set(cx, cy, 0); fill.position.set(cx + 80, cy + 60, 700); fill.target.position.set(cx, cy, 0); rim.position.set(cx - 300, cy + 100, -300); rim.target.position.set(cx, cy, 0);
  const fits = size <= cvs.width && size <= cvs.height, RR = fits ? renderer : bigRenderer() || renderer, cv = RR.domElement, env = scene.environment; if (!fits) scene.environment = null;
  RR.setViewport(0, 0, size, size); RR.setScissor(0, 0, size, size); RR.setScissorTest(true);
  RR.render(scene, cam); scene.environment = env;
  const out = document.createElement('canvas'); out.width = out.height = size; out.getContext('2d').drawImage(cv, 0, cv.height - size, size, size, 0, 0, size, size);
  [cam.left, cam.right, cam.top, cam.bottom] = old; cam.updateProjectionMatrix();
  scene.remove(G); SHOTS[sk] = out; return out;
}
// ── 승리 세리머니: 원근 카메라로 선수·공·골대·무대를 한 장(투명 배경)에 그린다 ──
//  경기용 렌더러는 건드리지 않고 큰 그림 전용 렌더러(bigRenderer)로 한 번에 그린다
let HERO = null, pcam = null;
function heroProps() {
  const G = new Group(), hoop = new Group(), line = new MeshBasicMaterial({ color: new Color('#140c0c'), side: BackSide });
  const box = (w, h, d, c, x, y, z, ol) => { const m = new Mesh(new BoxGeometry(w, h, d), new MeshToonMaterial({ color: new Color(c), gradientMap: gradTex() })); m.position.set(x, y, z); hoop.add(m); if (ol) { const o = new Mesh(new BoxGeometry(w + ol, h + ol, d + ol), line); o.position.set(x, y, z); hoop.add(o); } return m; };
  box(5, 122, 186, '#eef2ff', 50, 62, 0, 5); box(1.5, 44, 62, '#ff5a2a', 46.6, 30, 0); box(1.6, 36, 54, '#eef2ff', 46.2, 30, 0); // 백보드 + 네모
  box(16, 7, 14, '#ff5a2a', 40, -1, 0, 3); box(90, 12, 14, '#3a3f66', 98, 40, 0, 4);
  const rim = new Mesh(new TorusGeometry(29, 2.6, 10, 40), new MeshToonMaterial({ color: new Color('#ff5a2a'), gradientMap: gradTex() })); rim.rotation.x = Math.PI / 2; hoop.add(rim);
  const ro = new Mesh(new TorusGeometry(29, 4.2, 10, 40), line); ro.rotation.x = Math.PI / 2; hoop.add(ro);
  const net = new Group(), nm = new MeshBasicMaterial({ color: new Color('#ffffff') }), N = 12, rows = 4;
  const at = (k, r) => { const a = (k / N) * Math.PI * 2, q = 27 - r * 3.4; return new Vector3(Math.cos(a) * q, -r * 12, Math.sin(a) * q); };
  for (let r = 0; r < rows; r++) for (let k = 0; k < N; k++) for (const s of [-0.5, 0.5]) { const p = at(k + (r % 2) * 0.5, r), q = at(k + (r % 2) * 0.5 + s, r + 1), d = q.clone().sub(p), m = new Mesh(new CylinderGeometry(0.75, 0.75, d.length(), 4, 1), nm); m.position.copy(p).add(q).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); net.add(m); }
  hoop.add(net); G.add(hoop);
  const stage = new Mesh(new CylinderGeometry(330, 350, 16, 64), new MeshToonMaterial({ color: new Color('#1b1d44'), gradientMap: gradTex() })); stage.position.y = -8.5; G.add(stage);
  const rings = [324, 210, 96].map((r) => { const m = new Mesh(new TorusGeometry(r, 2.4, 6, 90), new MeshBasicMaterial({ color: new Color('#ffffff') })); m.rotation.x = Math.PI / 2; m.position.y = 0.4; G.add(m); return m; });
  const shock = new Mesh(new TorusGeometry(1, 0.05, 6, 60), new MeshBasicMaterial({ color: new Color('#ffffff'), transparent: true, depthWrite: false })); shock.rotation.x = Math.PI / 2; G.add(shock);
  const mkSh = () => { const m = new Mesh(new SphereGeometry(1, 24, 8), new MeshBasicMaterial({ color: new Color('#000000'), transparent: true, opacity: 0.35, depthWrite: false })); G.add(m); return m; }, sh = mkSh(), sh2 = mkSh();
  G.visible = false; scene.add(G); return { G, hoop, net, stage, rings, shock, sh, sh2 };
}
// J: 관절(render.js joints, 원점 x·발 높이), S: { ball, ballAng, cam, spin, flip, hoop, hx, hit(꽂은 뒤 초) }
function hero(J, T, S) {
  if (!renderer && !init()) return null;
  const mn = modelName(J.look); loadModel(mn); if (!BASE[mn]) return null;
  if (!HERO) { HERO = heroProps(); pcam = new PerspectiveCamera(32, 16 / 9, 20, 4000); }
  const fk = 'R|' + J.look + '|' + T.main + T.dark + T.trim + T.shoe;
  if (!figs[fk]) { J.ch.__key = J.look; figs[fk] = buildModel(J.ch, T); }
  for (const k in figs) if (figs[k]) figs[k].G.visible = false;
  const F = figs[fk], G = F.G; G.visible = true;
  const hand = poseModel(F, J, 1, { spin: S.spin, fast: true }); F.pq = F.yaw = null; // 경기와 같은 모델을 쓰므로 이어 붙이기 값을 비운다(카운트다운에 움찔했다)
  if (S.flip) { // 공중제비: 엉덩이를 축으로 몸 전체를 뒤로 돌림
    const c = F.B.Hips.getWorldPosition(new Vector3()), q = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), S.flip * Math.PI * 2);
    G.position.sub(c).applyQuaternion(q).add(c); G.quaternion.premultiply(q); G.updateMatrixWorld(true);
    for (const k of ['N', 'F']) if (hand[k]) hand[k].sub(c).applyQuaternion(q).add(c);
  }
  // 공
  ensureBall(); BALL.visible = true; const R = 15.5, mid = new Vector3().copy(hand.N).add(hand.F).multiplyScalar(0.5), sh = F.B.Neck.getWorldPosition(new Vector3());
  const grip = (h) => h.clone().add(h.clone().sub(sh).normalize().multiplyScalar(R * 0.55)).add(new Vector3(0, 0, 4));
  const pos = (b) => b[0] === 'N' ? grip(hand.N) : b[0] === 'F' ? grip(hand.F) : b[0] === 'NF' ? grip(mid) : b[0] === 'S' ? hand.N.clone().add(new Vector3(2, R * 1.35, 0))
    : b[0] === 'W' ? new Vector3(J.x + Math.cos(b[1] * Math.PI * 2 + 0.4) * 38, -J.hip[1] + 18, Math.sin(b[1] * Math.PI * 2 + 0.4) * 38) : new Vector3(b[1], b[2], b[3] || 0);
  const bl = S.ball; if (bl.a[0] === 'W' && bl.b[0] === 'W') BALL.position.copy(pos(['W', bl.a[1] + (bl.b[1] - bl.a[1]) * bl.u])); else BALL.position.copy(pos(bl.a)).lerp(pos(bl.b), bl.u);
  BALL.scale.setScalar(R); BALL.rotation.set(0.3, S.ballAng, S.spinBall ? 0 : -S.ballAng * 0.6);
  // 진 선수
  const E = S.foe; let foeOn = false;
  if (E) {
    const n2 = modelName(E.J.look); loadModel(n2);
    if (BASE[n2]) {
      const k2 = 'R|' + E.J.look + '|' + E.T.main + E.T.dark + E.T.trim + E.T.shoe + (E.J.look + E.T.main === J.look + T.main ? '|foe' : '');
      if (!figs[k2]) { E.J.ch.__key = E.J.look; figs[k2] = buildModel(E.J.ch, E.T); }
      const F2 = figs[k2]; F2.G.visible = foeOn = true; poseModel(F2, E.J, 1, { spin: E.spin, fast: true }); F2.pq = F2.yaw = null; F2.G.position.z += E.z; F2.G.updateMatrixWorld(true);
    }
  }
  // 무대·골대
  const H = HERO; H.G.visible = true; H.hoop.visible = !!S.hoop; const rimY = 317;
  H.hoop.position.set(S.hx, rimY, 0); const k = S.hit >= 0 ? Math.exp(-S.hit * 4) : 0;
  H.hoop.rotation.z = -0.13 * k * Math.cos((S.hit || 0) * 26); H.net.scale.set(1 + 0.2 * k * Math.sin((S.hit || 0) * 30), 1 + 0.45 * k * Math.abs(Math.cos((S.hit || 0) * 16)), 1);
  H.rings.forEach((r, i) => r.material.color.set(i === 1 ? (T.trim || '#ffffff') : T.main)); H.stage.material.color.set(T.dark).multiplyScalar(0.35);
  H.shock.visible = S.hit >= 0 && S.hit < 0.7; if (H.shock.visible) { const q = 30 + S.hit * 620; H.shock.scale.set(q, q, 60); H.shock.position.set(S.hoop && S.hx < 200 ? S.hx : J.x, S.hoop ? rimY : 3, 0); H.shock.material.opacity = 1 - S.hit / 0.7; H.shock.rotation.x = Math.PI / 2; }
  H.sh.position.set(J.x, 0.6, 0); { const h = Math.max(0, -J.feet), q = 1 - Math.min(0.5, h / 400); H.sh.scale.set(40 * q, 0.5, 24 * q); H.sh.material.opacity = 0.42 * q; }
  H.sh2.visible = foeOn; if (foeOn) { const q = 1 - Math.min(0.5, Math.max(0, -E.J.feet) / 400); H.sh2.position.set(E.J.x, 0.6, E.z); H.sh2.scale.set(42 * q, 0.5, 26 * q); H.sh2.material.opacity = 0.42 * q; }
  // 카메라
  const [az, el, dist0, tx, ty] = S.cam, dist = dist0 * 0.8; pcam.position.set(tx + Math.sin(az) * Math.cos(el) * dist, Math.max(10, ty + Math.sin(el) * dist), Math.cos(az) * Math.cos(el) * dist); pcam.up.set(Math.sin(S.roll || 0), Math.cos(S.roll || 0), 0); pcam.lookAt(tx, ty, 0);
  const side = new Vector3().subVectors(pcam.position, new Vector3(tx, ty, 0)).normalize();
  key.position.set(tx + side.x * 400 + 260, ty + 420, side.z * 500 + 120); key.target.position.set(tx, ty, 0); fill.position.set(tx + side.x * 800, ty + 60, side.z * 800); fill.target.position.set(tx, ty, 0);
  rim.color.set('#ffffff'); rim.intensity = 1.5; const fi = fill.intensity, ki = key.intensity; fill.intensity = 0.35; key.intensity = 1.6; rim.position.set(tx - side.x * 400 - 200, ty + 260, -side.z * 400); rim.target.position.set(tx, ty, 0);
  const RR = bigRenderer(); if (!RR) return null;
  // 느린 컴퓨터: 최근 프레임 간격이 길면 그리는 크기를 줄임(캔버스 크기는 그대로, 왼쪽 아래 일부만 사용)
  const now = performance.now(), gap = now - heroLast; heroLast = now; if (gap < 200) { heroGap = heroGap * 0.85 + gap * 0.15; if (heroGap > 24 && heroK > 0.55) { heroK -= 0.15; heroGap = 16; } }
  const w = Math.round(BIG_W * heroK), h = Math.round(BIG_H * heroK), env = scene.environment;
  pcam.setViewOffset(w, h, (S.shift || 0) * w, 0, w, h);
  if (S.warm) { // 미리 준비: 셰이더를 뒤에서 나란히 컴파일하고(compileAsync), 다 되면 작게 한 번 그려 그림까지 GPU에 올린다
    // [버그 수정] 그냥 그려 두기만 하면 결과를 쓰기 전까지 GPU가 일을 미뤄서, 세리머니 첫 장면에서 1초 멈췄다
    scene.environment = null; H.shock.visible = true; const job = RR.compileAsync(scene, pcam); scene.environment = env; H.G.visible = false; fill.intensity = fi; key.intensity = ki;
    return { warm: job };
  }
  RR.setViewport(0, 0, w, h); RR.setScissor(0, 0, w, h); RR.setScissorTest(true); scene.environment = null; // (환경광 그림은 첫 렌더러의 것이라 같이 못 씀)
  RR.render(scene, pcam);
  scene.environment = env; H.G.visible = false; fill.intensity = fi; key.intensity = ki;
  return { canvas: RR.domElement, sx: 0, sy: BIG_H - h, sw: w, sh: h };
}
// 큰 그림 전용 렌더러: [사용자 피드백 2026-12-22] "승리 세리머니 좀 끊김" → 작은 렌더러로 8조각을 이어 붙이면 조각마다 GPU를 기다려 끊겼다.
//  세리머니와 큰 얼굴 사진(전에는 렌더러 크기를 바꾸느라 0.3초 멈춤)을 여기서 한 번에 그린다
const BIG_W = LITE ? 960 : 1600, BIG_H = LITE ? 540 : 900; let BIGR = null, heroLast = 0, heroGap = 16, heroK = 1;
function bigRenderer() {
  if (BIGR !== null) return BIGR || null;
  try { BIGR = new WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, alpha: true }); } catch (e) { BIGR = false; return null; }
  BIGR.setPixelRatio(1); BIGR.setSize(BIG_W, BIG_H, false); BIGR.toneMapping = NeutralToneMapping; BIGR.toneMappingExposure = 1.0; BIGR.outputColorSpace = SRGBColorSpace; BIGR.shadowMap.enabled = false;
  return BIGR;
}
BB.R3D = { ready: true, state, has, hero, renderPlayer, renderBall, portrait, dbg: LOOKDBG };

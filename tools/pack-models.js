// 사람 모델(믹사모 캐릭터)을 게임 전용 형식으로 묶는다: models_src/*.glb → assets/models/<id>.hdm
// 실행: node tools/pack-models.js
//  - 원본 GLB(models_src/)는 저장소에 올리지 않는다(.gitignore). 게임 안에서만 풀어 쓰는 형태로 배포.
//    믹사모 이용 조건: 게임 안에 넣어 쓰는 것은 허용, 모델 파일만 따로 나눠 주는 것은 금지 → 파일째 받아 바로 쓸 수 없게 함.
//  - 형식: 'HDM1'(4바이트) + 본문. 본문은 xorshift32 키 흐름으로 섞음(이름마다 다른 씨앗). 보안용이 아니라 "그대로 꺼내 쓰기 어렵게".
//  - 이 파일들이 없으면 게임은 코드로 만든 3D 선수로 그린다(사이트에서 지우기만 하면 되돌릴 수 있음).
const fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', 'models_src'), OUT = path.join(__dirname, '..', 'assets', 'models');
function seedOf(name) { let h = 2166136261; for (const c of 'hoopduel:' + name) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) || 1; }
function fileId(name) { return (seedOf('file:' + name) >>> 0).toString(36); }
function mix(buf, name) {
  let s = seedOf(name); const out = Buffer.from(buf);
  for (let i = 0; i < out.length; i++) { if ((i & 3) === 0) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; } out[i] ^= (s >>> ((i & 3) * 8)) & 255; }
  return out;
}
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (f.endsWith('.hdm')) fs.unlinkSync(path.join(OUT, f));
const list = {};
for (const f of fs.readdirSync(SRC).filter((x) => x.endsWith('.glb'))) {
  const name = f.slice(0, -4), id = fileId(name);
  fs.writeFileSync(path.join(OUT, id + '.hdm'), Buffer.concat([Buffer.from('HDM1'), mix(fs.readFileSync(path.join(SRC, f)), name)]));
  list[name] = id;
}
console.log(JSON.stringify(list));

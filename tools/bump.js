// 캐시 버전(?v=숫자)을 한 번에 바꾼다: 브라우저가 옛 파일을 계속 쓰지 않도록, 배포할 때마다 올린다.
// 실행: npm run bump          → 지금 숫자 + 1
//       npm run bump -- 80    → 80으로
//       npm run bump -- check → 숫자가 모두 같은지 확인만(바꾸지 않음)
//  - 대상: index.html의 src/*.js 와 src/main.js의 player3d.bundle.js. lock.js와 3D 모델(.hdm)은 따로 관리하는 번호라 건드리지 않는다.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), RE = /(src\/[\w.]+\.js\?v=)(\d+)/g;
const files = ['index.html', 'src/main.js'].map((f) => ({ f, text: fs.readFileSync(path.join(ROOT, f), 'utf8') }));
const found = files.flatMap(({ f, text }) => [...text.matchAll(RE)].map((m) => ({ f, v: +m[2], at: m[1] })));
const vs = [...new Set(found.map((x) => x.v))], arg = process.argv[2];
// index.html에 버전이 안 붙은 src 스크립트가 있으면 그 파일만 옛것이 남을 수 있다
const bare = [...files[0].text.matchAll(/<script[^>]+src="(src\/[^"?]+)"/g)].map((m) => m[1]);
if (bare.length) { console.error('버전이 안 붙은 스크립트:', bare.join(', ')); process.exit(1); }
if (!files.every(({ f }) => found.some((x) => x.f === f))) { console.error('?v= 를 찾지 못한 파일이 있어요'); process.exit(1); }
if (arg === 'check') {
  if (vs.length === 1) { console.log(`v=${vs[0]} · ${found.length}곳 모두 같아요`); process.exit(0); }
  for (const x of found) console.log(`${x.f}: ${x.at}${x.v}`);
  console.error('숫자가 서로 달라요: ' + vs.join(', ')); process.exit(1);
}
const next = arg === undefined ? Math.max(...vs) + 1 : +arg;
if (!Number.isInteger(next) || next < 1) { console.error('숫자를 확인해 주세요: ' + arg); process.exit(1); }
for (const { f, text } of files) fs.writeFileSync(path.join(ROOT, f), text.replace(RE, (_, a) => a + next));
console.log(`v=${vs.join('/')} → v=${next} · ${found.length}곳을 바꿨어요`);

// 게이지 위치·거리별 슛 성공률 표 (조작감 조정용)
// 실행: node tools/shot-table.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['config.js', 'sim.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx);
const BB = ctx.BB, C = BB.CONFIG, B = BB.BTN;

function shoot(marker, dist, seed, kind) {
  const s = BB.Sim.createMatch({ seed });
  while (s.phase !== 'play') BB.Sim.step(s, [0, 0]);
  const p = s.players[0]; s.players[1].x = 0.5;
  p.x = C.courtW - C.rimInset - dist; s.ball.holder = 0; s.ball.state = 'held'; s.ball.lock = [0, 0];
  const key = kind === 2 ? B.ACT : B.UP;
  const hold = Math.max(1, Math.round(marker * C.gaugeFill * 60));
  for (let k = 0; k < hold; k++) BB.Sim.step(s, [key, 0]);
  BB.Sim.step(s, [0, 0]);
  for (let k = 0; k < 400; k++) { BB.Sim.step(s, [0, 0]); if (s.events.some((e) => e.type === 'score')) return 1; }
  return 0;
}
const markers = [0.3, 0.45, 0.52, 0.57, 0.6, 0.65, 0.7, 0.73, 0.78, 0.85, 1.0];
const dists = [1.6, 2.2, 2.8, 3.5, 4.7, 6.5];
console.log('점프슛 성공률(%) — 행: 게이지 위치, 열: 림까지 거리(m)');
console.log('marker ' + dists.map((d) => String(d).padStart(6)).join(''));
let good = 0;
for (const m of markers) {
  const row = dists.map((d) => { let ok = 0; for (let t = 0; t < 40; t++) ok += shoot(m, d, 1000 + t, 1); return String(Math.round(ok / 40 * 100)).padStart(6); });
  good = Math.max(good, +row[0]); console.log(String(m).padEnd(7) + row.join(''));
}
process.exit(good >= 50 ? 0 : 1); // 재는 도구: 코앞에서 딱 맞춰 쏴도 반이 안 들어가면 계산이 깨진 것

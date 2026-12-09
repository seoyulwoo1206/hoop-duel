// 브라우저 없이 시뮬레이션을 돌려 보는 검사 스크립트
// 실행: node tools/headless-test.js
// - AI끼리 여러 경기를 돌려 점수·이벤트 분포를 출력
// - 같은 시드·같은 입력이면 결과 해시가 같은지(결정성) 확인
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = { window: {}, console, Math, JSON };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['config.js', 'sim.js', 'ai.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
}
const BB = ctx.BB;

function runMatch(seed, styles, levels) {
  const s = BB.Sim.createMatch({ seed, supers: styles.map((k) => BB.AI_STYLES[k].superKind) });
  const lv = levels || ['hard', 'hard'];
  const ais = [BB.AI.createAI(0, styles[0], seed + 1, lv[0]), BB.AI.createAI(1, styles[1], seed + 2, lv[1])];
  const counts = {};
  let ticks = 0;
  while (s.phase !== 'over' && ticks < 60 * 200) {
    const inputs = [BB.AI.think(ais[0], s), BB.AI.think(ais[1], s)];
    BB.Sim.step(s, inputs);
    for (const e of s.events) {
      let k = e.type;
      if (e.type === 'score') k = `score${e.pts}${e.dunk ? 'dunk' : ''}${e.super ? 'super' : ''}`;
      if (e.type === 'shot') k = `shot_${e.grade}`;
      if (e.type === 'super') k = `SUPER_${e.kind}`;
      if (e.type === 'rim' && e.out) k = 'rimOut(들어갈 뻔한 빗나간 공)';
      counts[k] = (counts[k] || 0) + 1;
    }
    for (const v of [s.ball.x, s.ball.y, s.players[0].x, s.players[1].x]) {
      if (!Number.isFinite(v)) throw new Error('NaN at tick ' + s.tick);
    }
    ticks++;
  }
  return { s, counts, ticks, hash: BB.Sim.hash(s) };
}

const styles = Object.keys(BB.AI_STYLES);
let fail = 0;
for (const a of styles) {
  for (const b of styles) {
    const r = runMatch(1000 + a.length * 7 + b.length, [a, b]);
    const secs = (r.ticks / 60).toFixed(1);
    console.log(`${a.padEnd(8)} vs ${b.padEnd(8)} | ${r.s.score[0]}:${r.s.score[1]} | ${secs}s | phase=${r.s.phase}`,
      JSON.stringify(r.counts));
    if (r.s.phase !== 'over') { console.log('  !! 경기가 끝나지 않음'); fail++; }
  }
}
// 난이도 비교: 어려움 AI(0팀) 대 각 난이도 AI(1팀), 스타일별 10경기 합계
for (const lvName of ['rookie', 'easy', 'normal', 'hard', 'pro', 'legend']) {
  let a = 0, b = 0, w = 0, n = 0;
  for (const st of styles) for (let k = 0; k < 10; k++) {
    const r = runMatch(500 + k * 13 + st.length, ['slasher', st], ['hard', lvName]);
    a += r.s.score[0]; b += r.s.score[1]; if (r.s.winner === 1) w++; n++;
  }
  console.log(`난이도 ${lvName.padEnd(6)}: 어려움 AI 상대로 평균 ${(a / n).toFixed(1)} : ${(b / n).toFixed(1)}, ${n}경기 중 ${w}승`);
}
// 결정성
const h1 = runMatch(42, ['shooter', 'lockdown']).hash;
const h2 = runMatch(42, ['shooter', 'lockdown']).hash;
console.log('결정성(같은 시드 두 번):', h1 === h2 ? '일치' : '불일치', h1, h2);
if (h1 !== h2) fail++;
process.exit(fail ? 1 : 0);

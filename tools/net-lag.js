// 온라인 끊김 검사: 핑·흔들림·순간 막힘을 넣고 두 컴퓨터를 따로 흐르는 시계로 돌려, 화면이 제자리에 선 비율과 가장 길게 멈춘 시간을 잰다.
// 실행: node tools/net-lag.js [한쪽 지연ms] [흔들림ms] [막힘ms] [경기 수]   (막힘 = 5초마다 한 번 그 시간만큼 아무것도 안 옴)
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON, Object, Array, Infinity }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['config.js', 'sim.js', 'ai.js', 'netcode.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx);
const BB = ctx.BB, [base, jit, spike, games] = [40, 10, 0, 2].map((d, i) => (process.argv[i + 2] === undefined ? d : +process.argv[i + 2]));
const STEP = 1000 / 60, tot = { ticks: 0, still: 0, run: 0, slow: 0, rb: 0, ms: 0, maxMs: 0 }; let bad = 0;
for (let g = 0; g < games; g++) {
  const setup = { seed: 500 + g, supers: ['thunder', 'rainbow'] }, delay = Math.max(2, Math.min(6, Math.round(base / STEP) + 2));
  const P = [0, 1].map((me) => ({ me, net: BB.Netcode.createSession({ me, setup, delay }), ai: BB.AI.createAI(me, ['slasher', 'shooter'][me], 7 + g + me, 'hard'), acc: 0, last: 0, run: 0, at: me ? 9 : 0 }));
  let seed = 99 + g; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; const q = [[], []], lastT = [0, 0];
  let t = 0, end = 0;
  for (; t < 200000; t += 1) {
    for (const p of P) {
      while (q[p.me].length && q[p.me][0][0] <= t) p.net.receive(q[p.me].shift()[1]);
      if (t < p.at) continue; const hz = p.me ? 1000 / 59.2 : 1000 / 60.6; p.at += hz; // 모니터 주사율이 조금 다른 두 컴퓨터
      p.acc += hz * (p.net.pace ? p.net.pace() : 1); let moved = 0, n = 0;
      while (p.acc >= STEP && n++ < 6) { p.acc -= STEP; const f = p.net.S.frame, h = process.hrtime.bigint(); p.net.tick(BB.AI.think(p.ai, p.net.state)); const ms = Number(process.hrtime.bigint() - h) / 1e6; tot.ms += ms; if (ms > tot.maxMs) tot.maxMs = ms; tot.ticks++; moved += p.net.S.frame - f; }
      if (n && p.net.state.phase !== 'over') { if (!moved) { tot.still++; p.run += hz; if (p.run > tot.run) tot.run = p.run; } else p.run = 0; }
      for (const m of p.net.drain()) { let at = t + base + rnd() * jit; if (spike && at % 5000 < spike) at = Math.floor(at / 5000) * 5000 + spike; at = Math.max(at, lastT[1 - p.me]); lastT[1 - p.me] = at; q[1 - p.me].push([at, JSON.parse(JSON.stringify(m))]); }
    }
    if (P.every((p) => p.net.state.phase === 'over' && p.net.S.remConfirmed > p.net.S.frame - 2 - delay)) { if (!end) end = t; if (t > end + 300) break; }
  }
  const S = P.map((p) => p.net.S); tot.slow += (S[0].frame / 60) / (t / 1000); tot.rb = Math.max(tot.rb, S[0].maxRollback, S[1].maxRollback);
  if (S[0].desync || S[1].desync || S[0].state.score.join() !== S[1].state.score.join()) bad++;
}
console.log(`한쪽 ${base}ms 흔들림 ${jit} 막힘 ${spike}: 제자리 ${(tot.still / tot.ticks * 100).toFixed(1)}% | 최장 멈춤 ${Math.round(tot.run)}ms | 경기 속도 ${(tot.slow / games * 100).toFixed(1)}% | 최대 롤백 ${tot.rb} | 틱 평균 ${(tot.ms / tot.ticks).toFixed(2)}ms 최대 ${tot.maxMs.toFixed(0)}ms | 어긋남 ${bad}`);
process.exit(bad || !(tot.ticks > 0) || !(tot.slow / games > 0.95) ? 1 : 0); // 두 화면이 어긋나거나 경기가 5% 넘게 느려지면 실패

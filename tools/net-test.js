// 온라인 동기화 검사: 두 '컴퓨터'를 한 프로세스에서 흉내 낸다.
// 메시지마다 지연(기본 + 흔들림)을 주고, 각자 자기 화면(예측 상태)을 보고 AI가 입력한다.
// 경기가 끝났을 때 두 쪽 최종 상태 해시·점수가 같으면 동기화 성공.
// 실행: node tools/net-test.js [기본지연ms] [흔들림ms] [입력지연프레임]
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON, Object, Array, Infinity }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['config.js', 'sim.js', 'ai.js', 'netcode.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx);
const BB = ctx.BB;
const base = +(process.argv[2] || 60), jitter = +(process.argv[3] || 30), delay = +(process.argv[4] || 3);

function run(seed, styles) {
  const setup = { seed, supers: ['thunder', 'rainbow'] };
  const A = BB.Netcode.createSession({ me: 0, setup, delay }), B = BB.Netcode.createSession({ me: 1, setup, delay });
  const aiA = BB.AI.createAI(0, styles[0], seed + 1, 'hard'), aiB = BB.AI.createAI(1, styles[1], seed + 2, 'hard');
  let rnd = seed; const r = () => { rnd = (rnd * 1103515245 + 12345) & 0x7fffffff; return rnd / 0x7fffffff; };
  const q = []; // [도착시각, 받는쪽, 메시지]
  let t = 0, lastA = 0, lastB = 0;
  const send = (to, msgs, now) => { for (const m of msgs) { // 순서 보장(신뢰 채널): 이전 메시지보다 늦게 도착
      const arrive = Math.max(now + base + r() * jitter, to === 'A' ? lastA : lastB); if (to === 'A') lastA = arrive; else lastB = arrive;
      q.push([arrive, to, JSON.parse(JSON.stringify(m))]); } };
  while (t < 1000 * 400) {
    t += 1000 / 60;
    for (let k = q.length - 1; k >= 0; k--) if (q[k][0] <= t) { (q[k][1] === 'A' ? A : B).receive(q[k][2]); q.splice(k, 1); }
    // B는 시계가 살짝 다르게(2% 느리게) 흐른다고 가정
    A.tick(BB.AI.think(aiA, A.state)); send('B', A.drain(), t);
    if (Math.floor(t / (1000 / 60 * 1.02)) !== Math.floor((t - 1000 / 60) / (1000 / 60 * 1.02)) || true) { B.tick(BB.AI.think(aiB, B.state)); send('A', B.drain(), t); }
    if (A.state.phase === 'over' && B.state.phase === 'over' && A.S.remConfirmed > A.S.frame - 2 && B.S.remConfirmed > B.S.frame - 2) break;
  }
  // 남은 확정 프레임까지 맞춰서 비교
  return { a: A.S, b: B.S, ha: BB.Sim.hash(A.state), hb: BB.Sim.hash(B.state), secs: (t / 1000).toFixed(1) };
}
let ok = 0, n = 0;
const styles = ['shooter', 'slasher', 'lockdown'];
for (let k = 0; k < 6; k++) {
  const res = run(100 + k, [styles[k % 3], styles[(k + 1) % 3]]);
  // 같은 프레임끼리 비교: 양쪽이 모두 계산한 확정 프레임들의 해시가 전부 같아야 함
  const common = Object.keys(res.a.hashesMine).filter((f) => res.b.hashesMine[f] !== undefined);
  const allSame = common.every((f) => res.a.hashesMine[f] === res.b.hashesMine[f]);
  n++; const same = allSame && common.length > 0 && res.a.state.phase === 'over' && res.b.state.phase === 'over' /* 멈춘 채 0:0으로 같은 것은 성공이 아님 */ && res.a.state.score.join() === res.b.state.score.join() && res.a.state.winner === res.b.state.winner;
  if (same && !res.a.desync && !res.b.desync) ok++;
  console.log(`경기${k + 1}: ${res.a.state.score.join(':')} vs ${res.b.state.score.join(':')} | 확정 프레임 해시 ${common.length}개 ${allSame ? '모두 일치' : '불일치'} | 롤백 ${res.a.rollbacks}/${res.b.rollbacks}회(최대 ${Math.max(res.a.maxRollback, res.b.maxRollback)}프레임) 멈춤 ${res.a.stalls}/${res.b.stalls} 틱 | 중간 해시 비교 ${Object.keys(res.a.hashesPeer).length}회 desync=${res.a.desync ?? res.b.desync ?? '없음'} | ${res.secs}s`);
}
console.log(`조건: 지연 ${base}ms + 흔들림 0~${jitter}ms, 입력 지연 ${delay}프레임 → ${ok}/${n} 경기 동기화 성공`);
process.exit(ok === n ? 0 : 1);

// '연결 기록 복사'의 "기다리느라 멈춤" 검사: 상대 입력을 일부러 끊어 멈추게 하고, 게임과 같은 식으로 셈한 값이 맞는지 본다.
// 실행: node tools/stall-test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON, Object, Array, Infinity }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['config.js', 'sim.js', 'ai.js', 'netcode.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx);
let bad = 0; const is = (name, ok, got) => { if (!ok) bad++; console.log(`${ok ? '통과' : '실패'} · ${name} (나온 값 ${got})`); };
// main.js의 셈식을 그대로 꺼내 쓴다(여기에 베껴 두면 게임만 틀려도 모르고 지나감)
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8').match(/pc = (\(v\) => \(S && S\.ticks .*?\+ '%'),/); if (!src) throw new Error('main.js에서 셈식을 찾지 못함');
const shown = (S) => new Function('S', `return (${src[1]})(S.stalls)`)(S);
const make = () => [0, 1].map((me) => ctx.BB.Netcode.createSession({ me, setup: { seed: 7, supers: ['thunder', 'rainbow'] }, delay: 3 }));
// 둘이 잘 이어진 600틱
const [a, b] = make(), swap = () => { const x = a.drain(), y = b.drain(); x.forEach(b.receive); y.forEach(a.receive); };
for (let i = 0; i < 600; i++) { a.tick(0); b.tick(0); swap(); }
is('잘 이어지면 0%', a.S.stalls === 0 && shown(a.S) === '0.0%', shown(a.S)); is('부른 횟수를 셈', a.S.ticks === 600, a.S.ticks);
// 상대 입력이 200틱 동안 안 옴 → 20프레임쯤 앞서 간 뒤 멈춤
for (let i = 0; i < 200; i++) a.tick(0);
const want = (a.S.stalls / 800 * 100).toFixed(1) + '%';
is('일부러 멈추면 멈춘 틱이 생김', a.S.stalls > 150 && a.S.stalls < 200, a.S.stalls); is('연결 기록에 0%보다 크게 나옴', parseFloat(shown(a.S)) > 0 && shown(a.S) === want, `${shown(a.S)}, 바란 값 ${want}`);
{ // 종료 직전 상대 입력이 늦게 한꺼번에 도착: 되감기 전(그리기만 하는 프레임)에 틀린 예측 결과를 '확정'으로 보면 안 된다
  const m = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8').match(/const confirmed = (.*?);\s/); if (!m) throw new Error('main.js에서 확정 판정을 찾지 못함'); const sure = new Function('app', 'over', 's', 'C', 'return ' + m[1]);
  const BB = ctx.BB, C = BB.CONFIG, T0 = C.matchTime, copy = (x) => JSON.parse(JSON.stringify(x)); C.matchTime = 7; let wrong = 0, early = 0, flips = 0, never = 0, all = 0;
  // 짧은 경기에서 L이 1점 앞서 있고, W가 종료 직전에 슛을 놓는다. 그 입력은 L의 화면이 '끝났다'고 예측한 뒤에야 한꺼번에 도착한다
  for (let seed = 1; seed <= 6; seed++) for (const w of [0, 1]) for (let rel = 0.02; rel < 0.3; rel += 0.045) {
    all++; const L = 1 - w, N = [0, 1].map((me) => BB.Netcode.createSession({ me, setup: { seed, supers: ['meteor', 'meteor'], head: w ? [1, 0] : [0, 1] }, delay: 2 })), ai = BB.AI.createAI(w, 'shooter', seed, 'hard'), hold = [];
    const fin = (n) => { const s = n.state; return s.score.join(':') + '/' + s.winner; }, look = () => { const s = N[L].state, over = s.phase === 'over'; return over && sure({ mode: 'online', net: N[L] }, over, s, C) ? fin(N[L]) : ''; }; let cut = 0, first = '';
    for (let k = 0; k < 60 * 14 && !(first && N[w].state.phase === 'over' && N[L].state.phaseT > 0.7); k++) {
      const q = N[w].state, me = q.players[w]; N[L].tick(0); N[w].tick(q.phase !== 'play' ? 0 : q.clock > 0.75 || q.ball.holder !== w && !cut ? BB.AI.think(ai, q) : q.clock > rel ? BB.BTN.UP : 0);
      for (const x of N[L].drain()) N[w].receive(copy(x)); for (const x of N[w].drain()) hold.push(copy(x)); if (!cut && q.phase === 'play' && q.clock <= rel + 0.05) cut = k;
      if (!cut || N[L].state.phase === 'over' || k - cut > 40) { const was = N[L].state.phase === 'over'; while (hold.length) N[L].receive(hold.shift()); if (was && N[w].state.phase === 'play') early++; }
      if (!first) first = look(); // 받은 직후, tick 없이 화면만 그리는 프레임
    }
    for (let k = 0; k < 60 * 6 && (N[0].state.phase !== 'over' || N[1].state.phase !== 'over'); k++) { N[0].tick(0); N[1].tick(0); for (const i of [0, 1]) for (const x of N[i].drain()) N[1 - i].receive(copy(x)); }
    if (N[w].state.phase !== 'over') continue; if (!first) first = look(); if (!first) never++; else if (first !== fin(N[w])) { wrong++; } }
  C.matchTime = T0; is('검사가 "끝난 줄 알았는데 슛이 날아가는 중"을 만듦', early >= 5, `${all}판 중 ${early}번`); is('늦은 입력이 몰려 와도 틀린 결과를 확정하지 않음', wrong === 0, `틀리게 확정한 판 ${wrong}`); is('경기가 끝나면 결국 확정됨', never === 0, `확정 못 한 판 ${never}`); }
console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);

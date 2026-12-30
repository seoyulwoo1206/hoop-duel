// 커리어 보상 검사: 화면에 적힌 약속과 실제로 받는 것이 같은지. 실행: node tools/reward-test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
let bad = 0; const is = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(`${ok ? '통과' : '실패'} · ${name}${ok ? '' : ` | 나온 값 ${JSON.stringify(got)} | 바란 값 ${JSON.stringify(want)}`}`); };
function boot() { const m = {}, c = { console, Math, JSON, Object, Array, Date, Promise, localStorage: { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } } }; c.window = c; vm.createContext(c); for (const f of ['config.js', 'store.js', 'sim.js', 'ai.js', 'career.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), c, { filename: f }); c.BB.Career.reset(); return c.BB.Career; }
const M = (CR, a, b, more) => Object.assign(CR.newMatchStats(), { won: a > b, points: a, allowed: b }, more), rank = (CR, a, b, more) => { const o = CR.rankOpp(); return CR.finish(o, M(CR, a, b, more), CR.matchSetup(o).goals); }, stage = (CR, a, b) => { const o = CR.ALL_STAGES[0]; return CR.finish(o, M(CR, a, b), CR.matchSetup(o).goals); };
{ // 미션 '큰 점수 차 승리(3점 차 · 6점 차)': 도장과 랭크가 같게
  const g = (f, a, b) => { const CR = boot(); CR.load().level = 10; f(CR, a, b); return CR.load().stats.goals; };
  is('큰 점수 차 미션: 도장에서 8점 차·4점 차·1점 차 승리, 패배', [[10, 2], [10, 6], [10, 9], [2, 10]].map(([a, b]) => g(stage, a, b)), [2, 1, 0, 0]);
  is('큰 점수 차 미션: 랭크전에서도 똑같이 셈', [[10, 2], [10, 6], [10, 9], [2, 10]].map(([a, b]) => g(rank, a, b)), [2, 1, 0, 0]);
  const CR = boot(); CR.load().level = 10; const r = rank(CR, 10, 2); is('가상 주간 포인트: 랭크 10:2 승 = 10+20+5+5+10+8', r.weekly.gain, 58);
  is('랭크전의 경험치·코인 줄은 그대로(점수 차 보상은 도장만)', r.lines.map((l) => l.label), ['경기 완료', '승리']);
}
{ // 최고 레벨: 경험치가 더 안 오르므로 XP 부스터를 팔지도 쓰지도 않음
  const CR = boot(), d = CR.load(); d.level = CR.MAX_LEVEL; d.coins = 500; is('최고 레벨에서는 XP 부스터를 안 팖', [CR.buyCons('xpBoost'), CR.load().coins, CR.buyCons('coinBoost'), CR.load().coins], [false, 500, true, 380]);
  CR.load().cons.xpBoost = 3; const r = stage(CR, 10, 2); is('최고 레벨에서는 가진 XP 부스터가 줄지 않고, 받은 것처럼 보이지도 않음', [CR.load().cons.xpBoost, r.lines.some((l) => /부스터/.test(l.label) && l.xp)], [3, false]);
  const C2 = boot(), e = C2.load(); e.level = 20; e.cons.xpBoost = 3; const q = stage(C2, 10, 2); is('그 밖의 레벨에서는 전처럼 1.5배로 쓰임', [C2.load().cons.xpBoost, q.lines.some((l) => /XP 부스터/.test(l.label) && l.xp > 0)], [2, true]);
}
{ // 가상 주간 순위: 'N점이면 한 계단'이 정말 N점
  const CR = boot(), out = []; let n = 0; for (let p = 0; p <= 900 && n < 6; p += 37) { CR.load().weekly.pts = p; CR.load().weekly.games = 1; const a = CR.weeklyBoard(); if (a.me.rank === 1 || a.toNext <= 0) continue; n++; CR.load().weekly.pts = p + a.toNext; const b = CR.weeklyBoard().me.rank; CR.load().weekly.pts = p + a.toNext - 1; const c = CR.weeklyBoard().me.rank; out.push([b < a.me.rank, c === a.me.rank]); }
  is('가상 주간 순위: 적힌 점수를 더 얻으면 오르고, 1점 모자라면 그대로', out, Array(n).fill([true, true]));
}
{ // 출석 보상으로 레벨이 오르면 알 수 있어야 함
  const CR = boot(), d = CR.load(); d.level = 7; d.xp = CR.xpNeed(7) - 50; d.attend.days = 3; const r = CR.claimAttend(); is('출석으로 레벨이 오르면 오른 레벨과 열린 특수기를 돌려줌', [r.xp, r.levelUps, r.unlocks.length > 0], [100, [8], true]); is('두 번은 못 받음', CR.claimAttend(), null);
}
{ // 연장 패(career-test는 연장 패를 안 만듦)
  const CR = boot(); CR.load().level = 10; for (const [a, b, ot] of [[5, 7, true], [5, 7, false], [9, 7, false]]) rank(CR, a, b, { ot }); is('랭크: 연장 패 1점, 패 0점, 승 3점', [CR.load().rank.season.pts, CR.load().rank.season.log], [4, ['O', 'L', 'W']]);
}
console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);

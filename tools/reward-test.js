// 커리어 보상 검사: 화면에 적힌 약속과 실제로 받는 것이 같은지. 실행: node tools/reward-test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
let bad = 0; const is = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(`${ok ? '통과' : '실패'} · ${name}${ok ? '' : ` | 나온 값 ${JSON.stringify(got)} | 바란 값 ${JSON.stringify(want)}`}`); };
function boot(fresh) { const m = {}, c = { console, Math, JSON, Object, Array, Date, Promise, localStorage: { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } } }; c.window = c; vm.createContext(c); for (const f of ['config.js', 'store.js', 'sim.js', 'ai.js', 'career.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), c, { filename: f }); if (!fresh) c.BB.Career.reset(); return c.BB.Career; }
const M = (CR, a, b, more) => Object.assign(CR.newMatchStats(), { won: a > b, points: a, allowed: b }, more), rank = (CR, a, b, more) => { const o = CR.rankOpp(); return CR.finish(o, M(CR, a, b, more), CR.matchSetup(o).goals); }, stage = (CR, a, b) => { const o = CR.ALL_STAGES[0]; return CR.finish(o, M(CR, a, b), CR.matchSetup(o).goals); };
{ // 처음 하는 사람(저장이 아예 없음)이 '커리어 처음부터'와 똑같이 시작하는지. 로켓 운동화가 빠진 채 시작한 적이 있다
  const A = boot('new'), a = JSON.parse(JSON.stringify(A.load())), B = boot(), b = JSON.parse(JSON.stringify(B.load())), diff = Object.keys(Object.assign({}, a, b)).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])); is('처음 하는 사람의 기록 = 커리어 처음부터', diff.map((k) => [k, a[k], b[k]]), []); is('첫 도장에 로켓 운동화를 들고 들어감', A.matchSetup(A.ALL_STAGES[0]).items[0], { k: 'shoes', lv: 1 });
  A.setItem(''); A.save(); A.reload(); is('일부러 뺀 것은 뺀 채로 남음', A.load().item, '');
}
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
{ // 데일리·미션 모두 받기로 열린 것도 알려 줌, 날짜가 바뀐 뒤 첫 별도 새 데일리에 셈, 진 뒤 '새 지역'이라고 하지 않음
  const CR = boot(), d = CR.load(), ds = CR.dailyState(); d.level = 7; d.xp = CR.xpNeed(7) - 1; for (const k of ds.picks) ds.prog[k] = 99; const r = CR.claimAll(); is('모두 받기: 레벨이 올라 열린 것을 돌려줌', [r.levelUps.includes(8), (r.unlocks || []).length > 0], [true, true]);
  const Real = Date; let tried = 0, miss = 0; for (let k = 0; k < 40; k++) { global.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + k * 864e5); } static now() { return Real.now() + k * 864e5; } }; const C = boot(); global.Date = Real; C.load().level = 10; if (!C.dailyState().picks.includes('star2')) continue; tried++; C.load().daily = { date: '2000-01-01', picks: [], prog: {}, claimed: [], bonus: false }; const o = C.ALL_STAGES[0]; C.finish(o, M(C, 10, 9), C.matchSetup(o).goals); if (!(C.dailyState().prog.star2 > 0) && C.dailyState().picks.includes('star2')) miss++; }
  is('날짜가 바뀐 뒤 첫 별도 셈', [tried > 2, miss], [true, 0]);
  const S = boot(), g = S.load(), A = S.ALL_STAGES, first = A.find((s) => s.ci === 0), later = A.find((s) => s.ci === 1); for (const s of A) if (s.ci === 1) g.wins[s.id] = 1; g.chapterDone = {}; const n = S.nextPlay(later.id); is('앞 지역으로 돌아가는 것을 새 지역이라고 하지 않음', n && n.stage.ci === first.ci ? n.why : '다른 곳', '다음 도장');
}
{ // 출석 보상으로 레벨이 오르면 알 수 있어야 함
  const CR = boot(), d = CR.load(); d.level = 7; d.xp = CR.xpNeed(7) - 50; d.attend.days = 3; const r = CR.claimAttend(); is('출석으로 레벨이 오르면 오른 레벨과 열린 특수기를 돌려줌', [r.xp, r.levelUps, r.unlocks.length > 0], [100, [8], true]); is('두 번은 못 받음', CR.claimAttend(), null);
}
{ // 연장 패(career-test는 연장 패를 안 만듦)
  const CR = boot(); CR.load().level = 10; for (const [a, b, ot] of [[5, 7, true], [5, 7, false], [9, 7, false]]) rank(CR, a, b, { ot }); is('랭크: 연장 패 1점, 패 0점, 승 3점', [CR.load().rank.season.pts, CR.load().rank.season.log], [4, ['O', 'L', 'W']]);
}
{ // 랭크전에서 지다가 나가기: 패배만 남고, 경기를 끝까지 해야 받는 것은 없음
  const CR = boot(), d = CR.load(); d.level = 10; d.stats.streak = 4; d.rank.streak = 4; Object.assign(d.cons, { xpBoost: 2, coinBoost: 2 }); const ds = JSON.stringify(CR.dailyState().prog), c0 = d.coins, x0 = d.xp, w0 = CR.weeklyBoard().me.pts, n0 = d.rank.n;
  const r = CR.giveUp(CR.rankOpp(), M(CR, 4, 7, { dunks: 2, threes: 1, ot: true })), e = CR.load(), s = e.stats;
  is('지다가 나가면 랭크 패배 0점(연장이어도)', [e.rank.season.log, e.rank.season.pts, e.rank.streak, e.rank.hist[0], e.rank.n - n0], [['L'], 0, -1, { w: false, s: '4:7', d: 0 }, 1]);
  is('지다가 나가면 전적에 패배가 남고 연승이 끊김', [s.games, s.wins, s.losses, s.streak, r.rank.k], [1, 0, 1, 0, 'L']);
  is('지다가 나가면 코인·경험치·오늘의 미션·주간 포인트·기록이 안 늘고 부스터도 안 줄어듦', [e.coins - c0, e.xp - x0, JSON.stringify(CR.dailyState().prog) === ds, CR.weeklyBoard().me.pts - w0, s.dunks, s.threes, e.cons.xpBoost, e.cons.coinBoost], [0, 0, true, 0, 0, 0, 2, 2]);
  const C2 = boot(), f = C2.load(); f.level = 10; f.cons.shield = 1; const q = C2.giveUp(C2.rankOpp(), M(C2, 4, 7)); is('방패가 있으면 나가도 방패를 쓰고 없던 걸로 함', [C2.load().cons.shield, C2.load().rank.season.log, q.rank.shielded], [0, [], true]);
  const C3 = boot(), g = C3.load(); g.level = 10; g.rank.tier = 1; g.rank.div = 2; let end = null; for (let i = 0; i < 10 && !end; i++) end = C3.giveUp(C3.rankOpp(), M(C3, 0, 2)).rank.end; is('계속 나가면 강등됨', [end, C3.load().rank.tier, C3.load().rank.div], ['down', 1, 3]);
}
{ // 관장 보상 유니폼을 이미 가졌으면 카드처럼 코인 150
  const run = (have) => { const CR = boot(), d = CR.load(), ci = CR.CHAPTERS.findIndex((c) => c.reward.kit === 'royal'), o = CR.ALL_STAGES.find((s) => s.ci === ci && s.boss); if (have) d.kits.push('royal'); const c0 = d.coins, r = CR.finish(o, M(CR, 10, 9), CR.matchSetup(o).goals), first = [CR.load().coins - c0, r.unlocks.filter((t) => /유니폼/.test(t))], c1 = CR.load().coins, r2 = CR.finish(o, M(CR, 10, 9), CR.matchSetup(o).goals); return [first[0], first[1], CR.load().kits.filter((k) => k === 'royal').length, r2.unlocks.filter((t) => /유니폼/.test(t)).length, CR.load().coins - c1 < 150]; };
  const a = run(false), b = run(true); is('유니폼이 없으면 전처럼 유니폼을 받음', [a[1].length, /해금/.test(a[1][0]), a[2]], [1, true, 1]); is('이미 있으면 150코인을 더 받고 알려 줌, 다시 이겨도 또 주지 않음', [b[0] - a[0], b[1], b[2], b[3], b[4]], [150, ['이미 가진 유니폼이라 코인 +150'], 1, 0, true]);
}
{ // MAX 레전드에 처음 오를 때 골드 유니폼을 이미 가졌으면 말없이 빠지지 않고 코인 150
  const run = (have) => { const CR = boot(), d = CR.load(); d.level = 30; Object.assign(d.rank, { tier: 5, div: 1 }); d.rank.reached = d.rank.reached || {}; for (let i = 0; i < 6; i++) d.rank.reached[i] = true; if (have) d.kits.push('gold'); const c0 = d.coins; let r = null; for (let i = 0; i < 12 && CR.load().rank.tier < 6; i++) r = CR.finish(CR.rankOpp(), M(CR, 10, 4), []); return [CR.load().rank.tier, CR.load().coins - c0, r.unlocks.filter((t) => /유니폼/.test(t)), CR.load().kits.filter((k) => k === 'gold').length]; };
  const a = run(false), b = run(true); is('MAX 레전드: 골드 유니폼이 없으면 받고, 이미 있으면 150코인', [a[0], /해금/.test(a[2][0]), a[3], b[0], b[1] - a[1], b[2], b[3]], [6, true, 1, 6, 150, ['이미 가진 유니폼이라 코인 +150'], 1]);
}
{ // 연장에서는 첫 골로 끝나므로 6점 차 목표는 이룰 수 없음
  const CR = boot(), k = CR.matchSetup(CR.ALL_STAGES[0]).goals, at = (a, b, ot, phase) => CR.goalsLive(k, { phase: phase || 'play', overtime: ot, score: [a, b] }).map((g) => g.state).join(); is('목표 표시: 연장 동점이면 6점 차는 실패로, 정규 시간에는 그대로', [at(5, 5, true), at(5, 5, false), at(8, 5, true, 'over'), at(9, 2, false)], ['ing,ing,fail', 'ing,ing,ing', 'done,done,fail', 'keep,keep,keep']);
}
console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);

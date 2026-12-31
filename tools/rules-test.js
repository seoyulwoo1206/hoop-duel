// 경기 규칙 검사(진짜 단추 입력으로): 들어간 슛은 반드시 득점, 몸이 순간이동하지 않음, 끊긴 동작이 남지 않음. 실행: node tools/rules-test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
let bad = 0; const is = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(`${ok ? '통과' : '실패'} · ${name}${ok ? '' : ` | 나온 값 ${JSON.stringify(got).slice(0, 400)} | 바란 값 ${JSON.stringify(want)}`}`); };
const c = { console, Math, JSON, Object, Array, Date, Promise }; c.window = c; vm.createContext(c); for (const f of ['config.js', 'store.js', 'sim.js', 'ai.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), c, { filename: f });
const { Sim: S, BTN: B, CONFIG: C, AI } = c.BB, rim = S.rimX(1);
// 시작 자리와 공만 정하고, 그 뒤는 단추만
const start = (o) => { const s = S.createMatch(o); while (s.phase !== 'play') S.step(s, [0, 0]); s.players[0].x = o.x0; s.players[1].x = o.x1; Object.assign(s.ball, { holder: o.holder || 0, state: 'held', lock: [0, 0], vx: 0, vy: 0 }); return s; };
const has = (s, type, who) => s.events.some((e) => e.type === type && (who === undefined || e.who === who));
{ // 더블 클러치: 뛴 뒤 몇 틱째에 ↓를 누르든, 들어가기로 정해진 레이업은 반드시 득점
  const miss = []; let made = 0; for (let k = 1; k <= 14; k++) for (const d of [0.5, 0.8, 1.1, 1.35]) for (let seed = 1; seed <= 25; seed++) { const s = start({ seed: seed * 31, x0: rim - d, x1: 2 }); S.step(s, [B.UP, 0]); let mk = false, sc = false; for (let t = 1; t < 200 && s.phase === 'play'; t++) { S.step(s, [t < k ? B.UP : t < k + 4 ? B.UP | B.DOWN : 0, 0]); if (has(s, 'shot')) mk = s.lastShotInfo.make; if (has(s, 'score')) sc = true; } if (mk) { made++; if (!sc) miss.push([k, d]); } }
  is(`더블 클러치: 들어가기로 정해진 ${made > 500 ? '수백 개' : made + '개'}가 모두 득점`, miss.length, 0);
}
{ // 특수기: 대시하다 써도 꽂는 순간 순간이동하지 않음
  const out = []; for (const kind of ['meteor', 'thunder']) for (const [x0, dir] of [[3, B.R], [6, B.R], [7, B.L], [8.3, B.R]]) for (const k of [2, 5, 9]) { const s = start({ seed: 5, x0, x1: 1, supers: [kind, 'meteor'] }), p = s.players[0]; p.superM = 1; let px = p.x, py = p.y, jump = 0, slam = false; for (let t = 0; t < 260 && !slam; t++) { S.step(s, [t === 0 ? B.DASH | dir : t < k ? dir : t === k ? B.SUP : 0, 0]); slam = has(s, 'slam', 0); if (slam) jump = Math.abs(p.x - px); px = p.x; py = p.y; } if (!slam || jump > 0.35) out.push([kind, x0, dir === B.R ? '→' : '←', k, slam ? +jump.toFixed(2) : '안 꽂음']); }
  is('메테오·번개: 대시 중에 써도 꽂는 순간 0.35m 넘게 튀지 않음', out, []);
}
{ // 스프링 덩크: 꽂는 순간 몸이 뚝 떨어지지 않음
  const s = start({ seed: 3, x0: rim - 1.25, x1: 1, items: [{ k: 'spring', lv: 1 }, null] }), p = s.players[0]; p.itemM = 1; let py = 0, drop = 0, slam = false; for (let t = 0; t < 130; t++) { S.step(s, [t === 0 ? B.ITEM : t > 5 && (p.dunk || t === 6) ? B.UP : 0, 0]); if (has(s, 'slam', 0)) slam = true; drop = Math.max(drop, py - p.y); py = p.y; } is('스프링 덩크: 한 틱에 0.3m 넘게 떨어지지 않음', [slam, drop < 0.3, s.score[0]], [true, true, 2]);
}
{ // X슛을 준비하다 공을 뺏기면 다시 손을 들 수 있음
  const s = start({ seed: 3, x0: 6, x1: 7.8, supers: ['meteor', 'magnet'] }), p = s.players[0]; s.players[1].superM = 1; let n = 0, hands = 0; for (let t = 0; t < 400 && n < 120; t++) { const lost = n || s.ball.holder === 1; S.step(s, [t < 12 ? B.ACT : lost ? (n++, B.DOWN) : 0, t === 10 ? B.SUP : 0]); if (p.hands) hands++; } is('X슛 준비 중 자석 손에 뺏긴 뒤 ↓를 누르면 손을 듦', [n, hands > 60], [120, true]);
}
{ // 조준경: 슛이 끊기면 효과도 끝남
  let left = 0, tried = 0; for (const key of [B.ACT, B.UP]) for (let seed = 1; seed <= 10; seed++) { const s = start({ seed, x0: 6, x1: 7.8, supers: ['meteor', 'magnet'], items: [{ k: 'scope', lv: 3 }, null] }), p = s.players[0]; p.itemM = 1; s.players[1].superM = 1; let lost = false; for (let t = 0; t < 200; t++) { S.step(s, [t === 0 ? B.ITEM : t > 2 && t < 16 ? key : 0, t === 12 ? B.SUP : 0]); if (s.ball.holder === 1) lost = true; } if (lost) { tried++; if (p.scopeOn) left++; } } is('조준경: 쏘기 전에 뺏기면 다음 슛에 남지 않음', [tried > 5, left], [true, 0]);
}
{ // 득점 뒤 다시 시작할 때: 계속 누르고 있던 키는 새로 누른 것이 아님
  const go = (key, holder) => { const s = start({ seed: 9, x0: rim - 1.0, x1: 2 }), ev = []; for (let t = 0; t < 60 && s.phase === 'play'; t++) S.step(s, [B.UP, 0]); if (s.phase !== 'scored') return '득점 안 됨'; let n = 0; for (let t = 0; t < 400 && n < 30; t++) { const mine = [0, 0]; mine[holder] = key; S.step(s, mine); if (s.phase === 'play') { n++; for (const e of s.events) if (e.who === holder && /jump|charge|fake|dash|reach|shot/.test(e.type)) ev.push(e.type); if (s.players[holder].charging) ev.push('충전'); } } return [...new Set(ev)]; };
  is('득점 뒤 재개: 누르고 있던 ↑·X·↓로 저절로 슛하거나 움직이지 않음(공 받은 쪽)', [go(B.UP, 1), go(B.ACT, 1), go(B.DOWN, 1)], [[], [], []]); is('득점 뒤 재개: 넣은 쪽이 X를 누르고 있어도 헛손질하지 않음', go(B.ACT, 0), []);
}
{ // 학습형 AI가 알려 주는 말: 가장 적게 내준 수비를 '가장 잘 막은 수비'로
  const p = AI.loadLearn(), arms = Object.keys(p.def); p.def[arms[0]] = [10, -5]; p.def[arms[1]] = [10, -20]; p.def[arms[2]] = [10, -10]; const t = AI.learnInsights(p).find((x) => /가장 잘 막은/.test(x)); is('학습형 AI: 공격당 0.50점만 내준 수비를 가장 잘 막았다고 함', /0\.50점/.test(t || ''), true);
}
console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);

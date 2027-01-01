// 경기 규칙 검사(진짜 단추 입력으로): 들어간 슛은 반드시 득점, 몸이 순간이동하지 않음, 끊긴 동작이 남지 않음. 실행: node tools/rules-test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
let bad = 0; const is = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(`${ok ? '통과' : '실패'} · ${name}${ok ? '' : ` | 나온 값 ${JSON.stringify(got).slice(0, 400)} | 바란 값 ${JSON.stringify(want)}`}`); };
const c = { console, Math, JSON, Object, Array, Date, Promise }; c.window = c; vm.createContext(c); for (const f of ['config.js', 'store.js', 'sim.js', 'ai.js', 'ceremony.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), c, { filename: f });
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
{ // 야투율 표: 손에 든 채 막힌 점프슛도 시도로 센다(막힌 횟수보다 놓친 횟수가 적을 수 없음). 넣은 점수와도 맞아야 함
  let odd = 0, blocks = 0, sum = 0, held = 0; const st = Object.keys(c.BB.AI_STYLES); for (let g = 0; g < 40; g++) { const s = S.createMatch({ seed: 4000 + g * 7, supers: ['fire', 'fire'] }), ai = [0, 1].map((i) => AI.createAI(i, st[(g + i) % st.length], g + i, 'hard')), got = [0, 0], tries = (i) => s.fg[i][0] + s.fg[i][2] + s.fg[i][4]; for (let t = 0; t < 60 * 300 && s.phase !== 'over'; t++) { const was = [0, 1].map((i) => [tries(i), s.players[i].charging && !s.players[i].dunk && !s.players[i].onGround]); S.step(s, [AI.think(ai[0], s), AI.think(ai[1], s)]); for (const e of s.events) if (e.type === 'block') { const i = 1 - e.who; got[i]++; if (was[i][1]) { held++; if (tries(i) !== was[i][0] + 1) odd++; } } } for (const i of [0, 1]) { const f = s.fg[i], miss = f[0] - f[1] + f[2] - f[3] + f[4] - f[5]; blocks += got[i]; if (miss < got[i]) odd++; if (2 * (f[1] + f[3]) + 3 * f[5] !== s.score[i]) sum++; } }
  is('야투율: 막힌 슛이 모두 시도로 들어가고 점수와 맞음', [held > 15, odd, sum], [true, 0, 0]);
}
{ // 학습형 AI가 하지 않는 반응을 한다고 말하지 않음, 세리머니 문구가 경기 내용과 맞음
  const p = AI.loadLearn(); p.shots = [1, 1, 20]; p.gapN = 100; p.gapSum = 200; is('학습형 AI: 없는 반응을 말하지 않음', AI.learnInsights(p).filter((t) => /바짝 붙어 막음|먼 거리 슛을 더 쏨/.test(t)), []);
  const say = (L, a, b) => c.BB.Ceremony.choose({ winner: 0, score: [a, b], tl: [Object.assign({ stl: 0, ank: 0, dunk: 0, three: 0, blk: 0, down: 0 }, L), {}], lead: { team: 0, clock: 40, pts: 2 } }); is('세리머니: 덩크가 없으면 "골밑의 지배자"가 아님', [/골밑의 지배자/.test(say({}, 10, 4).tag), /골밑의 지배자/.test(say({ dunk: 3 }, 10, 4).tag)], [false, true]); is('세리머니: 발목 브레이크로 이겼으면 "너무 뺏겼어"가 아님', [/뺏겼어/.test(say({ ank: 6 }, 10, 4).lost), /뺏겼어/.test(say({ stl: 6 }, 10, 4).lost)], [false, true]);
}
{ // X슛을 놓는 순간 골대 반대쪽 방향키를 누르고 있어도, 이미 떠난 공으로 크로스오버하지 않음
  const out = []; for (const hold of [6, 14, 22, 60]) for (let seed = 1; seed <= 10; seed++) { const s = start({ seed, x0: rim - 4.6, x1: rim - 3.4 }); let shot = false; for (let t = 0; t < 90; t++) { S.step(s, [(t < hold ? B.ACT : 0) | (t > 2 ? B.L : 0), t > 2 ? B.L : 0]); if (has(s, 'shot', 0)) shot = true; if (shot && (has(s, 'crossover', 0) || has(s, 'broke', 1))) { out.push([hold, seed]); break; } if (shot && s.ball.holder >= 0) break; } if (!shot) out.push('안 쏨'); }
  is('X슛: 공을 놓은 뒤에 크로스오버나 발목 브레이커가 나오지 않음', out.length, 0);
}
{ // 셀프 앨리웁 중에 얼음 땡을 맞으면 언 채로 잡아 꽂지 못함
  let tried = 0, dunk = 0; for (let k = 4; k <= 30; k++) { const s = start({ seed: 3, x0: rim - 3.2, x1: rim - 1.6, supers: ['meteor', 'freeze'] }); s.players[1].superM = 1; let up = -1, ice = false; for (let t = 0; t < 260 && s.phase === 'play'; t++) { const a = t === 0 ? B.R | B.DASH : up < 0 && t >= 2 ? B.UP : 0; if (a & B.UP) up = t; S.step(s, [a, up >= 0 && t === up + k ? B.SUP : 0]); if (s.players[0].act === 'frozen' && s.ball.holder < 0) ice = true; if (ice && has(s, 'alley', 0)) dunk++; } if (ice) tried++; }
  is('얼음 땡: 앨리웁을 띄운 뒤 얼면 잡지 못함', [tried > 5, dunk], [true, 0]);
}
{ // 스프링을 켠 셀프 앨리웁: 달리던 방향키를 계속 눌러도, 놓아도 똑같이 잡음
  const go = (hold, d) => { const s = start({ seed: 3, x0: rim - d, x1: 1, items: [{ k: 'spring', lv: 1 }, null] }), p = s.players[0]; p.itemM = 1; for (let t = 0; t < 160; t++) { S.step(s, [t === 0 ? B.ITEM : t === 4 ? B.R | B.DASH : t === 7 ? B.R | B.UP : t < 7 || hold ? B.R : 0, 0]); if (has(s, 'alley', 0)) return 1; } return 0; };
  const D = [4.1, 4.2, 4.3, 4.4, 4.5]; is('스프링 앨리웁: 방향키를 누르고 있어도 잡음', D.map((d) => go(true, d)), D.map((d) => go(false, d))); is('스프링 앨리웁: 놓으면 잡힘(검사가 뜻이 있는지)', D.some((d) => go(false, d)), true);
}
{ // 멈추는 동작이 대시 중에 나와도 미끄러지지 않음: 골대 반대쪽 대시 중 페이크, 발목을 빼앗긴 수비
  const s = start({ seed: 3, x0: 6, x1: 1 }), p = s.players[0]; S.step(s, [B.L | B.DASH, 0]); S.step(s, [B.L, 0]); S.step(s, [B.DOWN, 0]); const x = p.x, fake = p.act; for (let t = 0; t < 14; t++) S.step(s, [0, 0]);
  const q = start({ seed: 3, x0: 6, x1: 7.4 }), o = q.players[1]; q.players[0].facing = 1; S.step(q, [0, B.L | B.DASH]); S.step(q, [B.R | B.DASH, B.L]); S.step(q, [B.R, B.L]); let x1 = null, far = 0; for (let t = 0; t < 30; t++) { S.step(q, [B.R, t === 0 ? B.L | B.ACT : 0]); if (x1 == null && has(q, 'ankle', 1)) x1 = o.x; if (x1 != null && o.act === 'whiff') far = Math.max(far, Math.abs(o.x - x1)); }
  is('대시 중 페이크: 그 자리에 멈춤', [fake, Math.abs(p.x - x) < 0.2], ['fake', true]); is('대시 중 발목을 빼앗긴 수비: 그 자리에 멈춤', [x1 != null, far < 0.2], [true, true]);
}
{ // 스텝백: 골대 반대쪽으로 대시하다 ↑를 누르면 남은 대시가 몸을 골대 쪽으로 밀지 않음. X 세트슛은 그 자리에 섬
  const out = []; for (const [nm, key, max] of [['↑', B.UP, 0.05], ['X', B.ACT, 0.05]]) for (const d of [3, 4.5, 6.5]) for (const k of [1, 3, 6, 10]) for (const hold of [0, B.L]) { const s = start({ seed: 4, x0: rim - d, x1: 1 }), p = s.players[0]; S.step(s, [B.L | B.DASH, 0]); for (let t = 1; t < k; t++) S.step(s, [B.L, 0]); const x = p.x; let far = 0; for (let t = 0; t < 30; t++) { S.step(s, [key | hold, 0]); far = Math.max(far, p.x - x); if (key === B.ACT) far = Math.max(far, x - p.x - 0.12); } if (far > max) out.push([nm, d, k, hold ? '누른 채' : '', +far.toFixed(2)]); }
  is('뒤로 대시하다 슛: 골대 쪽으로 튀어 나가지 않고, X 세트슛은 미끄러지지 않음', out, []);
  const f = start({ seed: 4, x0: rim - 7, x1: 1 }), q = f.players[0]; S.step(f, [B.R | B.DASH, 0]); S.step(f, [B.R, 0]); const x = q.x; for (let t = 0; t < 12; t++) S.step(f, [B.R | B.UP, 0]); is('골대 쪽으로 대시하다 쏘는 슛은 전처럼 앞으로 나가며 뜸', q.x - x > 1, true);
}
{ // 대시 덩크: 골대를 지나쳤다가 꽂는 순간 되돌아오지 않음
  const out = []; let n = 0; for (const d of [0.7, 1, 1.35, 2, 2.6, 3]) for (let k = 1; k <= 11; k++) { const s = start({ seed: 5, x0: rim - d, x1: 1 }), p = s.players[0]; let px = p.x, jump = 0, over = 0, slam = false, side = 0; for (let t = 0; t < 90 && !slam; t++) { if (t === k) side = Math.sign(rim - p.x) || 1; /* 뛰는 순간 골대의 어느 쪽에 있었나 */ S.step(s, [t === 0 ? B.R | B.DASH : t < k ? B.R : B.UP, 0]); slam = has(s, 'slam', 0) && !has(s, 'alley', 0); if (slam) jump = Math.abs(p.x - px); else if (side) over = Math.max(over, (p.x - rim) * side); px = p.x; if (p.oop) break; } if (slam) { n++; if (jump > 0.35 || over > 0.1) out.push([d, k, +jump.toFixed(2), +over.toFixed(2)]); } }
  is('대시 덩크: 골대를 지나치지 않고 꽂는 순간 튀지 않음', [n > 15, out], [true, []]);
}
{ // AI: 수비하다 뜻 없이 대시하지 않음(대시 단추를 안 눌렀는데 나온 대시), 공중에 뜬 사람이나 못 뺏는 특수기에 손과 자석을 쓰지 않음, 학습형이 상대의 스틸을 모두 셈
  const st = Object.keys(c.BB.AI_STYLES); let dash = 0, air = 0, mag = 0, real = 0, seen = 0; for (let g = 0; g < 30; g++) { const s = S.createMatch({ seed: 7000 + g * 11, supers: ['magnet', ['meteor', 'thunder', 'tornado'][g % 3]] }), lv = ['normal', 'hard', 'genius'][g % 3], ai = [0, 1].map((i) => AI.createAI(i, st[(g + i * 2) % 5], g + i, i ? 'hard' : lv)), n0 = ai[0].prof ? ai[0].prof.stealTries : 0;
    for (let t = 0; t < 60 * 300 && s.phase !== 'over'; t++) { const h = s.ball.holder, up = s.players.map((p) => !p.onGround), act = s.players.map((p) => p.act), b = [0, 1].map((i) => AI.think(ai[i], s)); S.step(s, b); for (const e of s.events) { if (e.type === 'dash' && h === 1 - e.who && !(b[e.who] & B.DASH)) dash++; if (e.type === 'reach' && h === 1 - e.who && up[h]) air++; if (e.type === 'super' && e.kind === 'magnet' && h === 1 - e.who && ['super', 'thunder', 'spin', 'hang'].includes(act[h])) mag++; if (ai[0].prof && e.who === 1 && h === 0 && ['reach', 'steal', 'ankle'].includes(e.type)) real++; } } if (ai[0].prof) seen += Math.round(ai[0].prof.stealTries - n0); }
  is('AI: 뜻 없는 대시, 공중에 대고 뻗는 손, 안 통하는 자석 손이 없음', [dash, air, mag], [0, 0, 0]); is('학습형 AI: 성공한 스틸까지 모두 셈', [real > 30, Math.abs(real - seen) <= 1], [true, true]);
}
{ // AI: 페이크 바로 뒤의 슛도 반응 시간이 지나야 막으러 뜸(수비형 어려움 = 0.16초, 전에는 0~2틱)
  let fast = 0, jumps = 0; for (let seed = 1; seed <= 120; seed++) { const s = start({ seed, x0: rim - 5, x1: rim - 4 }), ai = AI.createAI(1, 'lockdown', seed, 'hard'); let up = -1; for (let t = 0; t < 60; t++) { const a = t === 2 ? B.DOWN : t >= 14 ? B.UP : 0, was = s.players[1].onGround; S.step(s, [a, AI.think(ai, s) & ~B.ACT]); if (up < 0 && has(s, 'jump', 0)) { up = t; if (!s.players[1].onGround) break; } else if (up >= 0 && was && has(s, 'jump', 1)) { jumps++; if (t - up < 9) fast++; break; } } }
  is('AI: 페이크 뒤의 슛을 반응 시간 없이 막지 않음', [jumps > 20, fast], [true, 0]);
}
console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);

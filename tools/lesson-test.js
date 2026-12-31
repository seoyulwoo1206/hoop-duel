// 기술 배우기 검사: 배운 대로 해야만 성공으로 세는지, 안 되면 까닭을 말해 주는지, 말풍선이 늘 나오는지, 터치에서 글이 맞는지. 실행: node tools/lesson-test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
let bad = 0; const is = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(`${ok ? '통과' : '실패'} · ${name}${ok ? '' : ` | 나온 값 ${JSON.stringify(got).slice(0, 900)} | 바란 값 ${JSON.stringify(want)}`}`); };
function boot(touch) {
  const m = {}, el = () => ({ classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, addEventListener() {}, querySelectorAll: () => [], style: {} }), c = { console, Math, JSON, Object, Array, Date, Promise, Map, Set, URLSearchParams, location: { search: touch ? '?touch=1' : '?touch=0' }, screen: { width: 800, height: 400 }, localStorage: { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }, NodeFilter: { SHOW_TEXT: 4 }, MutationObserver: class { observe() {} }, performance, innerWidth: 800, innerHeight: 400, addEventListener() {} };
  c.document = Object.assign(el(), { getElementById: el, body: el(), createTreeWalker: () => ({ nextNode: () => null }), createDocumentFragment: el }); c.window = c; vm.createContext(c);
  for (const f of ['config.js', 'store.js', 'sim.js', 'ai.js', 'career.js', 'train.js', 'intro.js', 'touch.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), c, { filename: f }); return c.BB;
}
const BB = boot(false), B = BB.BTN, T = BB.Train, C = BB.CONFIG, rim = BB.Sim.rimX(1);
// play(레슨, 조작): 조작(me, s, T, 이번 판에서 지난 틱) → 버튼. 20판쯤 해 보고 성공 수, 나온 말, 말풍선이 없던 틱을 모은다
function play(id, act, ticks) {
  const L = T.LESSONS.find((l) => l.id === id), goal = L.goal; L.goal = 1e9; const s = BB.Sim.createMatch({ seed: 5, supers: ['meteor', 'meteor'], items: [{ k: 'shoes', lv: 3 }, null] }); for (let k = 0; k < 600 && s.phase !== 'play'; k++) BB.Sim.step(s, [0, 0]);
  const t = T.begin(id, s), out = { n: 0, tries: 0, said: new Set(), blank: 0, live: 0, tips: new Set() }; let at = t.placedAt;
  for (let k = 0; k < (ticks || 6000); k++) { if (t.placedAt !== at) { at = t.placedAt; out.tries++; } const c = T.coach(t, s); if (s.phase === 'play') { out.live++; if (!c) out.blank++; else out.tips.add(c.k.join('') + ' ' + c.t); } BB.Sim.step(s, [act(s.players[0], s, t, s.tick - at) | 0, T.bot(t, s)]); T.update(t, s); if (t.msgT > 0 && t.msg !== '좋아요!') out.said.add(t.msg); }
  out.n = t.n; L.goal = goal; return out;
}
const hold = (n, from) => { let t0 = -1; return (on) => { if (on && t0 < 0) t0 = 0; if (t0 >= 0) { t0++; if (t0 > (from || 0) && t0 <= n + (from || 0)) return true; if (t0 > n + 60) t0 = -1; } return false; }; };
{ // 덩크
  const run = (n) => { const h = hold(n); return play('dunk', (me, s, t, k) => (h(rim - me.x < C.dunkRange - 0.15 && me.onGround && s.ball.holder === 0) ? B.UP : rim - me.x > C.dunkRange - 0.2 && me.onGround ? B.R : 0)); };
  const tap = run(6), full = run(50); is('덩크: 톡 누르면 성공이 아니고, 까닭을 말해 줌', [tap.n, tap.tries > 5, [...tap.said].some((x) => /꽂을 때까지/.test(x))], [0, true, true]); is('덩크: 꾹 누르면 성공', full.n > 5, true);
}
{ // 더블 클러치: 말풍선대로(↑를 누른 채 ↓) 하면 되고, ↑를 놓고 ↓를 누르면 까닭을 말해 줌
  const run = (keep) => { let t0 = -1; return play('clutch', (me, s, t, k) => { if (me.onGround && s.ball.holder === 0) { t0 = -1; return rim - me.x > C.dunkRange - 0.2 ? B.R : B.UP; } if (!me.dunk) return 0; t0++; return t0 < 6 ? B.UP : (keep ? B.UP : 0) | B.DOWN; }); };
  const a = run(true), b = run(false); is('더블 클러치: ↑를 누른 채 ↓면 성공', a.n > 3, true); is('더블 클러치: ↑를 놓으면 까닭을 말해 줌', [b.n, [...b.said].some((x) => /누른 채/.test(x))], [0, true]); is('더블 클러치: 말풍선에 두 키가 함께 나옴', [...a.tips].some((x) => /^↑↓/.test(x)), true);
}
{ // 말풍선: 모든 레슨에서, 말풍선에 나온 키를 그대로 누르는 사람
  const KEY = { '→': B.R, '←': B.L, '↑': B.UP, '↓': B.DOWN, X: B.ACT, Z: B.SUP, C: B.ITEM }, none = [], stuck = [];
  for (const l of T.LESSONS) {
    let late = 0; const r = play(l.id, (me, s, t, k) => { const c = T.coach(t, s); if (!c) return 0; if (c.k[0] === c.k[1] && c.k.length === 2) return me.dashCD > 0 ? 0 : KEY[c.k[0]] | B.DASH; if (me.charging && (late || /떼기/.test(c.t) && c.now)) { const key = l.id === 'set' ? B.ACT : B.UP, down = l.id === 'bank' ? B.DOWN : 0; return ++late < 7 ? key | down : down; } late = 0; if (/기다리기\)/.test(c.t)) return 0; /* '떼기'를 보고 0.12초 뒤에 뗀다 */ return c.k.reduce((a, x) => a | KEY[x], 0); }, 9000);
    if (r.blank) none.push([l.id, r.blank]); if (!r.n) stuck.push(l.id);
  }
  is('19개 레슨 모두 말풍선이 늘 나옴', none, []); is('말풍선대로만 해도 모든 레슨을 끝낼 수 있음', stuck, []);
}
{ // 다른 기술로 성공하지 않음
  const euro = play('xover', (me, s, t, k) => (k === 2 ? B.R | B.DASH : me.dashT > 0 ? B.DOWN | B.R : 0)); is('크로스오버: 유로 스텝은 안 셈', euro.n, 0);
  const green = (key) => (me, s, t, k) => (k < 20 || s.ball.holder !== 0 || me.charging && me.marker >= C.greenCenter ? 0 : key); const x = play('shot', green(B.ACT)), u = play('shot', green(B.UP)); is('점프슛 레슨: X 제자리 슛은 안 세고 알려 줌', [x.n, [...x.said].some((q) => /↑로/.test(q))], [0, true]); is('점프슛 레슨: ↑ 초록은 셈', u.n > 5, true);
  const bank = play('bank', green(B.ACT), 20000); is('뱅크슛: ↓ 없이 우연히 백보드를 맞은 것은 안 셈', bank.n, 0);
}
{ // 바로 한 판의 스틸 단계: 상대를 지나쳐도 상대 쪽을 가리킴
  const s = BB.Sim.createMatch({ seed: 5 }); s.phase = 'play'; const t = BB.Intro.begin(s); t.step = 2; const at = (a, b) => { s.players[0].x = a; s.players[1].x = b; return BB.Intro.coach(t, s).k[0]; }; is('스틸 화살표: 상대가 오른쪽이면 →, 왼쪽이면 ←', [at(3, 6), at(9, 6)], ['→', '←']);
}
{ // 터치 글: 키보드 키 이름이 남지 않고, 조사가 맞고, 없는 단추를 말하지 않음
  const W = boot(true), wrong = [], X = (l) => (l.id === 'steal' ? '스틸' : ''), see = (id, t, act) => { const o = W.keyText(t, act); if (/Shift|[↑↓]|액션|\[템\]|\[슛\](를|가|로(?!\S)|는)|방향(를|로(?!\S)|가)(?![가-힣])|(^|[^A-Za-z])[XZC](?![A-Za-z])/.test(o) || /[가-힣\]] ▶ [가-힣\[]/.test(o)) wrong.push([id, o]); };
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'train.js'), 'utf8'), strs = (src.split('const LESSONS = [')[1].split('// 목록 화면의 묶음')[0] + src.split('const STEPS = {')[1]).split('\n').filter((l) => !/^\s*\/\//.test(l)).flatMap((l) => [...l.replace(/\bk: \[[^\]]*\]/g, '').matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1])).filter((t) => /[가-힣]/.test(t));
  for (const l of W.Train.LESSONS) { see(l.id + ' how', l.how, X(l)); see(l.id + ' tip', l.tip, X(l)); } for (const t of strs) see('글', t); is(`터치에서 보이는 연습 글 ${strs.length}개에 키보드 말이나 틀린 조사가 없음`, wrong, []);
  { const B2 = W.Train.LESSONS.find((l) => l.id === 'block'), H2 = W.Train.LESSONS.find((l) => l.id === 'hands'); is('수비할 때의 ↑는 단추에 적힌 대로 [점프]', [/\[점프\]/.test(W.keyText(B2.how, '스틸')) && !/\[슛\]/.test(W.keyText(B2.how, '스틸')), /\[점프\]로 블록/.test(W.keyText(H2.tip)), W.keyText('↑는 블록 점프예요'), W.keyText('순간 같이 ↑로 블록!'), W.keyName('↑', '스틸'), W.keyName('↑', '제자리')], [true, true, '[점프]는 블록 점프예요', '순간 같이 [점프]로 블록!', '점프', '슛']); }
  is('예: 더블 클러치', W.keyText('↑ 덩크 점프 → ↑를 누른 채'), '[슛] 덩크 점프 → [슛]을 누른 채'); is('예: 유로 스텝', W.keyText('골대 쪽으로 대시(→ → 또는 Shift+→)하다가 ↓ → 두 걸음으로'), '골대 쪽으로 대시(▶▶)하다가 [▼] → 두 걸음으로'); is('예: 대시', W.keyText('같은 방향키를 빠르게 두 번(← ← 또는 → →), 또는 Shift + 방향키'), '같은 방향을 빠르게 두 번(◀◀ 또는 ▶▶)'); is('예: 스틸은 [스틸], 아이템은 [아이템]', [W.keyText('멈추면 X', '스틸'), W.keyText('깜빡이면 C')], ['멈추면 [스틸]', '깜빡이면 [아이템]']); is('키보드에서는 그대로', BB.keyText('↑를 꾹'), '↑를 꾹');
}
{ // 틀린 까닭을 말하지 않음, 앞의 표시가 남아 다른 기술로 성공하지 않음
  const at = (id, set, ev) => { const L = T.LESSONS.find((l) => l.id === id), s = BB.Sim.createMatch({ seed: 5 }); s.phase = 'play'; const t = T.begin(id, s); if (set) set(s, t); s.events = [ev]; T.update(t, s); return [t.n, t.msgT > 0 ? t.msg : '']; }, shot = (o) => Object.assign({ type: 'shot', who: 0 }, o);
  is('뱅크슛: 딱 맞춘 슛에 늦었다고 하지 않음', at('bank', null, shot({ bankAim: true, grade: 'perfect' }))[1], '');
  const near = at('hands', (s) => { s.players[0].x = s.players[1].x - 0.8; s.players[0].hands = true; }, { type: 'shot', who: 1 })[1]; is('손 들기: 바로 앞에 있으면 너무 멀다고 하지 않음', [/멀/.test(near), near !== ''], [false, true]);
  is('달리며 X(플로터)를 쏘면 타이밍 탓을 하지 않음', ['shot', 'set', 'three'].filter((id) => /빨랐|늦었|아니라 X/.test(at(id, null, shot({ touch: 'floater', grade: 'floater', set: id === 'shot' && false }))[1])), []);
  const s = BB.Sim.createMatch({ seed: 5 }); s.phase = 'play'; const t = T.begin('oop', s); Object.assign(s.ball, { alley: true, banked: true, touchKind: 'fade' }); t.resetAt = s.tick; s.events = []; T.update(t, s); is('다시 세우면 앞 슛의 표시(앨리웁·뱅크·플로터)가 지워짐', [!!s.ball.alley, !!s.ball.banked, s.ball.touchKind || ''], [false, false, '']);
  { const s = BB.Sim.createMatch({ seed: 5 }); s.phase = 'play'; s.tick = 1000; const t = T.begin('shot', s); s.events = [shot({ grade: 'perfect' })]; T.update(t, s); is('퍼펙트 슛이 림에 닿을 때까지 장면을 되돌리지 않음', [t.n, t.resetAt - s.tick >= 90], [1, true]); }
  const far = (id, key) => { const r = play(id, (me, s, t, k) => key(me, k), 1500); return [...r.said]; };
  const a = far('oop', (me, k) => (k === 1 ? B.R | B.DASH : k > 3 && k < 20 ? B.UP | B.R : k <= 3 ? B.R : 0)); is('앨리웁: 멀어서 안 된 것을 대시 탓으로 하지 않음', [a.some((x) => /대시하는 중에/.test(x)), a.some((x) => /가까이/.test(x))], [false, true]);
  const f = far('floater', (me, k) => (k < 12 ? B.R : k < 30 ? B.R | B.ACT : 0)); is('플로터: 멀어서 안 된 것을 달리기 탓으로 하지 않음', [f.some((x) => /달리면서 X/.test(x)), f.some((x) => /가까이/.test(x))], [false, true]);
  // 초록에 들어온 뒤에는 계속 '지금 떼기'
  const c = BB.Sim.createMatch({ seed: 5 }); c.phase = 'play'; const ct = T.begin('shot', c); Object.assign(c.players[0], { charging: 1, onGround: false }); is('말풍선: 막대가 초록에 있는 동안 떼라고 함', [C.greenCenter - 0.02, C.greenCenter, C.greenCenter + 0.05].map((m) => { c.players[0].marker = m; return !!T.coach(ct, c).now; }), [true, true, true]);
  // 스틸: 공이 있는 쪽으로 보냄
  const z = BB.Sim.createMatch({ seed: 5 }); z.phase = 'play'; const zt = T.begin('steal', z); z.players[1].facing = 1; z.players[0].x = z.players[1].x - 0.6; is('스틸: 상대가 오른쪽을 보면 오른쪽으로 가라고 함', T.coach(zt, z).k[0], '→');
  // 골대 반대쪽으로 대시하면 앨리웁·유로 스텝을 시키지 않음
  is('반대쪽 대시 중에는 앨리웁·유로 스텝을 시키지 않음', ['oop', 'euro'].map((id) => { const s = BB.Sim.createMatch({ seed: 5 }); s.phase = 'play'; const t = T.begin(id, s); Object.assign(s.players[0], { x: rim - 2.5, facing: -1, dashT: 6 }); return !!T.coach(t, s).now; }), [false, false]);
  // Shift를 먼저 누르고 있는 것은 대시가 아니므로 그렇게 설명하지 않음
  { const s = BB.Sim.createMatch({ seed: 5 }); while (s.phase !== 'play') BB.Sim.step(s, [0, 0]); const d = (seq) => { const q = JSON.parse(JSON.stringify(s)); let n = 0; for (const k of seq) { BB.Sim.step(q, [k, 0]); if (q.events.some((e) => e.type === 'dash')) n++; } return n; }; const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'train.js'), 'utf8'); is('대시 설명이 실제와 같음', [d([B.DASH, B.DASH, B.DASH | B.R]), d([B.R, B.R, B.R | B.DASH]), /Shift를 누른 채 방향키/.test(src)], [0, 1, false]); }
  // 바로 한 판: 시간이 다 되기 직전에 성공해도 성공
  { const s = BB.Sim.createMatch({ seed: 5 }), t = BB.Intro.begin(s); t.step = 1; t.at = 9.9; s.events = [{ type: 'score', team: 0 }]; BB.Intro.update(t, s); s.events = []; for (let k = 0; k < 80 && t.step === 1; k++) BB.Intro.update(t, s); is('바로 한 판: 막판에 넣은 골도 성공', t.ok, [true]);
    const u = BB.Intro.begin(s); u.step = 2; s.events = [{ type: 'reach', who: 0, beat: true }]; BB.Intro.update(u, s); is('바로 한 판: 붙어서 헛손질했으면 더 가까이 가라고 하지 않음', /가까이/.test(u.msg), false); }
}
console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);

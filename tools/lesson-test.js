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
console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);

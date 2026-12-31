// 모임방 진행 검사(화면·통신은 가짜, party.js와 cup.js는 진짜): 하던 경기에서 끌려 나오지 않는지, 더 할 수 없는 경기를 기다리게 하지 않는지, 알림 쪽지가 사라지는지. 실행: node tools/party-test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
let bad = 0; const is = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(`${ok ? '통과' : '실패'} · ${name}${ok ? '' : ` | 나온 값 ${JSON.stringify(got)} | 바란 값 ${JSON.stringify(want)}`}`); };
const ME = 'BBBB2222', mem = (c) => ({ c, n: c, l: 'jun', on: true, off: 0 });
function boot() {
  let T = 1e6; const ivs = [], els = {}, log = [], sent = [], el = () => ({ classList: { toggle() {}, contains: () => true, add() {}, remove() {} }, addEventListener() {}, style: {}, dataset: {}, textContent: '', innerHTML: '', value: '' });
  const w = { BB: { AppR: { CHARS: { jun: 1 } }, Audio: { sfx() {} }, Screens: { portraits() {} }, League: { on: false, render() {} }, Online: { connected: true, resuming: false } }, document: { hidden: false, getElementById: (i) => els[i] || (els[i] = el()), querySelectorAll: () => [], querySelector: el }, addEventListener() {}, setInterval: (f) => ivs.push(f), setTimeout() {}, location: { search: '', pathname: '/' }, URLSearchParams, Date: { now: () => T }, console, confirm: () => true }; w.window = w;
  const cb = {}, F = w.BB.Friends = { cb, room: null, code: ME, on: true, friends: [], inbox: [], out: [], linked: () => true, online: () => true, owes: () => false, isHost: () => false, pretty: (c) => c, link: () => '', info: () => ({}), send(c, m) { log.push(m.t); sent.push(m); return true; }, result() {}, tunnel: () => ({}), redial() {}, start() {} };
  vm.createContext(w); for (const f of ['cup.js', 'party.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), w, { filename: f });
  const app = { screen: 'online', mode: 'online', online: { ser: null, mineAgain: false, peerAgain: false } };
  w.BB.Party.init({ netV: 8, startWatch() { log.push('관전 시작'); app.mode = 'watch'; app.screen = 'match'; }, app, store: () => 2, go(s) { app.screen = s; }, setName() {}, startSeries(c, a, r, ser) { app.online.ser = ser; app.screen = 'match'; log.push('시작'); }, leaveSeries() { log.push('빠짐:' + app.screen); app.online.ser = null; }, endNow() { log.push('결과 적기'); }, again() { log.push('다음 판'); app.online.mineAgain = true; } });
  return { w, sent, app, F, log, cb, els, Cup: w.BB.Cup, P: w.BB.Party, wait(s) { for (let i = 0; i < s * 2.5; i++) { T += 400; ivs.forEach((f) => f()); } } };
}
// 네 명 토너먼트(2선승)의 준결승을 시작한 상태
function semi() {
  const x = boot(), cup = x.Cup.make('cup', ['AAAA2222', 'CCCC2222', 'DDDD2222', ME], 2), r = { id: 'R', host: 'DDDD2222', mode: 'cup', need: 2, phase: 'play', members: ['AAAA2222', ME, 'CCCC2222', 'DDDD2222'].map(mem), asked: [], cup, no: 1 };
  x.r = r; x.F.room = r; x.cb.room(r); x.m = x.Cup.matchOf(cup, ME); x.me = x.m.a === ME ? 0 : 1; x.P.enter(); x.cb.msg(x.me ? x.m.a : x.m.b, { t: 'rdy', k: 'R.1.' + x.m.id });
  x.other = () => { const o = x.Cup.live(cup).find((q) => q.id !== x.m.id); x.Cup.report(cup, o.id, 0, 0, [5, 1]); x.Cup.report(cup, o.id, 1, 0, [5, 1]); x.cb.room(r); };
  x.over = () => { x.P.gameOver(x.app.online.ser, { winner: x.me, score: [5, 3] }); }; x.said = () => { x.Cup.report(cup, x.m.id, 0, x.me, [5, 3]); x.cb.room(r); }; x.gone = () => { x.Cup.drop(cup, x.me ? x.m.a : x.m.b); x.cb.room(r); }; x.next = () => { x.app.screen = 'match'; x.app.online.ser.over = false; x.log.length = 0; };
  return x;
}
{ const x = boot(); x.F.room = { id: 'R', host: 'DDDD2222', mode: 'cup', need: 1, phase: 'room', members: [ME, 'DDDD2222'].map(mem), asked: [], cup: null, no: 0 }; x.app.net = null; x.w.BB.Online.role = 'host'; x.cb.room(x.F.room); is('모임방에 들어가면 코드로 만든 방은 닫힘(엉뚱한 사람과 경기가 시작되지 않게)', x.log.filter((t) => /빠짐/.test(t)).length, 1); }
{ const x = semi(); is('대회 경기로 넘어가기 전에, 막 끝난 경기의 결과부터 적음', x.log.indexOf('결과 적기') >= 0 && x.log.indexOf('결과 적기') < x.log.indexOf('시작'), true); }
{ const x = semi(); is('준결승이 시작됨', [x.app.screen, x.app.online.ser.key], ['match', 'R.1.' + x.m.id]); x.other(); x.gone(); x.wait(20); is('경기 중에 상대가 대회에서 빠지고 다음 상대가 정해져도 하던 판을 계속함', [x.app.screen, x.log.filter((t) => /빠짐/.test(t))], ['match', []]); x.over(); is('그 판으로 끝남', [x.app.online.ser.done, !!x.app.online.ser.cut], [true, true]); x.app.screen = 'result'; x.wait(12); is('끝난 뒤 다음 상대에게 넘어감', x.app.online.ser, null); }
{ const x = semi(); x.over(); x.said(); x.app.screen = 'result'; x.other(); x.gone(); x.wait(3); x.next(); x.wait(20); is('결과 화면에서 새 상대가 정해진 뒤 시작한 다음 판에서도 끌려 나오지 않음', [x.app.screen, x.log.filter((t) => /빠짐/.test(t))], ['match', []]); x.over(); is('그 판을 마지막으로 끝남', x.app.online.ser.done, true); x.app.screen = 'result'; x.wait(12); is('끝난 뒤 다음 상대에게 넘어감(2)', x.app.online.ser, null); }
{ const x = semi(); x.gone(); is('상대가 빠졌는데 다음 상대가 아직 없어도 하던 판은 계속함', x.app.screen, 'match'); x.over(); is('그 판으로 끝나고 까닭을 앎(영영 안 올 다음 판을 기다리게 하지 않음)', [x.app.online.ser.done, !!x.app.online.ser.cut], [true, true]); x.app.screen = 'result'; x.log.length = 0; x.wait(60); is('다음 판을 저절로 누르지 않음', x.log.includes('다음 판'), false); }
{ const x = semi(); x.over(); x.gone(); is('판이 끝나고 결과가 나오기 전에 상대가 빠져도 그 판으로 끝남', [x.app.online.ser.done, !!x.app.online.ser.cut], [true, true]); }
{ const x = semi(); x.over(); x.said(); x.app.screen = 'result'; x.gone(); x.log.length = 0; x.wait(60); is('결과 화면에서 상대가 빠지고 다음 상대가 없으면 모임방으로 돌아가고 알려 줌', [x.app.screen, x.log.includes('다음 판')], ['online', false]); }
{ const x = semi(); x.over(); x.said(); x.app.screen = 'result'; x.other(); x.gone(); x.wait(2); x.Cup.drop(x.r.cup, x.Cup.matchOf(x.r.cup, ME).a === ME ? x.Cup.matchOf(x.r.cup, ME).b : x.Cup.matchOf(x.r.cup, ME).a); x.cb.room(x.r); x.wait(60); is('결과 화면에서 상대에 이어 다음 상대까지 빠지면 모임방으로 돌아감', x.app.screen, 'online'); }
{ const x = semi(); x.over(); x.F.room = null; x.cb.room(null, '방장이 방을 닫았어요'); x.over(); is('판이 끝난 직후 방이 닫혀도 "이 판까지만"과 단추가 맞음', [x.app.online.ser.done, x.app.online.ser.cut], [true, '방장이 방을 닫았어요']); x.app.screen = 'result'; x.log.length = 0; x.wait(25); is('방이 닫힌 뒤 다음 판을 저절로 누르지 않음', x.log.includes('다음 판'), false); }
{ const x = semi(); x.over(); x.said(); x.app.screen = 'result'; x.other(); x.wait(25); is('아무 일도 없으면 전처럼 20초 뒤 다음 판을 누름', [x.app.online.ser.done, x.log.includes('다음 판')], [false, true]); }
{ // 풀리그에서 내 경기를 모두 끝낸 사람에게 '다음 상대를 기다리는 중'이라고 하지 않음
  const x = boot(), cup = x.Cup.make('league', ['AAAA2222', 'CCCC2222', ME], 1), r = { id: 'R', host: 'AAAA2222', mode: 'league', need: 1, phase: 'play', members: ['AAAA2222', ME, 'CCCC2222'].map(mem), asked: [], cup, no: 1 }; for (let k = 0; k < 9; k++) { const m = x.Cup.matchOf(cup, ME) || (cup.ms.some((q) => q.s !== 'done' && (q.a === ME || q.b === ME)) ? x.Cup.live(cup)[0] : null); if (!m) break; x.Cup.report(cup, m.id, 0, 0, [5, 1]); }
  x.app.screen = 'online'; x.F.pretty = (c) => c; x.F.net = 'on'; x.F.room = r; x.P.setTab('room'); x.cb.room(r); const t = x.els.rmBody.innerHTML; is('풀리그: 내 경기가 모두 끝났으면 그렇다고 알려 줌', [cup.ms.some((q) => q.s !== 'done'), /내 경기는 끝났어요/.test(t)], [true, true]);
}
{ // 게임 버전이 다른 사람끼리는 관전하지 않음(규칙이 달라서 다른 경기가 보인다)
  const cfg = { supers: ['meteor', 'meteor'], looks: ['jun', 'dre'] }, view = (v) => { const x = semi(); x.app.screen = 'online'; x.app.online.ser = null; const o = x.Cup.live(x.r.cup).find((q) => q.id !== x.m.id); x.P.startWatch(o.id); const ask = x.sent.filter((m) => m.t === 'wt').pop(); x.cb.msg(o.a, Object.assign({ t: 'ws', k: 'R.1.' + o.id, g: 0, cfg, w: [0, 0], need: 2, title: '' }, v === undefined ? {} : { v })); return [ask && ask.v, x.log.includes('관전 시작'), /버전이 달라서/.test((x.els.frNotes || {}).innerHTML || '')]; };
  is('관전: 같은 버전이면 시작, 옛 버전(번호 없음)이나 다른 버전이면 까닭을 말하고 안 함', [view(8), view(undefined), view(9)], [[8, true, false], [8, false, true], [8, false, true]]);
  const x = semi(); x.sent.length = 0; x.cb.msg('CCCC2222', { t: 'wt', k: 'R.1.' + x.m.id, on: 1 }); x.cb.msg('DDDD2222', { t: 'wt', v: 8, k: 'R.1.' + x.m.id, on: 1 }); is('관전 요청: 옛 버전에게는 안 된다고 답하고, 같은 버전은 받아 줌', x.sent.filter((m) => m.t === 'we').length, 1);
  is('받은 대진표의 라운드 수가 이상하면 받지 않음', [x.Cup.valid(x.r.cup), x.Cup.valid(Object.assign({}, x.r.cup, { rounds: 300000 })), x.Cup.valid(Object.assign({}, x.r.cup, { rounds: '2' }))], [true, false, false]);
}
{ // 알림 쪽지: 친구 기능을 안 켠 사람(기본)에게도 사라져야 함
  const x = boot(); x.F.on = false; x.app.screen = 'career'; const shown = () => /패배로 기록/.test(x.els.frNotes.innerHTML); x.P.toast({ kind: 'info', once: 'rq', text: '랭크전 패배로 기록했어요' }); const a = shown(); x.app.screen = 'match'; x.wait(1); const b = shown(); x.app.screen = 'career'; x.wait(1); const c = shown(); x.wait(6); is('쪽지: 보임, 경기 중에는 숨김, 끝나면 다시 보임, 5초 뒤 사라짐', [a, b, c, shown()], [true, false, true, false]); }
console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);

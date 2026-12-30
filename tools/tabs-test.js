// 창 두 개 검사: 먼저 켜 둔 창이 오래된 기록으로 새 기록을 덮지 않는지 본다. 실행: node tools/tabs-test.js
//  - 창마다 게임 코드를 따로 켜고(vm), 저장소(localStorage)만 함께 쓰게 한다. 리그 서버는 내 컴퓨터 안의 것(league-local.js)
const fs = require('fs'), path = require('path'), vm = require('vm'); const { make } = require('./league-local.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
let bad = 0; const is = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(`${ok ? '통과' : '실패'} · ${name}${ok ? '' : `\n   나온 값 ${JSON.stringify(got)}\n   바란 값 ${JSON.stringify(want)}`}`); };
function storage(map, wins, me) { // 다른 창이 바꾸면 'storage' 이벤트가 온다(진짜 브라우저처럼 바꾼 창에는 안 옴)
  const tell = (k, v) => { for (const w of wins) if (w !== me) for (const f of w.on) f({ key: k, newValue: v, storageArea: null }); };
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem(k, v) { v = String(v); if (map.get(k) === v) return; map.set(k, v); tell(k, v); }, removeItem(k) { if (map.delete(k)) tell(k, null); }, key: (i) => [...map.keys()][i], get length() { return map.size; } };
}
function machine(S) {
  const map = new Map(), wins = [];
  const open = (files, search) => {
    const me = { on: [] }; wins.push(me);
    const doc = { getElementById: () => null, addEventListener() {}, querySelectorAll: () => [] };
    const c = { console, Math, JSON, Object, Array, Date, Promise, Map, Set, Uint8Array, Uint32Array, TextEncoder, TextDecoder, URLSearchParams, AbortController, crypto: globalThis.crypto, setTimeout: (f, ms) => { const t = setTimeout(f, ms); t.unref(); return t; }, clearTimeout, setInterval: () => 0, clearInterval() {}, document: doc, confirm: () => true, navigator: {},
      location: { hostname: 'localhost', search: search || '', origin: 'http://localhost:8765', pathname: '/' }, localStorage: storage(map, wins, me), sessionStorage: storage(new Map(), [], me),
      fetch: (u, o) => S.fetch(new Request(u, o ? { method: o.method, body: o.body } : {})), addEventListener: (t, f) => { if (t === 'storage') me.on.push(f); } };
    c.window = c; vm.createContext(c); for (const f of files) if (fs.existsSync(path.join(__dirname, '..', 'src', f))) vm.runInContext(read(f), c, { filename: f }); return c.BB;
  };
  return { map, open, get: (k) => JSON.parse(map.get(k)) };
}
const CORE = ['config.js', 'store.js', 'sim.js', 'ai.js', 'career.js'];
const tick = () => new Promise((r) => setImmediate(r)); // 진짜 창 둘은 같은 순간에 코드가 돌지 않으므로, 창을 바꿀 때마다 한 박자 쉰다
(async () => {
  let t = Date.now(); const S = await make({ NOW: () => t, CACHE: 0 });
  { // 커리어
    const M = machine(S), A = M.open(CORE), B = M.open(CORE); await tick(); A.Career.load(); await tick(); A.Career.save(); await tick(); B.Career.load();
    A.Career.addReward({ coins: 500, tokens: 7 }); await tick(); B.Career.addReward({ coins: 10 });
    is('커리어: 먼저 켜 둔 창이 보상을 받아도 다른 창에서 번 코인이 남음', [M.get('hd_career_v2').coins, M.get('hd_career_v2').tokens], [510, 7]);
    const st = A.Career.ALL_STAGES[0], m = Object.assign(A.Career.newMatchStats(), { won: true, points: 20, allowed: 5 });
    A.Career.finish(st, m, A.Career.goalsFor()); const c1 = M.get('hd_career_v2').coins; await tick(); B.Career.setChar('max') || B.Career.setKit('classic'); await tick(); B.Career.attendState(); await tick(); B.Career.claimAttend();
    is('커리어: 다른 창에서 이긴 도장과 별이 남음', [M.get('hd_career_v2').stars[st.id], M.get('hd_career_v2').coins >= c1, M.get('hd_career_v2').attend.days], [3, true, 1]);
    is('커리어: 출석을 두 창에서 두 번 못 받음', [A.Career.claimAttend(), M.get('hd_career_v2').attend.days], [null, 1]);
    A.Career.load().stats.dunks = 10; await tick(); A.Career.save(); await tick(); B.Career.load(); await tick(); const a = A.Career.claimMission('dunks'); await tick(); const b = B.Career.claimMission('dunks'); await tick(); is('커리어: 미션 보상을 두 창에서 두 번 못 받음', [a, b, M.get('hd_career_v2').missions.dunks], [true, false, 1]);
    A.Career.load().coins = 700; await tick(); A.Career.save(); await tick(); B.Career.load(); await tick(); A.Career.buyPerk('battery'); await tick(); B.Career.buyPerk('battery'); await tick(); is('커리어: 같은 카드를 두 창에서 두 번 못 삼', M.get('hd_career_v2').coins, 700 - A.Career.PERK_PRICE.battery);
    const X = M.open(CORE.concat('backup.js')); await tick(); X.Career.load(); await tick(); A.Career.addReward({ coins: 1000 }); const now = M.get('hd_career_v2').coins; await tick(); X.Backup.pack(); await tick(); await tick(); is('커리어: 켜 둔 창에서 내보내기를 해도 새 기록을 안 덮고, 내보낸 것도 새 기록', [M.get('hd_career_v2').coins, JSON.parse(X.Backup.pack()).career.coins], [now, now]);
    A.Career.reset(); await tick(); B.Career.addReward({ coins: 3 }); await tick(); is('커리어: 다른 창에서 처음부터 다시 시작했으면 옛 기록이 되살아나지 않음', M.get('hd_career_v2').coins, 3);
  }
  { // 기술 배우기: 끝낸 순간에 다시 읽고 쓴다
    const M = machine(S), F = CORE.concat('train.js'), A = M.open(F), B = M.open(F), done = (W, id) => { const s = W.Sim.createMatch({ seed: 1 }), T = W.Train.begin(id, s); T.n = T.L.goal - 1; const orig = T.L.count; T.L.count = () => true; s.events = [{ type: 'x' }]; W.Train.update(T, s); T.L.count = orig; };
    A.Career.load(); await tick(); B.Career.load(); const L = A.Train.LESSONS; done(A, L[0].id); await tick(); done(B, L[1].id); await tick(); done(A, L[2].id); await tick();
    is('기술 배우기: 두 창에서 끝낸 기술과 코인이 모두 남음', [Object.keys(M.get('hd_train_v1')).length, M.get('hd_career_v2').coins > 0 && M.get('hd_career_v2').coins % 3], [3, 0]);
  }
  { // 친구 목록
    const F = ['store.js', 'friends.js'], M = machine(S); const A0 = M.open(F); await tick(); A0.Friends.enable(); await tick(); A0.Friends.disable();
    const A = M.open(F), B = M.open(F); await tick(); A.Friends.request('AAAA2222'); await tick(); B.Friends.request('BBBB3333');
    is('친구: 두 창에서 보낸 친구 요청이 모두 남음', M.get('hd_friends').out.map((o) => o.c).sort(), ['AAAA2222', 'BBBB3333']);
    A.Friends.cancel('AAAA2222'); await tick(); B.Friends.request('CCCC4444'); await tick(); is('친구: 한 창에서 취소한 요청이 되살아나지 않음', M.get('hd_friends').out.map((o) => o.c).sort(), ['BBBB3333', 'CCCC4444']);
    const d = M.get('hd_friends'); d.friends = [{ c: 'DDDD5555', k: 'k'.repeat(20), n: '가', l: 'jun', t: 1 }, { c: 'EEEE6666', k: 'k'.repeat(20), n: '나', l: 'jun', t: 1 }]; M.map.set('hd_friends', JSON.stringify(d));
    const C = M.open(F), E = M.open(F); await tick(); C.Friends.remove('DDDD5555'); await tick(); E.Friends.cancel('BBBB3333'); await tick(); is('친구: 한 창에서 지운 친구가 되살아나지 않음', M.get('hd_friends').friends.map((f) => f.c), ['EEEE6666']);
    const N = machine(S), P = N.open(F), Q = N.open(F); await tick(); P.Friends.enable(); const code = N.get('hd_friends').code; await tick(); Q.Friends.enable(); await tick(); is('친구: 두 창에서 켜도 내 친구 코드는 그대로', N.get('hd_friends').code, code);
  }
  { // 리그 참가 정보
    const F = CORE.concat('league.js'), Q = '?league=8787', M = machine(S); let name = '가나'; const api = () => ({ name: () => name, look: () => 'jun', setName: (v) => { name = v; }, toast() {}, shown: () => false }), op = () => { const W = M.open(F, Q); W.League.init(api()); return W; };
    const click = async (W, d) => { const el = { addEventListener(t, f) { this[t] = f; }, isConnected: false, querySelectorAll: () => [], innerHTML: '' }; W.AppR = { CHARS: {} }; W.Screens = { portraits() {} }; W.League.render(el); await new Promise((r) => setTimeout(r, 30)); const b = { dataset: d, disabled: false, closest() { return this; }, parentNode: { querySelector: () => ({ value: name }) } }; await el.click({ target: b }); await new Promise((r) => setTimeout(r, 30)); return el; };
    const A = op(), B = op(); await click(A, { lg: 'join' }); const id = M.get('hd_league').id; is('리그: 한 창에서 참가하면 다른 창도 참가한 것으로 봄', B.League.id, id);
    await click(B, { lg: 'join' }); is('리그: 켜 둔 창에서 또 참가를 눌러도 같은 사람', [M.get('hd_league').id === id, S.env.DB.raw.prepare('SELECT COUNT(*) n FROM players').get().n], [true, 1]);
    const opp = 'f'.repeat(20), g = (W, seed) => W.League.matchOver({ seed, side: 0, opp, score: [5, 1], ot: false, same: true }); S.fetch0 = S.fetch; S.fetch = async () => { throw new Error('인터넷 끊김'); };
    g(A, 11); g(B, 12); await new Promise((r) => setTimeout(r, 60)); g(A, 13); await new Promise((r) => setTimeout(r, 60)); is('리그: 두 창에서 못 보낸 결과가 모두 남음', M.get('hd_league').q.map((x) => x.seed).sort(), [11, 12, 13]); S.fetch = S.fetch0;
    // 지난주 보상: 두 창에서 한 번만
    const wk = '2026-12-21'; t = Date.UTC(2026, 11, 30, 3); S.env.DB.raw.exec(`INSERT INTO standings VALUES ('${wk}', '${id}', 9, 5, 3, 3)`); const C = op(), E = op(); const before = () => (M.map.has('hd_career_v2') ? M.get('hd_career_v2').coins : 0), c0 = before(); for (const W of [C, E]) { await click(W, { lgk: 'this' }); } await click(C, { lg: 'claim' }); await click(E, { lg: 'claim' });
    is('리그: 지난주 보상을 두 창에서 두 번 못 받음', [before() - c0, M.get('hd_league').got], [300, wk]);
    await click(C, { lg: 'leave' }); is('리그: 한 창에서 나가면 다른 창도 나간 것으로 봄', [E.League.id, S.env.DB.raw.prepare('SELECT COUNT(*) n FROM players').get().n], ['', 0]); E.League.matchStart({ seed: 5, side: 0, opp }); await E.League._.flush(); is('리그: 나간 뒤 켜 둔 창이 옛 열쇠를 되살리지 않음', [M.get('hd_league').tok, M.get('hd_league').id, S.env.DB.raw.prepare('SELECT COUNT(*) n FROM players').get().n], ['', '', 0]);
  }
  console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);
})();

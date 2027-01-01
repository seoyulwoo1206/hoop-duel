// 주간 리그 서버 검사(내 컴퓨터 안에서만). 실행: node tools/league-test.js
const { make } = require('./league-local.js');
(async () => {
  let t = Date.UTC(2026, 11, 27, 2), bad = 0; const S = await make({ NOW: () => t, CACHE: 0 }), O = 'https://x';
  const is = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(`${ok ? '통과' : '실패'} · ${name}${ok ? '' : `\n   나온 값 ${JSON.stringify(got)}\n   바란 값 ${JSON.stringify(want)}`}`); };
  const post = async (p, b, h) => (await S.fetch(new Request(O + p, { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b), headers: h }))).json();
  const get = async (q) => (await S.fetch(new Request(`${O}/table?${q}`))).json();
  const tok = (c) => c.repeat(32), P = {}; for (const c of ['a', 'b', 'c']) P[c] = (await post('/join', { token: tok(c), name: '선수' + c, look: 'jun' })).id;
  t = Date.UTC(2026, 11, 28, 3); // 참가한 지 하루가 지난 사람들로 검사(새 참가자 한도는 아래 B에서)
  // 결과를 처음 보내기 전에 진짜 경기처럼 둘 다 시작을 알리고 1분을 보낸다
  const begun = new Set(), begin = async (x, y, seed, sx) => { if (begun.has(seed)) return; begun.add(seed); await post('/start', { token: tok(x), opp: P[y], seed, side: sx }); await post('/start', { token: tok(y), opp: P[x], seed, side: 1 - sx }); t += 6e4; };
  const rep = async (me, opp, seed, side, score, ot) => { await begin(me, opp, seed, side); return post('/result', { token: tok(me), opp: P[opp], seed, side, score, ot }); };
  const play = async (x, y, seed, score, ot) => { await rep(x, y, seed, 0, score, ot); return rep(y, x, seed, 1, score, ot); };
  const pts = async (q) => (await get(q || '')).rows.map((r) => [r.n, r.r, r.p, r.gd, r.w, r.g]);

  is('한 사람만 보내면 기다림', (await rep('a', 'b', 1, 0, [11, 7])).state, 'wait');
  is('같은 사람이 다시 보내도 기다림', (await rep('a', 'b', 1, 0, [11, 7])).state, 'wait'); is('아직 순위 없음', await pts(), []);
  const r1 = await rep('b', 'a', 1, 1, [11, 7]); is('둘이 같으면 반영(진 쪽 0점)', [r1.state, r1.gain, r1.me.r], ['ok', 0, 2]);
  const r2 = await rep('a', 'b', 1, 0, [11, 7]); is('이긴 쪽 3점·1위', [r2.state, r2.gain, r2.me], ['ok', 3, { r: 1, p: 3, gd: 4, w: 1, g: 1 }]);
  await Promise.all([rep('b', 'a', 1, 1, [11, 7]), rep('b', 'a', 1, 1, [11, 7])]); is('여러 번 보내도 한 번만', await pts(), [['선수a', 1, 3, 4, 1, 1], ['선수b', 2, 0, -4, 0, 1]]);
  await rep('a', 'c', 2, 0, [9, 8], true); await Promise.all([1, 2, 3].map(() => rep('c', 'a', 2, 1, [9, 8], true)));
  is('동시에 와도 한 번만, 연장패 1점', await pts(), [['선수a', 1, 6, 5, 2, 2], ['선수c', 2, 1, -1, 0, 1], ['선수b', 3, 0, -4, 0, 1]]);
  is('점수가 다르면 무효', [(await rep('a', 'b', 3, 0, [11, 0])).state, (await rep('b', 'a', 3, 1, [0, 11])).state, (await rep('a', 'b', 3, 0, [11, 0])).state], ['wait', 'differ', 'differ']);
  is('무효는 순위에 안 들어감', (await pts())[0], ['선수a', 1, 6, 5, 2, 2]);
  const lim = []; for (let k = 0; k < 6; k++) lim.push((await play('b', 'c', 100 + k, [5, 3])).state); is('같은 상대는 하루 5판', lim, ['ok', 'ok', 'ok', 'ok', 'ok', 'limit']);
  t += 25 * 36e5; is('하루 지나면 다시', (await play('b', 'c', 200, [5, 3])).state, 'ok');
  await rep('b', 'a', 300, 1, [5, 3]); t += 25 * 36e5; is('하루 넘게 늦은 확인은 무효', (await rep('a', 'b', 300, 0, [5, 3])).state, 'late'); // 진 쪽만 먼저 보낸 경우(이긴 쪽이 먼저면 D의 10분 규칙)
  // 나가 버린 경기: go = 둘 다 시작을 알림, 점수는 [왼쪽 a, 오른쪽 b]
  const PT = async (n) => { const r = (await pts('week=all')).find((q) => q[0] === '선수' + n); return r ? [r[2], r[3]] : [0, 0]; };
  const send = (p, me, opp, seed, side, score) => post(p, { token: tok(me), opp: P[opp], seed, side, score });
  const go = async (seed) => { t += 25 * 36e5; await send('/start', 'a', 'b', seed, 0); await send('/start', 'b', 'a', seed, 1); begun.add(seed); t += 6e4; };
  const diff = async (f) => { const x = [await PT('a'), await PT('b')]; const st = await f(); const y = [await PT('a'), await PT('b')]; return [st, y.map((v, i) => [v[0] - x[i][0], v[1] - x[i][1]])]; };
  const none = [[0, 0], [0, 0]];
  await go(400); is('지다가 나가면 0:10 패배', await diff(async () => (await send('/quit', 'b', 'a', 400, 1, [6, 2])).state), ['ok', [[3, 10], [0, -10]]]);
  is('나간 뒤 남은 쪽이 보내면 바로 승리', (({ state, ff, gain }) => [state, ff, gain])(await send('/left', 'a', 'b', 400, 0, [6, 2])), ['ok', 1, 3]);
  await go(401); is('동점에 나가도 패배', await diff(async () => (await send('/quit', 'a', 'b', 401, 0, [4, 4])).state), ['ok', [[0, -10], [3, 10]]]);
  await go(402); is('크게 이기다가 나가면 무효', await diff(async () => [(await send('/quit', 'a', 'b', 402, 0, [9, 1])).state, (await send('/left', 'b', 'a', 402, 1, [9, 1])).state]), [['ahead', 'ahead'], none]);
  await go(409); is('4점 차로 이기다가 나가면 무효', await diff(async () => (await send('/quit', 'a', 'b', 409, 0, [6, 2])).state), ['ahead', none]);
  await go(410); is('3점 차로 이기다가 나가면 몰수패', await diff(async () => (await send('/quit', 'a', 'b', 410, 0, [5, 2])).state), ['ok', [[0, -10], [3, 10]]]);
  await go(411); is('3점 차로 이기던 상대가 사라져도 몰수패', await diff(async () => { await send('/lost', 'a', 'b', 411, 0); t += 3e4; await send('/left', 'a', 'b', 411, 0, [2, 5]); t += 181e3; await get(''); return 0; }), [0, [[3, 10], [0, -10]]]);
  await go(403); is('시작을 안 알린 경기는 나가도 그대로', await diff(async () => { await send('/start', 'a', 'b', 4031, 0); return [(await send('/quit', 'a', 'b', 4031, 0, [0, 5])).state, (await send('/left', 'a', 'b', 4031, 0, [5, 0])).state]; }), [['wait', 'late'], none]);
  is('인터넷을 끊고 사라지면 3분 뒤 패배', await diff(async () => { await send('/lost', 'a', 'b', 403, 0); t += 3e4; const r = [(await send('/left', 'a', 'b', 403, 0, [5, 3])).state]; t += 6e4; r.push((await send('/left', 'b', 'a', 403, 1, [5, 3])).state); t += 121e3; await get(''); r.push((await send('/left', 'a', 'b', 403, 0, [5, 3])).state); return r; }), [['claim', 'claim', 'ok'], [[3, 10], [0, -10]]]);
  await go(404); is('이기던 상대가 사라지면 무효', await diff(async () => { await send('/lost', 'a', 'b', 404, 0); t += 3e4; return (await send('/left', 'a', 'b', 404, 0, [1, 8])).state; }), ['ahead', none]);
  await go(405); is('둘 다 끊겼다고 하면 무효', await diff(async () => { await send('/lost', 'a', 'b', 405, 0); t += 4e3; await send('/lost', 'b', 'a', 405, 1); t += 3e4; return [(await send('/left', 'a', 'b', 405, 0, [5, 3])).state, (await send('/left', 'b', 'a', 405, 1, [5, 3])).state]; }), [['cut', 'cut'], none]);
  await go(412); is('지다가 인터넷을 껐다 켜도 몰수패', await diff(async () => { await send('/lost', 'a', 'b', 412, 0); t += 1e4; await send('/left', 'b', 'a', 412, 1, [5, 3]); t += 2e4; const r = (await send('/left', 'a', 'b', 412, 0, [5, 3])).state; t += 181e3; await get(''); return r; }), ['claim', [[3, 10], [0, -10]]]);
  await go(406); is('거짓으로 나갔다고 해도 상대가 끝까지 했으면 무효', await diff(async () => { await send('/left', 'a', 'b', 406, 0, [5, 3]); t += 6e4; return (await rep('b', 'a', 406, 1, [5, 9])).state; }), ['differ', none]);
  await go(413); is('끊겼다 이어진 뒤 상대가 나가면 둘 다 끊김이 아니라 몰수패', await diff(async () => { await send('/lost', 'a', 'b', 413, 0); await send('/lost', 'b', 'a', 413, 1); t += 3e3; await send('/back', 'a', 'b', 413, 0); await send('/back', 'b', 'a', 413, 1); t += 11e3; await send('/lost', 'a', 'b', 413, 0); t += 3e4; const r = [(await send('/left', 'a', 'b', 413, 0, [5, 3])).state]; t += 181e3; await get(''); r.push((await send('/left', 'a', 'b', 413, 0, [5, 3])).state); return r; }), [['claim', 'ok'], [[3, 10], [0, -10]]]);
  await go(414); is('이어졌다고 거짓으로 알려도 상대의 끊김 기록은 안 지워짐', await diff(async () => { await send('/lost', 'a', 'b', 414, 0); t += 1e4; await send('/back', 'b', 'a', 414, 1); await send('/left', 'b', 'a', 414, 1, [5, 3]); t += 2e4; const r = (await send('/left', 'a', 'b', 414, 0, [5, 3])).state; t += 181e3; await get(''); return r; }), ['claim', [[3, 10], [0, -10]]]);
  await go(407); is('끊겼다가 이어서 끝까지 하면 보통 결과', await diff(async () => { await send('/lost', 'a', 'b', 407, 0); await send('/lost', 'b', 'a', 407, 1); return (await play('a', 'b', 407, [7, 4])).state; }), ['ok', [[3, 3], [0, -3]]]);
  await go(408); is('나감을 동시에 여러 번 보내도 한 번만', await diff(async () => { await Promise.all([1, 2, 3].map(() => send('/quit', 'b', 'a', 408, 1, [6, 2]))); return 0; }), [0, [[3, 10], [0, -10]]]);
  t = Date.UTC(2026, 11, 30, 3); await S.env.DB.raw.exec("DELETE FROM standings WHERE week > '2026-12-28' AND week <> 'all'");
  is('안 들어온 상대', (await post('/result', { token: tok('a'), opp: 'f'.repeat(20), seed: 5, side: 0, score: [2, 1] })).state, 'noopp');
  for (const [n, x] of [['자기 자신', { opp: P.a }], ['동점', { score: [3, 3] }], ['이상한 점수', { score: [999, 1] }], ['글자 점수', { score: ['5', 1] }], ['시드 없음', { seed: null }], ['편 없음', { side: 2 }]]) is('막음: ' + n, (await post('/result', Object.assign({ token: tok('a'), opp: P.b, seed: 9, side: 0, score: [2, 1] }, x))).error, 'result');
  is('막음: 참가 안 한 사람', (await post('/result', { token: tok('z'), opp: P.b, seed: 9, side: 0, score: [2, 1] })).error, 'nojoin');
  is('막음: 짧은 열쇠·빈 이름·욕설·깨진 글', [(await post('/join', { token: 'x', name: 'a' })).error, (await post('/join', { token: tok('q'), name: ' <> ' })).error, (await post('/join', { token: tok('q'), name: '씨 발1' })).error, (await post('/join', '{')).error, (await post('/join', 'x'.repeat(2000))).error], ['token', 'noname', 'badname', 'json', 'big']);
  is('다른 사이트에서는 거절', (await post('/join', {}, { origin: 'https://evil.example' })).error, 'origin');
  is('순위표에 열쇠가 안 보임', JSON.stringify(await get('id=' + P.a)).includes(tok('a')), false);
  await post('/join', { token: tok('a'), name: '새이름', look: 'dre' }); is('이름 바꾸기', (await get('')).rows.some((r) => r.n === '새이름' && r.l === 'dre'), true);
  S.env.DB.raw.exec(`UPDATE players SET hidden = 1 WHERE id = '${P.b}'`); is('숨긴 사람은 안 보이고 다음 사람이 1위', [(await pts()).map((r) => r[0]), (await get('id=' + P.a)).me.r], [['새이름', '선수c'], 1]); S.env.DB.raw.exec('UPDATE players SET hidden = 0');
  t = Date.UTC(2027, 0, 3, 14, 59); is('일요일 밤 11시 59분은 같은 주', (await get('')).week, '2026-12-28');
  t += 6e4; const nw = await get('id=' + P.b); is('월요일 0시에 새 주', [nw.week, nw.rows.length, nw.last.week, nw.last.r], ['2027-01-04', 0, '2026-12-28', 1]);
  is('지난주·전체 보기', [(await get('week=last')).rows.length, (await get('week=all')).rows.length], [3, 3]);
  await post('/leave', { token: tok('b') }); is('나가면 기록이 모두 지워짐', [(await pts('week=all')).length, S.env.DB.raw.prepare('SELECT COUNT(*) n FROM matches WHERE a = ? OR b = ?').get(P.b, P.b).n], [2, 0]);

  // ── 허점 A~E(2026-12-28에 재현한 것) ──────────────────────
  const HR = 36e5; let sd = 5000, seq = 0; t = Date.UTC(2027, 1, 1, 3);
  const T2 = {}, I = {}; // 이름 → 열쇠, 번호
  const reg = async (n) => { T2[n] = (n + '-' + ++seq + '-').padEnd(32, 'x'); I[n] = (await post('/join', { token: T2[n], name: n.slice(0, 10), look: 'jun' })).id; };
  const old = async (...names) => { for (const n of names) await reg(n); t += 25 * HR; }; // 참가한 지 하루가 지난 사람
  const say = async (p, me, opp, seed, side, score, ot) => post(p, { token: T2[me], opp: I[opp], seed, side, score, ot });
  const both = async (x, y, seed, ms) => { await say('/start', x, y, seed, 0); await say('/start', y, x, seed, 1); t += ms === undefined ? 7e4 : ms; };
  const full = async (x, y, score, ot) => { const k = ++sd; await both(x, y, k); await say('/result', x, y, k, 0, score, ot); return (await say('/result', y, x, k, 1, score, ot)).state; };
  const P2 = async (n) => { const m = (await get('week=all&id=' + I[n])).me; return m ? [m.p, m.g] : [0, 0]; }, P3 = async (...n) => { const o = []; for (const k of n) o.push(await P2(k)); return o; };

  await old('A1', 'A2');
  is('A. 시작을 안 알린 결과는 안 받음(0초 만에 30:0)', [(await say('/result', 'A1', 'A2', 1, 0, [30, 0])).state, (await say('/result', 'A2', 'A1', 1, 1, [30, 0])).state, await P2('A1')], ['nostart', 'nostart', [0, 0]]);
  await say('/start', 'A1', 'A2', 2, 0); t += 7e4; is('A. 한 사람만 시작을 알린 결과도 안 받음', [(await say('/result', 'A1', 'A2', 2, 0, [9, 1])).state, (await say('/result', 'A2', 'A1', 2, 1, [9, 1])).state], ['nostart', 'nostart']);
  await both('A1', 'A2', 3, 5e4); is('A. 시작하고 50초 만에 온 결과는 아직 안 받음', [(await say('/result', 'A1', 'A2', 3, 0, [30, 0])).state, (await say('/result', 'A2', 'A1', 3, 1, [30, 0])).state, await P2('A1')], ['wait', 'wait', [0, 0]]);
  t += 6e3; is('A. 55초가 지난 뒤 다시 보내면 받음', [(await say('/result', 'A1', 'A2', 3, 0, [30, 0])).state, (await say('/result', 'A2', 'A1', 3, 1, [30, 0])).state, await P2('A1')], ['wait', 'ok', [3, 1]]);

  await old('B1', 'B2', 'B3', 'B4', 'B5');
  { const r = []; for (const o of ['B2', 'B3', 'B4', 'B5']) for (let k = 0; k < 5; k++) r.push(await full('B1', o, [5, 1])); is('B. 승점을 얻는 판은 하루 15판', [r.filter((x) => x === 'ok').length, r.slice(15), await P2('B1')], [15, Array(5).fill('limit'), [45, 15]]); }
  is('B. 한도를 채운 사람이 연장에서 지면 0점, 이긴 쪽은 3점', [await full('B5', 'B1', [6, 5], true), await P3('B5', 'B1')], ['ok', [[3, 1], [45, 16]]]);
  t += 25 * HR; is('B. 하루가 지나면 다시', await full('B1', 'B2', [5, 1]), 'ok');
  await old('R1', 'R2'); { const r = []; for (let k = 0; k < 5; k++) r.push(await full('R1', 'R2', [5, 1])); for (let j = 0; j < 2; j++) { await post('/leave', { token: T2.R2 }); await reg('R2'); for (let k = 0; k < 5; k++) r.push(await full('R1', 'R2', [5, 1])); }
    is('B. 상대가 나갔다 다시 참가해도 새 참가자에게서는 모두 3판', [r.join(' '), await P2('R1')], [Array(8).fill('ok').concat(Array(7).fill('limit')).join(' '), [24, 8]]); }
  await reg('N1'); await reg('N2'); { const r = []; for (let k = 0; k < 4; k++) r.push(await full('N1', 'N2', [5, 1])); for (let k = 0; k < 3; k++) r.push(await full('N1', 'N2', [1, 5])); is('B. 처음 온 친구 둘도 몇 판은 기록됨', [r.join(' '), await P3('N1', 'N2')], ['ok ok ok limit ok ok limit', [[9, 5], [6, 5]]]); }

  // C: 둘 다 '끊겼다'고 하는 경기. lead = 왼쪽 점수, 오른쪽 점수 / 두 사람이 말하는 점수를 따로 줄 수도 있음
  const cutGame = async (x, y, sx, sy) => { const k = ++sd; await both(x, y, k); await say('/lost', x, y, k, 0); t += 4e3; await say('/lost', y, x, k, 1); t += 3e4; const r = [(await say('/left', x, y, k, 0, sx)).state, (await say('/left', y, x, k, 1, sy || sx)).state]; r.push((await say('/left', x, y, k, 0, sx)).state); return r.join(' '); };
  await old('C1', 'C2'); is('C. 하루 첫 번째 끊김은 무효', [await cutGame('C1', 'C2', [5, 2]), await P3('C1', 'C2')], ['cut cut cut', [[0, 0], [0, 0]]]);
  is('C. 지던 쪽이 두 번째 끊기면 몰수패', [await cutGame('C1', 'C2', [5, 2]), await P3('C1', 'C2')], ['claim ok ok', [[3, 1], [0, 1]]]);
  // [2026-12-31 바람값 고침] 전에는 무효(['cut cut cut', [[3, 1], [0, 1]]])였다. 지던 쪽이 계속 끊어 패배를 피할 수 있어서, 이제 지던 쪽의 패배는 기록하고 이긴 쪽은 그대로 둔다
  is('C. 이기던 쪽이 끊김으로 이기는 것도 하루 한 번(지던 쪽의 패배는 기록)', [await cutGame('C1', 'C2', [5, 2]), await P3('C1', 'C2')], ['claim ok nowin', [[3, 1], [0, 2]]]);
  t += 25 * HR; is('C. 하루가 지나면 다시 한 번은 무효', await cutGame('C1', 'C2', [5, 2]), 'cut cut cut');
  { const k = ++sd; await both('C1', 'C2', k); await say('/lost', 'C1', 'C2', k, 0); t += 4e3; await say('/lost', 'C2', 'C1', k, 1); t += 3e4; const r = [(await say('/left', 'C1', 'C2', k, 0, [5, 2])).state]; t += 181e3; await get(''); r.push((await say('/left', 'C1', 'C2', k, 0, [5, 2])).state); is('C. 두 번째 끊김에서 지던 쪽이 조용하면 3분 뒤 몰수패', [r.join(' '), await P2('C1')], ['claim ok', [6, 2]]); }
  await old('C3', 'C4'); is('C. 두 사람의 점수가 엇갈리면 무효', [await cutGame('C3', 'C4', [5, 2], [2, 5]), await P3('C3', 'C4')], ['cut cut cut', [[0, 0], [0, 0]]]);
  is('C. 엇갈린 경기는 둘 다 한 번 쓴 것', [await cutGame('C3', 'C4', [5, 2]), await cutGame('C3', 'C4', [2, 5]), await P3('C3', 'C4')], ['claim ok ok', 'claim ok ok', [[3, 2], [3, 2]]]);
  await old('C5', 'C6'); is('C. 동점에서 끊기면 무효이고 횟수를 안 씀', [await cutGame('C5', 'C6', [3, 3]), await cutGame('C5', 'C6', [5, 2])], ['cut cut cut', 'cut cut cut']);

  await old('D1', 'D2'); await both('D1', 'D2', 90); { const r = [(await say('/result', 'D1', 'D2', 90, 0, [9, 4])).state]; t += 54e4; await get(''); r.push((await say('/result', 'D1', 'D2', 90, 0, [9, 4])).state); t += 7e4; await get(''); r.push((await say('/result', 'D1', 'D2', 90, 0, [9, 4])).state); is('D. 진 쪽이 조용하면 10분 뒤 이긴 결과를 인정', [r.join(' '), await P3('D1', 'D2')], ['wait wait ok', [[3, 1], [0, 1]]]); }
  await both('D1', 'D2', 91); await say('/result', 'D1', 'D2', 91, 0, [9, 4]); t += 3e5; is('D. 10분 안에 상대가 다른 결과를 보내면 무효', (await say('/result', 'D2', 'D1', 91, 1, [4, 9])).state, 'differ');
  await both('D1', 'D2', 92); await say('/result', 'D1', 'D2', 92, 0, [9, 4]); t += 5e3; await say('/lost', 'D2', 'D1', 92, 1); t += 7e5; await get(''); is('D. 이겼다고 한 뒤 상대가 끊겼다고 알리면 자동으로 인정하지 않음', [(await say('/result', 'D1', 'D2', 92, 0, [9, 4])).state, (await say('/left', 'D2', 'D1', 92, 1, [4, 6])).state], ['wait', 'differ']);
  await both('D1', 'D2', 93); await say('/result', 'D2', 'D1', 93, 1, [9, 4]); t += 7e5; await get(''); is('D. 졌다는 결과만 온 경기는 자동으로 정하지 않음', [(await say('/result', 'D2', 'D1', 93, 1, [9, 4])).state, await P2('D1')], ['wait', [3, 1]]);

  await old('E1', 'E2'); await both('E1', 'E2', 95); is('E. 지다가 나가며 거짓 점수를 보내도 남은 사람 점수로 몰수패', [(await say('/quit', 'E2', 'E1', 95, 1, [0, 9])).state, (await say('/left', 'E1', 'E2', 95, 0, [9, 2])).state, await P3('E1', 'E2')], ['ahead', 'ok', [[3, 1], [0, 1]]]);
  await both('E1', 'E2', 96); is('E. 정말 크게 이기다 나갔으면 그대로 무효', [(await say('/quit', 'E2', 'E1', 96, 1, [0, 9])).state, (await say('/left', 'E1', 'E2', 96, 0, [0, 9])).state], ['ahead', 'ahead']);
  await both('E1', 'E2', 97); await say('/quit', 'E2', 'E1', 97, 1, [0, 9]); t += 181e3; is('E. 3분이 지나면 바뀌지 않음', [(await say('/left', 'E1', 'E2', 97, 0, [9, 2])).state, await P2('E1')], ['ahead', [3, 1]]);
  await both('E1', 'E2', 98); await say('/result', 'E1', 'E2', 98, 0, [9, 4]); is('E. (못 막음) 끝까지 하고 거짓 결과를 보내면 무효', (await say('/result', 'E2', 'E1', 98, 1, [4, 9])).state, 'differ');

  await old('F1', 'F2'); await both('F1', 'F2', 99); await say('/result', 'F1', 'F2', 99, 0, [9, 4]); await cutGame('F1', 'F2', [5, 2]); await post('/leave', { token: T2.F2 });
  is('나가기: 기다리던 상대의 승리는 인정하고 내 기록은 하나도 안 남음', [await P2('F1'), S.env.DB.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((q) => q.name).filter((n) => S.env.DB.raw.prepare(`SELECT * FROM ${n}`).all().some((r) => JSON.stringify(r).includes(I.F2)))], [[3, 1], []]);
  { let n = 0; try { t += 25 * HR; await both('F1', 'E1', 990); n = S.env.DB.raw.prepare('SELECT COUNT(*) n FROM marks').get().n; } catch (e) { n = '표 없음'; } is('하루가 지난 횟수 기록은 지워짐', n, 0); }

  { await old('G0', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6'); for (let k = 1; k <= 6; k++) { await both('G0', 'G' + k, 700 + k); await say('/result', 'G0', 'G' + k, 700 + k, 0, [5, 1]); } t += 7e5; const pr = S.env.DB.prepare; let q = 0, top = 0; S.env.DB.prepare = (x) => { q++; return pr(x); };
    for (let k = 0; k < 3; k++) { q = 0; await get('id=' + I.G0); top = Math.max(top, q); } const pts6 = await P2('G0'); await both('G0', 'G1', 710); await say('/lost', 'G0', 'G1', 710, 0); await say('/lost', 'G1', 'G0', 710, 1); q = 0; await say('/left', 'G0', 'G1', 710, 0, [5, 1]); top = Math.max(top, q); await both('G0', 'G2', 711); await say('/result', 'G0', 'G2', 711, 0, [5, 1]); q = 0; await post('/leave', { token: T2.G2 }); top = Math.max(top, q); S.env.DB.prepare = pr;
    is('밀린 경기 6판도 순위를 볼 때 모두 정해지고, 한 요청이 데이터베이스를 45번 넘게 부르지 않음', [pts6, top <= 45], [[18, 6], true]); console.log('   (가장 많이 부른 요청: ' + top + '번)'); }

  // ── 허점 셋(2026-12-30에 재현하고 31일에 고친 것): 끊기 되풀이, 여러 경기 동시에, 터무니없는 점수 ──────────
  // [사용자 결정 2026-12-31] 끊김 승리 한도(하루 한 번)를 채운 사람에게는 "승점 없음". 지던 쪽은 두 번째부터 늘 0:10 패배
  const GD = async (n) => { const m = (await get('week=all&id=' + I[n])).me; return m ? [m.p, m.gd, m.w, m.g] : [0, 0, 0, 0]; };
  await old('H1', 'H2'); { const r = []; for (let k = 0; k < 8; k++) r.push(await cutGame('H1', 'H2', [5, 2]));
    is('H. 같은 상대에게 8번 끊기: 무효 1번, 몰수패 5번, 그 뒤는 같은 상대 5판 한도', r, ['cut cut cut', 'claim ok ok', ...Array(4).fill('claim ok nowin'), 'claim limit limit', 'claim limit limit']);
    is('H. 이기던 쪽은 승점 한 번뿐이고 지던 쪽만 5패(승점, 득실, 승, 경기)', [await GD('H1'), await GD('H2')], [[3, 10, 1, 1], [0, -50, 0, 5]]); }
  await old('H3', 'H4', 'H5'); await cutGame('H3', 'H4', [5, 2]); await cutGame('H3', 'H4', [5, 2]); { const k = ++sd; await both('H3', 'H4', k); await say('/lost', 'H3', 'H4', k, 0); t += 4e3; await say('/lost', 'H4', 'H3', k, 1); t += 3e4; await say('/left', 'H3', 'H4', k, 0, [5, 2]); t += 181e3; await get(''); is('H. 세 번째부터 지던 쪽이 조용해도 3분 뒤 패배만 기록', [await GD('H3'), await GD('H4')], [[3, 10, 1, 1], [0, -20, 0, 2]]); }
  is('H. 한도를 채운 사람도 다른 상대에게 제대로 이기면 승점', [await full('H3', 'H5', [5, 1]), await GD('H3')], ['ok', [6, 14, 2, 2]]);

  { const foes = Array.from({ length: 15 }, (_, k) => 'K' + k); await old('K', ...foes); await Promise.all(foes.map((f, k) => say('/start', 'K', f, 800 + k, 0))); await Promise.all(foes.map((f, k) => say('/start', f, 'K', 800 + k, 1))); t += 7e4;
    const r = []; for (let k = 0; k < 15; k++) { await say('/result', 'K', foes[k], 800 + k, 0, [5, 1]); r.push((await say('/result', foes[k], 'K', 800 + k, 1, [5, 1])).state); }
    is('I. 15판을 동시에 하면 마지막에 시작한 1판만 이김', [r.filter((x) => x === 'ok').length, r.filter((x) => x === 'overlap').length, await GD('K')], [1, 14, [3, 4, 1, 1]]); }
  const st2 = async (x, y, k) => { await say('/start', x, y, k, 0); await say('/start', y, x, k, 1); };
  await old('J1', 'J2', 'J3', 'J4'); { await st2('J1', 'J2', 830); t += 64500; await say('/result', 'J1', 'J2', 830, 0, [5, 1]); const r = [(await say('/result', 'J2', 'J1', 830, 1, [5, 1])).state]; await st2('J1', 'J2', 831); t += 64500; await say('/result', 'J1', 'J2', 831, 0, [5, 1]); r.push((await say('/result', 'J2', 'J1', 831, 1, [5, 1])).state); is('I. 끝나고 바로 재대전하면 둘 다 기록', [r, await GD('J1')], [['ok', 'ok'], [6, 8, 2, 2]]); }
  t += 25 * HR; { await st2('J1', 'J2', 832); t += 64500; await say('/result', 'J1', 'J2', 832, 0, [5, 1]); await st2('J1', 'J2', 833); const r = (await say('/result', 'J2', 'J1', 832, 1, [5, 1])).state; is('I. 진 쪽의 결과가 재대전을 시작한 뒤에 와도 앞 경기는 그대로 기록', r, 'ok'); }
  t += 25 * HR; { await say('/start', 'J2', 'J1', 834, 1); t += 12e3; await say('/start', 'J1', 'J2', 834, 0); t += 525e2; await say('/result', 'J1', 'J2', 834, 0, [5, 1]); await st2('J1', 'J2', 835); is('I. 시작 알림이 12초 늦게 닿은 사람이 바로 재대전해도 앞 경기 승리는 그대로', (await say('/result', 'J2', 'J1', 834, 1, [5, 1])).state, 'ok'); }
  t += 25 * HR; { await st2('J1', 'J2', 836); await say('/start', 'J1', 'J2', 836, 0); t += 64500; await say('/start', 'J1', 'J2', 836, 0); await say('/result', 'J1', 'J2', 836, 0, [5, 1]); is('I. 같은 경기의 시작을 여러 번 알려도 그대로', (await say('/result', 'J2', 'J1', 836, 1, [5, 1])).state, 'ok'); }
  t += 25 * HR; { const a = await GD('J1'), c = await GD('J2'); await st2('J1', 'J2', 840); t += 1e4; await st2('J1', 'J3', 841); t += 2e4; const r = [(await say('/left', 'J2', 'J1', 840, 1, [2, 2])).state]; t += 45e3; await say('/result', 'J1', 'J3', 841, 0, [5, 1]); r.push((await say('/result', 'J3', 'J1', 841, 1, [5, 1])).state); t += 181e3; await get(''); r.push((await say('/left', 'J2', 'J1', 840, 1, [2, 2])).state); const b = await GD('J1'), d = await GD('J2');
    is('I. 게임이 꺼져 10초 만에 새 경기를 해도 새 경기는 기록되고, 앞 경기는 상대의 몰수승', [r, b[2] - a[2], b[3] - a[3], d[2] - c[2]], [['claim', 'ok', 'ok'], 1, 2, 1]); }
  t += 25 * HR; { const a = await GD('J1'); await st2('J1', 'J2', 842); t += 5e3; await say('/lost', 'J1', 'J2', 842, 0); t += 3e4; const r = [(await say('/left', 'J1', 'J2', 842, 0, [3, 2])).state]; t += 5e3; await st2('J1', 'J3', 843); t += 181e3; await get(''); r.push((await say('/left', 'J1', 'J2', 842, 0, [3, 2])).state); is('I. 상대가 나갔다고 알린 뒤 바로 새 경기를 해도 몰수승은 그대로', [r, (await GD('J1'))[2] - a[2]], [['claim', 'ok'], 1]); }
  t += 25 * HR; { const a = await GD('J1'), c = await GD('J2'); await st2('J1', 'J2', 844); t += 5e3; await say('/lost', 'J1', 'J2', 844, 0); await say('/lost', 'J2', 'J1', 844, 1); t += 3e4; const r = [(await say('/left', 'J1', 'J2', 844, 0, [3, 2])).state, (await say('/left', 'J2', 'J1', 844, 1, [3, 2])).state]; await st2('J1', 'J2', 845); t += 64500; await say('/result', 'J1', 'J2', 845, 0, [5, 1]); r.push((await say('/result', 'J2', 'J1', 845, 1, [5, 1])).state); is('I. 끊긴 뒤 둘이 바로 다시 하면 끊긴 경기는 무효, 새 경기는 기록', [r, (await GD('J1'))[2] - a[2], (await GD('J2'))[3] - c[3]], [['cut', 'cut', 'ok'], 1, 1]); }
  t += 25 * HR; { const c = await GD('J2'), e = await GD('J1'); await st2('J1', 'J2', 846); t += 3e4; await say('/lost', 'J2', 'J1', 846, 1); await say('/lost', 'J1', 'J2', 846, 0); await st2('J2', 'J4', 847); const r = [(await say('/left', 'J2', 'J1', 846, 1, [2, 9])).state]; t += 28e3; r.push((await say('/result', 'J2', 'J1', 846, 1, [2, 9])).state, (await say('/left', 'J1', 'J2', 846, 0, [9, 2])).state); t += 181e3; await get(''); r.push((await say('/left', 'J1', 'J2', 846, 0, [9, 2])).state); const d = await GD('J2'), f = await GD('J1');
    is('I. 지던 사람이 새 경기를 켜고 거짓말을 해도 앞 경기는 몰수패', [r, d[3] - c[3], f[0] - e[0]], [['overlap', 'overlap', 'claim', 'ok'], 1, 3]); }
  t += 25 * HR; { const a = await GD('J1'); await st2('J1', 'J2', 848); await st2('J1', 'J3', 849); t += 7e4; await say('/result', 'J1', 'J2', 848, 0, [4, 5], true); const r = await say('/result', 'J2', 'J1', 848, 1, [4, 5], true); is('I. 겹친 앞 경기는 연장에서 져도 승점 없음(상대는 3점)', [r.state, r.gain, (await GD('J1'))[0] - a[0]], ['ok', 3, 0]); }
  t += 25 * HR; { await st2('J1', 'J2', 850); await st2('J1', 'J3', 851); t += 7e4; is('I. 겹친 경기를 이겼다고 하면 바로 알려 줌(진 쪽이 인정해도 무효)', [(await say('/result', 'J1', 'J2', 850, 0, [5, 1])).state, (await say('/result', 'J2', 'J1', 850, 1, [5, 1])).state, (await say('/result', 'J1', 'J2', 850, 0, [5, 1])).state], ['overlap', 'overlap', 'overlap']); }

  await old('L1', 'L2'); { const k = ++sd; await both('L1', 'L2', k); const e = []; for (const s of [[199, 0], [61, 0], [0, 61]]) for (const p of ['/result', '/left', '/quit']) e.push((await say(p, 'L1', 'L2', k, 0, s)).error); is('L. 199:0과 61점은 어디로 보내도 거절', [e, await P2('L1')], [Array(9).fill('result'), [0, 0]]); }
  is('L. 60점까지는 받음', await full('L1', 'L2', [60, 0]), 'ok');

  // 요청 제한: 한 주소 하루 1만 번(다른 주소는 그대로), 한 사람 1분 20번, 순위표 다시 쓰기
  { const ip = async (a) => (await S.fetch(new Request(O + '/none', { headers: { 'cf-connecting-ip': a } }))).status; let ok = 0; for (let k = 0; k < 10050; k++) if (await ip('10.0.0.1') === 404) ok++; is('한 주소는 하루 1만 번까지, 다른 주소는 그대로', [ok, await ip('10.0.0.1'), await ip('10.0.0.2')], [10000, 429, 404]); t += 25 * HR; is('다음 날 다시 됨', await ip('10.0.0.1'), 404); }
  { const seen = {}, RL_ID = { limit: async ({ key }) => ({ success: (seen[key] = (seen[key] || 0) + 1) <= 20 }) }, W = await make({ NOW: () => t, RL_ID }); const go2 = async (c) => (await (await W.fetch(new Request(O + '/lost', { method: 'POST', body: JSON.stringify({ token: tok(c), opp: 'f'.repeat(20), seed: 1, side: 0 }) }))).json()).error; let r = 0; for (let k = 0; k < 25; k++) if (await go2('p') === 'busy') r++; is('한 사람은 1분에 20번까지, 같은 와이파이의 다른 사람은 그대로', [r, await go2('q')], [5, 'nojoin']); }
  { const W = await make({ NOW: () => t }); let q = 0; const pr = W.env.DB.prepare; W.env.DB.prepare = (x) => { q++; return pr(x); }; const g = async () => (await W.fetch(new Request(O + '/table?week=last'))).json(); await g(); const one = q; await g(); await g(); const same = q === one; t += 21e3; await g(); is('순위표는 20초 동안 다시 읽지 않음', [same, q > one], [true, true]); }
  console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);
})();

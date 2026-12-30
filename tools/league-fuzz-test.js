// 주간 리그 서버를 무작위로 두드리는 검사: 시작·결과·끊김·나감·리그 나가기·다시 참가·순위 보기를 뒤섞고(동시에 보내기 포함) 규칙이 깨지는지 본다. 내 컴퓨터 안에서만 돈다
// 실행: node tools/league-fuzz-test.js [번 수=10000] [첫 번호=0]   번호 하나 = 늘 같은 순서 하나(다시 볼 때: node tools/league-fuzz-test.js 1 번호)
//  실패로 치는 것: 24시간에 45점 넘게 얻음 / 한 경기가 두 번 더해짐(순위표가 정해진 경기들의 합과 다름) / 나간 사람의 번호가 어디든 남음 / 같은 상대와 하루 6판째 기록(정해지는 때부터 거꾸로 24시간) / 끊김으로 하루 두 번 이김 / 둘 다 시작을 알리지 않은 경기가 기록됨 / 서버 오류
//  정해진 경기는 서버 코드가 아니라 데이터베이스 방아쇠(TRIGGER)로 따로 적어서, 서버의 셈과 별개로 다시 더해 본다
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads'), { make } = require('./league-local.js');
const rng = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const DAY = 864e5, tokOf = (i) => ('p' + i + '-').padEnd(32, 'z');
async function one(no) {
  const r = rng(no * 104729 + 7), int = (n) => Math.floor(r() * n), of = (a) => a[int(a.length)]; let t = Date.UTC(2027, 0, 4, 3) + int(7 * DAY), errs = 0;
  const S = await make({ NOW: () => t, CACHE: 0 }), db = S.env.DB.raw, long = no % 20 === 0, NP = long ? 8 : 2 + int(3), honest = r() < 0.4;
  db.exec(`CREATE TABLE zlog (mid, at, a, b, sa, sb, ot, ff, week, starts, t); CREATE TABLE zclock (t); INSERT INTO zclock VALUES (0);
    CREATE TRIGGER z1 AFTER UPDATE OF state ON matches WHEN NEW.state = 1 AND OLD.state <> 1 BEGIN INSERT INTO zlog SELECT NEW.id, NEW.at, NEW.a, NEW.b, NEW.sa, NEW.sb, NEW.ot, NEW.ff, NEW.week, NEW.starts, zclock.t FROM zclock; END;
    CREATE TRIGGER z2 BEFORE UPDATE ON matches WHEN OLD.state = 1 AND NEW.state <> 1 BEGIN SELECT RAISE(ABORT, '정해진 경기를 다시 엶'); END;`);
  // 진짜 데이터베이스처럼 응답이 제각각 늦게 온다: 세어 보는 것과 더하는 것 사이에 다른 요청이 끼어들 수 있다(번호의 2/3)
  if (no % 3) { const D = S.env.DB, prep = D.prepare, lag = async () => { for (let k = int(4); k > 0; k--) await new Promise((ok) => setImmediate(ok)); }, slow = (st) => ({ bind: (...a) => slow(st.bind(...a)), run1: () => st.run1(), first: async () => { await lag(); const x = await st.first(); await lag(); return x; }, all: async () => { await lag(); const x = await st.all(); await lag(); return x; }, run: async () => { await lag(); const x = await st.run(); await lag(); return x; } }); D.prepare = (q) => slow(prep(q)); const bt = D.batch; D.batch = async (l) => { await lag(); const x = await bt(l); await lag(); return x; }; }
  const clock = db.prepare('UPDATE zclock SET t = ?'), all = (q, ...a) => db.prepare(q).all(...a), post = async (p, b) => { const q = await S.fetch(new Request('https://x' + p, { method: 'POST', body: JSON.stringify(b) })); if (q.status >= 500) errs++; return q.json(); };
  const P = []; const join = async (i) => { P[i].id = (await post('/join', { token: tokOf(i), name: 'p' + i, look: 'jun' })).id; P[i].in = true; P[i].since = t; };
  for (let i = 0; i < NP; i++) { P.push({ i }); await join(i); } if (r() < 0.75) t += 25 * 36e5;
  const M = [], trail = [], base = {}; let ln = 0;
  const check = () => {
    if (errs) return '서버 오류'; const L = all('SELECT * FROM zlog'), sum = {}, gain = {}, key = new Set(), pair = {}, cuts = {};
    for (const m of L) {
      if (key.has(m.mid + m.at)) return '한 경기가 두 번 정해짐 ' + m.mid; key.add(m.mid + m.at); if ((m.starts & 3) !== 3) return '둘 다 시작하지 않은 경기가 기록됨';
      const pk = [m.a, m.b].sort().join(); (pair[pk] = pair[pk] || []).push(m); 
      for (const [id, x, y] of [[m.a, m.sa, m.sb], [m.b, m.sb, m.sa]]) { const p = P.find((q) => q.id === id); if (!p.in || m.at < p.since || (m.ff === 3 && x > y)) continue; const pts = x > y ? 3 : m.ot === 1 ? 1 : 0; for (const wk of ['all', m.week]) { const s = sum[wk + id] = sum[wk + id] || [0, 0, 0, 0]; s[0] += pts; s[1] += x - y; s[2] += x > y ? 1 : 0; s[3]++; } if (pts) (gain[id] = gain[id] || []).push([m.t, pts]); if (pts && m.ff === 2) { const c = cuts[id] = cuts[id] || []; if (c.some((u) => m.t - u < DAY)) return '끊김으로 하루 두 번 이김'; c.push(m.t); } }
    }
    for (const id in gain) for (const [t0] of gain[id]) { const n = gain[id].reduce((q, [u, v]) => q + (u >= t0 && u < t0 + DAY ? v : 0), 0); if (n > 45) return `24시간에 ${n}점`; }
    for (const k in pair) { const born = Math.max(...P.filter((q) => k.includes(q.id)).map((q) => (q.in ? q.since : 1e18))), L2 = pair[k].filter((q) => q.at >= born); /* 나갔다 오면 옛 경기는 지워지므로 그 뒤만 */ for (const m of L2) if (L2.filter((q) => q.at > m.t - DAY && q.t <= m.t).length > 5) return '같은 상대와 하루 5판 넘게 기록'; }
    const T = all('SELECT * FROM standings'); for (const s of T) { const e = sum[s.week + s.id] || [0, 0, 0, 0]; if (e.join() !== [s.p, s.gd, s.w, s.g].join()) return `순위표가 경기들의 합과 다름: ${s.week} 나온 값 ${[s.p, s.gd, s.w, s.g]} 바란 값 ${e}`; delete sum[s.week + s.id]; } if (Object.keys(sum).length) return '순위표에 빠진 기록이 있음';
    for (const q of P) if (!q.in) for (const n of ['players', 'matches', 'standings', 'marks', 'playing']) if (all(`SELECT * FROM ${n}`).some((x) => JSON.stringify(x).includes(q.id))) return `나간 사람의 기록이 ${n}에 남음`;
    return '';
  };
  const act = () => {
    const z = r(); if (!M.length || z < (long ? 0.3 : 0.16)) { const a = int(NP), b = (a + 1 + int(NP - 1)) % NP, s = [int(14), int(14)]; if (s[0] === s[1]) s[0]++; M.push({ seed: r() < 0.02 ? 50 * int(1e6) : 1 + int(4e9), p: [a, b], s, ot: r() < 0.25 }); const m = M[M.length - 1]; return long || r() < 0.8 ? [['/start', m, 0], ['/start', m, 1]] : [['/start', m, int(2)]]; }
    const m = r() < 0.75 ? M[M.length - 1 - int(Math.min(3, M.length))] : of(M), side = int(2), lie = !honest && r() < 0.25, sc = lie ? [int(14), int(14)] : m.s;
    if (long && z < 0.75) return [['/result', m, 0, m.s], ['/result', m, 1, m.s]]; if (z < 0.24) return [['/start', m, side]]; if (z < 0.5) return [['/result', m, side, sc]]; if (z < 0.62) return [['/lost', m, side]]; if (z < 0.78) return [['/left', m, side, sc]]; if (z < 0.86) return [['/quit', m, side, sc]]; if (z < 0.92) return [['table']]; if (z < (long ? 0.925 : 0.96)) return [['leave', int(NP)]]; return [['join', int(NP)]];
  };
  const send = async (x) => { if (x[0] === 'table') { await (await S.fetch(new Request('https://x/table'))).json(); return; } if (x[0] === 'leave') { const p = P[x[1]]; if (!p.in) return; await post('/leave', { token: tokOf(p.i) }); p.in = false; return; } if (x[0] === 'join') { if (!P[x[1]].in) await join(x[1]); return; }
    const [p, m, side, score] = x, me = P[m.p[side]], opp = P[m.p[1 - side]]; await post(p, { token: tokOf(me.i), opp: opp.id, seed: m.seed, side, score, ot: m.ot }); };
  if (no % 20 === 10) { // 한 사람이 하루 한도 근처까지 이기고, 상대들의 결과가 한꺼번에 도착하는 경우
    while (P.length < 8) { P.push({ i: P.length }); await join(P.length - 1); } if (r() < 0.8) t += 25 * 36e5; const late = [];
    for (let n = 0; n < 34; n++) {
      t += 56e3 + int(2e4); clock.run(t); const m = { seed: 1 + int(4e9), p: [0, 1 + n % 7], s: r() < 0.9 ? [7, 2] : [3, 4], ot: r() < 0.5 }; await send(['/start', m, 0]); await send(['/start', m, 1]); t += 56e3; clock.run(t);
      const way = r(); if (way < 0.7) { if (r() < 0.8) await send(['/result', m, 0, m.s]); late.push(['/result', m, 1, m.s]); if (r() < 0.2) late.push(['/result', m, 0, m.s]); } else late.push(['/quit', m, 1, [1, 0]]); trail.push(`${n}번째 ${way < 0.7 ? '결과' : '상대가 나감'} ${m.s}`);
      if (r() < 0.25 || n === 33) { t += int(5e3); clock.run(t); trail.push('한꺼번에 ' + late.length + '개'); await Promise.all(late.splice(0).map(send)); const why = check(); if (why) return { no, why, trail: trail.slice(-14) }; }
    }
  }
  for (let n = long ? 170 : 8 + int(22); n > 0; n--) {
    t += of(long ? [1, 40, 900, 56e3, 7e4, 2e5] : [1, 1, 40, 900, 4e3, 2e4, 3e4, 56e3, 7e4, 181e3, 6.1e5, 36e5, 25 * 36e5]); clock.run(t); let list = act(); if (list[0][0][0] === '/' && r() < 0.35) list = list.concat(act().filter((x) => x[0][0] === '/'), r() < 0.5 ? [list[0]] : []); // 동시에 여러 개(같은 것을 두 번 보내기도)
    trail.push(`${(t / 1e3).toFixed(0)}초 ` + list.map((x) => x[0] + (x[1] && x[1].seed ? ` ${x[1].seed}(p${x[1].p[x[2]]}) ${x[3] || ''}` : ' ' + (x[1] === undefined ? '' : 'p' + x[1]))).join(' + '));
    if (list[0][0][0] === '/') await Promise.all(list.map(send)); else for (const x of list) await send(x);
    if (!long || n % 10 === 1 || list[0][0] === 'leave') { const why = check(); if (why) return { no, why, trail: trail.slice(-14) }; }
  }
  return { n: all('SELECT COUNT(*) n FROM zlog')[0].n, top: Math.max(0, ...all("SELECT p FROM standings WHERE week='all'").map((x) => x.p)) };
}
if (!isMainThread) (async () => { const { from, to } = workerData, out = { bad: [], games: 0, top: 0, n: 0 }; for (let i = from; i < to; i++) { const q = await one(i); out.n++; if (q.why) out.bad.push(q); else { out.games += q.n; out.top = Math.max(out.top, q.top); } } parentPort.postMessage(out); })();
else (async () => {
  const N = +process.argv[2] || 10000, FROM = +process.argv[3] || 0, W = Math.min(+process.env.JOBS || 4, N), t0 = Date.now(); console.error = () => {};
  const R = await Promise.all(Array.from({ length: W }, (_, w) => new Promise((ok, no) => new Worker(__filename, { stderr: true, workerData: { from: FROM + Math.floor(N * w / W), to: FROM + Math.floor(N * (w + 1) / W) } }).on('message', ok).on('error', no))));
  const bad = R.flatMap((x) => x.bad), kinds = {}; for (const b of bad) { const k = b.why.replace(/\d{4}-\d\d-\d\d|[0-9a-f.]{30,}/g, '').replace(/나온 값.*/, ''); (kinds[k] = kinds[k] || []).push(b); }
  for (const [k, L] of Object.entries(kinds).sort((a, b) => b[1].length - a[1].length)) { console.log(`실패 ${L.length}번 · ${L[0].why} · 번호 ${L.slice(0, 5).map((x) => x.no)}`); console.log(L.sort((a, b) => a.trail.length - b.trail.length)[0].trail.map((x) => '     ' + x).join('\n')); }
  console.log(`${R.reduce((q, x) => q + x.n, 0)}번 · 기록된 경기 ${R.reduce((q, x) => q + x.games, 0)}판 · 한 사람 최고 승점 ${Math.max(...R.map((x) => x.top))} · ${((Date.now() - t0) / 1000).toFixed(0)}초`); console.log(bad.length ? `${bad.length}번 실패` : '모두 통과'); process.exit(bad.length ? 1 : 0);
})();

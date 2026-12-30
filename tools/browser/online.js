// 온라인 검사: 진짜 브라우저 두 개씩(봇이 조작)으로 경기하고, 두 화면의 점수와 리그 기록이 같은지 본다. 연결 서버와 리그 서버 모두 내 컴퓨터 안의 것만 쓴다
// 실행: node tools/browser/online.js [경기 수=50] [함께 돌릴 쌍=1] [처음 번호=0]     (한 쌍이 한 판에 1분 10초쯤)
//  한 종류만: KIND=나가기 node tools/browser/online.js 5
//  섞는 것: 느린 연결(한쪽 0~150ms + 흔들림), 잠깐 끊김(3초: 멈췄다 이어짐, 8초: 끊겼다 다시 이어짐), 새로고침, 나가기 단추, 30초 넘는 끊김, 끝날 때 인터넷 끊김(결과를 나중에 보냄), 재대전
const K = require('./kit.js'), { make } = require('../league-local.js'), { rng } = require('../broken-saves.js'), { PeerServer } = require('peer');
const N = +process.argv[2] || 50, PAIRS = +process.argv[3] || 1, FROM = +process.argv[4] || 0, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const KIND = ['보통', '재대전', '3초 끊김', '재대전', '8초 끊김', '새로고침', '재대전', '늦은 결과', '나가기', '재대전', '8초 끊김', '새로고침', '3초 끊김', '재대전', '보통', '긴 끊김'];
let bad = 0, done = 0, next = FROM; const tally = {}, t0 = Date.now();
// 데이터가 나가는 길에 지연을 넣는다(순서는 지킴). hold까지는 아무것도 안 나감 = 잠깐 끊김
const SLOW = () => { const S = RTCDataChannel.prototype.send, Q = new Map(); window.__net = { d: 0, j: 0, hold: 0 }; RTCDataChannel.prototype.send = function (m) { const n = window.__net, now = performance.now(); let at = now + n.d + Math.random() * n.j; if (n.hold > now) at = Math.max(at, n.hold); at = Math.max(at, (Q.get(this) || 0) + 0.01); Q.set(this, at); if (at - now < 1) { S.call(this, m); return; } setTimeout(() => { if (this.readyState === 'open') try { S.call(this, m); } catch (e) { /* 닫힘 */ } }, at - now); }; };
const BOT = (style) => { let ai = null, cfg = null; BB.Input.solo = () => { const a = BB.App; if (a.screen !== 'match' || a.mode !== 'online' || !a.net) return 0; if (cfg !== a.cfg) { cfg = a.cfg; ai = BB.AI.createAI(a.cfg.me, style, (cfg.seed % 1000) + a.cfg.me, 'hard'); } return BB.AI.think(ai, a.net.state); }; };
const snap = () => { const a = BB.App, s = a.net && a.net.state; return { screen: a.screen, phase: a.online.phase, seed: a.cfg && a.cfg.seed >>> 0, me: a.cfg && a.cfg.me, over: !!s && s.phase === 'over', score: s ? s.score.slice() : null, ot: !!s && !!s.overtime, clock: s ? s.clock : 0, tick: s ? s.tick : 0, desync: a.net ? a.net.S.desync : null, lost: a.online.link ? a.online.link.lost : 0, line: (document.getElementById('lgLine') || {}).textContent || '', q: BB.League._.D.q.length, id: BB.League.id, title: document.getElementById('resultTitle').textContent, status: document.getElementById('netStatus').textContent }; };
async function until(p, f, ms, what, arg) { try { await p.waitForFunction(f, arg, { timeout: ms, polling: 100 }); } catch (e) { throw new Error(`${what}을(를) ${ms / 1000}초 안에 못 봄 · ${JSON.stringify(await p.evaluate(snap).catch(() => '화면 없음')).slice(0, 420)}`); } }
async function pair(no, S, broker, B) {
  let skew = 0; const L = await make({ NOW: () => Date.now() + skew, ORIGINS: `http://127.0.0.1:${S.port}` }), db = L.env.DB.raw;
  const lg = await K.listen(async (q, a) => { const buf = []; for await (const c of q) buf.push(c); const r = await L.fetch(new Request('http://x' + q.url, { method: q.method, headers: q.headers.origin ? { origin: q.headers.origin } : {}, body: q.method === 'POST' ? Buffer.concat(buf) : undefined })); a.writeHead(r.status, Object.fromEntries(r.headers)); a.end(Buffer.from(await r.arrayBuffer())); });
  const errs = [], P = []; const boot = async (p, i) => { await p.goto(`http://127.0.0.1:${S.port}/?3d=0&league=${lg.port}`); await p.waitForFunction(() => window.BB && BB.AppApi); await p.evaluate(BOT, ['slasher', 'shooter'][i]); await p.evaluate(() => { BB.Patch.show(); BB.Patch.hide(); BB.Patch.show = () => {}; }); p.setDefaultTimeout(30000); };
  for (const i of [0, 1]) { const ctx = await B.newContext({ viewport: { width: 640, height: 380 } }), out = await K.guard(ctx, { broker }); await ctx.addInitScript(SLOW); const p = await ctx.newPage(); p.ctx = ctx; p.out = out; K.errors(p, errs); await p.goto(`http://127.0.0.1:${S.port}/package.json`); await p.evaluate((n) => { localStorage.hd_visit = '1'; localStorage.hd_name = n; localStorage.hd_patch_seen_ids = '[]'; }, '선수' + no + 'AB'[i]); await boot(p, i); P.push(p); }
  for (const i of [0, 1]) await P[i].evaluate(async (n) => { const b = document.createElement('div'); document.body.append(b); BB.League.render(b); b.querySelector('input').value = n; b.querySelector('[data-lg=join]').click(); for (let k = 0; k < 50 && !BB.League.id; k++) await new Promise((r) => setTimeout(r, 50)); b.remove(); }, '선수' + no + 'AB'[i]);
  const connect = async () => { for (const p of P) await p.evaluate(() => { if (BB.App.screen !== 'menu') { BB.Online.leave(); BB.App.online.peer = null; BB.App.online.phase = 'idle'; } BB.Party.setTab('code'); BB.AppApi.go('online'); }); const h = P[0]; await h.click('#btnHost'); await until(h, () => /^\w{4}$/.test(document.getElementById('roomCode').textContent) && !document.getElementById('roomBox').classList.contains('hidden'), 10000, '방 코드'); await P[1].fill('#joinCode', await h.evaluate(() => BB.Online.code)); await P[1].click('#btnJoin'); };
  let linked = false, seed = 0; const credit = {}, counted = new Set();
  for (;;) {
    const n = next++; if (n >= FROM + N) break; const r = rng(n * 31 + 5), kind = process.env.KIND || KIND[n % KIND.length], ms = [0, 20, 45, 90, 150][Math.floor(r() * 5)], jit = [0, 10, 40][Math.floor(r() * 3)], who = Math.floor(r() * 2), at = 8 + r() * 40, say = [];
    try {
      errs.length = 0; for (const p of P) await p.evaluate(([d, j]) => Object.assign(window.__net, { d, j, hold: 0 }), [ms, jit]);
      if (linked) { const o = r() < 0.5 ? [0, 1] : [1, 0]; for (const i of o) { await P[i].click('#btnAgain'); await sleep(r() * 600); } } else { await connect(); }
      for (const p of P) await until(p, (s) => BB.App.screen === 'match' && BB.App.mode === 'online' && !!BB.App.net && BB.App.cfg.seed >>> 0 !== s, 20000, '경기 시작', seed); seed = (await P[0].evaluate(snap)).seed; linked = false;
      const reach = (sec) => until(P[1 - who], (c) => BB.App.net && (BB.App.net.state.clock <= c || BB.App.net.state.phase === 'over'), 90000, '경기 중간', 60 - sec);
      const over = async () => { for (const p of P) await until(p, () => BB.App.net && BB.App.net.state.phase === 'over' && BB.App.screen === 'result', 200000, '경기 끝'); };
      let ended = 'full', at0 = null;
      if (kind === '3초 끊김' || kind === '8초 끊김') { await reach(at); const h = kind === '3초 끊김' ? 3000 : 8000; for (const p of P) await p.evaluate((h) => { window.__net.hold = performance.now() + h; }, h); await over(); }
      else if (kind === '새로고침') { await reach(at); at0 = await P[1 - who].evaluate(snap); await P[who].reload(); await P[who].waitForFunction(() => window.BB && BB.AppApi); await P[who].evaluate(BOT, ['slasher', 'shooter'][who]); ended = 'quit'; }
      else if (kind === '나가기') { await reach(at); at0 = await P[1 - who].evaluate(snap); P[who].once('dialog', (d) => d.accept()); await P[who].evaluate(() => { document.getElementById('btnPause').click(); }); await until(P[who], () => BB.App.screen === 'online', 8000, '나가기'); ended = 'quit'; }
      else if (kind === '긴 끊김') { await reach(at); at0 = await P[0].evaluate(snap); for (const p of P) await p.evaluate(() => { window.__net.hold = performance.now() + 60000; }); for (const p of P) await until(p, () => BB.App.screen === 'result' && /끊김/.test(document.getElementById('resultTitle').textContent), 60000, '끊김 알림'); ended = 'cut'; }
      else if (kind === '늦은 결과') { await reach(50); await P[who].route('**/result', (q) => q.abort()); await over(); await sleep(1500); await P[who].unroute('**/result'); }
      else await over();
      if (ended === 'full') {
        const [a, b] = [await P[0].evaluate(snap), await P[1].evaluate(snap)]; if (a.score.join() !== b.score.join() || a.ot !== b.ot) say.push(`점수가 다름 ${a.score} / ${b.score}`); if (a.desync != null || b.desync != null) say.push(`두 화면이 어긋남 ${a.desync} ${b.desync}`); if (kind === '8초 끊김' && !(a.lost && b.lost)) say.push('끊김을 알아채지 못함'); at0 = a; linked = true;
      }
      // 리그: 두 사람의 결과가 모두 처리될 때까지. 순서대로 확인하고, 데이터베이스의 경기와 화면의 말을 견준다
      if (ended !== 'quit' || kind === '나가기') for (const p of P) await until(p, () => BB.League._.D.q.length === 0 || BB.League._.D.q.every((x) => x.next > Date.now()), 40000, '리그 결과 처리'); else await until(P[1 - who], () => BB.League._.D.q.length === 0, 40000, '리그 결과 처리');
      const m = db.prepare('SELECT * FROM matches WHERE id LIKE ?').get(seed + '.%'), limit = db.prepare('SELECT COUNT(*) n FROM matches WHERE state = 1 AND at > ?').get(Date.now() + skew - 864e5).n; if (!m) say.push('리그에 경기가 없음');
      else if (ended === 'full') { if (m.state !== 1 && !(m.state === 3 && limit >= 5)) say.push('리그 상태 ' + m.state); else if ([m.sa, m.sb].join() !== at0.score.join() || !!m.ot !== at0.ot) say.push(`리그 점수가 화면과 다름 ${m.sa}:${m.sb} / ${at0.score}`); }
      else if (ended === 'quit') { const d = at0.score[who] - at0.score[1 - who], okV = m.state === 5, okF = m.state === 1 && m.ff === 1 && (who ? m.sa : m.sb) === 10; if (!(d > 5 ? okV : d < 2 ? okF || (m.state === 3 && limit >= 5) : okV || okF)) say.push(`나간 경기의 처리가 다름: 점수 차 ${d}, 상태 ${m.state} ff ${m.ff} ${m.sa}:${m.sb} 시작 ${m.starts} 기다림 ${m.claim}/${m.cside} 끊김 ${m.la}/${m.lb} · 대기열 ${JSON.stringify(await Promise.all(P.map((p) => p.evaluate(() => BB.League._.D.q))))}`); }
      else if (![1, 3, 4].includes(m.state) && !(m.state === 0 && m.claim)) say.push('긴 끊김의 처리가 다름: ' + m.state);
      for (const m of db.prepare('SELECT * FROM matches WHERE state = 1').all()) { if (counted.has(m.id)) continue; counted.add(m.id); for (const [id, x, y] of [[m.a, m.sa, m.sb], [m.b, m.sb, m.sa]]) { if (m.ff === 3 && x > y) continue; const c = credit[id] = credit[id] || [0, 0, 0, 0]; c[0] += x > y ? 3 : m.ot === 1 ? 1 : 0; c[1] += x - y; c[2] += x > y ? 1 : 0; c[3]++; } } // 앞에서 검사가 멈춘 판까지 모두
      for (const s of db.prepare("SELECT * FROM standings WHERE week = 'all'").all()) if ([s.p, s.gd, s.w, s.g].join() !== (credit[s.id] || []).join()) say.push(`순위표가 경기 합과 다름 ${[s.p, s.gd, s.w, s.g]} / ${credit[s.id]}`);
      if (errs.length) say.push('오류: ' + errs[0]); if (r() < 0.25) skew += 25 * 36e5;
      tally[kind] = (tally[kind] || 0) + 1; console.log(`${say.length ? '실패' : '통과'} · ${n}번 ${kind} · 한쪽 ${ms}+${jit}ms · ${at0.score.join(':')}${at0.ot ? ' 연장' : ''} · 리그 ${m ? ['기다림', '기록', '다름', '한도', '무효', '앞선 채 나감', '겹침'][m.state] + (m.ff ? ` 몰수 ${m.sa}:${m.sb}` : '') : '-'}${say.length ? '\n   ' + say.join('\n   ') : ''}`); if (say.length) bad++;
    } catch (e) { bad++; linked = false; console.log(`실패 · ${n}번 ${kind} · 한쪽 ${ms}+${jit}ms\n   ${String(e.message).split('\n').slice(0, 14).join(' ').slice(0, 900)}${errs.length ? '\n   오류: ' + errs[0] : ''}`); for (const [i, p] of P.entries()) { await p.unroute('**/result').catch(() => {}); await boot(p, i).catch(() => {}); } }
    done++;
  }
  for (const p of P) { const o = [...p.out].filter((x) => !/fonts\./.test(x)); if (o.length) console.log('   (막은 바깥 주소: ' + o + ')'); await p.ctx.close(); } lg.close();
}
(async () => {
  const S = await K.site(); let port = 0; await new Promise((ok) => { PeerServer({ port: 0, host: '127.0.0.1', path: '/' }, (s) => { port = s.address().port; ok(); }); });
  const B = await K.browser('chrome'); await Promise.all(Array.from({ length: Math.min(PAIRS, N) }, (_, i) => pair(i, S, port, B).catch((e) => { bad++; console.log('실패 · 쌍 ' + i + ': ' + e.message.slice(0, 500)); })));
  await B.close(); console.log(`\n${done}판 (${Object.entries(tally).map(([k, v]) => k + ' ' + v).join(', ')}) · ${((Date.now() - t0) / 60000).toFixed(1)}분`); if (done < N) bad++; console.log(bad ? `${bad}개 실패` : '모두 통과'); process.exit(bad ? 1 : 0);
})();

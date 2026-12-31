// 그리기 검사(진짜 Chrome): 특수기·덩크·경기 끝에서 몸과 공이 어긋나지 않는지, 관중 플래시가 한꺼번에 터지지 않는지. 3D 대신 가짜를 끼워 매 프레임의 관절 자리를 적어 본다
// 실행: node tools/browser/draw.js
const K = require('./kit.js'); let bad = 0; const is = (n, g, w) => { const ok = JSON.stringify(g) === JSON.stringify(w); if (!ok) bad++; console.log(`${ok ? '통과' : '실패'} · ${n}${ok ? '' : ` | 나온 값 ${JSON.stringify(g)} | 바란 값 ${JSON.stringify(w)}`}`); };
(async () => {
  const S = await K.site(), B = await K.browser('chrome'), err = [], c = await B.newContext({ viewport: { width: 1000, height: 640 } }); await K.guard(c); const p = await c.newPage(); K.errors(p, err);
  await p.goto(`http://127.0.0.1:${S.port}/package.json`); await p.evaluate(() => { localStorage.hd_visit = '1'; }); await p.goto(`http://127.0.0.1:${S.port}/?3d=0`); await p.waitForFunction(() => window.BB && BB.AppApi);
  await p.evaluate(() => {
    BB.Patch.show = () => {}; BB.AI.think = () => 0; window.L = []; window.flash = 0; window.keys = () => 0; BB.Input.solo = () => window.keys(BB.App.state);
    const add = CanvasGradient.prototype.addColorStop; CanvasGradient.prototype.addColorStop = function (o, col) { const m = /^rgba\(255,255,255,([\d.]+)\)$/.exec(col); if (m && o === 0 && +m[1] > 1) window.flash++; return add.call(this, o, col); };
    BB.R3D = { ready: true, state: () => 'ok', renderBall: () => null, renderPlayer(i, J, T, ball, opt) { const s = BB.App.state; if (s && !i) window.L.push({ t: s.tick, act: s.players[0].act, fz: s.freezeT, ph: s.phase, spin: J.spin, x: J.x, feet: J.feet, haN: J.haN, haF: J.haF, face: opt.face, f: J.f, wrN: J.wrN, at: ball && ball.at }); return null; } };
    BB.App.use3d = BB.use3d = true;
    // 장면 세우기: 나는 x0, 상대는 x1에서 가만히
    window.scene = async (kind, x0, x1, keys, end, ms) => { BB.AppApi.quickStart('slasher'); const until = async (f, t) => { const t0 = performance.now(); while (!f() && performance.now() - t0 < t) await new Promise((r) => setTimeout(r, 5)); return f(); };
      await until(() => BB.App.state && BB.App.state.phase === 'play', 15000); const s = BB.App.state; Object.assign(s.players[0], { x: x0, facing: 1, superKind: kind || 'meteor', superM: 1 }); s.players[1].x = x1; Object.assign(s.ball, { holder: 0, state: 'held', lock: [0, 0] }); window.L = []; window.flash = 0; let n = 0; window.keys = (st) => keys(st, n++); const ok = await until(() => end(BB.App.state, window.L), ms || 6000); window.keys = () => 0; return ok; };
  });
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const kind of ['meteor', 'thunder']) {
    const L = await p.evaluate(async (k) => { await scene(k, k === 'meteor' ? 7 : 6, 1.2, (s, n) => (n > 2 && n < 6 ? BB.BTN.SUP : 0), (s, L) => L.some((q) => q.act === 'hang')); return L.filter((q) => q.act === 'super'); }, kind), T = Math.PI * 2;
    is(`${kind}: 시간이 멈춘 동안 몸이 돌지 않음`, Math.max(0, ...L.filter((q) => q.fz > 0).map((q) => q.spin)) < 0.3, true); is(`${kind}: 꽂을 때까지 1.1바퀴`, [L.length > 5, Math.abs(L[L.length - 1].spin / T - 1.1) < 0.12], [true, true]);
    is(`${kind}: 도는 동안 공이 손에 붙어 있음`, L.filter((q) => q.at && far(q.at, q.haN) > 45).length, 0);
  }
  { // 수비가 붙은 덩크: 매달린 동안 옆으로 밀리지 않고, 놓은 뒤 몸이 내려올 때까지 손이 림에 있음
    const L = await p.evaluate(async () => { const rim = BB.Sim.rimX(1); await scene('', rim - 1.1, rim - 0.5, (s) => (s.phase === 'play' ? BB.BTN.UP : 0), (s, L) => s.phase === 'scored' && s.phaseT > 0.9); return L; });
    const H = L.filter((q) => q.act === 'hang'), i = L.lastIndexOf(H[H.length - 1]), after = L.slice(i + 1).filter((q) => H.length && Math.abs(q.feet - H[H.length - 1].feet) < 1);
    is('덩크: 매달린 동안 몸이 옆으로 밀리지 않음', [H.length > 5, H.length && Math.max(...H.map((q) => q.x)) - Math.min(...H.map((q) => q.x)) < 12], [true, true]); is('덩크: 공중에 뜬 채 림에서 손을 떼고 만세하지 않음', after.filter((q) => far(q.haN, H[H.length - 1].haN) > 30).length, 0);
    is('덩크: 관중 플래시가 차례대로 터짐(정해진 것보다 크고 밝지 않음)', await p.evaluate(() => window.flash), 0);
  }
  { // 공을 든 채 경기가 끝남: 공이 손에 있음
    for (const win of [true, false]) { const L = await p.evaluate(async (w) => { await scene('', 5, 1.2, (s, n) => { if (n === 1) { s.score[0] = w ? 5 : 2; s.score[1] = 3; s.clock = 0.2; } return 0; }, (s, L) => s.phase === 'over' && L.filter((q) => q.ph === 'over').length > 20); return L.filter((q) => q.ph === 'over').slice(2); }, win); is(`공을 든 채 ${win ? '이기면' : '지면'} 공이 두 손에 있음`, [L.length > 5, L.filter((q) => !q.at || far(q.at, q.haN) > 45 || far(q.at, q.haF) > 45).length], [true, 0]); }
  }
  { // 레인보우 슛: 던지는 자세 / 회오리: 도는 동안 3D에 알려 주는 방향이 그대로
    const R = await p.evaluate(async () => { await scene('rainbow', 5, 1.2, (s, n) => (n > 2 && n < 6 ? BB.BTN.SUP : 0), (s, L) => L.some((q) => q.fz > 0) && !s.freezeT); return L.filter((q) => q.fz > 0).map((q) => q.wrN || 0); }); is('레인보우 슛: 시간이 멈춘 동안 슛을 놓는 손목', [R.length > 5, Math.min(...R.slice(3)) !== 0], [true, true]);
    const D = await p.evaluate(async () => { await scene('tornado', 3, 9, (s, n) => (n > 2 && n < 6 ? BB.BTN.SUP : 0), (s, L) => L.some((q) => q.act === 'spin') && s.players[0].act !== 'spin'); return L.filter((q) => q.act === 'spin').map((q) => [q.f, q.face]); }); is('회오리: 2D 그림은 뒤집혀도 3D가 보는 방향은 하나', [new Set(D.map((q) => q[0])).size, [...new Set(D.map((q) => q[1]))]], [2, [1]]);
  }
  is('화면 오류 없음', err, []); await B.close(); S.close(); console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

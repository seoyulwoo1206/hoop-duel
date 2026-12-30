// 깨진 저장으로 진짜 게임을 켜 본다: 켜기, 저장 알림, 첫 화면·빠른 경기·커리어 탭 9개·온라인·기술 배우기, 커리어 경기 시작까지. 오류나 깨진 글자(NaN 등)가 보이면 실패
// 실행: node tools/browser/broken.js [개수=3000] [첫 번호=0] [chrome|webkit] [창 수=1]
//  한 번에 0.5초쯤 걸린다. 오래 걸리니 나눠서(예: 600 0, 600 600 …) 돌리고, 30분마다 쉬게 한다
const K = require('./kit.js'), { make } = require('../broken-saves.js');
const [N, FROM] = [+process.argv[2] || 3000, +process.argv[3] || 0], KIND = process.argv[4] || 'chrome', W = +process.argv[5] || 1;
(async () => {
  const S = await K.site(), B = await K.browser(KIND), why = {}; let next = FROM, bad = 0, noted = 0, t0 = Date.now();
  const tour = async (i) => {
    const wait = () => new Promise((r) => setTimeout(r, 0)), seen = [], A = BB.AppApi, $ = (id) => document.getElementById(id), note = () => !$('saveNote') || $('saveNote').classList.contains('hidden');
    const look = (w) => { const nm = BB.App.name, t = nm ? document.body.innerText.split(nm).join('') : document.body.innerText /* 이름을 'null'로 지은 것은 깨진 글자가 아님 */, m = /.{0,20}(NaN|undefined|\[object|Infinity|\bnull\b).{0,20}/.exec(t); if (m) seen.push(w + ' 화면 글자: ' + m[0].replace(/\s+/g, ' ')); };
    await wait(); await wait(); let notes = 0; while (!note() && notes < 9) { look('알림'); notes++; $('snOk').click(); await wait(); }
    A.go('menu'); look('첫'); A.go('quick'); look('빠른 경기'); A.go('career'); for (const b of document.querySelectorAll('[data-ctab]')) { b.click(); look('커리어 ' + b.dataset.ctab); }
    A.go('online'); for (const t of ['fr', 'code', 'lg']) { BB.Party.setTab(t); A.go('online'); look('온라인 ' + t); } A.go('train'); look('기술 배우기');
    if (i % 4 === 0) { // 경기 시작은 오래 걸려서 네 번에 한 번
    const st = BB.Career.nextStage() || BB.Career.ALL_STAGES[i % 50]; A.careerStart(st, true); await wait(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); if (BB.App.screen === 'match' && BB.App.state) for (let k = 0; k < 30; k++) BB.Sim.step(BB.App.state, [0, 0]); A.go('menu');
    A.quickStart('slasher'); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); if (BB.App.screen !== 'match' || !BB.App.ai) seen.push('빠른 경기가 시작되지 않음'); A.go('menu'); }
    await wait(); while (!note() && notes < 9) { notes++; $('snOk').click(); await wait(); } return { seen, notes };
  };
  await Promise.all(Array.from({ length: W }, async (_, w) => {
    let ctx = null, p = null, err = [], n = 0; const sink = { push: (e) => err.push(e) };
    for (;;) {
      if (n++ % 25 === 0) { if (ctx) await ctx.close(); ctx = await B.newContext({ viewport: { width: 640, height: 400 } }); await K.guard(ctx); p = await ctx.newPage(); K.errors(p, sink); } // 한 창으로 수백 번 켜면 브라우저 메모리가 차서 가끔 새 창으로
      const i = next++; if (i >= FROM + N) break; const { save, hit } = make(i); err = [];
      try {
        await p.goto(`http://127.0.0.1:${S.port}/package.json`, { waitUntil: 'commit' }); await p.evaluate((s) => { localStorage.clear(); sessionStorage.clear(); for (const k in s) localStorage.setItem(k, s[k]); }, save);
        await p.goto(`http://127.0.0.1:${S.port}/?3d=0${i % 2 ? '&league=65000' : ''}`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.BB && BB.AppApi, null, { timeout: 8000, polling: 5 }); const r = await p.evaluate(tour, i); err.push(...r.seen); if (r.notes) noted++;
      } catch (e) { err.push('멈춤: ' + String(e.message).slice(0, 300)); }
      if ((i - FROM + 1) % 100 === 0) console.log(`  … ${i - FROM + 1}개째, 오류 ${bad}개, ${((Date.now() - t0) / 1000).toFixed(0)}초`);
      if (err.length) { bad++; const k = err[0].split('\n').slice(0, 2).join(' ').replace(/http:\/\/[^ ]*\/src\//g, '').slice(0, 260); (why[k] = why[k] || []).push(`${i}(${hit})`); }
    }
  }));
  await B.close(); S.close(); for (const [k, v] of Object.entries(why).sort((a, b) => b[1].length - a[1].length).slice(0, 20)) console.log(`실패 ${v.length}개 · ${k} · 예: ${v.slice(0, 3).join(' ')}`);
  console.log(`${KIND} · 깨진 저장 ${N}개 · 알림이 뜬 것 ${noted}개 · ${((Date.now() - t0) / 1000).toFixed(0)}초`); console.log(bad ? `${bad}개에서 오류` : '모두 통과'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

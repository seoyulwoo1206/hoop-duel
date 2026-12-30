// 진짜 브라우저 창 두 개로 저장 덮어쓰기를 확인한다(tabs-test.js의 규칙 검사를 실제 화면으로 한 번 더). 실행: node tools/browser/tabs.js [chrome|webkit]
const K = require('./kit.js');
(async () => {
  let bad = 0; const is = (n, g, w) => { const ok = JSON.stringify(g) === JSON.stringify(w); if (!ok) bad++; console.log(`${ok ? '통과' : '실패'} · ${n}${ok ? '' : ` | 나온 값 ${JSON.stringify(g)} | 바란 값 ${JSON.stringify(w)}`}`); };
  const S = await K.site();
  for (const kind of process.argv[2] ? [process.argv[2]] : ['chrome', 'webkit']) {
    const B = await K.browser(kind), ctx = await B.newContext(), out = await K.guard(ctx), err = [];
    const open = async () => { const p = await ctx.newPage(); K.errors(p, err); await p.goto(`http://127.0.0.1:${S.port}/?3d=0`); await p.waitForFunction(() => window.BB && BB.AppApi); await p.waitForTimeout(100); return p; };
    const a = await open(), b = await open(), get = (k) => a.evaluate((k) => localStorage.getItem(k), k), pause = () => a.waitForTimeout(120);
    await a.evaluate(() => { document.getElementById('myName').value = '가나'; document.getElementById('myName').dispatchEvent(new Event('input')); }); await pause();
    is(kind + ' 이름: 다른 창도 새 이름으로 바뀜', await b.evaluate(() => [BB.App.name, document.getElementById('myName').value, document.getElementById('frName').value]), ['가나', '가나', '가나']);
    await a.evaluate(() => BB.AppApi.go('career')); await b.evaluate(() => { BB.Career.addReward({ coins: 777 }); }); await pause();
    await a.waitForFunction(() => document.getElementById('cCoins').textContent === '777', null, { timeout: 3000 }).catch(() => {});
    is(kind + ' 커리어: 켜 둔 커리어 화면의 코인도 새로 그려짐', await a.evaluate(() => document.getElementById('cCoins').textContent), '777');
    await a.evaluate(() => BB.Career.addReward({ coins: 3 })); await pause(); is(kind + ' 커리어: 두 창의 코인이 합쳐짐', JSON.parse(await get('hd_career_v2')).coins, 780);
    await a.evaluate(() => BB.Friends.request('AAAA2222')); await pause(); await b.evaluate(() => BB.Friends.request('BBBB3333')); await pause(); is(kind + ' 친구: 요청이 모두 남음', JSON.parse(await get('hd_friends')).out.length, 2);
    is(kind + ' 오류 없음', err, []); await B.close();
  }
  S.close(); console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

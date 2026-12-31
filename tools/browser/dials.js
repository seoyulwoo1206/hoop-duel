// 꺼져 있는 친구에게 거는 연결이 쌓이지 않는지(진짜 Chrome과 진짜 PeerJS, 연결 서버는 내 컴퓨터 안의 것). 실행: node tools/browser/dials.js [초=150]
const K = require('./kit.js'), { PeerServer } = require('peer'), SEC = +process.argv[2] || 150;
(async () => {
  const S = await K.site(); let port = 0; await new Promise((ok) => { PeerServer({ port: 0, host: '127.0.0.1', path: '/' }, (s) => { port = s.address().port; ok(); }); });
  const B = await K.browser('chrome'), c = await B.newContext({ viewport: { width: 640, height: 380 } }); await K.guard(c, { broker: port });
  await c.addInitScript(() => { const R = window.RTCPeerConnection; window.__pc = []; window.RTCPeerConnection = class extends R { constructor(...a) { super(...a); window.__pc.push(this); } }; });
  const p = await c.newPage(); await p.goto(`http://127.0.0.1:${S.port}/package.json`); await p.evaluate(() => { localStorage.hd_visit = '1'; localStorage.hd_name = '시험'; }); await p.goto(`http://127.0.0.1:${S.port}/?3d=0`); await p.waitForFunction(() => window.BB && BB.AppApi); await p.evaluate(() => BB.Friends.enable()); await p.waitForFunction(() => BB.Friends.net === 'on', null, { timeout: 20000 });
  await p.evaluate(() => { BB.Friends.request('BBBB2222'); BB.Friends.request('CCCC2222'); }); const seen = []; for (let t = 0; t < SEC; t += 30) { await p.waitForTimeout(30000); seen.push(await p.evaluate(() => [window.__pc.length, window.__pc.filter((x) => x.signalingState !== 'closed').length])); console.log(`  ${t + 30}초: 지금까지 만든 연결 ${seen[seen.length - 1][0]}개, 안 닫힌 것 ${seen[seen.length - 1][1]}개`); }
  const last = seen[seen.length - 1], ok = last[0] > 15 && last[1] <= 16; console.log(ok ? '모두 통과' : '실패 · 안 닫힌 연결이 쌓임(또는 연결을 걸지 않음)'); await B.close(); S.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });

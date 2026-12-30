// 진짜 브라우저 검사가 함께 쓰는 준비물(playwright). 처음 한 번: npm install, npx playwright install webkit
//  - 게임 파일은 이 컴퓨터 안의 작은 서버로 연다. 바깥 주소로 나가는 요청은 모두 막는다(공개 리그 서버·PeerJS 공개 서버·글꼴)
//  - PeerJS 파일은 node_modules의 것으로 바꿔 주고, 연결 서버(중계 서버)도 이 컴퓨터 안의 것(broker)만 쓰게 한다
const fs = require('fs'), path = require('path'), http = require('http'), PW = require('playwright');
try { require('os').setPriority(10); } catch (e) { /* 다른 프로그램이 느려지지 않게 낮춤. 못 낮춰도 됨 */ }
const ROOT = path.join(__dirname, '..', '..'), TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json' };
const listen = (h) => new Promise((ok) => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => ok({ port: s.address().port, close: () => { s.close(); s.closeAllConnections(); }, server: s })); });
const site = () => listen((q, a) => {
  const f = path.normalize(path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { a.writeHead(404); a.end(); return; }
  a.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); fs.createReadStream(f).pipe(a);
});
async function browser(kind) { return kind === 'webkit' ? PW.webkit.launch() : PW.chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--disable-audio-output', '--disable-features=WebRtcHideLocalIpsWithMdns', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] }); }
// 바깥으로 나가려던 주소는 out에 모인다
async function guard(ctx, o) {
  const out = new Set(); o = o || {};
  await ctx.route((u) => u.hostname !== '127.0.0.1' && u.hostname !== 'localhost' && /^(http|ws)/.test(u.protocol), (r) => {
    const u = r.request().url();
    if (o.broker && /peerjs(\.min)?\.js/.test(u)) return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(path.dirname(require.resolve('peerjs/package.json')), 'dist/peerjs.min.js'), 'utf8') + `;(()=>{const P=window.Peer;window.Peer=class extends P{constructor(id,c){const o=id&&typeof id==='object'?id:c,L=Object.assign({},o,{host:'127.0.0.1',port:${o.broker},path:'/',secure:false,config:{iceServers:[]}});if(typeof id==='string')super(id,L);else super(L);}};})();` });
    out.add(new URL(u).host); return r.abort();
  });
  return out;
}
const errors = (page, list) => { page.on('pageerror', (e) => list.push(String(e.stack || e).slice(0, 400))); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|access control checks|Not allowed to load|AudioContext encountered an error/.test(m.text())) list.push('console: ' + m.text().slice(0, 300)); }); };
module.exports = { ROOT, site, listen, browser, guard, errors };

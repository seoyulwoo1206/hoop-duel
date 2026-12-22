// 온라인 접속: PeerJS(WebRTC)로 두 컴퓨터를 직접 연결한다.
//  - 방 만들기: 짧은 방 코드(예: K7QM) 발급 → 코드나 초대 링크(?room=K7QM)를 친구에게 전달
//  - 참가: 코드 입력 또는 링크로 열기
//  - 처음 연결할 때만 PeerJS 공개 중계 서버(0.peerjs.com)를 거쳐 서로를 찾고, 그 뒤 경기 데이터는 두 컴퓨터가 직접 주고받는다.
//    (서버를 따로 두지 않는 GitHub Pages 정적 사이트라서 이 방식을 씀. 학교·회사 방화벽 등에서 직접 연결이 막히면
//     PeerJS가 제공하는 중계(TURN)로 넘어가거나, 연결이 안 될 수 있음)
window.BB = window.BB || {};
(function () {
  const PREFIX = 'hoopduel-v1-';
  const ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const LIBS = [
    'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js',
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
  ];
  let peer = null, conn = null, role = null, code = null, cb = {}, pingT = null, lastSeen = 0, rtt = 0, closedByMe = false;

  function loadLib() {
    if (window.Peer) return Promise.resolve();
    let i = 0;
    return new Promise((res, rej) => {
      const next = () => {
        if (i >= LIBS.length) { rej(new Error('PeerJS를 불러오지 못했어요(인터넷 연결 확인)')); return; }
        const s = document.createElement('script'); s.src = LIBS[i++]; s.async = true;
        s.onload = () => (window.Peer ? res() : next()); s.onerror = next;
        document.head.appendChild(s);
      };
      next();
    });
  }
  const makeCode = () => { let c = ''; const a = new Uint32Array(4); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, k) => (a[k] = Math.random() * 1e9)); for (const v of a) c += ALPH[v % ALPH.length]; return c; };
  const status = (text, kind) => cb.onStatus && cb.onStatus(text, kind || 'info');

  function wire(c) {
    conn = c;
    c.on('open', () => {
      if (conn !== c) return;
      lastSeen = performance.now();
      status('연결됨', 'ok');
      cb.onOpen && cb.onOpen(role);
      clearInterval(pingT);
      pingT = setInterval(() => {
        if (!conn || !conn.open) return;
        conn.send({ t: 'ping', ts: performance.now() });
        if (performance.now() - lastSeen > 6000) drop('상대 응답이 6초 넘게 없어요');
      }, 1000);
    });
    c.on('data', (m) => {
      if (conn !== c) return; // 이미 떠난 연결에서 늦게 온 메시지
      lastSeen = performance.now();
      if (!m || typeof m !== 'object') return;
      if (m.t === 'ping') { conn.send({ t: 'pong', ts: m.ts }); return; }
      if (m.t === 'pong') { rtt = performance.now() - m.ts; return; }
      if (m.t === 'bye') { drop('상대가 나갔어요'); return; }
      cb.onMsg && cb.onMsg(m);
    });
    c.on('close', () => { if (conn === c) drop('연결이 끊겼어요'); });
    c.on('error', (e) => { if (conn === c) drop('연결 오류: ' + (e && e.type || e)); });
  }
  function drop(reason) {
    clearInterval(pingT);
    const had = !!conn; conn = null;
    if (!closedByMe && had) cb.onClose && cb.onClose(reason);
  }
  function errText(e) {
    const t = e && e.type;
    if (t === 'peer-unavailable') return '그 코드의 방을 찾을 수 없어요. 코드를 확인하거나 방장이 방을 열어 두었는지 확인하세요.';
    if (t === 'unavailable-id') return '방 코드가 겹쳤어요. 다시 만들어 주세요.';
    if (t === 'network' || t === 'server-error' || t === 'socket-error') return '중계 서버에 접속하지 못했어요(인터넷 연결 확인).';
    if (t === 'browser-incompatible') return '이 브라우저는 WebRTC를 지원하지 않아요.';
    return '연결 오류: ' + (t || e);
  }

  async function host(callbacks) {
    leave(); cb = callbacks || {}; role = 'host'; closedByMe = false;
    status('방을 만드는 중…');
    await loadLib();
    code = makeCode();
    peer = new window.Peer(PREFIX + code, { debug: 0 });
    peer.on('open', () => { status('친구를 기다리는 중', 'wait'); cb.onCode && cb.onCode(code); });
    peer.on('connection', (c) => {
      if (conn && conn.open) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); }); return; }
      wire(c);
    });
    peer.on('error', (e) => status(errText(e), 'err'));
    peer.on('disconnected', () => { if (!conn) status('중계 서버와 연결이 끊겼어요. 방을 다시 만들어 주세요.', 'err'); });
  }
  async function join(roomCode, callbacks) {
    leave(); cb = callbacks || {}; role = 'guest'; closedByMe = false;
    code = String(roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) { status('방 코드 4자리를 입력하세요', 'err'); return; }
    status('방에 접속하는 중…');
    await loadLib();
    peer = new window.Peer({ debug: 0 });
    peer.on('open', () => {
      const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      wire(c);
      setTimeout(() => { if (!conn || !conn.open) status('연결이 오래 걸려요… 방 코드를 확인하거나, 다른 네트워크에서 다시 시도해 보세요.', 'wait'); }, 8000);
    });
    peer.on('error', (e) => status(errText(e), 'err'));
  }
  // 이미 있는 연결(친구 연결 안의 경기 통로)로 바로 시작: friends.js의 tunnel()
  function attach(c, r, callbacks) { leave(); cb = callbacks || {}; role = r; code = null; closedByMe = false; wire(c); }
  function send(m) { if (conn && conn.open) { conn.send(m); return true; } return false; }
  function leave() {
    closedByMe = true;
    clearInterval(pingT);
    try { if (conn && conn.open) conn.send({ t: 'bye' }); } catch (e) { /* 무시 */ }
    try { conn && conn.close(); } catch (e) { /* 무시 */ }
    try { peer && peer.destroy(); } catch (e) { /* 무시 */ }
    conn = null; peer = null; role = null; rtt = 0;
  }
  const inviteLink = (c) => location.origin + location.pathname + '?room=' + (c || code);

  BB.Online = { loadLib, attach, host, join, send, leave, inviteLink, get rtt() { return rtt; }, get role() { return role; }, get code() { return code; }, get connected() { return !!(conn && conn.open); } };
})();

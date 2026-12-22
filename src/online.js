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
  // 서로의 주소를 알아내는 서버(STUN). PeerJS 기본값에 든 무료 중계(TURN)는 2026-12-22에 재 보니 응답이 없어서 뺐다
  //  → 양쪽 공유기가 모두 직접 연결을 막으면 이을 방법이 없다. 나중에 TURN 계정이 생기면 여기에 추가
  const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }] };
  const LIBS = [
    'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js',
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
  ];
  let peer = null, conn = null, role = null, code = null, cb = {}, pingT = null, lastSeen = 0, rtt = 0, closedByMe = false;
  // 다시 연결: 경기 중에 끊기면 바로 끝내지 않고 RESUME 동안 다시 걸어 본다(cb.canResume이 참일 때만). dial = 다시 거는 방법(방장은 null: 상대가 걸어 오기를 기다림)
  const RESUME = 30000; let resume = null, dial = null, mate = '';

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
      lastSeen = performance.now(); mate = c.peer || '';
      if (resume) cb.onReopen && cb.onReopen(); else { status('연결됨', 'ok'); cb.onOpen && cb.onOpen(role); }
      clearInterval(pingT);
      pingT = setInterval(() => {
        if (!conn || !conn.open) return;
        conn.send({ t: 'ping', ts: performance.now() });
        if (resume && cb.onReopen) cb.onReopen(); // 상대가 답할 때까지 1초마다 이어 하기를 요청
        const can = !!cb.canResume && cb.canResume();
        if (performance.now() - lastSeen > (can ? 5000 : 12000)) drop('상대와 연결이 끊겼어요');
      }, 1000);
    });
    c.on('data', (m) => {
      if (conn !== c) return; // 이미 떠난 연결에서 늦게 온 메시지
      lastSeen = performance.now();
      if (!m || typeof m !== 'object') return;
      if (resume && m.t !== 'bye') { resume = null; clearInterval(resT); cb.onResumed && cb.onResumed(); }
      if (m.t === 'ping') { conn.send({ t: 'pong', ts: m.ts }); return; }
      if (m.t === 'pong') { rtt = performance.now() - m.ts; return; }
      if (m.t === 'bye') { drop('상대가 나갔어요', true); return; }
      cb.onMsg && cb.onMsg(m);
    });
    c.on('close', () => { if (conn === c) drop('연결이 끊겼어요'); });
    c.on('error', (e) => { if (conn === c) drop('연결 오류: ' + (e && e.type || e)); });
  }
  function drop(reason, final) {
    clearInterval(pingT);
    const old = conn; conn = null; if (closedByMe || !old) return;
    try { old.close(); } catch (e) { /* 무시 */ }
    if (resume && !final) return; // 다시 거는 중에 또 끊김 → 다음 시도에 맡김
    if (!final && cb.canResume && cb.canResume()) { resume = { at: performance.now(), tryAt: performance.now(), reason }; cb.onLost && cb.onLost(); clearInterval(resT); resT = setInterval(redial, 1000); return; }
    resume = null; clearInterval(resT); cb.onClose && cb.onClose(reason);
  }
  let resT = null;
  function redial() {
    if (!resume) { clearInterval(resT); return; } const t = performance.now();
    if (t - resume.at > RESUME) { const r = resume.reason, c = conn; resume = null; conn = null; clearInterval(resT); clearInterval(pingT); try { c && c.close(); } catch (e) { /* 무시 */ } cb.onClose && cb.onClose(r); return; }
    if (conn) { if (conn.open ? t - lastSeen < 4000 : t - resume.tryAt < 5000) return; const c = conn; conn = null; clearInterval(pingT); try { c.close(); } catch (e) { /* 무시 */ } }
    if (peer && peer.disconnected && !peer.destroyed) { try { peer.reconnect(); } catch (e) { /* 다음에 다시 */ } if (!dial) return; }
    const c = dial && dial(); if (c) { resume.tryAt = t; wire(c); }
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
    peer = new window.Peer(PREFIX + code, { debug: 0, config: ICE });
    peer.on('open', () => { status('친구를 기다리는 중', 'wait'); cb.onCode && cb.onCode(code); });
    peer.on('connection', (c) => {
      if (mate && c.peer === mate && (resume || conn)) { // 끊겼던 상대가 다시 걸어 옴(내 쪽은 아직 모를 수도 있음)
        const old = conn; conn = null; clearInterval(pingT); try { old && old.close(); } catch (e) { /* 무시 */ }
        if (!resume && cb.canResume && cb.canResume()) { resume = { at: performance.now(), tryAt: 0, reason: '연결이 끊겼어요' }; clearInterval(resT); resT = setInterval(redial, 1000); cb.onLost && cb.onLost(); }
        if (resume) resume.tryAt = performance.now(); wire(c); return;
      }
      if (resume || (conn && conn.open)) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); }); return; }
      wire(c);
    });
    peer.on('error', (e) => status(errText(e), 'err'));
    keepPeer(peer);
  }
  async function join(roomCode, callbacks) {
    leave(); cb = callbacks || {}; role = 'guest'; closedByMe = false;
    code = String(roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) { status('방 코드 4자리를 입력하세요', 'err'); return; }
    status('방에 접속하는 중…');
    await loadLib();
    peer = new window.Peer({ debug: 0, config: ICE });
    let once = false; peer.on('open', () => {
      if (once) return; once = true; // 중계 서버에 다시 붙었을 때도 불림
      const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      wire(c);
      setTimeout(() => { if (!conn || !conn.open) status('연결이 오래 걸려요… 방 코드를 확인하거나, 다른 네트워크에서 다시 시도해 보세요.', 'wait'); }, 8000);
    });
    peer.on('error', (e) => status(errText(e), 'err'));
    dial = () => (!peer || peer.destroyed || peer.disconnected ? null : peer.connect(PREFIX + code, { reliable: true, serialization: 'json' }));
    keepPeer(peer);
  }
  // 중계 서버만 끊긴 것: 상대와의 직접 연결은 살아 있으니 조용히 다시 붙는다(방 코드도 그대로)
  function keepPeer(p) { p.on('disconnected', () => setTimeout(() => { if (p === peer && p.disconnected && !p.destroyed) try { p.reconnect(); } catch (e) { /* 다음에 다시 */ } }, 2000 + Math.random() * 2000)); }
  // 이미 있는 연결(친구 연결 안의 경기 통로)로 바로 시작: friends.js의 tunnel()
  function attach(c, r, callbacks, again) { leave(); cb = callbacks || {}; role = r; code = null; closedByMe = false; dial = again || null; wire(c); }
  function send(m) { if (conn && conn.open) { conn.send(m); return true; } return false; }
  function leave() {
    closedByMe = true; resume = null; dial = null; mate = '';
    clearInterval(pingT); clearInterval(resT);
    try { if (conn && conn.open) conn.send({ t: 'bye' }); } catch (e) { /* 무시 */ }
    try { conn && conn.close(); } catch (e) { /* 무시 */ }
    try { peer && peer.destroy(); } catch (e) { /* 무시 */ }
    conn = null; peer = null; role = null; rtt = 0;
  }
  const inviteLink = (c) => location.origin + location.pathname + '?room=' + (c || code);

  BB.Online = { ICE, loadLib, attach, host, join, send, leave, inviteLink, get rtt() { return rtt; }, get role() { return role; }, get code() { return code; }, get connected() { return !!(conn && conn.open); }, get resuming() { return !!resume; } };
})();

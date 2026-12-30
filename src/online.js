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
  // 연결이 안 되는 까닭마다 해결 방법 한 줄. [사용자 요청 2026-12-23] "연결 실패를 원인별로 나눠 알려줘"
  const FAIL = {
    room: { t: '그 코드의 방이 없어요', f: '코드를 다시 확인하고, 방장이 \'방 만들기\' 화면을 켜 둔 채로 있는지 물어보세요.' },
    broker: { t: '중계 서버가 응답하지 않아요', f: '인터넷 연결을 확인하고 1~2분 뒤에 다시 눌러 보세요. 학교·회사 와이파이라면 휴대폰 핫스팟으로 바꿔 보세요.' },
    blocked: { t: '네트워크가 두 기기의 직접 연결을 막고 있어요', f: '방은 찾았어요. 둘 중 한 명이 휴대폰 핫스팟이나 다른 와이파이로 바꾸고 다시 해 보세요.' },
    version: { t: '두 사람의 게임 버전이 달라요', f: '둘 다 새로고침(컴퓨터는 Ctrl+F5, 휴대폰은 창을 닫았다 다시 열기)한 뒤 방을 다시 만드세요.' },
    browser: { t: '이 브라우저에서는 온라인 대전을 할 수 없어요', f: '크롬·엣지·사파리 최신 버전으로 열어 주세요.' },
    code: { t: '방 코드가 겹쳤어요', f: '\'방 만들기\'를 한 번 더 누르세요.' },
  };
  let failed = '', openT = null;
  function fail(kind, more) { failed = kind; clearTimeout(openT); const F = FAIL[kind] || { t: '연결하지 못했어요', f: '잠시 뒤에 다시 해 보세요.' }; if (cb.onFail) cb.onFail(kind, F.t, F.f, more || ''); else status(F.t + ' ' + F.f, 'err'); }
  // 방(상대)은 찾았는데 직접 연결이 안 열리는지 지켜본다
  function watchOpen(c, ms) {
    clearTimeout(openT); openT = setTimeout(() => { if (conn === c && !c.open && !failed) fail('blocked'); }, ms);
    const pc = c.peerConnection; if (pc && pc.addEventListener) pc.addEventListener('iceconnectionstatechange', () => { if (pc.iceConnectionState === 'failed' && conn === c && !c.open && !failed && !resume) fail('blocked'); });
  }
  const status = (text, kind) => cb.onStatus && cb.onStatus(text, kind || 'info');

  function wire(c) {
    conn = c;
    c.on('open', () => {
      if (conn !== c) return;
      clearTimeout(openT); failed = ''; lastSeen = performance.now(); mate = c.peer || '';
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
      if (m.t === 'pong') { rtt = performance.now() - m.ts; cb.onPing && cb.onPing(rtt); return; }
      if (m.t === 'bye') { drop('상대가 나갔어요', true); return; }
      cb.onMsg && cb.onMsg(m);
    });
    c.on('close', () => { if (conn === c) drop('연결이 끊겼어요'); });
    c.on('error', (e) => { if (conn !== c) return; if (!c.open && !resume && e && e.type === 'negotiation-failed') { fail('blocked'); return; } drop('연결 오류: ' + (e && e.type || e)); });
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
  function onPeerError(e) {
    const t = e && e.type; if (resume || (conn && conn.open)) return; // 이미 이어진 경기는 중계 서버와 상관없다
    const k = { 'peer-unavailable': 'room', 'unavailable-id': 'code', network: 'broker', 'server-error': 'broker', 'socket-error': 'broker', 'socket-closed': 'broker', 'browser-incompatible': 'browser', webrtc: 'blocked' }[t];
    if (k) fail(k); else fail('', String(t || e));
  }
  // 중계 서버가 10초 안에 답하지 않으면 알린다(오류조차 안 오는 경우)
  function watchBroker(p) { clearTimeout(openT); openT = setTimeout(() => { if (p === peer && !p.open && !failed) fail('broker'); }, 10000); }
  async function lib() { try { await loadLib(); return true; } catch (e) { fail('broker'); return false; } }

  async function host(callbacks) {
    leave(); cb = callbacks || {}; role = 'host'; closedByMe = false; failed = '';
    status('방을 만드는 중…');
    if (!await lib()) return;
    code = makeCode();
    peer = new window.Peer(PREFIX + code, { debug: 0, config: ICE });
    watchBroker(peer);
    peer.on('open', () => { clearTimeout(openT); if (failed === 'broker') failed = ''; status('친구를 기다리는 중', 'wait'); cb.onCode && cb.onCode(code); });
    peer.on('connection', (c) => {
      if (mate && c.peer === mate && (resume || conn)) { // 끊겼던 상대가 다시 걸어 옴(내 쪽은 아직 모를 수도 있음)
        const old = conn; conn = null; clearInterval(pingT); try { old && old.close(); } catch (e) { /* 무시 */ }
        if (!resume && cb.canResume && cb.canResume()) { resume = { at: performance.now(), tryAt: 0, reason: '연결이 끊겼어요' }; clearInterval(resT); resT = setInterval(redial, 1000); cb.onLost && cb.onLost(); }
        if (resume) resume.tryAt = performance.now(); wire(c); return;
      }
      // 30초 넘게 끊겨서 이미 끝낸 경기의 상대가 뒤늦게 다시 걸어 옴(잠들었다 깨어남). 새 손님으로 받으면 상대는 옛 경기를 이어 하는 줄 알고 멈춰 있으므로 끝났다고 알린다
      if (mate && c.peer === mate && !resume && !conn) { c.on('open', () => { c.send({ t: 'bye' }); setTimeout(() => c.close(), 300); }); return; }
      if (resume || (conn && conn.open)) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); }); return; }
      failed = ''; status('친구를 찾았어요. 연결하는 중…', 'wait'); wire(c); watchOpen(c, 15000);
    });
    peer.on('error', onPeerError);
    keepPeer(peer);
  }
  async function join(roomCode, callbacks) {
    leave(); cb = callbacks || {}; role = 'guest'; closedByMe = false; failed = '';
    code = String(roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) { status('방 코드 4자리를 입력하세요', 'err'); return; }
    status('방에 접속하는 중…');
    if (!await lib()) return;
    peer = new window.Peer({ debug: 0, config: ICE });
    watchBroker(peer);
    let once = false; peer.on('open', () => {
      if (once) return; once = true; clearTimeout(openT); failed = ''; // 중계 서버에 다시 붙었을 때도 불림
      const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      wire(c); watchOpen(c, 15000); // 없는 방이면 그 전에 'peer-unavailable'이 온다
      setTimeout(() => { if (conn === c && !c.open && !failed) status('방을 찾는 중… 조금만 기다려 주세요', 'wait'); }, 5000);
    });
    peer.on('error', onPeerError);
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
    clearInterval(pingT); clearInterval(resT); clearTimeout(openT);
    try { if (conn && conn.open) conn.send({ t: 'bye' }); } catch (e) { /* 무시 */ }
    try { conn && conn.close(); } catch (e) { /* 무시 */ }
    try { peer && peer.destroy(); } catch (e) { /* 무시 */ }
    conn = null; peer = null; role = null; rtt = 0;
  }
  const inviteLink = (c) => location.origin + location.pathname + '?room=' + (c || code);

  // 연결 방식만 알려 준다(주소는 꺼내지 않음): 같은 공유기 / 인터넷 직접 / 중계(TURN)
  async function path() {
    try {
      const pc = conn && conn.peerConnection; if (!pc) return '모름'; const st = [...(await pc.getStats()).values()], tr = st.find((x) => x.type === 'transport' && x.selectedCandidatePairId);
      const p = st.find((x) => x.type === 'candidate-pair' && (tr ? x.id === tr.selectedCandidatePairId : x.nominated && x.state === 'succeeded')); if (!p) return '모름';
      const a = (st.find((x) => x.id === p.localCandidateId) || {}).candidateType, b = (st.find((x) => x.id === p.remoteCandidateId) || {}).candidateType;
      return a === 'relay' || b === 'relay' ? '중계 서버를 거침' : a === 'host' && b === 'host' ? '직접(같은 네트워크)' : '직접(인터넷)';
    } catch (e) { return '모름'; }
  }
  BB.Online = { path, fail, ICE, loadLib, attach, host, join, send, leave, inviteLink, get rtt() { return rtt; }, get role() { return role; }, get code() { return code; }, get connected() { return !!(conn && conn.open); }, get resuming() { return !!resume; } };
})();

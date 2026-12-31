// 친구와 모임방(통신 담당, 화면은 party.js)
// [사용자 요청 2026-12-22] "누가 접속했는지 친구 목록에 보이면 편할 듯", "친선전도 그거로, 여러 명 모아서 몇 판 몇 선승·토너먼트"
//  - 서버를 따로 두지 않는다: 사람마다 바뀌지 않는 '친구 코드'를 만들고, 그 코드로 PeerJS 공개 중계 서버에 접속해 있는다.
//    게임을 켜면 친구들에게 한 번씩 연결해 보고, 연결되면 '접속 중'. 나중에 켠 친구는 그 친구 쪽에서 나에게 연결해 온다.
//  - 친구가 될 때 둘만 아는 열쇠(k)를 나눠 갖고, 연결할 때마다 열쇠를 가진 진짜 친구인지 확인한다(코드만 아는 사람이 친구인 척 못 함).
//  - 연결 하나(link)로 접속 상태·대전 신청·모임방·경기 입력을 모두 주고받는다. 경기는 tunnel()로 감싸 BB.Online에 넘긴다.
//  - 모임방은 방장 컴퓨터가 기준: 방장이 바뀐 방 상태(ps)를 모두에게 보낸다.
window.BB = window.BB || {};
(function () {
  const PRE = 'hoopduel-f1-', ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PROTO = 1, CODE = /^[A-Z0-9]{8}$/; // CODE = 친구 코드의 모양. 다른 사람이 보낸 코드는 화면의 태그 속성에 들어가므로 꼭 확인한다
  const MAX_FRIENDS = 30, GONE_ROOM = 20000, GONE_PLAY = 60000; // 방에서 끊긴 사람을 기다려 주는 시간
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const who = local ? (new URLSearchParams(location.search).get('who') || '').replace(/\W/g, '').slice(0, 8) : ''; // 개발용: 한 컴퓨터에서 여러 사람 흉내(?who=a)
  const KEY = 'hd_friends' + (who ? '_' + who : ''), ROOM = 'hd_room' + (who ? '_' + who : '');
  const now = () => Date.now();
  const rand = (n) => { const a = new Uint32Array(n); crypto.getRandomValues(a); let s = ''; for (const v of a) s += ALPH[v % ALPH.length]; return s; };
  const clean = (t) => String(t || '').replace(/[\x00-\x1f<>]/g, '').trim().slice(0, 10);
  const norm = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const pretty = (c) => (c ? c.slice(0, 4) + '-' + c.slice(4) : '');
  const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((x) => x.toString(16).padStart(2, '0')).join('');

  // 저장: { on, code, tok, friends:[{c,n,l,k,t}], out:[{c,k,t}] }. 다른 창이 바꿨으면 저절로 다시 읽는다(store.js)
  const { d: D, save } = BB.Store.box(KEY, '친구 목록', (() => {
    const I = BB.Store.is, code = I.str(undefined, /^[A-Z0-9]{8}$/), key = I.str(undefined, /^.{12,60}$/), t = I.num(0, 0, 1e15), none = () => ({ on: false, code: '', tok: '', friends: [], out: [] });
    // 내 코드나 열쇠가 깨졌으면 친구들이 나를 알아볼 수 없어서 통째로 새로 시작한다
    const f = I.obj({ on: I.bool(false), code: I.str('', /^([A-Z0-9]{8})?$/), tok: I.str('', 60), friends: I.list(I.obj({ c: code, k: key, n: I.str('친구', 20), l: I.str('jun', 12), t }, ['c', 'k']), 60), out: I.list(I.obj({ c: code, k: key, t, fresh: I.bool(undefined) }, ['c', 'k']), 40) }, ['code', 'tok'], none);
    return (o, bad) => (o ? f(o, bad) : none());
  })());

  const cb = { change() {}, toast() {}, room() {}, me() { return { n: '친구', l: 'jun', s: 'menu' }; }, tunnel() {}, msg() {}, bye() {} };
  const links = {}, tunnels = {}, inbox = [], nope = {}, crossed = {}; // crossed = 서로 동시에 신청했을 때 상대가 먼저 보낸 열쇠
  let peer = null, net = 'off', netText = '', reTry = 0, tick = null, bc = null, myS = '', room = null, want = null;
  const fr = (c) => D.friends.find((f) => f.c === c) || null;
  const change = () => cb.change();
  const setNet = (s, t) => { if (net !== s || netText !== (t || '')) { net = s; netText = t || ''; change(); } };

  // ── 접속 ──────────────────────────────────────────
  function enable() {
    if (!D.code) { D.code = rand(8); D.tok = rand(16); }
    D.on = true; save(); return start();
  }
  function disable() { if (room) leaveRoom(); D.on = false; save(); stop(); setNet('off'); }
  // 같은 브라우저에서 창을 두 개 열면 코드가 겹친다 → 먼저 열린 창에 물어보고, 있으면 이 창은 쉰다
  function otherTab() {
    if (!window.BroadcastChannel) return Promise.resolve(false);
    if (!bc) { bc = new BroadcastChannel(KEY); bc.onmessage = (e) => { if (e.data === 'who' && peer) bc.postMessage('here'); else if (e.data === 'here') bc.seen = true; else if (e.data === 'take' && peer) { stop(); setNet('tab', '다른 창에서 접속했어요'); } }; }
    bc.seen = false; bc.postMessage('who'); return new Promise((r) => setTimeout(() => r(bc.seen), 250));
  }
  async function start(force) {
    if (!D.on || peer || net === 'wait') return;
    setNet('wait', '접속하는 중…');
    if (force && bc) { bc.postMessage('take'); await new Promise((r) => setTimeout(r, 400)); }
    else if (await otherTab()) { setNet('tab', '다른 창에서 이미 접속 중이에요'); return; }
    try { await BB.Online.loadLib(); } catch (e) { setNet('err', e.message); again(); return; }
    if (peer || !D.on) return;
    const p = peer = new window.Peer(PRE + D.code, { debug: 0, token: D.tok, config: BB.Online.ICE });
    p.on('open', () => { if (p !== peer) return; reTry = 0; p.was = true; if (want) want.t = now(); /* 다른 창에 있던 접속을 가져온 것이면 기다린 시간을 새로 잰다 */ setNet('on'); for (const f of D.friends) connect(f.c); for (const o of D.out) connect(o.c); restoreRoom(); upkeep(); });
    p.on('connection', (c) => { if (p === peer && String(c.peer).startsWith(PRE)) { const k = c.peer.slice(PRE.length); if (!CODE.test(k)) { try { c.close(); } catch (e) { /* 무시 */ } return; } hit(link(k)); onMeta(k, c.metadata); wire(c, k, false); } });
    p.on('disconnected', () => { if (p !== peer) return; if (net === 'on') setNet('wait', '다시 접속하는 중…'); setTimeout(() => { if (p === peer && p.disconnected && !p.destroyed) try { p.reconnect(); } catch (e) { /* 다음에 다시 */ } }, Math.min(20000, 1500 * 1.6 ** Math.min(6, reTry++)) + Math.random() * 1000); });
    p.on('error', (e) => {
      if (p !== peer) return; const t = e && e.type;
      if (t === 'peer-unavailable') { const m = /hoopduel-f1-([A-Z0-9]+)/.exec(e.message || ''); if (m) noPeer(m[1]); return; }
      if (t === 'webrtc') return;
      if (t === 'browser-incompatible') { stop(); setNet('err', '이 브라우저에서는 친구 기능을 쓸 수 없어요'); return; }
      if (p.destroyed || t === 'unavailable-id' || t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') {
        setNet('err', t === 'unavailable-id' ? '코드가 아직 사용 중이에요. 잠시 뒤 다시 접속해요' : '중계 서버에 접속하지 못했어요. 다시 시도하는 중…');
        // [버그 수정 2026-12-22] 한 번이라도 접속했으면 친구 연결은 그대로 두고 중계 서버만 다시 붙는다(곧 'disconnected'가 와서 처리).
        //  전에는 이 오류가 'disconnected'보다 먼저 온다는 걸 놓쳐서, 중계 서버가 잠깐 끊기면 멀쩡한 친구 연결과 경기까지 모두 끊었다
        if (p.destroyed || !p.was) { stop(); again(); }
      }
    });
    if (!tick) tick = setInterval(upkeep, 1000);
  }
  function again() { reTry++; const w = Math.min(60, 4 * 2 ** Math.min(4, reTry - 1)); setTimeout(() => { if (D.on && !peer && net === 'err') start(); }, w * 1000); }
  function stop() {
    const p = peer; peer = null;
    for (const c in links) for (const x of links[c].conns) try { x.close(); } catch (e) { /* 무시 */ }
    for (const c in links) lost(links[c]);
    try { p && p.destroy(); } catch (e) { /* 무시 */ }
  }

  // ── 연결(link) ────────────────────────────────────
  const link = (c) => links[c] || (links[c] = { c, conns: [], nonce: rand(12), hi: false, ok: false, n: '', l: 'jun', s: '', seen: 0, tryT: 0, born: now() });
  const pick = (L) => L && L.conns.find((x) => x.open) || null;
  const isOpen = (L) => !!pick(L);
  const linked = (c) => { const L = links[c]; return !!L && L.hi && isOpen(L); };
  const online = (c) => linked(c) && links[c].ok;
  function connect(c, gap) {
    if (!peer || peer.disconnected || !c || c === D.code) return;
    const L = link(c); if (isOpen(L) || now() - L.tryT < (gap || 9000)) return;
    L.tryT = now(); const o = D.out.find((q) => q.c === c), me = meInfo();
    // 친구 요청·수락·거절은 '연결해 줘' 쪽지(중계 서버가 전달)에도 적는다 → 직접 연결이 막힌 사이에서도 요청이 뜨고 친구가 될 수 있음
    const x = peer.connect(PRE + c, { reliable: true, serialization: 'json', metadata: Object.assign({ n: me.n, l: me.l }, o ? { fq: o.k } : null, L.say) }); L.say = null;
    if (x) { wire(x, c, true); x.on('iceStateChanged', () => { hit(L); L.away = 0; change(); }); } // 상대 쪽에서 답이 왔다 = 게임을 켜 놓고 있다
  }
  // 상대가 켜 놓은 걸 확인(since = 그때부터 직접 연결을 기다린 시간을 잼)
  function hit(L) { if (now() - (L.reach || 0) > 120000) L.since = now(); L.reach = now(); }
  // 쪽지에 적혀 온 친구 요청·수락·거절
  function onMeta(c, m) {
    if (!m || typeof m !== 'object') return; const L = link(c); if (!L.hi) { L.n = clean(m.n) || L.n || '친구'; L.l = String(m.l || 'jun').slice(0, 12); }
    if (m.fq) gotReq(L, m.fq); if (m.fk) gotOk(L, m.fk); if (m.fn) gotNo(L, m.fn); if (m.fc) gotCancel(L, m.fc);
  }
  // 연결돼 있으면 바로, 아니면 쪽지로 보냄
  function tell(c, t, k) { if (linked(c) && send(c, { t, k })) return; const L = link(c); L.say = { [t]: k }; L.conns = L.conns.filter((x) => x.open); connect(c, 1); }
  function wire(x, c, mine) {
    const L = link(c); L.conns.push(x); x.mine = mine;
    // 상대가 꺼져 있으면 PeerJS는 '없다'고만 알리고 연결은 열어 둔다 → 1분 안에 안 이어진 것은 닫는다
    //  [버그 수정 2026-12-31] 안 닫아서, 꺼져 있는 친구가 있으면 한 시간에 수백 개가 쌓여 느려지고 결국 온라인 연결을 못 했다
    if (mine) setTimeout(() => { if (!x.open) try { x.close(); } catch (e) { /* 무시 */ } }, 60000);
    x.on('open', () => {
      // [버그 수정 2026-12-28] 열리기 전에 tell()이 목록에서 뺀 연결이 뒤늦게 열리면 다시 넣는다. 전에는 상대만 이 연결을 알고 있어서,
      //  겹친 연결을 정리할 때 내가 아는 연결이 닫혀 버려 막 친구가 된 사람과의 첫 대전이 시작하다 끊겼다
      if (!L.conns.includes(x)) L.conns.push(x);
      const stale = L.seen && now() - L.seen > 3000; L.seen = now(); x.send(Object.assign({ t: 'hi', v: PROTO, r: L.nonce, id: room && room.members.some((m) => m.c === c) ? room.id : undefined }, meInfo()));
      // 서로 동시에 걸어 연결이 둘이면, 코드가 앞선 쪽이 건 연결만 남긴다(양쪽이 같은 답을 냄)
      const op = L.conns.filter((y) => y.open);
      if (op.length > 1 && stale) { L.conns = [x]; for (const y of op) if (y !== x) y.close(); L.re = 1; // 상대가 새로 켠 것일 수 있다: 방에 있다는 말이 다시 올 때까지는 끊긴 것으로 본다(전에는 '접속 중'으로 남아 대회가 멈췄다)
        if (isHost()) { const m = mem(c); if (m && m.on) { m.on = false; m.off = now(); push(); } } } // 전 연결이 이미 조용했으면 새 연결로 갈아탐
      else if (op.length > 1) { const keep = op.find((y) => (y.mine ? D.code < c : c < D.code)) || op[0]; L.conns = [keep].concat(L.conns.filter((y) => y !== keep)); setTimeout(() => { for (const y of op) if (y !== keep && keep.open) y.close(); }, 3000); }
    });
    x.on('data', (m) => { L.seen = now(); if (m && typeof m === 'object') onData(L, m); });
    const end = () => { L.conns = L.conns.filter((y) => y !== x); if (!isOpen(L)) lost(L); };
    x.on('close', end); x.on('error', end);
  }
  function lost(L) {
    if (!L.hi) return; const was = L.ok; L.hi = false; L.ok = false; L.tryT = 0; L.since = now(); L.nonce = rand(12);
    for (const k in tunnels) if (tunnels[k].to === L.c) tunnels[k].die();
    cb.msg(L.c, { t: 'lost' });
    if (room && isHost()) { const m = mem(L.c); if (m && m.on) { m.on = false; m.off = now(); push(); } } // 이미 끊긴 사람의 시각은 그대로 둔다(잠깐 이어졌다 끊길 때마다 60초를 새로 세서 대회가 멈췄다)
    if (room && isHost() && !room.auto && room.asked.includes(L.c)) { room.asked = room.asked.filter((q) => q !== L.c); push(); } // 초대 쪽지는 끊기면 사라지므로 다시 초대할 수 있게
    if (was) { const f = fr(L.c); if (f) { f.t = now(); save(); } }
    change();
  }
  function noPeer(c) {
    const L = links[c]; if (L) { L.conns = L.conns.filter((x) => x.open); L.away = now(); L.reach = 0; change(); }
    const o = D.out.find((q) => q.c === c); if (o && o.fresh) { o.fresh = false; cb.toast({ kind: 'info', text: `${pretty(c)} 님이 지금 접속해 있지 않아요. 접속하면 친구 요청이 자동으로 가요` }); change(); }
    if (want && want.host === c && !room && !want.back) joinFail('방장이 지금 접속해 있지 않아요');
  }
  function send(c, m) { const x = pick(links[c]); if (!x) return false; try { x.send(m); return true; } catch (e) { return false; } }
  const meInfo = () => { const m = cb.me(); return { n: m.n, l: m.l, s: m.s }; };
  function readInfo(L, m) { L.n = clean(m.n) || '친구'; L.l = String(m.l || 'jun').slice(0, 12); L.s = String(m.s || '').slice(0, 8); const f = fr(L.c); if (f && L.ok && (f.n !== L.n || f.l !== L.l)) { f.n = L.n; f.l = L.l; save(); } }

  async function onData(L, m) {
    const c = L.c;
    if (m.t === 'hi') {
      if (m.v !== PROTO) { L.old = true; cb.toast({ kind: 'info', text: '친구와 게임 버전이 달라요. 둘 다 Ctrl+F5로 새로고침해 주세요', once: 'ver' }); return; }
      readInfo(L, m); const first = !L.hi; L.hi = true;
      // 방장만 끊긴 줄 알았던 경우: 참가자는 다시 들어오기(pj)를 안 보내므로, 같은 방에 있다고 적혀 왔으면 다시 접속 중으로 본다(전에는 멀쩡히 이어진 사람을 60초 뒤 기권 처리했다)
      { const q = isHost() && room.id === m.id ? mem(c) : null; if (q && !q.on) { q.on = true; q.off = 0; push(); } }
      const f = fr(c); if (f) send(c, { t: 'au', h: await sha(f.k + String(m.r) + D.code) });
      const o = D.out.find((q) => q.c === c); if (o) send(c, { t: 'fq', k: o.k }); // 내 목록에 있어도 상대가 나를 지웠으면 다시 신청할 수 있다
      if (first || L.re) { L.re = 0; roomHi(c); change(); }
      return;
    }
    if (m.t === 'au') { let f = fr(c); if (f && m.h === await sha(f.k + L.nonce + c) && (f = fr(c))) { const n = !L.ok; L.ok = true; f.n = L.n || f.n; f.l = L.l || f.l; f.t = now(); save(); if (n) cb.toast({ kind: 'on', code: c, text: `${f.n} 님이 접속했어요`, once: 'on' + c }); change(); } return; }
    if (!L.hi) return;
    if (m.t === 'p') return;
    if (m.t === 'me') { readInfo(L, m); if (room && isHost()) { const q = mem(c); if (q && (q.n !== L.n || q.l !== L.l)) { q.n = L.n; q.l = L.l; push(); } } change(); return; }
    // 친구 요청
    if (m.t === 'fq') { gotReq(L, m.k); return; }
    if (m.t === 'fk') { gotOk(L, m.k); return; }
    if (m.t === 'fn') { gotNo(L, m.k); return; }
    if (m.t === 'fc') { gotCancel(L, m.k); return; }
    if (m.t === 'fd') { if (L.ok) { D.friends = D.friends.filter((f) => f.c !== c); L.ok = false; save(); change(); } return; }
    // 대전 신청(초대): 진짜 친구가 보낸 것만
    if (m.t === 'iv') { if (L.ok && typeof m.id === 'string') cb.toast({ kind: 'invite', code: c, rid: m.id.slice(0, 12), once: 'iv' + c, ttl: 60000, text: m.auto ? `${L.n} 님이 대전을 신청했어요 (${BB.Cup.needText(m.need | 0)})` : `${L.n} 님이 모임방에 초대했어요` }); return; }
    if (m.t === 'in') { if (room && room.id === m.id) { cb.toast({ kind: 'info', text: `${L.n} 님은 지금 못 한대요` }); if (isHost() && room.asked) { room.asked = room.asked.filter((q) => q !== c); if (room.auto && room.members.length < 2 && !room.asked.length) endRoom(''); else push(); } } return; } // 1:1 신청을 받은 친구가 모두 거절하면 기다리는 방을 닫는다
    if (m.t === 'x') { const T = tunnels[c + '|' + m.i]; if (T) T.take(m.m); return; }
    if (roomMsg(L, m)) return;
    cb.msg(c, m);
  }

  // 상대도 같은 열쇠를 갖고 있다 = 진짜 친구
  function proved(L, k) { const f = fr(L.c); if (!f || f.k !== k) return false; if (linked(L.c) && !L.ok) { L.ok = true; change(); } return true; }
  function gotReq(L, key) {
    const c = L.c, k = String(key || '').slice(0, 40); if (k.length < 12 || nope[c] === k) { if (k.length >= 12) tell(L.c, 'fn', k); return; } // 상대가 꺼져 있을 때 거절한 것이면 다시 만났을 때 알려 준다
    const f = fr(c); if (proved(L, k)) { tell(c, 'fk', k); return; }
    if (f && crossed[c] === k) { tell(c, 'fq', f.k); return; }
    const o = D.out.find((q) => q.c === c);
    // 서로 신청 → 바로 친구(열쇠는 코드가 앞선 쪽 것). 상대가 꺼져 있던 동안 신청한 것이면 상대는 내 열쇠를 아직 모르므로 보내 준다
    //  [버그 수정 2026-12-31] 안 보내 줘서 한쪽만 친구가 되거나, 친구인데 늘 접속 안 함으로 보였다
    if (o) { const mine = D.code < c; addFriend(c, mine ? o.k : k); if (mine && fr(c)) { crossed[c] = k; tell(c, 'fq', o.k); } return; }
    const old = inbox.find((q) => q.c === c); if (old) { old.k = k; return; } if (inbox.length >= 10) return;
    inbox.push({ c, k, n: L.n, l: L.l }); cb.toast({ kind: 'req', code: c, text: `${L.n} 님이 친구 요청을 보냈어요`, once: 'req' + c }); change();
  }
  function gotOk(L, k) { const o = D.out.find((q) => q.c === L.c); if (o && o.k === k) addFriend(L.c, o.k); else if (!proved(L, k) && !o && !fr(L.c)) send(L.c, { t: 'fd' }); } // 이미 취소한 요청을 상대가 수락함: 아니라고 알려 준다
  function gotCancel(L, k) { const i = inbox.findIndex((q) => q.c === L.c && q.k === k); if (i >= 0) { inbox.splice(i, 1); change(); } }
  function gotNo(L, k) { const o = D.out.find((q) => q.c === L.c); if (!o || (k && k !== o.k)) return; D.out = D.out.filter((q) => q !== o); save(); cb.toast({ kind: 'info', text: `${L.n || pretty(L.c)} 님이 친구 요청을 거절했어요` }); change(); }

  // ── 친구 추가·삭제 ────────────────────────────────
  function addFriend(c, k) {
    if (!fr(c) && D.friends.length >= MAX_FRIENDS) { cb.toast({ kind: 'info', text: `친구는 ${MAX_FRIENDS}명까지예요` }); return; }
    const L = link(c); D.friends = D.friends.filter((f) => f.c !== c); D.friends.push({ c, k, n: L.n || '친구', l: L.l || 'jun', t: now() });
    D.out = D.out.filter((q) => q.c !== c); const i = inbox.findIndex((q) => q.c === c); if (i >= 0) inbox.splice(i, 1);
    if (linked(c)) L.ok = true; save(); cb.toast({ kind: 'on', code: c, text: `${L.n || pretty(c)} 님과 친구가 됐어요!` }); change();
  }
  function request(text) {
    const c = norm(text); if (c.length !== 8) return '친구 코드 8자리를 입력하세요'; if (c === D.code) return '내 코드예요. 친구의 코드를 입력하세요';
    if (fr(c) && (online(c) || !linked(c))) return '이미 친구예요'; delete nope[c]; // 이어져 있는데 상대가 나를 친구로 모르면(나를 지웠음) 다시 신청할 수 있다
    const i = inbox.find((q) => q.c === c); if (i) { accept(c); return ''; }
    if (!D.out.some((q) => q.c === c)) { if (D.out.length >= 20) return '기다리는 요청이 너무 많아요. 몇 개를 취소해 주세요'; D.out.push({ c, k: rand(20), t: now(), fresh: true }); save(); }
    const o = D.out.find((q) => q.c === c); if (linked(c)) send(c, { t: 'fq', k: o.k }); else { link(c).tryT = 0; connect(c); }
    change(); return '';
  }
  function accept(c) { const q = inbox.find((x) => x.c === c); if (!q) return; addFriend(c, q.k); if (fr(c)) tell(c, 'fk', q.k); }
  function decline(c) { const i = inbox.findIndex((x) => x.c === c); if (i < 0) return; const k = inbox[i].k; inbox.splice(i, 1); nope[c] = k; tell(c, 'fn', k); change(); }
  function cancel(c) { const o = D.out.find((q) => q.c === c); D.out = D.out.filter((q) => q !== o); save(); if (o) tell(c, 'fc', o.k); change(); }
  function remove(c) { send(c, { t: 'fd' }); D.friends = D.friends.filter((f) => f.c !== c); const L = links[c]; if (L) L.ok = false; save(); change(); }

  // ── 모임방 ────────────────────────────────────────
  // room = { id, host, mode, need, auto, phase:'room'|'play'|'done', members:[{c,n,l,on,off}], asked:[코드], cup, no(몇 번째 대회) }
  const isHost = () => !!room && room.host === D.code;
  const mem = (c) => room && room.members.find((m) => m.c === c) || null;
  const keep = () => { try { room && !(room.auto && room.members.length < 2) ? sessionStorage.setItem(ROOM, JSON.stringify(isHost() ? room : { id: room.id, host: room.host, ref: 1 })) : sessionStorage.removeItem(ROOM); } catch (e) { /* 무시 */ } };
  function push() { if (!isHost()) return; keep(); for (const m of room.members) if (m.c !== D.code) send(m.c, { t: 'ps', r: room }); cb.room(room); change(); }
  function createRoom(o) {
    if (room) leaveRoom(); const me = meInfo();
    room = { id: rand(6), host: D.code, mode: o.mode || 'cup', need: o.need || 2, auto: !!o.auto, phase: 'room', members: [{ c: D.code, n: me.n, l: me.l, on: true, off: 0 }], asked: [], cup: null, no: 0 };
    push(); return room;
  }
  let askedAt = 0; // 마지막으로 초대한 때
  function invite(c) { if (!isHost() || !online(c)) return false; askedAt = now(); if (!room.asked.includes(c)) room.asked.push(c); send(c, { t: 'iv', id: room.id, need: room.need, auto: room.auto }); push(); return true; }
  const refuse = (c, id) => send(c, { t: 'in', id });
  function join(host, id) { if (room) leaveRoom(); want = { host, id, t: now() }; if (linked(host)) roomHi(host); else { link(host).tryT = 0; connect(host); } change(); }
  function joinFail(why) { want = null; try { sessionStorage.removeItem(ROOM); } catch (e) { /* 무시 */ } cb.toast({ kind: 'info', text: '모임방에 못 들어갔어요: ' + why }); change(); }
  function roomHi(c) { if (want && want.host === c) send(c, Object.assign({ t: 'pj', id: want.id }, meInfo())); else if (room && !isHost() && room.host === c) send(c, Object.assign({ t: 'pj', id: room.id }, meInfo())); }
  function endRoom(why) { if (!room) return; room = null; want = null; keep(); cb.room(null, why); change(); }
  function leaveRoom() {
    if (!room) { want = null; return; }
    if (isHost()) for (const m of room.members) send(m.c, { t: 'pe', id: room.id }); else send(room.host, { t: 'pl', id: room.id });
    endRoom('');
  }
  function removeMember(c) { if (!isHost() || c === D.code) return; const m = mem(c); if (!m) return; room.members = room.members.filter((q) => q !== m); room.asked = room.asked.filter((q) => q !== c); if (room.cup && BB.Cup.drop(room.cup, c)) after(); push(); }
  function kick(c) { if (!send(c, { t: 'pe', id: room.id, k: 1 })) room.kicked = (room.kicked || []).concat(c); removeMember(c); }
  function setOpt(o) { if (!isHost() || room.phase === 'play') return; Object.assign(room, o); push(); }
  function startCup() {
    if (!isHost() || room.phase === 'play') return '방장만 시작할 수 있어요';
    const on = room.members.filter((m) => m.on).map((m) => m.c); if (on.length < 2) return '두 명 이상 모여야 시작할 수 있어요';
    for (let i = on.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [on[i], on[j]] = [on[j], on[i]]; } // 대진 추첨
    room.names = {}; for (const m of room.members) room.names[m.c] = { n: m.n, l: m.l }; // 중간에 나가도 대진표에 이름이 남게
    room.cup = BB.Cup.make(room.mode, on, room.need); room.phase = 'play'; room.auto = false; room.no++; push(); return '';
  }
  function backToRoom() { if (isHost() && room.phase === 'done') { room.phase = 'room'; room.cup = null; push(); } }
  function after() { if (room.cup && room.cup.over) room.phase = 'done'; }
  // 한 판 결과를 방장에게 알림(두 선수가 똑같이 보내고, 방장은 먼저 온 것만 셈)
  //  방장이 새로고침 중이면 결과가 사라지므로, 대진표에 반영된 걸 볼 때까지 들고 있다가 다시 보낸다
  let owed = [];
  function result(no, mid, gi, side, score) { const m = { t: 'mr', id: room && room.id, no, i: mid, g: gi, w: side, s: score }; if (isHost()) takeResult(D.code, m); else if (room) { owed.push(m); send(room.host, m); } }
  function resend() {
    if (!owed.length) return; if (!room) { owed = []; return; }
    owed = owed.filter((m) => { if (m.id !== room.id || m.no !== room.no || !room.cup) return false; const q = BB.Cup.find(room.cup, m.i); return q && q.s === 'live' && m.g >= q.wa + q.wb; });
    for (const m of owed) send(room.host, m);
  }
  function takeResult(c, m) {
    if (!room || room.phase !== 'play' || m.no !== room.no) return; const q = BB.Cup.find(room.cup, m.i); if (!q || (q.a !== c && q.b !== c)) return;
    if (BB.Cup.report(room.cup, m.i, m.g, m.w, Array.isArray(m.s) ? m.s : [0, 0])) { after(); push(); }
  }
  function validRoom(r) { return !!r && typeof r.id === 'string' && Array.isArray(r.members) && r.members.length <= 12 && r.members.every((m) => m && CODE.test(m.c)) && ['room', 'play', 'done'].includes(r.phase) && BB.Cup.NEEDS.includes(r.need) && BB.Cup.MODE_NAME[r.mode] && (!r.cup || BB.Cup.valid(r.cup)) && (r.phase === 'room' || !!r.cup); }
  function roomMsg(L, m) {
    const c = L.c;
    if (m.t === 'pj') { // 들어오기: 방 번호를 아는 사람만(초대 받았거나 링크를 받은 사람)
      if (!isHost() || m.id !== room.id) { send(c, { t: 'pn', id: m.id, why: '방이 이미 끝났어요' }); return true; }
      if (room.kicked && room.kicked.includes(c)) { room.kicked = room.kicked.filter((x) => x !== c); send(c, { t: 'pe', id: room.id, k: 1 }); return true; } // 끊긴 사이에 내보낸 사람: 그 말을 이제 전한다
      readInfo(L, m); let q = mem(c);
      if (!q) { if (room.members.length >= BB.Cup.MAX) { send(c, { t: 'pn', id: m.id, why: '방이 꽉 찼어요(8명)' }); return true; } q = { c, on: true, off: 0 }; room.members.push(q); cb.toast({ kind: 'info', text: `${L.n} 님이 들어왔어요` }); }
      q.n = L.n; q.l = L.l; q.on = true; q.off = 0; room.asked = room.asked.filter((x) => x !== c); push();
      if (room.auto && room.phase === 'room' && room.members.filter((x) => x.on).length === 2) { const id = room.id; setTimeout(() => { if (room && room.id === id && room.auto && room.phase === 'room') startCup(); }, 1200); }
      return true;
    }
    if (m.t === 'ps') {
      const r = m.r; if (!validRoom(r) || r.host !== c) return true;
      if (want && want.host === c && want.id === r.id) want = null; else if (!room || room.id !== r.id || room.host !== c) return true;
      const names = (o) => { o.n = clean(o.n) || '친구'; o.l = String(o.l || 'jun').slice(0, 12); }; r.members.forEach(names); if (r.names) Object.values(r.names).forEach(names);
      room = r; room.gone = 0; keep(); resend(); cb.room(room); change(); return true;
    }
    if (m.t === 'pn') { if (want && want.host === c) joinFail(String(m.why || '').slice(0, 40)); else if (room && room.host === c && m.id === room.id) endRoom('방이 끝났어요'); return true; }
    if (m.t === 'pl') { if (isHost() && m.id === room.id) { cb.toast({ kind: 'info', text: `${L.n} 님이 방에서 나갔어요` }); removeMember(c); } return true; }
    if (m.t === 'pe') { if (room && room.host === c && m.id === room.id) endRoom(m.k ? '방장이 내보냈어요' : '방장이 방을 닫았어요'); return true; }
    if (m.t === 'mr') { if (isHost()) takeResult(c, m); return true; }
    return false;
  }
  // 새로고침해도 방이 이어지게: 방장은 방 전체를, 참가자는 방 번호를 창에 저장해 둠
  function restoreRoom() {
    if (room || want) return; let r = null; try { r = JSON.parse(sessionStorage.getItem(ROOM)); } catch (e) { /* 없음 */ } if (!r) return;
    if (r.ref) { join(r.host, r.id); if (want) want.back = 1; return; } // 방장도 새로고침 중일 수 있으니, 새로고침하지 않은 사람과 똑같이 기다린다
    if (!validRoom(r) || r.host !== D.code) return;
    room = r; for (const m of room.members) if (m.c !== D.code) { m.on = false; m.off = now(); connect(m.c); } push();
  }

  // ── 1초마다: 살아 있는지 확인, 끊긴 연결 다시 걸기, 내 상태 알리기 ──
  let beat = 0;
  function upkeep() {
    if (!peer) return; beat++;
    const inf = meInfo(), s = JSON.stringify(inf); if (s !== myS) { myS = s; for (const c in links) if (linked(c)) send(c, Object.assign({ t: 'me' }, inf)); if (isHost()) { const m = mem(D.code); if (m && (m.n !== inf.n || m.l !== inf.l)) { m.n = inf.n; m.l = inf.l; push(); } } }
    // 신청받은 친구가 게임을 닫거나 새로고침하면 답이 안 온다 → 1분 남짓 뒤에는 그만 기다린다
    if (isHost() && room.auto && room.members.length < 2 && room.asked.length && now() - askedAt > 65000) { cb.toast({ kind: 'info', text: '친구가 답하지 않아서 대전 신청을 끝냈어요' }); endRoom(''); }
    const inRoom = (c) => !!room && room.members.some((m) => m.c === c);
    for (const c in links) {
      const L = links[c];
      if (isOpen(L)) {
        if (beat % 4 === 0) send(c, { t: 'p' });
        if (now() - L.seen > 25000) { const cs = L.conns; L.conns = []; for (const x of cs) try { x.close(); } catch (e) { /* 무시 */ } lost(L); }
        // 친구도 방 사람도 아닌 연결은 잠시 뒤 끊음
        else if (!fr(c) && !inRoom(c) && !Object.values(tunnels).some((T) => T.to === c && T.open) && !D.out.some((q) => q.c === c) && !inbox.some((q) => q.c === c) && !(want && want.host === c) && now() - L.born > 30000) { if (now() - (L.idle || (L.idle = now())) > 15000) for (const x of L.conns) x.close(); } else L.idle = 0;
      } else if (!L.conns.length && !fr(c) && !inRoom(c) && now() - L.born > 60000) delete links[c];
      else if (now() - L.tryT > 15000) L.conns = L.conns.filter((x) => x.open);
    }
    if (beat % 4 === 0 && room && !isHost() && linked(room.host)) resend();
    if (net === 'on') {
      if (beat % 60 === 0) for (const f of D.friends) if (!linked(f.c)) connect(f.c); // 놓친 친구를 1분마다 다시 찾음
      if (beat % 10 === 5) for (const o of D.out) if (!linked(o.c)) connect(o.c);
      if (room && beat % 3 === 0) for (const m of room.members) if (m.c !== D.code && !linked(m.c) && (D.code < m.c || beat % 9 === 0)) connect(m.c); // 방 사람끼리는 모두 직접 연결
      if (want && !linked(want.host)) connect(want.host);
    }
    if (want && now() - want.t > (want.back ? GONE_PLAY : 25000)) joinFail('연결이 안 돼요. 다른 네트워크에서 다시 해 보세요');
    if (room && isHost()) for (const m of room.members.slice()) if (!m.on && m.off && now() - m.off > (room.phase === 'play' ? GONE_PLAY : GONE_ROOM)) { cb.toast({ kind: 'info', text: `${m.n} 님의 연결이 돌아오지 않아 방에서 뺐어요` }); removeMember(m.c); }
    if (room && !isHost()) { if (linked(room.host)) room.gone = 0; else if (!room.gone) { room.gone = now(); change(); } else if (now() - room.gone > GONE_PLAY) endRoom('방장과 연결이 끊겼어요'); }
  }

  // 경기 도중 조용해진 연결을 새로 검: 아직 '열림'으로 보여도 몇 초째 아무것도 안 오면 버리고 다시 건다. 이어졌으면 새 통로를 돌려줌
  function redial(c, id) {
    const L = link(c); if (isOpen(L) && now() - L.seen > 4500) { const cs = L.conns; L.conns = []; for (const x of cs) try { x.close(); } catch (e) { /* 무시 */ } lost(L); }
    if (linked(c)) return tunnel(c, id); connect(c, 4000); return null;
  }

  // ── 경기 통로: 연결 하나 안에서 경기 메시지만 따로 주고받는 가짜 연결(PeerJS 연결처럼 생김) ──
  function tunnel(to, id) {
    const h = {}, wait = [], key = to + '|' + id; let ready = false;
    if (tunnels[key]) tunnels[key].die();
    const emit = (e, a) => (h[e] || []).slice().forEach((f) => f(a));
    const T = { open: true, to, on(e, f) { (h[e] = h[e] || []).push(f); }, send(m) { if (T.open) send(to, { t: 'x', i: id, m }); }, close() { T.open = false; if (tunnels[key] === T) delete tunnels[key]; },
      take(m) { if (ready) emit('data', m); else wait.push(m); }, die() { if (!T.open) return; T.close(); emit('close'); } };
    tunnels[key] = T; setTimeout(() => { if (!T.open) return; emit('open'); ready = true; for (const m of wait) emit('data', m); }, 0);
    return T;
  }
  window.addEventListener('pagehide', () => { cb.bye(); if (peer) stop(); });

  BB.Friends = { cb, enable, disable, start, connect, request, accept, decline, cancel, remove, send, online, linked, tunnel, redial, pretty, norm, createRoom, invite, refuse, join, leaveRoom, kick, setOpt, startCup, backToRoom, result, owes: (mid) => !!room && owed.some((m) => m.i === mid && m.no === room.no), isHost, MAX_FRIENDS,
    link: (room) => `${location.origin}${location.pathname}?party=${room.host}.${room.id}`,
    refresh() { for (const f of D.friends) if (!linked(f.c)) connect(f.c); },
    info: (c) => links[c] || null,
    // 직접 연결은 안 됐지만 상대가 게임을 켜 놓은 건 확인됨(2분 안에 답이 옴)
    reached: (c) => !!links[c] && !linked(c) && now() - (links[c].reach || 0) < 120000, get on() { return D.on; }, get code() { return D.code; }, get friends() { return D.friends; }, get out() { return D.out; }, get inbox() { return inbox; }, get net() { return net; }, get netText() { return netText; }, get room() { return room; }, get joining() { return want; } };
})();

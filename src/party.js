// 친구 목록·모임방 화면과 경기 연결(통신은 friends.js, 대진 계산은 cup.js, 경기 자체는 main.js)
//  - 내 경기가 열리면 몇 초 뒤 자동 입장 → 두 사람이 모두 입장하면 tunnel로 경기 시작(대진표 a가 왼쪽·방장 역할)
//  - 한 판이 끝날 때마다 결과를 방장에게 보내고, 선승 수를 채우면 모임방으로 돌아온다
//  - 관전: 왼쪽 선수(a)가 확정된 입력을 관전자에게 흘려보내고, 관전자는 같은 시뮬레이션을 돌려 그대로 본다
window.BB = window.BB || {};
(function () {
  const F = BB.Friends, Cup = BB.Cup, $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let A = null, app = null, tab = 'fr', auto = null, inMe = null, inOpp = null, watch = null, lastKey = '', lastOver = '', resultAt = 0;
  const watchers = new Map(); let feed = null, pumpN = 0;
  const BUSY = ['match', 'ceremony', 'replay', 'demo', 'story'];
  const lookOf = (l) => (BB.AppR.CHARS[l] ? l : 'jun');
  function put(el, html) { if (el.__h === html) return; el.__h = html; el.innerHTML = html; BB.Screens.portraits(el); }

  // ── 알림 쪽지: 경기 중에는 방해하지 않고 모아 두었다가 끝나면 보여 준다 ──
  let notes = [], nid = 0;
  function toast(o) {
    if (o.once) notes = notes.filter((n) => n.once !== o.once);
    if (o.kind === 'on' && app && BUSY.includes(app.screen)) return;
    notes.push(Object.assign({ id: ++nid, at: Date.now(), ttl: o.kind === 'req' ? 1e9 : 5000 }, o)); if (notes.length > 5) notes.splice(notes.findIndex((n) => n.kind !== 'req' && n.kind !== 'invite'), 1);
    if (o.kind === 'invite' && !BUSY.includes(app.screen)) BB.Audio.sfx('steal');
    drawNotes();
  }
  function drawNotes() {
    const t = Date.now(), busy = BUSY.includes(app.screen);
    for (const n of notes) if (n.kind === 'invite' && t - n.at >= n.ttl && !(F.room && F.room.id === n.rid)) F.refuse(n.code, n.rid); // 1분 동안 답이 없으면 거절로 알린다(신청한 사람이 끝없이 기다리지 않게)
    notes = notes.filter((n) => t - n.at < n.ttl && !(n.kind === 'req' && !F.inbox.some((q) => q.c === n.code)));
    const seeing = app.screen === 'online' && !$('otFr').classList.contains('hidden');
    put($('frNotes'), notes.filter((n) => (!busy || n.kind === 'next') && !(seeing && n.kind === 'req')) // 친구 목록을 보고 있으면 요청은 목록에 있으니 쪽지는 숨김
     .map((n) => `<div class="fnote ${n.kind}" data-n="${n.id}"><span>${esc(n.text + (n.kind === 'next' && A.losing && A.losing() ? '. 지고 있는 랭크전은 \'지금 입장\'을 누르면 패배로 기록돼요' : ''))}</span>${n.kind === 'req' || n.kind === 'invite' ? '<button class="yes" data-a="yes">수락</button><button data-a="no">거절</button>' : n.kind === 'next' ? '<button class="yes" data-a="yes">지금 입장</button>' : ''}</div>`).join(''));
  }
  function noteClick(e) {
    const b = e.target.closest('button'), box = e.target.closest('.fnote'); if (!box) return;
    const n = notes.find((x) => x.id === +box.dataset.n); if (!n) return; if (b) b.blur(); else if (n.kind === 'req' || n.kind === 'invite' || n.kind === 'next') return;
    notes = notes.filter((x) => x !== n); const yes = b && b.dataset.a === 'yes';
    if (n.kind === 'req') { if (yes) F.accept(n.code); else F.decline(n.code); }
    if (n.kind === 'invite') { if (yes) { if (F.room && F.room.phase === 'play' && !confirm('지금 모임방에서 나가고 옮길까요?')) return; F.join(n.code, n.rid); open('room'); } else F.refuse(n.code, n.rid); }
    if (n.kind === 'next') { if (cur() && A.giveUp) A.giveUp(); enter(); }
    drawNotes();
  }

  // ── 화면 ──────────────────────────────────────────
  function open(t) { tab = t; if (app.screen !== 'online') A.go('online'); else render(); }
  function status(c) {
    const f = F.friends.find((x) => x.c === c), L = F.info(c); if (!F.online(c) && F.reached(c)) return Date.now() - (L.since || L.born) < 20000 ? { k: 1, t: '접속 중 · 연결하는 중…', i: '🟡' } : { k: 1, t: '접속 중이지만 직접 연결이 막혔어요', i: '🟡', bad: 1 }; if (!F.online(c)) return { k: 0, t: f && f.t ? '오프라인 · ' + ago(f.t) : '오프라인', i: '⚪' };
    return L.s === 'match' ? { k: 2, t: '경기 중', i: '🏀' } : L.s === 'room' ? { k: 2, t: '모임방에 있음', i: '🏆' } : L.s === 'away' ? { k: 3, t: '자리 비움', i: '🌙' } : { k: 3, t: '접속 중', i: '🟢' };
  }
  function ago(t) { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? '방금 전' : m < 60 ? m + '분 전' : m < 1440 ? Math.floor(m / 60) + '시간 전' : Math.floor(m / 1440) + '일 전'; }
  const face = (l, cls) => `<canvas class="${cls || 'fface'}" width="160" height="100" data-look="${lookOf(l)}" data-team="0"></canvas>`;
  const needRow = (cur, attr) => `<div class="needrow">${Cup.NEEDS.map((n) => `<button class="chip ${n === cur ? 'on' : ''}" ${attr}="${n}">${Cup.needText(n)}</button>`).join('')}</div>`;
  const need = () => { const n = +A.store('hd_need'); return Cup.NEEDS.includes(n) ? n : 2; };

  function render() {
    if (!app || app.screen !== 'online') return;
    const r = F.room, t = r || F.joining ? (tab === 'code' ? 'room' : tab) : tab;
    document.querySelectorAll('[data-otab]').forEach((b) => { b.classList.toggle('on', b.dataset.otab === t); });
    $('otRoomTab').textContent = r ? `🏆 모임방 (${r.members.length}명)` : '🏆 모임방'; $('otCodeTab').classList.toggle('hidden', !!r);
    const n = F.friends.filter((f) => F.online(f.c)).length; $('otFrTab').textContent = n ? `👥 친구 (${n}명 접속)` : '👥 친구';
    $('otFr').classList.toggle('hidden', t !== 'fr'); $('otRoom').classList.toggle('hidden', t !== 'room'); $('otCode').classList.toggle('hidden', t !== 'code'); $('otLg').classList.toggle('hidden', t !== 'lg'); $('otLgTab').classList.toggle('hidden', !BB.League.on); $('otLgTab').classList.toggle('dot', BB.League.dot);
    document.querySelector('.card.online').classList.toggle('inplay', t === 'room' && !!r && r.phase !== 'room');
    if (t === 'fr') renderFriends(); if (t === 'room') renderRoom(); if (t === 'lg') BB.League.render($('otLg'));
  }
  function renderFriends() {
    $('frSetup').classList.toggle('hidden', F.on); $('frOn').classList.toggle('hidden', !F.on);
    if (!F.on) return;
    const bad = F.net !== 'on';
    put($('frMe'), `<div class="mycode"><small>내 친구 코드</small><b>${F.pretty(F.code)}</b><button class="mini" data-f="copy">복사</button></div>` +
      (bad ? `<div class="netstatus ${F.net === 'wait' ? 'wait' : 'err'}">${esc(F.netText || '접속하지 않음')}${F.net === 'tab' ? ' <button class="mini" data-f="take">이 창에서 접속</button>' : ''}</div>` : ''));
    const L = F.friends.slice().sort((a, b) => status(b.c).k - status(a.c).k || String(a.n).localeCompare(b.n, 'ko')), inR = F.room && F.isHost() && F.room.phase === 'room';
    put($('frList'),
      F.inbox.map((q) => `<div class="frow req">${face(q.l)}<div class="fn"><b>${esc(q.n)}</b><small>친구 요청을 보냈어요</small></div><button class="mini yes" data-f="ok" data-c="${q.c}">수락</button><button class="mini" data-f="no" data-c="${q.c}">거절</button></div>`).join('') +
      (L.length ? `<div class="flabel">대전 방식</div>${needRow(need(), 'data-need')}` : '') +
      L.map((f) => { const s = status(f.c), can = s.k === 3; return `<div class="frow ${s.k ? 'on' : 'off'}">${face(f.l)}<div class="fn"><b>${esc(f.n)}</b><small>${s.i} ${s.t}</small></div>` +
        (inR ? inviteBtn(f.c) : `<button class="mini yes" data-f="vs" data-c="${f.c}" ${can && !F.room ? '' : 'disabled'}>⚔️ 대전 신청</button>`) + `<button class="mini x" data-f="del" data-c="${f.c}" title="친구 삭제">✕</button></div>`; }).join('') +
      F.out.map((q) => `<div class="frow off"><div class="fn"><b>${F.pretty(q.c)}</b><small>${outText(q)}</small></div><button class="mini" data-f="cancel" data-c="${q.c}">취소</button></div>`).join('') +
      (L.some((f) => status(f.c).bad) ? '<div class="netstatus wait small">🟡 표시된 친구와는 인터넷 공유기가 직접 연결을 막고 있어요. 둘 중 한 명이 다른 와이파이나 휴대폰 핫스팟으로 바꾸면 될 수 있어요.</div>' : '') +
      (!L.length && !F.inbox.length && !F.out.length ? '<div class="dim fempty">아직 친구가 없어요. 내 코드를 친구에게 보내거나, 친구 코드를 위에 입력해 보세요.</div>' : ''));
  }
  // 보낸 요청이 지금 어디까지 갔는지
  function outText(q) {
    const L = F.info(q.c); if (F.net !== 'on') return '⏳ 중계 서버에 접속하는 중…';
    if (F.linked(q.c) || F.reached(q.c)) return '✅ 요청이 전달됐어요. 친구가 수락하면 돼요';
    if (L && L.away) return '💤 친구가 아직 게임을 안 켰거나 코드가 달라요. 들어오면 10초 안에 자동으로 가요';
    return '⏳ 친구를 찾는 중…';
  }
  const inviteBtn = (c) => { const r = F.room, has = r.members.some((m) => m.c === c); return has ? '<span class="dim small">방에 있음</span>' : r.asked.includes(c) ? '<span class="dim small">초대함…</span>' : `<button class="mini yes" data-f="inv" data-c="${c}" ${F.online(c) && r.members.length < Cup.MAX ? '' : 'disabled'}>초대</button>`; };

  const nameOf = (r, c) => { const m = r.members.find((x) => x.c === c) || (r.names && r.names[c]); return m ? m.n : '?'; };
  const faceOf = (r, c) => { const m = r.members.find((x) => x.c === c) || (r.names && r.names[c]); return m ? m.l : 'jun'; };
  // 접속이 안 됐을 때의 까닭(다른 창에서 접속 중이면 이 창으로 옮기는 단추)
  const netBar = () => (F.net === 'on' ? '' : `<div class="netstatus ${F.net === 'wait' ? 'wait' : 'err'}">${esc(F.netText || '접속하지 않음')}${F.net === 'tab' ? ' <button class="mini" data-f="take">이 창에서 접속</button>' : ''}</div>`);
  function renderRoom() {
    const r = F.room, el = $('rmBody');
    if (!r) {
      if (F.joining) { put(el, netBar() + '<div class="netstatus wait">모임방에 들어가는 중…</div><div class="row"><button data-f="leave">그만두기</button></div>'); return; }
      put(el, `<div class="rmintro"><b>친구를 최대 8명까지 모아서 겨뤄요</b><div>🏆 <b>토너먼트</b> 지면 탈락, 끝까지 이기면 우승</div><div>📋 <b>풀리그</b> 모두 한 번씩 붙어서 순위 정하기</div><div>⚔️ <b>친선전</b> 둘이서 몇 판 몇 선승</div><div class="dim small">쉬는 사람은 다른 친구의 경기를 관전할 수 있어요</div></div><div class="row"><button class="primary" data-f="new">모임방 만들기</button></div>`); return;
    }
    const host = F.isHost(), me = F.code, gone = !host && !F.linked(r.host);
    let h = netBar() + (gone ? '<div class="netstatus err">방장과 연결이 끊겼어요. 돌아오기를 기다리는 중…</div>' : '');
    if (r.phase === 'room') {
      const md = r.members.length < 3 ? 'duel' : r.mode === 'duel' ? 'cup' : r.mode;
      h += `<div class="flabel">참가자 ${r.members.length}/${Cup.MAX}</div><div class="rmem">${r.members.map((m) => `<div class="mchip ${m.on ? '' : 'off'}">${face(m.l)}<b>${m.c === r.host ? '👑 ' : ''}${esc(m.n)}</b>${m.on ? '' : '<small>연결 끊김</small>'}${host && m.c !== me ? `<button class="mini x" data-f="kick" data-c="${m.c}" title="내보내기">✕</button>` : ''}</div>`).join('')}</div>`;
      if (r.auto) h += `<div class="netstatus wait">상대가 수락하면 바로 시작해요 (${Cup.needText(r.need)})</div><div class="row"><button data-f="leave">취소</button></div>`;
      else {
        h += `<div class="flabel">방식</div>` + (host ? `<div class="needrow">${['cup', 'league'].map((k) => `<button class="chip ${md === k ? 'on' : ''}" data-mode="${k}" ${r.members.length < 3 ? 'disabled' : ''}>${k === 'cup' ? '🏆 토너먼트' : '📋 풀리그'}</button>`).join('')}</div>${needRow(r.need, 'data-rneed')}` : `<div>${Cup.MODE_NAME[md]} · ${Cup.needText(r.need)}</div>`);
        h += `<div class="dim small">${r.members.length < 2 ? '친구를 불러 주세요' : r.members.length === 2 ? '2명이면 1:1 친선전으로 해요. 3명부터 토너먼트·풀리그를 고를 수 있어요' : md === 'cup' ? '대진은 시작할 때 추첨해요' : `모두 ${r.members.length * (r.members.length - 1) / 2}경기를 해요`}</div>`;
        if (host) {
          const fs = F.friends.filter((f) => F.online(f.c) && !r.members.some((m) => m.c === f.c));
          h += `<div class="flabel">친구 부르기</div>${fs.map((f) => `<div class="frow on">${face(f.l)}<div class="fn"><b>${esc(f.n)}</b><small>${status(f.c).i} ${status(f.c).t}</small></div>${inviteBtn(f.c)}</div>`).join('') || '<div class="dim small">지금 부를 수 있는 접속 중인 친구가 없어요. 링크를 보내 보세요</div>'}`;
          h += `<div class="row rmbtn"><button data-f="link">🔗 초대 링크 복사</button><button class="primary" data-f="start" ${r.members.filter((m) => m.on).length < 2 ? 'disabled' : ''}>시작!</button><button data-f="leave">방 닫기</button></div>`;
        } else h += '<div class="netstatus wait">방장이 시작하기를 기다리는 중</div><div class="row"><button data-f="leave">나가기</button></div>';
      }
    } else {
      const C = r.cup, my = Cup.matchOf(C, me);
      h += `<div class="cuptop"><b>${Cup.MODE_NAME[C.mode]}</b> · ${Cup.needText(C.need)}</div>`;
      if (r.phase === 'done') h += `<div class="champ">${C.champ ? face(faceOf(r, C.champ), 'champface') : ''}<div><small>${C.mode === 'duel' ? '승리' : '우승'}</small><b>🏆 ${esc(C.champ ? nameOf(r, C.champ) : '없음')}</b></div></div>`;
      else if (my) {
        const opp = my.a === me ? my.b : my.a, k = keyOf(r, my), left = auto && auto.key === k ? Math.max(0, Math.ceil((auto.at - Date.now()) / 1000)) : 0, there = F.linked(opp);
        h += `<div class="mymatch"><b>${Cup.roundName(C, my.r)} · 상대 ${esc(nameOf(r, opp))}</b><span>${my.a === me ? my.wa : my.wb} : ${my.a === me ? my.wb : my.wa}</span>` +
          (F.owes(my.id) ? '<div class="dim">결과를 방장에게 보내는 중…</div>' : inMe === k ? `<div class="dim">${there ? '상대가 입장하기를 기다리는 중…' : '상대와 연결하는 중…'}</div>` : `<button class="primary" data-f="enter">입장${left ? ` (${left}초 뒤 자동)` : ''}</button>`) + '</div>';
      } else h += `<div class="netstatus">${C.out.includes(me) || (C.mode === 'league' && C.ps.includes(me) && !C.ms.some((m) => m.s !== 'done' && (m.a === me || m.b === me))) || (C.mode === 'cup' && C.ms.some((m) => m.s === 'done' && !m.bye && (m.a === me || m.b === me) && m.w !== me)) ? '내 경기는 끝났어요. 다른 경기를 관전해 보세요!' : C.ps.includes(me) ? '다음 상대를 기다리는 중이에요. 그동안 관전할 수 있어요!' : '이번 대회는 구경 중이에요'}</div>`;
      h += C.mode === 'league' ? leagueHTML(r, C) : bracketHTML(r, C);
      h += `<div class="row rmbtn">${r.phase === 'done' && host ? '<button class="primary" data-f="again">한 번 더</button>' : ''}<button data-f="leave">${host ? '방 닫기' : '나가기'}</button></div>${r.phase === 'done' && !host ? '<div class="dim small">방장이 한 번 더 시작할 수 있어요</div>' : ''}`;
    }
    put(el, h);
  }
  function boxHTML(r, C, m) {
    const me = F.code, side = (c, w, res) => `<div class="${m.s === 'done' ? (c && m.w === c ? 'win' : 'lose') : ''}${c && c === me ? ' me' : ''}"><span>${c ? esc(nameOf(r, c)) : m.bye ? '부전승' : res ? '—' : '?'}</span><b>${m.bye || !c ? '' : m.ff && m.s === 'done' && c !== m.w ? '기권' : w}</b></div>`;
    const can = m.s === 'live' && m.a !== me && m.b !== me && !Cup.matchOf(C, me);
    return `<div class="mbox ${m.s}">${side(m.a, m.wa, m.ra)}${side(m.b, m.wb, m.rb)}${m.s === 'live' ? (can ? `<button class="mini" data-f="watch" data-m="${m.id}">👀 관전</button>` : '<i>경기 중</i>') : ''}</div>`;
  }
  function bracketHTML(r, C) { let h = '<div class="bracket">'; for (let q = 0; q < C.rounds; q++) h += `<div class="bcol"><h5>${Cup.roundName(C, q)}</h5><div class="bms">${C.ms.filter((m) => m.r === q).map((m) => boxHTML(r, C, m)).join('')}</div></div>`; return h + '</div>'; }
  function leagueHTML(r, C) {
    const T = Cup.table(C);
    return `<table class="ltab"><tr><th></th><th>선수</th><th>승</th><th>패</th><th>판 차이</th><th>득실</th></tr>${T.map((x, i) => `<tr class="${x.c === F.code ? 'me' : ''}${C.out.includes(x.c) ? ' out' : ''}"><td>${i + 1}</td><td>${esc(nameOf(r, x.c))}</td><td>${x.w}</td><td>${x.l}</td><td>${x.gd > 0 ? '+' : ''}${x.gd}</td><td>${x.pd > 0 ? '+' : ''}${x.pd}</td></tr>`).join('')}</table><div class="lms">${C.ms.map((m) => boxHTML(r, C, m)).join('')}</div>`;
  }
  function copy(t, ok) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast({ kind: 'info', text: ok, once: 'copy' }), () => prompt('복사해서 보내세요', t)); }
  function click(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset, c = d.c, r = F.room;
    if (d.need) { A.store('hd_need', d.need); render(); return; }
    if (d.rneed) { A.store('hd_need', d.rneed); F.setOpt({ need: +d.rneed }); return; }
    if (d.mode) { F.setOpt({ mode: d.mode }); return; }
    const f = c && F.friends.find((x) => x.c === c);
    const act = {
      copy: () => copy(F.pretty(F.code), '친구 코드를 복사했어요'), take: () => F.start(true),
      ok: () => F.accept(c), no: () => F.decline(c), cancel: () => F.cancel(c),
      del: () => { if (confirm(`${f ? f.n : ''} 님을 친구에서 지울까요?`)) F.remove(c); },
      vs: () => { F.createRoom({ mode: 'duel', need: need(), auto: true }); F.invite(c); tab = 'room'; render(); },
      new: async () => { if (!F.on) { enable(); } F.createRoom({ mode: 'cup', need: need() }); render(); },
      inv: () => F.invite(c), kick: () => { if (confirm('이 친구를 방에서 내보낼까요?')) F.kick(c); },
      link: () => copy(F.link(r), '초대 링크를 복사했어요. 친구에게 보내세요'), start: () => { const w = F.startCup(); if (w) toast({ kind: 'info', text: w }); },
      leave: () => { if (!r || r.phase !== 'play' || confirm(F.isHost() ? '방을 닫으면 대회가 끝나요. 닫을까요?' : '나가면 남은 경기는 기권이에요. 나갈까요?')) { F.leaveRoom(); render(); } },
      again: () => F.backToRoom(), enter: () => enter(), watch: () => startWatch(d.m),
    }[d.f]; if (act) act();
  }

  // ── 내 경기 입장 ──────────────────────────────────
  const keyOf = (r, m) => `${r.id}.${r.no}.${m.id}`;
  const cur = () => { const r = F.room; if (!r || r.phase !== 'play') return null; const m = Cup.matchOf(r.cup, F.code); return m && !F.owes(m.id) ? { r, m, key: keyOf(r, m), opp: m.a === F.code ? m.b : m.a, a: m.a === F.code } : null; };
  // 지금 상대와 경기하는 중인가. 그동안은 다음 경기로 자동 입장하지 않는다(하던 경기에서 '내가 나감'이 되어 리그 몰수패를 받았다)
  const playing = () => { const S = app.online.ser; return app.screen === 'match' && app.mode === 'online' && S && !S.done ? S : null; };
  const nextToast = (r, x, s) => toast({ kind: 'next', once: 'next', ttl: s * 1000, text: `다음 상대는 ${nameOf(r, x.opp)} 님! 곧 입장해요` });
  // 이 판까지만 하고 끝낸다. 판은 이미 끝났고 결과 화면만 남았으면(over) 바로 끝난 것으로 적어야 '다음 판' 단추가 안 나온다
  function cutSeries(S, why) { S.cut = why; if (S.over) S.done = true; }
  function onRoom(r, why) {
    if (!r) {
      auto = null; inMe = null; if (watch) endWatch(); const S = app.online.ser, busy = ['match', 'result', 'ceremony', 'replay'].includes(app.screen) && (app.mode === 'watch' || !!S);
      // [버그 수정 2026-12-31] 남이 방을 닫았거나 방장이 사라진 것이다. 내 경기는 상대와 직접 이어져 있으니 이 판은 끝까지 한다
      //  (전에는 바로 경기에서 빼면서 '내가 나감'으로 알려, 잘못 없는 사람이 리그 몰수패를 받았다). 상대가 닫은 것이면 곧 상대의 연결이 끊긴다
      if (why && S && !S.done && app.screen === 'match' && (BB.Online.connected || BB.Online.resuming)) { cutSeries(S, why); render(); return; } // 까닭(why)이 없으면 내가 스스로 방을 나간 것
      if (S) A.leaveSeries(); if (why) toast({ kind: 'info', text: why }); if (busy) A.go('online'); render(); return;
    }
    if (!app.online.ser && BB.Online.role && app.screen === 'online') A.leaveSeries(); // 코드로 만든 방이 뒤에 남아 있다가 엉뚱한 사람과 경기가 시작됐다
    const x = cur();
    { // 상대가 대회에서 빠짐(기권 처리): 다음 상대가 아직 없어도 이 판이 마지막이다
      const S = app.online.ser, old = S && !S.done && r.cup && S.no === r.no ? Cup.find(r.cup, S.mid) : null;
      if (old && old.ff) {
        if (['match', 'ceremony'].includes(app.screen) && app.mode === 'online') { if (!S.cut || S.over) cutSeries(S, x ? '상대가 대회에서 빠져서 다음 상대가 정해졌어요' : '상대가 대회에서 빠졌어요'); }
        else if (x) S.cut = '상대가 대회에서 빠져서 다음 상대가 정해졌어요'; // 결과 화면: 곧 다음 상대에게 넘어간다. 그 전에 둘이 다음 판을 시작했으면 그 판까지만
        else { const busy = ['result', 'replay'].includes(app.screen); A.leaveSeries(); toast({ kind: 'info', text: '상대가 대회에서 빠져서 경기가 끝났어요' }); if (busy) { tab = 'room'; A.go('online'); } }
      }
    }
    if (x && x.key !== lastKey) { // 새 상대가 정해짐: 방 화면이면 6초(1:1은 3초), 다른 화면이면 12초 뒤 자동 입장
      lastKey = x.key; const s = app.screen === 'online' && !document.hidden ? (r.cup.mode === 'duel' ? 3 : 6) : 12; auto = { key: x.key, at: Date.now() + s * 1000 }; tab = 'room';
      const S = playing(); if (S && S.key !== x.key) auto.wait = true; // 이 판까지만 하고, 끝난 뒤에 알리고 넘어간다
      else if (app.screen !== 'online') nextToast(r, x, s); else BB.Audio.sfx('squeak');
    }
    if (!x) { auto = null; inMe = null; }
    if (r.phase === 'done' && lastOver !== r.id + r.no) { lastOver = r.id + r.no; const w = r.cup.champ; if (w && r.cup.mode !== 'duel') { if (app.screen === 'online') BB.Audio.sfx('fanfare'); else toast({ kind: 'info', ttl: 8000, text: `🏆 ${nameOf(r, w)} 님이 우승했어요!` }); } }
    if (r.phase === 'room') lastKey = '';
    render();
  }
  function enter() {
    const x = cur(); if (!x) return; if (A.endNow) A.endNow(); /* 막 끝난 커리어 경기의 승리와 보상을 먼저 적는다 */ auto = null; notes = notes.filter((n) => n.kind !== 'next');
    if (watch) endWatch(); if (app.online.ser) A.leaveSeries();
    inMe = x.key; F.send(x.opp, { t: 'rdy', k: x.key }); tab = 'room'; if (app.screen !== 'online') A.go('online'); else render(); tryBegin();
  }
  function tryBegin() {
    const x = cur(); if (!x || inMe !== x.key || inOpp !== x.key || !F.linked(x.opp)) return;
    inMe = inOpp = null; const r = x.r, m = x.m; F.send(x.opp, { t: 'rdy', k: x.key }); // 끊긴 사이에 누른 '입장'은 상대에게 안 닿았을 수 있다. 여기서 한 번 더 알려야 상대도 시작한다(이미 시작했으면 무시됨)
    A.startSeries(F.tunnel(x.opp, x.key), () => F.redial(x.opp, x.key), x.a ? 'host' : 'guest', { key: x.key, mid: m.id, no: r.no, need: r.cup.need, w: [m.wa, m.wb], title: r.cup.mode === 'duel' ? '친선전' : Cup.roundName(r.cup, m.r), names: [nameOf(r, m.a), nameOf(r, m.b)], done: false, over: false });
  }
  // 경기 도중 끊김: 방으로 돌아가고, 두 사람이 다시 '입장'을 누르면 지금 판부터 다시 한다
  function dropped(reason) { stopFeed(true); inOpp = null; A.leaveSeries(); A.go('online'); tab = 'room'; toast({ kind: 'info', ttl: 8000, text: F.room ? `${reason}. 다시 '입장'하면 이 판부터 이어서 해요` : reason }); render(); }
  // 한 판 끝(경기 상태 s): 결과를 한 번만 보냄
  function gameOver(ser, s) {
    const gi = ser.w[0] + ser.w[1]; if (ser.over || ser.done) return; ser.over = true; resultAt = Date.now();
    ser.w[s.winner]++; if (ser.w[s.winner] >= ser.need || ser.cut) ser.done = true;
    F.result(ser.no, ser.mid, gi, s.winner, s.score.slice()); pump(true);
  }

  // ── 관전 ──────────────────────────────────────────
  // 보내는 쪽(대진표 a): 새 판이 시작되면 설정을, 그 뒤로는 확정된 입력을 이어서 보낸다
  function gameStart(ser, cfg) { feed = null; if (!ser) return; ser.over = false; if (app.cfg.me !== 0) return; feed = { key: ser.key, g: ser.w[0] + ser.w[1], cfg: { seed: cfg.seed, supers: cfg.supers, looks: cfg.looks, kits: cfg.kits, items: cfg.items, arena: cfg.arena, names: cfg.names }, w: ser.w.slice(), need: ser.need, title: ser.title }; for (const W of watchers.values()) W.at = -1; }
  function pump(all) {
    if (!feed || !app.net || (!all && ++pumpN % 12)) return; const S = app.net.S, upto = Math.min(S.remConfirmed, S.frame - 1);
    for (const [c, W] of watchers) {
      if (W.key !== feed.key) continue;
      if (W.at < 0) { F.send(c, { t: 'ws', v: A.netV, k: feed.key, g: feed.g, cfg: feed.cfg, w: feed.w, need: feed.need, title: feed.title }); W.at = 0; }
      for (let n = 0; W.at <= upto && n < (all ? 40 : 3); n++) { const b = [], e = Math.min(upto + 1, W.at + 500); for (let f = W.at; f < e; f++) b.push(S.inp[0][f] | 0, S.inp[1][f] | 0); if (!F.send(c, { t: 'wi', k: feed.key, g: feed.g, f: W.at, b })) { watchers.delete(c); break; } W.at = e; }
    }
  }
  function stopFeed(tell) { if (tell && feed) for (const [c, W] of watchers) if (W.key === feed.key) F.send(c, { t: 'we', k: feed.key }); feed = null; }
  function startWatch(mid) {
    const r = F.room, m = r && r.cup && Cup.find(r.cup, mid); if (!m || m.s !== 'live') return;
    if (!F.linked(m.a)) { toast({ kind: 'info', text: '아직 그 선수와 연결 중이에요. 잠시 뒤 다시 눌러 주세요' }); F.connect(m.a); return; }
    if (watch) endWatch(); watch = { key: keyOf(r, m), from: m.a, g: -1, q: [], f: 0, dry: true, dryT: 0 };
    F.send(m.a, { t: 'wt', v: A.netV, k: watch.key, on: 1 }); toast({ kind: 'info', once: 'watch', text: '관전 준비 중… 경기가 시작되면 바로 보여요' });
  }
  function endWatch() { if (!watch) return; F.send(watch.from, { t: 'wt', k: watch.key, on: 0 }); watch = null; }
  function leaveWatch(why) { endWatch(); if (app.mode === 'watch') { tab = 'room'; A.go('online'); } if (why) toast({ kind: 'info', text: why }); }
  // 관전 화면에서 이번 프레임에 몇 칸 진행할지: 밀렸으면 빨리 감기, 모자라면 잠깐 기다렸다가
  function watchSteps(n) {
    const W = watch; if (!W) return 0; const have = W.q.length / 2 - W.f;
    if (W.dry) { if (have < 15 && !W.end) return 0; W.dry = false; } if (have <= 0) { W.dry = true; return 0; }
    return Math.min(have, have > 240 ? 60 : have > 50 ? n + 1 : n);
  }
  const watchNext = () => { const W = watch, i = W.f * 2; W.f++; return [W.q[i], W.q[i + 1]]; };

  function onMsg(c, m) {
    if (m.t === 'lost') { watchers.delete(c); if (watch && watch.from === c) leaveWatch('관전하던 경기와 연결이 끊겼어요'); if (inOpp && cur() && cur().opp === c) inOpp = null; return; }
    if (m.t === 'rdy') { const x = cur(), S = app.online.ser; if (typeof m.k !== 'string' || (S && S.key === m.k)) return; if (!x || x.opp === c || x.key !== m.k) inOpp = m.k; tryBegin(); render(); return; }
    if (m.t === 'wt' && typeof m.k === 'string') { if (!F.room || !F.room.members.some((q) => q.c === c)) return; if (m.on && m.v !== A.netV) F.send(c, { t: 'we', k: m.k, v: A.netV }); else if (m.on) watchers.set(c, { key: m.k, at: -1 }); else watchers.delete(c); return; } // 게임 버전이 다르면 규칙이 달라서 다른 경기가 보인다 → 안 된다고 답한다
    if (!watch || watch.from !== c || m.k !== watch.key) return;
    if ((m.t === 'ws' || (m.t === 'we' && m.v !== undefined)) && m.v !== A.netV) { leaveWatch(); toast({ kind: 'info', once: 'watch', ttl: 8000, text: '그 선수와 게임 버전이 달라서 관전할 수 없어요. 둘 다 새로고침해 주세요' }); return; }
    if (m.t === 'ws' && m.cfg && Array.isArray(m.cfg.supers) && Array.isArray(m.cfg.looks)) {
      Object.assign(watch, { g: m.g, q: [], f: 0, dry: true, dryT: 0, end: false, w: Array.isArray(m.w) ? [m.w[0] | 0, m.w[1] | 0] : [0, 0], need: m.need | 0 || 1, title: String(m.title || '').slice(0, 12) }); A.startWatch(m.cfg); return;
    }
    if (m.t === 'wi' && m.g === watch.g && Array.isArray(m.b) && m.b.length <= 1000 && m.f === watch.q.length / 2 && watch.q.length < 200000) { for (const v of m.b) watch.q.push(v | 0); return; }
    if (m.t === 'we') leaveWatch('경기가 멈춰서 모임방으로 돌아왔어요');
  }

  // ── 1초에 몇 번: 자동 입장, 자동 다음 판, 알림 정리 ──
  function tick() {
    if (!F.on) { drawNotes(); return; } const x = cur(), t = Date.now(); // 쪽지는 친구 기능을 안 켠 사람에게도 뜬다(리그, 랭크전). 여기서 지워야 사라진다
    if (x && auto && !auto.wait && playing() && playing().key !== x.key) auto.wait = true; // 새 상대가 정해진 뒤에 하던 상대와 다음 판을 시작했으면, 그 판이 끝날 때까지 기다린다
    if (x && auto && auto.wait && !playing()) { auto.wait = false; auto.at = t + 8000; nextToast(x.r, x, 8); }
    if (x && auto && auto.key === x.key && !auto.wait) { if (t >= auto.at) enter(); else render(); }
    if (x && inMe === x.key) { if (!tick.at || t - tick.at > 3000) { tick.at = t; F.send(x.opp, { t: 'rdy', k: x.key }); } tryBegin(); }
    const S = app.online.ser; if (S && !S.done && app.screen === 'result' && !app.online.mineAgain && t - resultAt > 20000) A.again();
    if (watch && app.mode === 'watch' && app.screen === 'match') { const m = F.room && F.room.cup && Cup.find(F.room.cup, watch.key.split('.').pop()); if (m && m.s === 'done') { watch.end = true; if (watch.q.length / 2 <= watch.f && app.state && app.state.phase !== 'over') { watch.stuck = (watch.stuck || 0) + 1; if (watch.stuck > 12) leaveWatch('관전하던 경기가 끝났어요'); } } }
    drawNotes(); const n = F.friends.filter((f) => F.online(f.c)).length; $('homeFr').textContent = F.inbox.length ? `📩 친구 요청 ${F.inbox.length}개!` : n ? `🟢 친구 ${n}명 접속 중` : '';
  }
  // 초대받아 처음 켜는 사람도 이름만 있으면 바로 쓰게
  function enable() { const v = $('frName').value; if (v.trim()) A.setName(v); return F.enable(); }

  function init(api) {
    A = api; app = api.app;
    Object.assign(F.cb, { change: render, toast, room: onRoom, msg: onMsg, me: () => ({ n: app.name || '친구', l: app.oChar, s: BUSY.includes(app.screen) || (app.screen === 'result' && app.online.ser) ? 'match' : F.room ? 'room' : document.hidden ? 'away' : 'menu' }) });
    document.querySelectorAll('[data-otab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.otab; render(); }));
    for (const id of ['otFr', 'otRoom']) $(id).addEventListener('click', click);
    $('frNotes').addEventListener('click', noteClick);
    $('btnFrOn').addEventListener('click', () => { enable(); render(); });
    const add = () => { const w = F.request($('frAdd').value), el = $('frMsg'); el.textContent = w || '요청을 보냈어요!'; el.className = 'small ' + (w ? 'bad' : 'good'); if (!w) $('frAdd').value = ''; };
    $('btnFrAdd').addEventListener('click', add); $('frAdd').addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    window.addEventListener('beforeunload', (e) => { if (app.online.ser && !app.online.ser.done && app.screen === 'match') e.preventDefault(); });
    if (F.on) F.start(); setInterval(tick, 400);
    // 초대 링크 ?party=방장코드.방번호
    const p = new URLSearchParams(location.search).get('party');
    if (p) { const [h, id] = p.split('.'); history.replaceState(null, '', location.pathname + location.search.replace(/([?&])party=[^&]*&?/, '$1').replace(/[?&]$/, '')); if (F.norm(h).length === 8 && id) { F.enable(); F.join(F.norm(h), id.slice(0, 12)); tab = 'room'; return true; } }
    return false;
  }
  BB.Party = { init, render, toast, enter, startWatch, dropped, gameStart, gameOver, pump, stopFeed, watchSteps, watchNext, leaveWatch, endWatch, get watching() { return watch; }, setTab(t) { tab = t; } };
})();

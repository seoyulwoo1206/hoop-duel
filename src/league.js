// 주간 리그: 온라인 대전 결과로 진짜 사람들끼리 순위를 겨룬다(서버 코드는 server/league)
// [사용자 요청 2026-12-28] "AI랑 순위 비교하는 거 말고 실제 인간들과 리그 순위 겨루는 거로 만들어 줘"
//  - '리그 참가'를 누른 사람만 서버에 별명·고른 선수·경기 점수를 보낸다. 누르기 전에는 아무것도 보내지 않는다
//  - 경기가 끝나면 두 사람이 각자 결과를 보내고, 서버는 둘이 같을 때만 승점을 준다
//  - URL_이 비어 있으면(서버가 아직 없으면) 이 기능은 꺼지고 커리어에는 전처럼 가상 순위가 나온다
window.BB = window.BB || {};
(function () {
  let URL_ = 'https://hoop-duel-league.hoop-duel.workers.dev'; // Cloudflare Workers(무료). 비우면 리그가 꺼진다
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), qs = new URLSearchParams(location.search);
  if (local) URL_ = /^\d{2,5}$/.test(qs.get('league') || '') ? 'http://127.0.0.1:' + qs.get('league') : ''; // 개발용: 시험 서버만(진짜 순위에 시험 기록이 섞이지 않게)
  const KEY = 'hd_league' + (local && qs.get('who') ? '_' + qs.get('who').replace(/\W/g, '').slice(0, 8) : ''), DAY = 864e5;
  const $ = (id) => document.getElementById(id), esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // 다른 창이 바꿨으면(참가, 나가기, 보상 받기 등) 저절로 다시 읽는다(store.js)
  const NONE = { tok: '', id: '', n: '', l: '', got: '' }, { d: D, save } = BB.Store.box(KEY, '주간 리그 참가 정보', (() => {
    const I = BB.Store.is, ID = /^[0-9a-f]{20}$/, pt = I.num(undefined, 0, 999, true), none = () => Object.assign({}, NONE, { q: [] });
    const f = I.obj({ tok: I.str('', /^([\w-]{24,64})?$/), id: I.str('', /^([0-9a-f]{20})?$/), n: I.str('', 20), l: I.str('', 12), got: I.str('', /^(\d{4}-\d\d-\d\d)?$/),
      q: I.list(I.obj({ k: I.str('result', /^(result|left|quit)$/), seed: I.num(undefined, 0, 0xffffffff, true), side: I.num(undefined, 0, 1, true), opp: I.str(undefined, ID), score: (v, bad) => { const L = I.list(pt, 2)(v, bad); if (L.length === 2) return L; bad(); return undefined; }, ot: I.bool(false), at: I.num(0, 0, 1e15), n: I.num(0, 0, 1e6), next: I.num(undefined, 0, 1e15) }, ['seed', 'side', 'opp', 'score']), 20) }, ['tok', 'id'], none);
    return (o, bad) => (o ? f(o, bad) : none());
  })());
  const on = !!URL_, joined = () => on && !!D.id;
  let A = { name: () => '', look: () => 'jun', setName() {} };

  async function call(path, body) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
    try {
      const r = await fetch(URL_ + path, body ? { method: 'POST', body: JSON.stringify(Object.assign({ token: D.tok }, body)), keepalive: true, signal: c.signal } : { signal: c.signal }), o = await r.json();
      if (o.error) throw Object.assign(new Error(o.error), { code: o.error }); return o;
    } finally { clearTimeout(t); }
  }
  const WHY = { noname: '별명을 입력해 주세요', badname: '그 별명은 쓸 수 없어요. 다른 별명으로 해 주세요', busy: '요청이 너무 많아요. 1분 뒤에 다시 해 주세요' };
  const why = (e) => WHY[e.code] || '리그 서버에 연결하지 못했어요. 인터넷을 확인하고 다시 해 주세요';

  async function join(name) {
    A.setName(name); if (!A.name()) throw Object.assign(new Error(), { code: 'noname' });
    if (!D.tok) D.tok = [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, '0')).join('');
    save(); // 답을 기다리는 동안 다른 창에서 참가해도 같은 열쇠를 쓰게
    const n = A.name(), l = A.look(), r = await call('/join', { name: n, look: l }); D.id = r.id; D.n = n; D.l = l; save(); T = {};
  }
  // 이름이나 선수를 바꿨으면 서버에도 알림(못 쓰는 이름이면 전 이름 그대로)
  async function sync() { if (!joined() || !A.name() || (D.n === A.name() && D.l === A.look())) return; const n = A.name(), l = A.look(); try { await call('/join', { name: n, look: l }); } catch (e) { if (e.code !== 'badname') return; } D.n = n; D.l = l; save(); }
  async function leave() { await call('/leave', {}); Object.assign(D, NONE, { q: [], got: D.got }); save(); T = {}; }

  // ── 경기 결과 보내기 ──────────────────────────────
  // 상대가 먼저 보냈으면 바로 반영되고, 아니면 몇 초마다 확인한다. 인터넷이 끊겨 못 보낸 결과는 다음에 게임을 켤 때 다시 보낸다(하루 안)
  let line = null, busy = false, timer = null; // line = 결과 화면에 보여 줄 한 줄 { seed, t, k }
  // 경기 시작을 알림(둘 다 알린 경기만 결과와 몰수패가 기록됨)
  let live = null; // 지금 하는 리그 경기 { seed, side, opp }
  const post = (k, m, more) => call('/' + k, Object.assign({ seed: m.seed, side: m.side, opp: m.opp }, more));
  function matchStart(m) { live = joined() && m.opp ? { seed: m.seed >>> 0, side: m.side, opp: m.opp } : null; const g = live; const go = (n) => { if (live === g) post('start', g).catch(() => { if (n < 4) setTimeout(go, 3000 * n, n + 1); }); }; if (g) go(1); } // 시작을 못 알리면 결과도 안 받으므로 몇 번 더 해 봄
  let told = Promise.resolve();
  function lost() { if (live) told = post('lost', live).catch(() => {}); } // 끊긴 순간 한 번만(늦게 보내면 뜻이 없음)
  function back() { const g = live; if (g) told = told.then(() => post('back', g)).catch(() => {}); } // 다시 이어짐: 앞의 끊김 기록을 지운다(순서가 바뀌지 않게 lost가 끝난 뒤에)
  const add = (k, m, score, ot) => { D.q = D.q.filter((x) => x.seed !== m.seed).concat({ k, seed: m.seed, side: m.side, opp: m.opp, score: score.slice(), ot, at: Date.now(), n: 0 }).slice(-20); save(); };
  // 경기가 끝나기 전에 헤어짐. k: 'quit' 내가 나감 / 'left' 상대가 나감
  function gone(k, score) {
    const g = live; live = null; if (!g) return; add(k, g, score, false);
    if (k === 'quit') { line = null; post('quit', g, { score }).catch(() => {}); setTimeout(flush, 1500); } // 창을 닫는 중일 수 있어 바로 보내고, 못 갔으면 다음에 다시
    else { line = { seed: g.seed, k: 'wait', t: '상대가 나갔어요. 결과를 확인하는 중…' }; flush(); show(); }
  }
  function matchOver(m) { // m: { seed, side, opp, score, ot, same }
    live = null; if (!on) return; const me = joined(), seed = m.seed >>> 0;
    if (!me && !m.opp) line = null;
    else if (!me) line = { seed, k: 'off', t: '리그에 참가하면 다음 경기부터 순위에 올라가요' };
    else if (!m.opp) line = { seed, k: 'off', t: '상대가 리그에 참가하지 않아서 이 경기는 기록되지 않아요' };
    else if (!m.same) line = { seed, k: 'off', t: '두 화면이 어긋난 경기라 리그에 기록하지 않아요' };
    else { add('result', { seed, side: m.side, opp: m.opp }, m.score, !!m.ot); line = { seed, k: 'wait', t: '리그에 결과를 보내는 중…' }; flush(); }
    show();
  }
  const END = { differ: '두 사람의 결과가 달라서 기록되지 않았어요', limit: '하루 한도를 넘어서 기록되지 않았어요(같은 상대 5판 · 승점 얻기 15판 · 새 참가자에게서 3판)', nostart: '경기 시작이 서버에 닿지 않아서 기록되지 않았어요', late: '확인이 늦어서 기록되지 않았어요', noopp: '상대가 리그에서 나가서 더 확인할 수 없어요. 순위표를 봐 주세요', cut: '두 사람 사이의 연결이 끊긴 경기라 무효예요. 지던 쪽은 하루 한 번만 무효가 돼요', ahead: '4점 이상 이기던 사람이 나가서 무효예요', nowin: '연결이 끊긴 경기로 얻는 승점은 하루 한 번뿐이라 내 기록은 그대로예요. 상대만 몰수패로 기록됐어요', overlap: '끝나지 않은 경기를 두고 다른 경기를 시작한 사람은 앞 경기에서 이길 수 없어서 기록되지 않았어요', bad: '기록할 수 없는 결과예요' };
  async function flush() {
    if (!joined() || busy) return; busy = true; clearTimeout(timer);
    D.q = D.q.filter((x) => Date.now() - x.at < DAY);
    await sync();
    for (let x of D.q.slice()) {
      if (x.next > Date.now()) continue; // '상대가 나갔다'를 확인하는 3분을 기다리는 중
      let o = null; try { o = await post(x.k || 'result', x, { score: x.score, ot: x.ot }); } catch (e) { if (['result', 'nojoin', 'token'].includes(e.code)) o = { state: e.code === 'result' ? 'bad' : 'noopp' }; }
      x = D.q.find((y) => y.seed === x.seed) || x; x.n++; const mine = line && line.seed === x.seed, wait = !o || o.state === 'wait' || o.state === 'claim';
      if (!wait) { D.q = D.q.filter((y) => y.seed !== x.seed); T = {}; } else if (o && o.state === 'claim' && x.n >= 3) { x.n = 0; x.next = Date.now() + Math.min(o.wait + 1000, 2e5); }
      else if (o && o.state === 'wait' && o.wait && x.n >= 5) { x.n = 0; x.next = Date.now() + Math.min(o.wait + 1000, 61e4); } // 상대의 결과를 기다리는 10분: 몇 초마다 묻지 않고 그때 한 번에
      if (o && !wait && x.k && x.k !== 'result' && A.toast && !(mine && A.shown(x.seed))) A.toast(`🏆 주간 리그: ${o.state === 'ok' ? (!o.ff ? (o.gain ? '결과가 기록됐어요. 승점 +' + o.gain : '결과가 기록됐어요') : o.gain ? (o.ff === 2 ? '연결이 끊겨서' : '상대가 나가서') + ' 몰수승이에요. 승점 +3' : o.ff === 2 ? '지던 중에 끊긴 경기는 하루 두 번째부터 몰수패예요' : '경기 중에 나가서 몰수패로 기록됐어요') : END[o.state] || '기록되지 않았어요'}`);
      if (mine) Object.assign(line, !o ? { k: 'wait', t: '서버에 연결하지 못했어요. 나중에 자동으로 다시 보낼게요' } : wait ? o.state === 'claim' ? { k: 'wait', t: '상대가 나갔거나 연결이 끊겼어요. 3분 안에 결과가 정해져요' } : { k: 'wait', t: x.next > Date.now() ? '아직 상대의 결과가 안 왔어요. 10분 안에 안 오면 이긴 결과가 그대로 기록돼요' : x.n < 12 ? '상대의 결과를 기다리는 중…' : '아직 상대의 결과가 안 왔어요. 하루 안에 오면 반영돼요' } : o.state === 'ok' ? { k: 'ok', t: `${o.ff === 2 ? (o.gain ? '연결이 끊겨서 몰수승! ' : '지던 중에 끊긴 경기는 하루 두 번째부터 몰수패 · ') : o.ff ? (o.gain ? '상대가 나가서 몰수승! ' : '경기 중에 나가서 몰수패 · ') : ''}${o.gain ? '승점 +' + o.gain : '승점 없음'}${o.me ? ` · 이번 주 ${o.me.p}점 · 지금 ${o.me.r}위` : ''}` } : { k: 'off', t: END[o.state] || '기록되지 않았어요' });
    }
    save(); busy = false; show(); draw(); const again = D.q.filter((x) => x.n < 12).map((x) => Math.max(4000, (x.next || 0) - Date.now())); if (again.length) timer = setTimeout(flush, Math.min(...again));
  }
  // 결과 화면의 리그 한 줄
  function show() {
    const box = $('resultDetail'); if (!box) return; let el = $('lgLine'); if (!line || !A.shown || !A.shown(line.seed)) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'lgLine'; box.prepend(el); } el.className = 'lgline ' + line.k; el.innerHTML = `🏆 <b>주간 리그</b> ${esc(line.t)}`;
  }

  // ── 리그 화면(온라인 탭과 커리어 '주간 순위'가 같이 씀) ──────
  let T = {}, kind = 'this', msg = '', last = null; const boxes = new Set(); // T = 받아 둔 순위표 { this: { at, d, err } }
  function load(force) {
    const c = T[kind]; if (c && (c.busy || (!force && Date.now() - c.at < 15000))) return; const k = kind, t = T; t[k] = Object.assign({}, c, { busy: true, at: Date.now() });
    sync().then(() => call(`/table?week=${k}${D.id ? '&id=' + D.id : ''}`)).then((d) => { t[k] = { at: Date.now(), d }; if (t === T) last = d.last; }, (e) => { t[k] = { at: Date.now(), d: c && c.d, err: why(e) }; }).then(draw);
  }
  const claimable = () => (last && last.g > 0 && last.week > D.got && BB.Career.WEEK_REWARDS.find((r) => last.r <= r.upto)) || null;
  const rw = (r) => `+${r.coins}코인${r.tokens ? ` · +${r.tokens}🎟` : ''}`;
  function draw() { for (const el of boxes) if (el.isConnected && el.offsetParent) { if (!T[kind]) load(); paint(el); } // 결과가 정해져 순위표를 비웠으면 새로 받는다(전에는 '불러오는 중…'에서 멈췄다)
    else if (!el.isConnected) boxes.delete(el); }
  function render(el) { if (!el.__lg) { el.__lg = true; el.addEventListener('click', click); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.lgname) { e.target.parentNode.querySelector('button').click(); } }); } boxes.add(el); load(); paint(el); }
  function paint(el) {
    const c = T[kind] || {}, d = c.d, me = d && d.me, left = d ? Math.max(0, d.endsIn - (Date.now() - c.at)) : 0, prize = claimable(), W = BB.Career.WEEK_REWARDS, cur = me && W.find((r) => me.r <= r.upto);
    let h = prize ? `<div class="wlast">📬 <b>지난주 결과: ${last.r}위</b> (승점 ${last.p}) · 보상 ${rw(prize)} <button class="primary" data-lg="claim">보상 받기</button></div>` : '';
    h += `<div class="wgrid ${joined() ? 'in' : ''}"><section class="wme">`;
    if (!joined()) h += `<div class="wtitle">🏆 주간 리그 <span class="dim">진짜 사람들끼리 겨루는 순위예요</span></div><div>온라인 대전에서 이기면 순위가 올라가요. 상대도 리그에 참가해 있어야 기록돼요.</div>
      <div class="addrow"><input data-lgname="1" maxlength="10" placeholder="별명" autocomplete="off" value="${esc(A.name())}"><button class="primary" data-lg="join">리그 참가</button></div>
      <div class="dim small">별명과 고른 선수, 리그 경기 점수가 <b>모두에게 보여요</b>. 실명은 쓰지 마세요. 언제든 나가면 내 기록이 모두 지워져요. 상대가 나와 겨뤄 얻은 승점은 상대 순위에 남아요.</div>`;
    else h += `<div class="wtitle">🏆 ${{ this: '이번 주', last: '지난주', all: '전체' }[kind]} 리그${kind === 'this' && d ? ` <span class="dim">${Math.floor(left / DAY)}일 ${Math.floor(left % DAY / 36e5)}시간 뒤 마감 · 월요일 0시</span>` : ''}</div>
      ${me ? `<div class="wrank"><b>${me.r}</b><span>위 / ${d.size}명</span></div><div class="dim">승점 ${me.p} · ${me.w}승 ${me.g - me.w}패 · 득실 ${me.gd > 0 ? '+' : ''}${me.gd}</div>` : d ? '<div class="dim">아직 기록이 없어요. 친구와 온라인 대전을 해 보세요!</div>' : ''}
      ${kind === 'this' && cur ? `<div class="dim">지금 순위로 끝나면 보상 ${rw(cur)}</div>` : ''}`;
    h += `<div class="lgmsg">${esc(msg)}</div><h4>승점</h4><div class="wrule">이기면 <b>3점</b> · 연장에서 지면 <b>1점</b> · 지면 <b>0점</b><br>승점이 같으면 득실 차가 큰 사람이 위예요. <br>하루에 승점을 얻는 경기는 <b>15판</b>까지, 같은 상대와는 <b>5판</b>까지예요. 참가한 지 하루가 안 된 상대에게서는 모두 합쳐 <b>3판</b>까지 얻어요.<br>경기 중에 나가면 <b>몰수패</b>예요. 4점 이상 이기고 있었으면 무효예요.<br>두 사람의 연결이 끊긴 경기는 무효지만, 지던 쪽은 <b>하루 한 번만</b>이고 다음부터는 몰수패예요. 이기던 쪽이 이렇게 승점을 얻는 것도 <b>하루 한 번</b>이에요.<br>한 번에 <b>한 경기</b>만 할 수 있어요. 끝나지 않은 경기를 두고 다른 경기를 시작하면 앞 경기에서는 이길 수 없어요.<br>한 사람 점수가 <b>60점</b>을 넘는 경기는 기록되지 않아요.</div>
      <h4>주간 보상 <span class="dim">커리어 코인·토큰</span></h4><div class="wrw">${W.map((r) => `<div class="${kind === 'this' && cur === r ? 'on' : ''}"><span>${r.label}</span><span>${rw(r)}</span></div>`).join('')}</div>
      ${joined() ? '<button class="mini" data-lg="leave">리그 나가기</button>' : ''}</section><section>
      <div class="needrow">${[['this', '이번 주'], ['last', '지난주'], ['all', '전체']].map(([k, t]) => `<button class="chip ${k === kind ? 'on' : ''}" data-lgk="${k}">${t}</button>`).join('')}</div><div class="wlist">`;
    if (c.err) h += `<div class="netstatus err">${esc(c.err)} <button class="mini" data-lg="again">다시</button></div>`;
    if (!d && !c.err) h += '<div class="dim fempty">순위를 불러오는 중…</div>';
    if (d && !d.rows.length) h += `<div class="dim fempty">${kind === 'last' ? '지난주에는 경기가 없었어요' : '아직 아무도 경기를 안 했어요. 첫 1위가 되어 보세요!'}</div>`;
    const twice = {}; if (d) for (const r of d.rows) twice[r.n] = (twice[r.n] || 0) + 1; // 별명이 같은 사람은 번호로 구분
    if (d) for (const r of d.rows) h += `<div class="wrow ${r.id === D.id ? 'me' : ''} ${r.r <= 3 ? 'top' : ''}"><span class="wr">${['', '🥇', '🥈', '🥉'][r.r] || r.r}</span><canvas width="64" height="40" data-look="${BB.AppR.CHARS[r.l] ? r.l : 'jun'}" data-team="${r.id === D.id ? 0 : 1}"></canvas><span class="wn"><b>${esc(r.n)}</b>${r.id === D.id ? ' (나)' : twice[r.n] > 1 ? ` <span class="dim">#${esc(r.id.slice(0, 4))}</span>` : ''}<small class="dim">${r.w | 0}승 ${(r.g | 0) - (r.w | 0)}패 · 득실 ${r.gd > 0 ? '+' : ''}${r.gd | 0}</small></span><span class="wp">${r.p | 0}점</span></div>`;
    h += '</div></section></div>';
    if (el.__h === h && el.firstChild) return;
    const f = el.__h && !joined() && el.firstChild && el.querySelector('[data-lgname]'), typing = f && (f === document.activeElement || f.value !== f.defaultValue);
    if (typing) { const t = document.createElement('template'); t.innerHTML = h; el.querySelectorAll('section')[1].replaceWith(t.content.querySelectorAll('section')[1]); } // 별명을 쓰는 중이면 순위표 쪽만 바꾼다(쓰던 글자가 지워졌다)
    else el.innerHTML = h;
    el.__h = h; BB.Screens.portraits(el);
  }
  async function click(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.lgk) { kind = b.dataset.lgk; msg = ''; load(); draw(); return; }
    const a = b.dataset.lg; if (!a) return; msg = '';
    if (a === 'claim') { const p = claimable(); if (p) { D.got = last.week; save(); BB.Career.addReward(p); msg = `지난주 ${last.r}위 보상을 받았어요: ${rw(p)}`; } draw(); if (A.rewarded) A.rewarded(); return; }
    if (a === 'leave' && !confirm('리그에서 나가면 내 별명과 순위, 경기 기록이 서버에서 모두 지워져요. 상대가 나와 겨뤄 얻은 승점은 상대 순위에 그대로 남아요. 나갈까요?')) return;
    b.disabled = true;
    try { if (a === 'join') { await join(b.parentNode.querySelector('input').value); msg = '리그에 참가했어요!'; } if (a === 'leave') { await leave(); msg = '리그에서 나왔어요. 기록을 지웠어요'; } load(true); } catch (x) { msg = why(x); }
    for (const el of boxes) el.__h = ''; draw();
  }

  function init(api) { Object.assign(A, api); if (joined()) { setTimeout(flush, 3000); setTimeout(() => load(), 1500); } }
  BB.League = { on, init, render, matchStart, matchOver, lost, back, gone, show, get live() { return !!live; }, get id() { return joined() ? D.id : ''; }, get dot() { return !!claimable(); }, _: { flush, get D() { return D; } } };
})();

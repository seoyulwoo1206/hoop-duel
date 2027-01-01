// 커리어 화면(v2): 도장깨기 지도 · 랭크 리그 · 미션(데일리·단계) · 출석 · 상점 · 장비 · 기록, 그리고 커리어 결과 화면
// 로직은 career.js, 여기서는 그리기와 버튼 연결만 한다.
window.BB = window.BB || {};
(function () {
  const $ = (id) => document.getElementById(id);
  const S = BB.Screens, esc = S.esc;
  const cv = { tab: 'map', sel: null, msg: '', scroll: null, hard: false };
  let H = null; // { startStage(stage), startRank() }

  // 지역 지도 배치(지역 하나 = 가로 720px 칸, 도장 7곳)
  const RW = 720, RH = 400, DX = RW / 560;
  const NODES = [[62, 300], [158, 178], [256, 292], [352, 160], [450, 286], [548, 168], [646, 270]];
  const DECOR = {
    street: [['🏠', 30, 70, 44], ['🌳', 470, 60, 40], ['🛝', 250, 60, 36], ['🌳', 140, 360, 30], ['🐈', 380, 360, 24]],
    school: [['🏫', 40, 60, 44], ['🔔', 470, 64, 34], ['📚', 240, 64, 32], ['🎒', 140, 366, 26], ['✏️', 390, 362, 26]],
    beach: [['🏖️', 40, 60, 44], ['🌴', 470, 54, 42], ['🌊', 240, 64, 36], ['🦀', 140, 366, 26], ['🍉', 390, 362, 26]],
    city: [['🏙️', 40, 60, 46], ['🌃', 450, 70, 42], ['🚇', 240, 70, 34], ['🎧', 120, 370, 26], ['🛵', 380, 360, 28]],
    region: [['🏫', 40, 60, 44], ['🌲', 470, 70, 38], ['🚌', 230, 70, 34], ['📣', 140, 370, 26], ['🏅', 390, 360, 26]],
    nation: [['🏟️', 40, 60, 46], ['🎌', 460, 70, 36], ['🚄', 230, 70, 36], ['📸', 130, 370, 26], ['🎺', 390, 362, 26]],
    champ: [['🏆', 40, 60, 46], ['🎆', 460, 60, 40], ['🎪', 240, 64, 36], ['🌹', 130, 370, 26], ['💫', 390, 360, 26]],
    world: [['🌍', 40, 60, 46], ['✈️', 460, 64, 38], ['🗽', 240, 60, 38], ['🗼', 130, 362, 30], ['🌌', 390, 360, 28]],
  };

  const tag = (t, cls) => `<span class="tag ${cls || ''}">${t}</span>`;
  const starsHTML = (n, size) => `<span class="stars" style="font-size:${size || 14}px">${'<b>★</b>'.repeat(n)}${'<i>★</i>'.repeat(3 - n)}</span>`;
  const coin = (n) => `<span class="coin">${n}</span>`, tok = (n) => `<span class="tok">${n}</span>`;
  const itemTag = (k, lv) => { const I = BB.ITEMS[k]; return I ? tag(`${I.icon} ${esc(I.name)}${lv ? ' Lv' + lv : ''}`, 'itag') : ''; };
  const rewardText = (r) => [r.coins ? coin(r.coins) : '', r.tokens ? tok(r.tokens) : '', r.xp ? `<span class="xpb">+${r.xp} XP</span>` : ''].filter(Boolean).join(' ');

  function careerRender(handlers) {
    if (handlers) H = handlers;
    const CR = BB.Career, d = CR.load(), R = S.getR();
    // 머리글
    $('cLevel').textContent = d.level >= CR.MAX_LEVEL ? 'Lv MAX' : `Lv ${d.level}`;
    const need = CR.xpNeed(d.level);
    $('cXp').style.width = `${d.level >= CR.MAX_LEVEL ? 100 : Math.min(100, d.xp / need * 100)}%`;
    $('cXpText').textContent = d.level >= CR.MAX_LEVEL ? '최고 레벨' : `${d.xp} / ${need} XP`;
    $('cCoins').textContent = d.coins; $('cTokens').textContent = d.tokens;
    const RI = CR.rankInfo(d.rank);
    $('cRankChip').innerHTML = d.level >= CR.RANK_LEVEL ? `${RI.tier.icon} ${esc(RI.label)}` : `🔒 랭크 Lv ${CR.RANK_LEVEL}`;
    $('cRecord').textContent = `${d.stats.wins}승 ${d.stats.losses}패`;
    // 탭 + 알림 점
    const ds = CR.dailyState(), at = CR.attendState();
    const WB0 = CR.weeklyBoard(), weekDot = !!(WB0.last && !WB0.last.claimed) || BB.League.dot;
    const missionDot = CR.myPicks(ds).some((k) => (ds.prog[k] || 0) >= CR.DAILY[k].n && ds.claimed.indexOf(k) < 0) || (!ds.bonus && ds.claimed.length === 3) || CR.MISSIONS.some((m) => CR.missionState(m).ready);
    document.querySelectorAll('[data-ctab]').forEach((b) => {
      b.classList.toggle('on', b.dataset.ctab === cv.tab);
      b.classList.toggle('dot', (b.dataset.ctab === 'mission' && missionDot) || (b.dataset.ctab === 'attend' && !at.claimedToday) || (b.dataset.ctab === 'week' && weekDot));
    });
    const B = $('cbody');
    const keepScroll = cv.tab === 'map' && $('cmap') && $('cmap').offsetParent ? $('cmap').scrollLeft : null /* 숨겨져 있을 때는 늘 0이라 믿지 않는다(경기 뒤 지도가 1장으로 돌아갔다) */;
    B.innerHTML = '';
    if (d.migrated && !d.seenV2) {
      B.insertAdjacentHTML('beforeend', `<div class="newseason">🎉 <b>커리어가 새로 바뀌었어요!</b> 도장깨기 지도·별·랭크 리그·데일리 미션·출석·아이템이 생겼어요. 모은 선수·특수기·카드·유니폼은 그대로, 레벨은 새 기준으로 다시 계산했고 깨 둔 리그만큼 지도가 열려 있어요. 환영 토큰 10개를 드렸어요. <button class="mini" id="btnSeen">확인</button></div>`);
      $('btnSeen').addEventListener('click', () => { CR.load().seenV2 = true; CR.save(); careerRender(); });
    }
    ({ map: renderMap, story: renderStory, rank: renderRank, week: renderWeek, mission: renderMission, attend: renderAttend, shop: renderShop, gear: renderGear, rec: renderRec })[cv.tab](B, d, R);
    if (cv.tab === 'map' && $('cmap')) {
      const m = $('cmap');
      const want = keepScroll != null ? keepScroll : cv.scroll != null ? cv.scroll : Math.max(0, ((CR.stageById(cv.sel) || {}).ci || 0) * RW - 40);
      // 화면이 아직 숨겨져 있으면(처음 열 때) 스크롤이 안 먹으므로 다음 프레임에 한 번 더
      m.scrollLeft = want; requestAnimationFrame(() => { if (m.isConnected) m.scrollLeft = want; });
      m.addEventListener('scroll', () => { if (m.offsetParent) cv.scroll = m.scrollLeft; });
    }
    S.portraits(B);
    cv.msg = '';
  }
  const rerender = () => careerRender();
  function say(t) { cv.msg = t; rerender(); }

  // ── 도장깨기 지도 ─────────────────────────────────
  function renderMap(B, d, R) {
    const CR = BB.Career;
    if (!cv.sel || !CR.stageById(cv.sel)) { const nx = CR.nextStage() || CR.ALL_STAGES.find((s) => CR.stageStatus(s) === 'needStars') || CR.ALL_STAGES[0]; cv.sel = nx.id; }
    const any = Object.keys(d.wins).length > 0, hd = cv.hard && any, max = CR.ALL_STAGES.length * 3;
    let html = `<div class="mapwrap ${hd ? 'hot' : ''}"><div class="hmode"><button class="tab ${hd ? '' : 'on'}" data-hard="0">보통 <span>★ ${d.stats.starsTotal}/${max}</span></button><button class="tab hot ${hd ? 'on' : ''}" data-hard="1" title="이긴 도장에 더 센 상대로 다시 도전해요. 별은 따로 모아요" ${any ? '' : 'disabled'}>${any ? `🔥 하드 <span>★ ${d.stats.hstarsTotal}/${max}</span>` : '🔒 하드 · 한 번 이기면 열려요'}</button></div><div class="cmap" id="cmap"><div class="mapin" style="width:${CR.CHAPTERS.length * RW}px;height:${RH}px">`;
    CR.CHAPTERS.forEach((ch, ci) => {
      const A = BB.ARENAS[ch.arena] || BB.ARENAS.dusk, open = CR.chapterOpen(ci), done = hd ? CR.hardStatus(ch.stages[ch.stages.length - 1]) === 'cleared' : !!d.chapterDone[ch.id];
      const stars = CR.chapterStars(ci);
      html += `<div class="region ${open ? '' : 'rlock'}" style="left:${ci * RW}px;width:${RW}px;height:${RH}px;background:linear-gradient(180deg,${A.sky[0]} 0%,${A.sky[1]} 38%,${A.sky[2]} 55%,${A.floor[0]} 56%,${A.floor[1]} 100%)">`;
      for (const [e, x, y, sz] of DECOR[ch.id] || []) html += `<span class="deco" style="left:${Math.round(x * DX)}px;top:${y}px;font-size:${sz}px">${e}</span>`;
      html += `<div class="rhead"><b>${ci + 1}장 ${ch.icon} ${esc(ch.name)}</b><span>${hd ? `🔥 하드 별 ${CR.hardStars(ci)}/${ch.stages.length * 3}${done ? ' · ✔ 관장 격파' : ''}` : done ? '✔ 관장 격파' : `별 ${stars}/${CR.BOSS_STARS} → 관장`}</span></div>`;
      // 길
      const pts = NODES.map(([x, y]) => [x, y]);
      let dpath = `M ${pts[0][0]} ${pts[0][1]}`;
      for (let k = 1; k < pts.length; k++) { const [x0, y0] = pts[k - 1], [x1, y1] = pts[k]; dpath += ` Q ${(x0 + x1) / 2} ${y0 < y1 ? y1 + 40 : y0 + 40} ${x1} ${y1}`; }
      const WN = hd ? d.hwins : d.wins, left = ch.stages.findIndex((s) => !WN[s.id]), reached = left < 0 ? ch.stages.length : left; // 길은 앞에서부터 이어서 이긴 곳까지만 칠함
      html += `<svg class="rpath" width="${RW}" height="${RH}"><path d="${dpath}" class="road"/><path d="${dpath}" class="roadline"/>`;
      if (reached) { let dp = `M ${pts[0][0]} ${pts[0][1]}`; for (let k = 1; k < Math.min(pts.length, reached + 1); k++) { const [x0, y0] = pts[k - 1], [x1, y1] = pts[k]; dp += ` Q ${(x0 + x1) / 2} ${y0 < y1 ? y1 + 40 : y0 + 40} ${x1} ${y1}`; } html += `<path d="${dp}" class="roaddone"/>`; }
      const last = pts[pts.length - 1];
      if (ci < CR.CHAPTERS.length - 1) html += `<path d="M ${last[0]} ${last[1]} Q ${RW - 20} ${last[1] + 60} ${RW + 62} ${NODES[0][1]}" class="roadline" />`;
      html += `</svg>`;
      ch.stages.forEach((st, si) => {
        const stt = hd ? CR.hardStatus(st) : CR.stageStatus(st), [x, y] = NODES[si], n = (hd ? d.hstars : d.stars)[st.id] | 0;
        const inner = stt === 'locked' ? '<span class="nlock">🔒</span>' : `<canvas width="120" height="120" data-look="${st.char}" data-team="1"></canvas>`;
        html += `<button class="node ${st.boss ? 'boss' : ''} n-${stt} ${st.id === cv.sel ? 'sel' : ''}" data-stage="${st.id}" style="left:${x}px;top:${y}px">
          ${st.boss ? '<span class="crown">👑</span>' : ''}${inner}<span class="nnum">${st.boss ? '관장' : si + 1}</span>
          ${stt === 'locked' ? '' : stt === 'needStars' ? `<span class="nneed">⭐${CR.chapterStars(ci)}/${CR.BOSS_STARS}</span>` : starsHTML(n, 13)}</button>`;
      });
      if (!open) html += `<div class="rlocktxt">🔒 ${esc(CR.CHAPTERS[ci - 1].name)} 관장을 이기면 열려요</div>`;
      html += `</div>`;
    });
    html += `</div></div><div class="mapside" id="cside"></div></div>`;
    B.insertAdjacentHTML('beforeend', html);
    B.querySelectorAll('[data-hard]').forEach((b) => b.addEventListener('click', () => {
      cv.hard = b.dataset.hard === '1'; rerender();
    }));
    B.querySelectorAll('[data-stage]').forEach((b) => b.addEventListener('click', () => { cv.sel = b.dataset.stage; rerender(); }));
    renderSide($('cside'), d, R);
  }
  function renderSide(P, d, R) {
    const CR = BB.Career, base = CR.stageById(cv.sel), hd = cv.hard && Object.keys(d.wins).length > 0, st = hd ? CR.hardOf(base) : base, ch = CR.CHAPTERS[st.ci], stt = hd ? CR.hardStatus(base) : CR.stageStatus(st);
    const n = (hd ? d.hstars : d.stars)[st.id] | 0, won = (hd ? d.hwins : d.wins)[st.id];
    let h = `<div class="sidehead">${hd ? '🔥 하드 · ' : ''}${st.ci + 1}장 ${ch.icon} ${esc(ch.name)} · ${st.boss ? '👑 관장' : `도장 ${st.si + 1}`}</div>`;
    h += `<canvas class="sideport" width="320" height="150" data-look="${stt === 'locked' ? 'jun' : st.char}" data-team="1"></canvas>`;
    if (stt === 'locked') {
      h += `<div class="sidetitle">??? </div><div class="dim">${hd ? '보통에서 먼저 이겨야 하드로 도전할 수 있어요' : CR.chapterOpen(st.ci) ? '앞 도장을 먼저 이겨야 해요' : `${esc(CR.CHAPTERS[st.ci - 1].name)} 관장을 이기면 열려요`}</div>`;
      P.innerHTML = h; return;
    }
    const lv = S.LEVEL_NAME[st.level];
    h += `<div class="sidetitle">${esc(st.title)} <span class="dim">${esc(R.CHARS[st.char].name)}</span></div>
      <div class="meta">${st.head ? tag(`${st.head}점 뒤진 채 시작`, 'hottag') : ''}${tag(S.STYLE_NAME[st.style])}${tag(lv)}${st.perks.slice(0, 3).map((k) => tag(esc(BB.PERKS[k].name))).join('')}${st.item ? itemTag(st.item) : ''}${st.super ? tag('특수기 ' + esc(BB.SUPERS[st.super].name)) : ''}</div>
      <div class="hint">${esc(S.STYLE_HINT[st.style])}</div>
      <div class="starrules">${starsHTML(n, 20)}<div><div class="${n >= 1 ? 'ok' : ''}">★ 이기기</div><div class="${n >= 2 ? 'ok' : ''}">★★ ${CR.STAR_LEAD[1]}점 차 이상으로 이기기</div><div class="${n >= 3 ? 'ok' : ''}">★★★ ${CR.STAR_LEAD[2]}점 차 이상으로 이기기</div></div></div>`;
    if (hd && st.boss && !won) h += `<div class="bossrw">하드 관장 보상: ${rewardText(ch.reward)}${st.ci === CR.CHAPTERS.length - 1 ? ` · 유니폼 '${esc(BB.KITS.blaze.name)}'` : ''}</div>`;
    if (stt === 'needStars') h += `<div class="warn">관장에게 도전하려면 이 지역에서 별 ${CR.BOSS_STARS}개가 필요해요 (지금 ${CR.chapterStars(st.ci)}개). 앞 도장에서 별을 더 모으세요.</div>`;
    else {
      if (!hd && st.boss && !d.chapterDone[CR.CHAPTERS[st.ci].id]) { const Rw = ch.reward; h += `<div class="bossrw">관장 보상: ${rewardText(Rw)}${Rw.super ? ` · 특수기 '${esc(BB.SUPERS[Rw.super].name)}'` : ''}${Rw.kit ? ` · 유니폼 '${esc(BB.KITS[Rw.kit].name)}'${d.kits.includes(Rw.kit) ? '(이미 있어서 150코인)' : ''}` : ''}${Rw.perk ? ` · 능력 카드 '${esc(BB.PERKS[Rw.perk].name)}'${d.perks.includes(Rw.perk) ? '(이미 있어서 150코인)' : ''}` : ''}</div>`; }
    }
    const myItem = d.item && d.items[d.item] ? `${BB.ITEMS[d.item].icon} ${esc(BB.ITEMS[d.item].name)} Lv${d.items[d.item]}` : '<span class="dim">없음</span>';
    const eq = d.equipped.slice(0, CR.slots(d.level));
    h += `<div class="loadout"><b>내 준비</b> 선수 ${esc(R.CHARS[d.char].name)} · 특수기 ${esc(BB.SUPERS[d.superKind].name)} · 아이템 ${myItem} · 카드 ${eq.length ? eq.map((k) => esc(BB.PERKS[k].name)).join(', ') : '<span class="dim">없음</span>'}
      ${d.cons.drink ? `<div class="dim">🥤 특수기 드링크를 이번 경기에 써요(남은 ${d.cons.drink})</div>` : ''}${d.cons.xpBoost ? `<div class="dim">📘 XP 부스터 ${d.cons.xpBoost}경기 남음</div>` : ''}${d.cons.coinBoost ? `<div class="dim">💰 코인 부스터 ${d.cons.coinBoost}경기 남음</div>` : ''}</div>`;
    if (won) h += `<div class="dim">${n >= 3 ? '별을 다 모은 도장: 기본 보상 ×0.4' : '이미 이긴 도장: 기본 보상 ×0.7 (새 별은 따로 보상)'}</div>`;
    h += `<div class="msg">${esc(cv.msg)}</div><button class="primary big" id="btnCStart" ${stt === 'needStars' ? 'disabled' : ''}>${hd ? '🔥 하드 ' : ''}${st.boss ? (hd ? '관장 도전' : '👑 관장 도전') : '도장 도전'}</button>`;
    P.innerHTML = h;
    const bs = $('btnCStart'); if (bs) bs.addEventListener('click', () => H.startStage(st));
  }

  // ── 스토리(장면 다시 보기) ─────────────────────────────
  function renderStory(B, d) {
    const CR = BB.Career, list = BB.Story.chapterList();
    const done = list.filter((x) => x.done).length;
    let h = `<div class="storyhead">📖 <b>7번 코트의 약속</b> — 철거될 위기의 동네 코트를 지키려고, 동네에서 월드 투어까지 올라가는 이야기예요.
      장이 시작할 때, 관장을 이긴 뒤, 도장마다 처음 도전할 때 대화 장면이 나와요. 본 장면은 여기서 다시 볼 수 있어요. <span class="dim">(${done}/${list.length}장 완료)</span></div><div class="storylist">`;
    for (const x of list) {
      const ch = x.ch, st = ch.stages, won = st.filter((s) => d.wins[s.id]).length;
      h += `<div class="schap ${x.open ? '' : 'lock'}"><h4>${x.ci + 1}장 ${ch.icon} ${esc(ch.name)}</h4><div class="dim">${x.open ? esc(ch.desc) : '🔒 앞 장의 관장을 이기면 열려요'}</div>
        ${x.open ? `<div class="dim small">도장 ${won}/${st.length}${x.done ? ' · ✔ 관장 격파' : ''}</div>` : ''}
        <div class="row"><button class="mini" data-scene="in:${ch.id}" ${x.open ? '' : 'disabled'}>▶ ${x.ci === 0 ? '프롤로그' : '시작 이야기'}</button>
        <button class="mini" data-scene="out:${ch.id}" ${x.done ? '' : 'disabled'}>${ch.id === 'world' ? '🏁 엔딩' : '▶ 마무리 이야기'}</button></div></div>`;
    }
    B.innerHTML = h + '</div>';
    B.querySelectorAll('[data-scene]').forEach((b) => b.addEventListener('click', () => H.playScene([b.dataset.scene])));
  }

  // ── 랭크 리그 ─────────────────────────────────────
  // 17단계 승급 계단: 밟은 곳은 티어 색, 지금 자리에는 '나'
  function stairsHTML(cur, top, mark) {
    const CR = BB.Career; let h = '<div class="stairs">';
    for (let i = 0; i < CR.STEP_N; i++) { const s = CR.stepAt(i); h += `<div class="stp ${i <= cur ? 'on' : ''} ${i === cur ? 'cur' : ''} ${i === mark ? 'mark' : ''}" style="--tc:${s.color};--h:${18 + i * 4.6}px" title="${esc(s.label)}">${i === cur ? '<em>나</em>' : ''}<i>${i % 3 === 0 && i < 15 || i >= 15 ? s.icon : i <= top ? '·' : ''}</i></div>`; }
    return h + '</div>';
  }
  // 10판 시즌표: 판마다 승·패 칸 + 승점 막대(잔류선·승급선)
  function seasonHTML(I) {
    const CR = BB.Career, max = I.up ? I.up + 3 : CR.SEASON_N * CR.PT_WIN, x = (v) => Math.min(100, v / max * 100);
    let h = '<div class="season"><div class="sdots">';
    for (let i = 0; i < CR.SEASON_N; i++) { const k = I.log[i]; h += `<span class="${k === 'W' ? 'w' : k === 'O' ? 'o' : k === 'L' ? 'l' : ''}">${k === 'W' ? '승' : k === 'O' ? '연' : k === 'L' ? '패' : i + 1}</span>`; }
    h += `</div><div class="spbar"><i style="width:${x(I.pts)}%"></i>${I.stay ? `<b class="lstay" style="left:${x(I.stay)}%"><u>잔류 ${I.stay}</u></b>` : ''}${I.up ? `<b class="lup" style="left:${x(I.up)}%"><u>승급 ${I.up}</u></b>` : ''}</div>`;
    return h + `<div class="spts">승점 <b>${I.pts}점</b> · ${I.left ? `${I.left}판 남음` : '시즌 끝'}</div></div>`;
  }
  // 지금 뭘 해야 하는지 한 줄로
  function seasonGoal(I) {
    if (I.canUp) return I.winsUp <= 1 ? `⚔️ 한 번만 더 이기면 ${I.next.label} 승급!` : `${I.winsUp}번 더 이기면 ${I.next.label} 승급`;
    if (!I.safe && !I.up && I.left > I.winsStay + 2) return `${I.winsStay}번 더 이기면 MAX 잔류`; // 시즌 첫 판부터 '강등 위기'라고 하지 않게
    if (!I.safe) return `⚠️ 강등 위기! ${I.winsStay}번 더 이겨야 잔류`;
    return I.up ? '잔류 확정' : 'MAX 잔류 확정 · 8승이면 보너스';
  }
  function renderRank(B, d, R) {
    const CR = BB.Career;
    if (d.level < CR.RANK_LEVEL) { B.innerHTML = `<div class="lockbig">🔒 랭크 리그는 <b>Lv ${CR.RANK_LEVEL}</b>에 열려요. 도장깨기로 레벨을 올리세요!</div>`; return; }
    const RI = CR.rankInfo(d.rank), o = CR.rankOpp(), T = RI.tier;
    let h = `<div class="rankgrid"><section class="rankmain" style="--tc:${T.color}">
      <div class="rankemb">${T.icon}</div><div class="ranklabel">${esc(RI.label)}</div>
      ${stairsHTML(RI.step, d.rank.top)}
      <div class="${!RI.safe && !RI.canUp || RI.match ? 'promo' : 'sgoal'}">${esc(seasonGoal(RI))}</div>
      ${seasonHTML(RI)}
      <div class="dim small">한 단계에 10판 · 이기면 +${CR.PT_WIN}점, 연장에서 지면 +${CR.PT_OT}점${RI.prev ? ` · ${RI.stay}점이 안 되면 ${esc(RI.prev.label)}로 강등` : ' · 여기서는 강등 없음'}${d.rank.streak > 1 ? ` · 🔥 ${d.rank.streak}연승` : ''}${d.cons.shield ? ` · 🔰 방패 ${d.cons.shield}개` : ''} · 지다가 나가면 패배</div>
      ${o.level === 'genius' ? '<div class="promo" style="background:#3a1060;border-color:#c86bff">🧠 학습형 출몰! 내 버릇을 읽고 전술을 바꿔요</div>' : ''}
      <div class="ropp"><canvas width="220" height="110" data-look="${o.char}" data-team="1"></canvas><div><b>다음 상대: ${esc(o.title)}</b> <span class="dim">${esc(R.CHARS[o.char].name)}</span>
        <div class="meta">${tag(S.STYLE_NAME[o.style])}${tag(S.LEVEL_NAME[o.level])}${o.perks.map((k) => tag(esc(BB.PERKS[k].name))).join('')}${o.item ? itemTag(o.item, o.itemLv) : ''}${o.super ? tag('특수기 ' + esc(BB.SUPERS[o.super].name)) : ''}</div>
        <div class="hint">${esc(S.STYLE_HINT[o.style])}</div></div></div>
      <button class="primary big" id="btnRank">${RI.match ? '⚔️ 승급이 걸린 경기 시작' : `랭크전 시작 (${RI.log.length + 1}번째 판)`}</button>
      <div class="rhist">${d.rank.hist.map((x) => `<span class="${x.w ? 'w' : 'l'}">${x.w ? '승' : '패'} ${esc(x.s)}${x.d > 0 ? ' +' + x.d : ''}</span>`).join('') || '<span class="dim">아직 랭크전 기록이 없어요</span>'}</div>
    </section><section class="ladder"><h3>티어 <span class="dim">(처음 도달하면 보상)</span></h3>`;
    CR.TIERS.slice().reverse().forEach((t) => {
      const idx = CR.TIERS.indexOf(t), got = d.rank.reached[idx], cur = idx === RI.tierIdx;
      h += `<div class="lrow ${cur ? 'cur' : ''} ${got ? 'got' : ''}" style="--tc:${t.color}"><span class="li">${t.icon}</span><b>${esc(t.name)}</b><span class="dim">${S.LEVEL_NAME[t.level]}${t.id === 'master' ? ' + 🧠 학습형' : ''} 상대${t.perks ? ` · 카드 ${t.perks}` : ''}${t.item ? ' · 아이템' : ''}<br><b style="font-size:11px;color:#aeb6ff">${CR.SEASON[idx].up ? `10판 중 ${CR.SEASON[idx].up / 3}승이면 승급` : '최상위'}${idx ? ` · ${CR.SEASON[idx].stay / 3}승 잔류` : ''}</b></span><span class="lr">${idx === 0 ? '' : got ? '✔ 받음' : rewardText(t.reward) + (t.reward.kit ? ' + 골드 유니폼' + (d.kits.includes(t.reward.kit) ? '(이미 있어서 150코인)' : '') : '')}</span></div>`;
    });
    h += `</section></div>`;
    B.innerHTML = h;
    $('btnRank').addEventListener('click', () => H.startRank());
  }

  // ── 주간 순위(가상 리그) ─────────────────────────────
  function renderWeek(B, d) {
    const CR = BB.Career, W = CR.weeklyBoard(), me = W.me;
    if (BB.League.on) { // 진짜 사람들과 겨루는 리그. 전에 하던 가상 리그의 보상이 남았으면 그것도 받게 함
      B.innerHTML = (W.last && !W.last.claimed ? `<div class="wlast">📬 <b>전에 하던 가상 리그 결과: ${W.last.rank}위</b> · 보상 ${rewardText(W.last)} <button class="primary" id="btnWeekClaim">보상 받기</button></div>` : '') + `<div id="cLeague"></div><div class="msg">${esc(cv.msg)}</div>`;
      const c0 = $('btnWeekClaim'); if (c0) c0.addEventListener('click', () => { const L = CR.claimWeekly(); say(L ? `보상을 받았어요: +${L.coins}c${L.tokens ? ` · +${L.tokens}🎟` : ''}` : ''); });
      BB.League.render($('cLeague')); return;
    }
    const left = Math.max(0, W.endsIn), dd = Math.floor(left / 864e5), hh = Math.floor(left % 864e5 / 36e5);
    const myNm = (BB.App && BB.App.name) || '';
    const rw = CR.WEEK_REWARDS.find((r) => me.rank <= r.upto);
    let h = '';
    if (W.last && !W.last.claimed) {
      h += `<div class="wlast">📬 <b>지난주 결과: ${W.last.rank}위</b> (${W.last.pts}점) · 보상 ${rewardText(W.last)} <button class="primary" id="btnWeekClaim">보상 받기</button></div>`;
    }
    h += `<div class="wgrid"><section class="wme">
      <div class="wtitle">🏆 이번 주 리그 <span class="dim">${esc(W.week)} 시작 · ${dd}일 ${hh}시간 뒤 마감</span></div>
      <div class="wrank"><b>${me.rank}</b><span>위 / ${W.rows.length}명</span></div>
      <div class="dim">이번 주 ${me.pts}점 · ${W.games}판 ${W.wins}승${me.rank > 1 ? ` · 한 계단 올라가려면 <b>${W.toNext}점</b>` : ' · 👑 1위!'}</div>
      <div class="dim">지금 순위로 끝나면 보상 ${W.games > 0 && rw ? rewardText(rw) : '(한 판 이상 해야 받아요)'}</div>
      <h4>포인트 얻는 법</h4>
      <div class="wrule">도장·랭크 경기 한 판 <b>+10</b> · 승리 <b>+20</b> · 3점 차·6점 차 이상 승리 <b>+5</b>씩 · 랭크전 승리 <b>+10</b> · 이긴 점수 차만큼(최대 <b>+10</b>)</div>
      <h4>주간 보상 (월요일 0시에 마감)</h4>
      <div class="wrw">${CR.WEEK_REWARDS.map((r) => `<div class="${rw === r && W.games > 0 ? 'on' : ''}"><span>${r.label}</span><span>${rewardText(r)}</span></div>`).join('')}</div>
      <div class="dim small">가상 리그예요: 상대 29명은 이 게임 속 선수들이고, 한 주 동안 점수가 조금씩 올라요.</div>
    </section><section class="wlist">`;
    for (const r of W.rows) {
      const medal = r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : r.rank;
      h += `<div class="wrow ${r.me ? 'me' : ''} ${r.rank <= 3 ? 'top' : ''}"><span class="wr">${medal}</span>${r.me ? `<canvas width="64" height="40" data-look="${d.char}" data-team="0" data-kit="${d.kit}"></canvas>` : `<canvas width="64" height="40" data-look="${r.char}" data-team="1"></canvas>`}<span class="wn">${r.me ? (myNm ? `<b>${esc(myNm)}</b> (나)` : '<b>나</b>') : esc(r.name)}</span><span class="wp">${r.pts}점</span></div>`;
    }
    h += `</section></div><div class="msg">${esc(cv.msg)}</div>`;
    B.innerHTML = h;
    const cb = $('btnWeekClaim'); if (cb) cb.addEventListener('click', () => { const L = CR.claimWeekly(); say(L ? `지난주 ${L.rank}위 보상을 받았어요: +${L.coins}c${L.tokens ? ` · +${L.tokens}🎟` : ''}` : ''); });
    const mine = B.querySelector('.wrow.me'), list = B.querySelector('.wlist');
    if (mine && list) requestAnimationFrame(() => { list.scrollTop = Math.max(0, mine.offsetTop - list.offsetTop - list.clientHeight / 2 + mine.offsetHeight / 2); }); // 목록 안에서만(화면 전체는 그대로)
  }

  // ── 미션(데일리 + 단계형) ─────────────────────────────
  function renderMission(B, d) {
    const CR = BB.Career, ds = CR.dailyState(), nReady = CR.claimableCount();
    let h = nReady ? `<div class="claimall"><button class="primary big" id="btnClaimAll">🎁 보상 모두 받기 (${nReady}개)</button></div>` : '';
    h += `<div class="msec"><h3>📅 오늘의 미션`;
    h += ` <span class="dim">${esc(ds.date)} · 도장·랭크 경기에서 진행 · 매일 바뀜</span></h3><div class="dgrid">`;
    for (const k of CR.myPicks(ds)) {
      const M = CR.DAILY[k], p = ds.prog[k] || 0, done = p >= M.n, cl = ds.claimed.indexOf(k) >= 0;
      h += `<div class="dcard ${cl ? 'claimed' : done ? 'ready' : ''}"><b>${esc(M.t)}</b><div class="pbar"><i style="width:${Math.min(100, p / M.n * 100)}%"></i></div><div class="dim">${p} / ${M.n}</div>
        <div class="rw">${rewardText(CR.DAILY_REWARD)}</div>${cl ? '<span class="dim">✔ 받음</span>' : `<button class="mini ${done ? 'primary' : ''}" data-daily="${k}" ${done ? '' : 'disabled'}>받기</button>`}</div>`;
    }
    const allC = ds.claimed.length === ds.picks.length;
    h += `<div class="dcard bonus ${ds.bonus ? 'claimed' : allC ? 'ready' : ''}"><b>🎁 3개 모두 완료 보너스</b><div class="rw">${rewardText(CR.DAILY_BONUS)}</div>${ds.bonus ? '<span class="dim">✔ 받음</span>' : `<button class="mini ${allC ? 'primary' : ''}" id="btnDBonus" ${allC ? '' : 'disabled'}>받기</button>`}</div></div></div>`;
    h += `<div class="msec"><h3>🏅 미션 <span class="dim">단계마다 보상 · 끝까지 하면 아주 오래 걸려요</span></h3><div class="mgrid">`;
    for (const m of CR.MISSIONS) {
      const s = CR.missionState(m);
      const pips = m.tiers.map((t, i) => `<i class="${i < s.got ? 'on' : ''}"></i>`).join('');
      h += `<div class="mcard ${s.ready ? 'ready' : ''} ${s.done ? 'claimed' : ''}"><span class="mi">${m.icon}</span><div><b>${esc(m.t)}</b> <span class="pips">${pips}</span>
        ${s.done ? '<div class="dim">✔ 모두 완료</div>' : `<div class="pbar"><i style="width:${Math.min(100, s.val / s.target * 100)}%"></i></div><div class="dim">${s.val} / ${s.target} · 보상 ${rewardText(s.reward)}</div>`}</div>
        ${s.ready ? `<button class="mini primary" data-mission="${m.id}">받기</button>` : ''}</div>`;
    }
    h += `</div></div><div class="msg">${esc(cv.msg)}</div>`;
    B.innerHTML = h;
    B.querySelectorAll('[data-daily]').forEach((b) => b.addEventListener('click', () => { const r = CR.claimDaily(b.dataset.daily); say(r ? ['보상을 받았어요', r.levelUps.length ? `레벨 업! Lv ${r.levelUps[r.levelUps.length - 1]}` : ''].concat(r.unlocks).filter(Boolean).join(' · ') : ''); }));
    const bb = $('btnDBonus'); if (bb) bb.addEventListener('click', () => say(CR.claimDailyBonus() ? '보너스를 받았어요! 내일 또 만나요' : ''));
    B.querySelectorAll('[data-mission]').forEach((b) => b.addEventListener('click', () => say(CR.claimMission(b.dataset.mission) ? '미션 보상을 받았어요' : '')));
    const ca = $('btnClaimAll'); if (ca) ca.addEventListener('click', () => {
      const r = CR.claimAll();
      say(r.count ? `보상 ${r.count}개를 받았어요: +${r.coins}c${r.tokens ? ` · +${r.tokens}🎟` : ''}${r.levelUps.length ? ` · 레벨 업! Lv ${r.levelUps[r.levelUps.length - 1]}` : ''}${r.unlocks.map((u) => ' · ' + u).join('')}` : '');
    });
  }

  // ── 출석 ─────────────────────────────────────────
  function renderAttend(B, d) {
    const CR = BB.Career, a = CR.attendState();
    const curIdx = a.claimedToday ? (a.days - 1) % 7 : a.idx;
    let h = `<div class="attend"><h3>✅ 출석 체크 <span class="dim">하루 한 번 · 7일마다 한 바퀴 · 지금까지 ${a.days}일</span></h3><div class="agrid">`;
    CR.ATTEND.forEach((r, i) => {
      const done = a.claimedToday ? i <= curIdx : i < curIdx;
      h += `<div class="aday ${done ? 'done' : ''} ${i === curIdx ? 'today' : ''} ${i === 6 ? 'big7' : ''}"><div class="an">${i + 1}일째</div><div class="ar">${rewardText(r)}</div>${done ? '<div class="ack">✔</div>' : ''}</div>`;
    });
    h += `</div><button class="primary big" id="btnAttend" ${a.claimedToday ? 'disabled' : ''}>${a.claimedToday ? '오늘 출석 완료! 내일 또 와요' : '오늘 출석하기'}</button><div class="msg">${esc(cv.msg)}</div>
      <div class="dim small">날짜는 이 기기 시계 기준이에요. 미션 '출석'도 함께 올라가요.</div></div>`;
    B.innerHTML = h;
    $('btnAttend').addEventListener('click', () => { const r = CR.claimAttend(); say(r ? ['출석 보상을 받았어요!', r.levelUps.length ? `레벨 업! Lv ${r.levelUps[r.levelUps.length - 1]}` : ''].concat(r.unlocks).filter(Boolean).join(' · ') : ''); });
  }

  // ── 상점(아이템: 토큰 / 소모품: 코인) ──────────────────
  let paidAt = 0; const paid = (ok) => { if (ok) paidAt = Date.now(); return ok; }; // 구매를 두 번 누르면 그 자리에 생긴 강화까지 눌리지 않게
  function renderShop(B, d) {
    const CR = BB.Career;
    let h = `<div class="msec"><h3>🎒 아이템 <span class="dim">토큰 🎟으로 사고 강화 · 경기 중 C 키 · 레벨이 오르면 충전만 빨라져요(효과는 같음) · 지고 있으면 더 빨리 참</span></h3><div class="igrid">`;
    for (const [k, I] of Object.entries(BB.ITEMS)) {
      const lv = d.items[k] | 0, eq = d.item === k, price = CR.ITEM_PRICE[k];
      const rc = I.rc.map((t, i) => `<span class="${lv === i + 1 ? 'cur' : ''}">Lv${i + 1} ${t}초</span>`).join(' ');
      let btn;
      if (!lv) btn = `<button class="mini primary" data-ibuy="${k}">구매 ${tok(price)}</button>`;
      else btn = (lv < 3 ? `<button class="mini" data-iup="${k}">강화 Lv${lv + 1} ${tok(CR.ITEM_UP[lv])}</button>` : '<span class="dim">최고 레벨</span>') + (eq ? '<button class="mini primary" data-ieq="">장착 중</button>' : `<button class="mini" data-ieq="${k}">장착</button>`);
      h += `<div class="icard ${eq ? 'eq' : ''} ${lv ? '' : 'notown'}"><div class="ii">${I.icon}</div><div class="ib"><b>${esc(I.name)}</b> ${tag(esc(I.type))}${lv ? tag('Lv ' + lv, 'lvtag') : ''}<div class="idesc">${esc(I.desc)}</div><div class="irc">충전 ${rc}</div></div><div class="ibtn">${btn}</div></div>`;
    }
    h += `</div></div><div class="msec"><h3>🧃 소모품 <span class="dim">코인으로 · 도장·랭크 경기에 자동으로 쓰임</span></h3><div class="cgrid">`;
    for (const [k, c] of Object.entries(CR.CONSUMABLES)) {
      h += `<div class="ccard"><span class="ci">${c.icon}</span><div><b>${esc(c.name)}</b><div class="dim">${esc(c.desc)}</div><div class="dim">가진 것: ${d.cons[k] | 0}${k.endsWith('Boost') ? '경기' : '개'}</div></div>${k === 'xpBoost' && d.level >= CR.MAX_LEVEL ? '<button class="mini" disabled>최고 레벨</button>' : `<button class="mini primary" data-cbuy="${k}">${coin(c.price)}</button>`}</div>`;
    }
    h += `</div></div><div class="msg">${esc(cv.msg)}</div>`;
    B.innerHTML = h;
    B.querySelectorAll('[data-ibuy]').forEach((b) => b.addEventListener('click', () => say(paid(CR.buyItem(b.dataset.ibuy)) ? BB.keyText(`${BB.ITEMS[b.dataset.ibuy].name} 획득! 장착하면 경기에서 C로 써요`) : '토큰이 부족해요(데일리 미션·출석·미션·별 3개로 모아요)')));
    B.querySelectorAll('[data-iup]').forEach((b) => b.addEventListener('click', () => { if (Date.now() - paidAt < 500) return; say(paid(CR.upgradeItem(b.dataset.iup)) ? '강화 완료! 충전이 빨라졌어요' : '토큰이 부족해요'); }));
    B.querySelectorAll('[data-ieq]').forEach((b) => b.addEventListener('click', () => { CR.setItem(b.dataset.ieq); rerender(); }));
    B.querySelectorAll('[data-cbuy]').forEach((b) => b.addEventListener('click', () => say(CR.buyCons(b.dataset.cbuy) ? `${CR.CONSUMABLES[b.dataset.cbuy].name}을(를) 샀어요` : '코인이 부족해요')));
  }

  // ── 장비(선수·특수기·아이템·능력 카드·유니폼) ─────────────
  function renderGear(B, d, R) {
    const CR = BB.Career;
    const n = CR.slots(d.level), nextSlot = CR.SLOT_LEVELS.find((l) => l > d.level);
    B.innerHTML = `<div class="gear"><section><h3>선수 <span class="dim">(도장에서 처음 이기면 그 선수 해금 · 코인 ${CR.CHAR_PRICE}으로도)</span></h3><div class="chrow" id="cChars"></div>
      <h3>특수기</h3><div class="sprow" id="cSupers"></div>
      <h3>유니폼 <span class="dim">(색만 바뀜)</span></h3><div class="kitrow" id="cKits"></div></section>
      <section><h3>아이템 <span class="dim">(상점에서 사고 강화)</span></h3><div class="kitrow" id="cItems"></div>
      <h3>능력 카드 <span class="dim">장착 ${d.equipped.length}/${n}칸${nextSlot ? ` · Lv ${nextSlot}에 한 칸 더` : ''}</span></h3><div id="cPerks"></div></section></div><div class="msg">${esc(cv.msg)}</div>`;
    S.charPicker($('cChars'), { selected: d.char, onPick: (k) => { CR.setChar(k); rerender(); },
      onBuy: (k) => say(CR.buyChar(k) ? `${R.CHARS[k].name} 해금!` : `코인이 부족해요(${CR.CHAR_PRICE}코인 필요)`) });
    S.superPicker($('cSupers'), { selected: d.superKind, onPick: (k) => { CR.setSuper(k); rerender(); } });
    S.kitPicker($('cKits'), { selected: d.kit, onPick: (k) => { CR.setKit(k); rerender(); },
      onBuy: (k) => say(CR.buyKit(k) ? `유니폼 '${BB.KITS[k].name}' 획득!` : `코인이 부족해요(${CR.KIT_PRICE[k]}코인 필요)`) });
    const it = $('cItems');
    it.innerHTML = `<button class="kit ${!d.item ? 'on' : ''}" data-ieq="">없음</button>` + Object.keys(d.items).map((k) => `<button class="kit ${d.item === k ? 'on' : ''}" data-ieq="${k}">${BB.ITEMS[k].icon} ${esc(BB.ITEMS[k].name)} <small>Lv${d.items[k]}</small></button>`).join('');
    it.querySelectorAll('[data-ieq]').forEach((b) => b.addEventListener('click', () => { CR.setItem(b.dataset.ieq); rerender(); }));
    let ph = '';
    for (const k of Object.keys(BB.PERKS)) {
      const owned = d.perks.indexOf(k) >= 0, eq = d.equipped.indexOf(k) >= 0;
      const btn = owned ? `<button class="mini ${eq ? 'primary' : ''}" data-eq="${k}">${eq ? '장착 중' : '장착'}</button>` : `<button class="mini" data-buy="${k}">${coin(CR.PERK_PRICE[k])}</button>`;
      ph += `<div class="perk ${eq ? 'eq' : ''}"><div><b>${esc(BB.PERKS[k].name)}</b><small>${esc(BB.PERKS[k].desc)}</small></div>${btn}</div>`;
    }
    $('cPerks').innerHTML = ph;
    B.querySelectorAll('[data-eq]').forEach((b) => b.addEventListener('click', () => { if (!CR.toggleEquip(b.dataset.eq)) say(n === 0 ? `Lv ${CR.SLOT_LEVELS[0]}에 첫 칸이 열려요` : '칸이 모자라요. 다른 카드를 먼저 빼세요'); else rerender(); }));
    B.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => say(CR.buyPerk(b.dataset.buy) ? '샀어요! 장착을 눌러 쓰세요' : '코인이 부족해요')));
  }

  // ── 기록 ─────────────────────────────────────────
  function renderRec(B, d, R) {
    const CR = BB.Career, s = d.stats, RI = CR.rankInfo(d.rank);
    const totalStars = Object.values(d.stars).reduce((a, b) => a + (b | 0), 0);
    const cell = (t, v) => `<div><b>${v}</b>${t}</div>`;
    B.innerHTML = `<div class="stats">${cell('경기', s.games)}${cell('승', s.wins)}${cell('패', s.losses)}${cell('최다 연승', s.bestStreak)}
      ${cell('도장 별', `${totalStars}/${CR.ALL_STAGES.length * 3}`)}${cell('하드 별', `${s.hstarsTotal}/${CR.ALL_STAGES.length * 3}`)}${cell('격파한 관장', `${Object.keys(d.chapterDone).length}/${CR.CHAPTERS.length}`)}${cell('랭크', esc(RI.label))}${cell('랭크 승', s.rankWins)}
      ${cell('득점', s.points)}${cell('실점', s.allowed)}${cell('퍼펙트', s.perfect)}${cell('덩크', s.dunks)}
      ${cell('3점', s.threes)}${cell('블록', s.blocks)}${cell('스틸', s.steals)}${cell('특수기 득점', s.superScore)}
      ${cell('아이템 사용', s.items)}${cell('역전승', s.comebacks)}${cell('선수', d.chars.length + '/' + R.ROSTER.length)}${cell('출석', s.attendDays + '일')}</div>
      <div class="bkbox"><b>💾 다른 기기로 옮기기 · 백업</b>
        <div class="dim">진행 상황은 이 브라우저에만 저장돼요. 코드나 파일로 내보내 두면 다른 기기에서 이어 하거나, 브라우저 기록이 지워져도 되살릴 수 있어요. 이름과 친구 목록은 들어가지 않아요.</div>
        <div class="row"><button class="mini primary" id="bkCopy">코드 복사</button><button class="mini" id="bkSave">파일로 저장</button><button class="mini alt" id="bkOpen">불러오기</button></div>
        <div id="bkIn" class="hidden"><textarea id="bkText" rows="3" placeholder="내보낸 코드를 여기에 붙여 넣으세요" spellcheck="false"></textarea>
          <div class="row"><button class="mini" id="bkRead">코드 확인</button><label class="mini filebtn">파일 고르기<input type="file" id="bkFile" accept=".json,.txt,application/json,text/plain"></label></div></div>
        <div id="bkMsg"></div>${undoHTML()}</div>
      <div class="row" style="margin-top:12px"><button class="mini" id="btnCReset">커리어 처음부터</button></div>`;
    backupUI(d);
    $('btnCReset').addEventListener('click', () => { if (confirm('커리어를 처음부터 다시 시작할까요? 레벨·코인·토큰·해금·별·랭크가 모두 지워져요.')) { BB.Career.reset(); cv.sel = null; cv.scroll = null; cv.hard = false; rerender(); } });
  }

  // 내보내기·불러오기(backup.js). 불러오기는 두 기록을 나란히 보여 주고, 덮어쓴다는 것을 알린 다음에만 한다
  const recLine = (b) => `Lv ${b.level} · ⭐ ${b.stars} · ${b.coins}코인 · 🎟 ${b.tokens} · ${b.games}경기`;
  function undoHTML() { // 불러오기 전 기록(새것부터 세 벌까지)
    const L = BB.Backup.undos(), at = (t) => { const x = new Date(t); return t ? `${x.getMonth() + 1}월 ${x.getDate()}일 ${x.getHours()}:${String(x.getMinutes()).padStart(2, '0')}에 불러오기 전` : '불러오기 전'; };
    return L.length ? `<div class="bkundo"><b>↩ 불러오기 전 기록</b> <span class="dim">세 벌까지 남아요</span>${L.map((x) => `<div><span><small>${at(x.id)}</small>${recLine(x.brief)}</span><button class="mini" data-undo="${x.id}">되돌리기</button></div>`).join('')}</div>` : '';
  }
  function backupUI() {
    const K = BB.Backup, line = recLine, msg = (h, bad) => { $('bkMsg').innerHTML = h ? `<div class="bkmsg${bad ? ' bad' : ''}">${h}</div>` : ''; };
    async function check(text) {
      msg('');
      try {
        const x = await K.read(text);
        msg(`<b>⚠️ 지금 기록을 덮어써요</b><div class="bkcmp"><div><small>지금 기록 (사라져요)</small>${line(K.brief(BB.Career.load()))}</div><div><small>불러올 기록${x.at ? ' · ' + esc(x.at) + '에 내보냄' : ''}</small>${line(K.brief(x.career))}</div></div>
          <div class="row"><button class="mini primary" id="bkGo">덮어쓰고 불러오기</button><button class="mini" id="bkNo">그만두기</button></div>`);
        $('bkNo').addEventListener('click', () => msg(''));
        $('bkGo').addEventListener('click', () => { try { K.apply(x); } catch (e) { msg('저장하지 못했어요. 지금 기록은 그대로예요', true); return; } cv.sel = null; cv.scroll = null; cv.hard = false; rerender(); $('bkMsg').innerHTML = '<div class="bkmsg">불러왔어요! 잘못 불러왔다면 아래 \'불러오기 전 기록\'에서 되돌리세요</div>'; });
      } catch (e) { msg(esc(e.message), true); }
    }
    $('bkCopy').addEventListener('click', async () => {
      const c = await K.code();
      try { await navigator.clipboard.writeText(c); msg(`코드를 복사했어요(${c.length}자). 메모장이나 나에게 보내는 메시지에 붙여 넣어 두세요`); }
      catch (e) { $('bkIn').classList.remove('hidden'); $('bkText').value = c; $('bkText').select(); msg('아래 칸의 코드를 직접 복사해 주세요'); }
    });
    $('bkSave').addEventListener('click', () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([K.pack()], { type: 'application/json' })); a.download = `hoop-duel-career-${K.day()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); msg('파일로 저장했어요');
    });
    $('bkOpen').addEventListener('click', () => { $('bkIn').classList.toggle('hidden'); msg(''); });
    $('bkRead').addEventListener('click', () => check($('bkText').value));
    $('bkFile').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 200000) { msg('너무 큰 파일이에요. 후프 듀얼에서 저장한 파일이 맞는지 확인해 주세요', true); return; } check(await f.text()); e.target.value = ''; });
    document.querySelectorAll('[data-undo]').forEach((b) => b.addEventListener('click', () => { if (!confirm('이 기록으로 되돌릴까요? 지금 기록은 사라져요.')) return; if (K.undo(+b.dataset.undo)) { cv.sel = null; cv.scroll = null; cv.hard = false; rerender(); } else msg('되돌리지 못했어요. 지금 기록은 그대로예요', true); }));
  }

  // ── 커리어 경기 결과 ──────────────────────────────
  function careerResultHTML(rep) {
    let h = '';
    if (rep.stars) {
      const best = Math.max(rep.stars.got, rep.stars.prev), S = rep.stars.sum;
      h += `<div class="rstars">${starsHTML(rep.stars.got, 38)}<div class="rs-line">이번 경기 ${rep.hard ? '🔥 하드 ' : ''}별 <b>${rep.stars.got}개</b>${rep.stars.got > rep.stars.prev ? ' <span class="newstar">새 별 +' + (rep.stars.got - rep.stars.prev) + '!</span>' : best > rep.stars.got ? ` <span class="dim">(이 도장 최고 ${best}개)</span>` : ''}</div>` +
        (S ? `<div class="rs-sum"><span>${S.icon} ${esc(S.name)} <b>⭐ ${S.got}/${S.max}</b>${S.hard ? '' : S.bossDone ? ' · 관장 격파' : S.got >= S.need ? ' · 관장 도전 가능!' : ` · 관장까지 ${S.need - S.got}개 더`}</span><span>${S.hard ? '하드 ' : ''}전체 <b>⭐ ${S.total}/${S.totalMax}</b></span></div>` : '') + '</div>';
    }
    if (rep.rank) { const K = rep.rank; h += `<div class="rrank"><b>${esc(K.before)}</b> <span class="${K.gain ? 'up' : 'down'}">${K.shielded ? '방패로 무효' : `승점 +${K.gain}`}</span>${K.msg ? `<div class="lvup">${esc(K.msg)}</div>` : `<div class="dim">${esc(seasonGoal(K.info))}</div>`}${seasonHTML(K.info)}</div>`; }
    if (rep.goals.length) h += `<h3 style="margin:4px 0">별 기준</h3>` + rep.goals.map((g) => `<div class="goal ${g.ok ? 'ok' : 'no'}">${esc(g.t)}</div>`).join('');
    h += `<h3 style="margin:8px 0 4px">보상</h3>` + rep.lines.map((l) => `<div class="rline ${l.note ? 'note' : ''}"><span>${esc(l.label)}</span><span>${l.note ? '' : `+${l.xp} XP · +${l.coins}c${l.tokens ? ` · +${l.tokens}🎟` : ''}`}</span></div>`).join('');
    h += `<div class="rline"><b>합계</b><b>+${rep.xp} XP · +${rep.coins} 코인${rep.tokens ? ` · +${rep.tokens} 토큰` : ''}</b></div>`;
    for (const lv of rep.levelUps) h += `<div class="lvup">레벨 업! Lv ${lv} (+20 코인)</div>`;
    if (rep.promoted) h += `<div class="lvup">🏆 ${esc(rep.promoted)}</div>`;
    for (const u of rep.unlocks) h += `<div class="unlock">🔓 ${esc(u)}</div>`;
    if (rep.weekly) { const w = rep.weekly, up = w.prev - w.rank; h += `<div class="rweek">🏆 주간 리그 <b>+${w.gain}점</b> (이번 주 ${w.pts}점) · 지금 <b>${w.rank}위</b>${up > 0 ? ` <span class="up">▲${up}</span>` : ''}</div>`; }
    if (rep.daily && rep.daily.length) h += `<div class="rdaily">오늘의 미션 ${rep.daily.map((x) => `<span class="${x.done ? 'ok' : ''}">${esc(x.t)} ${Math.min(x.p, x.n)}/${x.n}${x.done && !x.claimed ? ' 🎁' : ''}</span>`).join('')}</div>`;
    return h;
  }

  document.querySelectorAll('[data-ctab]').forEach((b) => b.addEventListener('click', () => { cv.tab = b.dataset.ctab; rerender(); }));
  // 시즌이 끝났을 때 뜨는 큰 화면: 승급 / 잔류 / 강등
  function seasonPop(K) {
    const el = $('seasonPop'); if (!el || !K || !K.end) return false;
    const CR = BB.Career, A = CR.stepAt(K.from), Z = CR.stepAt(K.to), T = { up: ['승급!', '다음 단계로 올라갔어요'], stay: ['잔류', '같은 단계에서 새 시즌을 시작해요'], down: ['강등', '한 단계 내려갔어요. 다시 올라가 봐요!'] }[K.end];
    el.className = 'overlay sp-' + K.end;
    el.innerHTML = `<div class="card spcard" style="--tc:${Z.color}"><div class="sp-t">${T[0]}</div><div class="sp-row"><div class="sp-e old"><span>${A.icon}</span>${esc(A.label)}</div>${K.end === 'stay' ? '' : `<div class="sp-ar">▶</div><div class="sp-e new"><span>${Z.icon}</span>${esc(Z.label)}</div>`}</div>${stairsHTML(K.to, CR.load().rank.top, K.from)}${seasonHTML(K.info)}<div class="dim">${T[1]}</div><div class="row" style="justify-content:center;margin-top:10px"><button class="primary" id="spOk">확인 (Enter)</button></div></div>`;
    $('spOk').addEventListener('click', seasonPopHide); return true;
  }
  function seasonPopHide() { $('seasonPop').className = 'overlay hidden'; }
  const seasonPopOpen = () => { const e = $('seasonPop'); return !!e && !e.classList.contains('hidden'); };
  Object.assign(BB.Screens, { seasonPop, seasonPopHide, seasonPopOpen, careerRender, careerResultHTML, cv });
})();

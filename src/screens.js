// 메뉴 화면(빠른 경기·커리어·온라인)의 선택 목록과 커리어 패널을 그린다. 경기 진행은 main.js 담당.
window.BB = window.BB || {};
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SUPER_ICON = { meteor: ['☄', '#ff6a00', '어디서든 날아가 내리꽂기'], rainbow: ['🌈', '#ff5df2', '반드시 들어가는 3점'], thunder: ['⚡', '#2fa8ff', '질주하며 수비 감전 → 덩크'], freeze: ['❄', '#38d6ff', '가까운 상대를 얼림 · 수비용'] };
  const STYLE_NAME = { shooter: '슈터', slasher: '돌파', lockdown: '수비' };
  const STYLE_HINT = {
    shooter: '원 밖에서 점프 슛을 노려요. 바짝 붙어 슛 견제, 점프에 맞춰 블록.',
    slasher: '대시로 파고들어 덩크해요. 골밑 길을 막고 덩크 점프에 블록.',
    lockdown: '스틸·블록을 노려요. 펌프 페이크로 띄우고, 대시·크로스오버로 스틸을 피하세요.',
  };
  const LEVEL_NAME = new Proxy({}, { get: (o, k) => (BB.AI_LEVELS[k] ? BB.AI_LEVELS[k].name : k) });
  const SUPER_UNLOCK_TEXT = { rainbow: 'Lv 3 달성', thunder: '동네 코트 우승', freeze: '시티 리그 우승' };
  let R = null;

  function portraits(root) { (root || document).querySelectorAll('canvas[data-look]').forEach((cv) => R.drawPortrait(cv, cv.dataset.look, +cv.dataset.team)); }

  // 선수 고르기 버튼들. opts: { all, selected, onPick, onBuy, coins }
  function charPicker(box, opts) {
    const d = BB.Career.load();
    box.innerHTML = '';
    for (const key of R.ROSTER) {
      const owned = opts.all || d.chars.indexOf(key) >= 0;
      const b = document.createElement('button');
      b.className = 'ch' + (key === opts.selected ? ' on' : '') + (owned ? '' : ' locked');
      const lockTxt = owned ? '' : `<span class="lock">🔒 이겨서 해금 · ${BB.Career.CHAR_PRICE}코인</span>`;
      b.innerHTML = `<canvas width="220" height="106" data-look="${key}" data-team="0"></canvas><span>${esc(R.CHARS[key].name)}</span>${lockTxt}`;
      b.addEventListener('click', () => {
        if (owned) opts.onPick(key);
        else if (opts.onBuy) opts.onBuy(key);
      });
      box.appendChild(b);
    }
    portraits(box);
  }
  function superPicker(box, opts) {
    const d = BB.Career.load();
    box.innerHTML = '';
    for (const key of Object.keys(SUPER_ICON)) {
      const owned = opts.all || d.supers.indexOf(key) >= 0;
      const [ic, col, desc] = SUPER_ICON[key];
      const b = document.createElement('button');
      b.className = 'sp' + (key === opts.selected ? ' on' : '') + (owned ? '' : ' locked');
      b.innerHTML = `<i style="--c:${col}">${ic}</i><b>${esc(BB.SUPERS[key].name)}</b><small>${owned ? esc(desc) : '🔒 ' + SUPER_UNLOCK_TEXT[key]}</small>`;
      b.addEventListener('click', () => { if (owned) opts.onPick(key); });
      box.appendChild(b);
    }
  }

  // ── 커리어 화면 ─────────────────────────────────────
  const cv = { tab: 'pre', league: null, sel: null, msg: '' };
  function careerRender(onStart) {
    const CR = BB.Career, d = CR.load();
    if (cv.league === null) cv.league = d.league;
    $('cLevel').textContent = `Lv ${d.level}`;
    const need = CR.xpNeed(d.level);
    $('cXp').style.width = `${Math.min(100, d.xp / need * 100)}%`;
    $('cXpText').textContent = `${d.xp} / ${need} XP`;
    $('cCoins').textContent = d.coins;
    $('cRecord').textContent = `${d.stats.wins}승 ${d.stats.losses}패` + (d.champion ? ' · 🏆 챔피언' : '');
    // 리그 탭
    const lt = $('leagueTabs'); lt.innerHTML = '';
    CR.LEAGUES.forEach((L, i) => {
      const b = document.createElement('button');
      b.className = 'tab' + (i === cv.league ? ' on' : '') + (i > d.league ? ' locked' : '');
      b.textContent = (i > d.league ? '🔒 ' : '') + L.name;
      b.addEventListener('click', () => { if (i <= d.league) { cv.league = i; careerRender(onStart); } });
      lt.appendChild(b);
    });
    const L = CR.LEAGUES[cv.league];
    $('leagueDesc').textContent = L.desc + (L.reward.unlockSuper ? ` 우승 보상: ${L.reward.coins}코인 + 특수기 '${BB.SUPERS[L.reward.unlockSuper].name}'` : ` 우승 보상: ${L.reward.coins}코인`);
    // 상대 목록
    const list = $('oppList'); list.innerHTML = '';
    const opps = CR.allOpps().filter((o) => o.li === cv.league);
    if (!cv.sel || CR.oppById(cv.sel).li !== cv.league) { const nx = opps.find((o) => CR.oppStatus(o) === 'next'); cv.sel = (nx || opps[0]).id; }
    for (const o of opps) {
      const stt = CR.oppStatus(o);
      const div = document.createElement('div');
      div.className = `opp ${stt}` + (o.id === cv.sel ? ' sel' : '');
      const perks = o.perks.map((k) => `<span class="tag">${esc(BB.PERKS[k].name)}</span>`).join('');
      const right = stt === 'cleared' ? `<span class="dim">✔ ${d.cleared[o.id]}승</span>` : stt === 'next' ? '<b style="color:#ffd23f">도전!</b>' : '<span class="dim">🔒</span>';
      div.innerHTML = `<canvas width="148" height="104" data-look="${o.char}" data-team="1"></canvas>
        <div><b>${o.boss ? '👑 ' : ''}${esc(o.title)}</b> <span class="dim">${esc(R.CHARS[o.char].name)}</span>
        <div class="meta"><span class="tag">${STYLE_NAME[o.style]}</span><span class="tag">${LEVEL_NAME[o.level]}</span>${perks}</div></div>${right}`;
      div.addEventListener('click', () => { if (stt !== 'locked') { cv.sel = o.id; cv.tab = 'pre'; careerRender(onStart); } });
      list.appendChild(div);
    }
    portraits(list);
    // 오른쪽 탭
    document.querySelectorAll('[data-ctab]').forEach((b) => b.classList.toggle('on', b.dataset.ctab === cv.tab));
    const P = $('cpanel');
    const o = CR.oppById(cv.sel);
    if (cv.tab === 'pre') {
      const set = CR.matchSetup(o);
      const st = CR.oppStatus(o);
      const myPerks = d.equipped.slice(0, CR.slots(d.level));
      P.innerHTML = `<b style="font-size:16px">${o.boss ? '👑 ' : ''}${esc(o.title)}</b> <span class="dim">${esc(o.league.name)} · ${esc(R.CHARS[o.char].name)} · ${STYLE_NAME[o.style]} · ${LEVEL_NAME[o.level]}</span>
        <div style="margin:6px 0">${esc(STYLE_HINT[o.style])}</div>
        ${o.perks.length ? `<div class="dim" style="margin-bottom:6px">상대 능력 카드: ${o.perks.map((k) => `<b>${esc(BB.PERKS[k].name)}</b>(${esc(BB.PERKS[k].desc)})`).join(', ')}</div>` : ''}
        <h3 style="margin:8px 0 4px">이번 경기 목표 <span class="dim">(달성하면 +25 XP, +15 코인 · 져도 받음)</span></h3>
        ${set.goals.map((k) => `<div class="goal todo">${esc(CR.GOALS[k].t)}</div>`).join('')}
        <h3 style="margin:10px 0 4px">내 준비</h3>
        <div>선수 <b>${esc(R.CHARS[d.char].name)}</b> · 특수기 <b>${esc(BB.SUPERS[d.superKind].name)}</b> · 능력 카드 ${myPerks.length ? myPerks.map((k) => `<b>${esc(BB.PERKS[k].name)}</b>`).join(', ') : '<span class="dim">없음</span>'} <span class="dim">(${CR.slots(d.level)}칸)</span></div>
        ${d.cleared[o.id] ? '<div class="dim" style="margin-top:6px">이미 이긴 상대예요. 다시 이기면 기본 보상이 줄어요(목표 보상은 그대로).</div>' : ''}
        <div class="row" style="margin-top:12px"><button class="primary" id="btnCStart" ${st === 'locked' ? 'disabled' : ''}>경기 시작</button></div>`;
      const bs = $('btnCStart'); if (bs) bs.addEventListener('click', () => onStart(o));
    } else if (cv.tab === 'team') {
      P.innerHTML = `<h3 style="margin:2px 0 6px">선수 <span class="dim">(상대를 이기면 그 선수가 해금 · 코인으로도 살 수 있음)</span></h3><div class="chrow" id="cChars"></div>
        <h3 style="margin:10px 0 6px">특수기</h3><div class="sprow" id="cSupers"></div><div class="dim" style="margin-top:6px">${esc(cv.msg)}</div>`;
      charPicker($('cChars'), { selected: d.char, onPick: (k) => { CR.setChar(k); careerRender(onStart); },
        onBuy: (k) => { cv.msg = CR.buyChar(k) ? `${R.CHARS[k].name} 해금!` : `코인이 부족해요(${CR.CHAR_PRICE}코인 필요)`; careerRender(onStart); } });
      superPicker($('cSupers'), { selected: d.superKind, onPick: (k) => { CR.setSuper(k); careerRender(onStart); } });
    } else if (cv.tab === 'perks') {
      const n = CR.slots(d.level);
      const nextSlot = CR.SLOT_LEVELS.find((l) => l > d.level);
      let html = `<div style="margin-bottom:6px">장착 칸 <b>${d.equipped.length} / ${n}</b> ${nextSlot ? `<span class="dim">(Lv ${nextSlot}에 한 칸 더)</span>` : ''}</div>
        <div class="dim" style="margin-bottom:8px">능력 카드는 슛 타이밍·이동 속도 같은 조작감은 바꾸지 않고, 할 수 있는 플레이를 바꿔요.</div>`;
      for (const k of Object.keys(BB.PERKS)) {
        const owned = d.perks.indexOf(k) >= 0, eq = d.equipped.indexOf(k) >= 0;
        const btn = owned ? `<button class="mini ${eq ? 'primary' : ''}" data-eq="${k}">${eq ? '장착 중' : '장착'}</button>` : `<button class="mini" data-buy="${k}">${CR.PERK_PRICE[k]}코인</button>`;
        html += `<div class="perk ${eq ? 'eq' : ''}"><div><b>${esc(BB.PERKS[k].name)}</b><small>${esc(BB.PERKS[k].desc)}</small></div>${btn}</div>`;
      }
      html += `<div class="dim">${esc(cv.msg)}</div>`;
      P.innerHTML = html;
      P.querySelectorAll('[data-eq]').forEach((b) => b.addEventListener('click', () => { cv.msg = CR.toggleEquip(b.dataset.eq) ? '' : (n === 0 ? 'Lv 2에 첫 칸이 열려요' : '칸이 모자라요. 다른 카드를 먼저 빼세요'); careerRender(onStart); }));
      P.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => { cv.msg = CR.buyPerk(b.dataset.buy) ? '샀어요! 장착을 눌러 쓰세요' : '코인이 부족해요'; careerRender(onStart); }));
    } else if (cv.tab === 'rec') {
      const s = d.stats;
      const cell = (t, v) => `<div><b>${v}</b>${t}</div>`;
      P.innerHTML = `<div class="stats">${cell('경기', s.games)}${cell('승', s.wins)}${cell('패', s.losses)}${cell('최다 연승', s.bestStreak)}
        ${cell('득점', s.points)}${cell('실점', s.allowed)}${cell('퍼펙트', s.perfect)}${cell('덩크', s.dunks)}
        ${cell('3점', s.threes)}${cell('블록', s.blocks)}${cell('스틸', s.steals)}${cell('목표 달성', s.goals)}</div>
        <h3 style="margin:6px 0">도전 과제</h3>${CR.ACH.map((a) => `<span class="ach ${d.ach[a.id] ? 'done' : ''}">${d.ach[a.id] ? '🏅' : '◇'} ${esc(a.t)}${a.coins ? ` · ${a.coins}c` : ''}</span>`).join('')}
        <div class="row" style="margin-top:12px"><button class="mini" id="btnCReset">커리어 처음부터</button></div>
        <div class="dim">진행 상황은 이 브라우저에 자동 저장돼요(다른 브라우저·기기와는 공유되지 않음).</div>`;
      $('btnCReset').addEventListener('click', () => { if (confirm('커리어를 처음부터 다시 시작할까요? 레벨·코인·해금이 모두 지워져요.')) { CR.reset(); cv.league = 0; cv.sel = null; careerRender(onStart); } });
    }
    cv.msg = '';
  }
  document.querySelectorAll('[data-ctab]').forEach((b) => b.addEventListener('click', () => { cv.tab = b.dataset.ctab; BB.Screens._rerender && BB.Screens._rerender(); }));

  // 커리어 결과 상세
  function careerResultHTML(rep) {
    let h = '';
    h += `<h3 style="margin:4px 0">경기 목표</h3>` + rep.goals.map((g) => `<div class="goal ${g.ok ? 'ok' : 'no'}">${esc(g.t)}</div>`).join('');
    h += `<h3 style="margin:8px 0 4px">보상</h3>` + rep.lines.map((l) => `<div class="rline ${l.note ? 'note' : ''}"><span>${esc(l.label)}</span><span>${l.note ? '' : `+${l.xp} XP · +${l.coins}c`}</span></div>`).join('');
    h += `<div class="rline"><b>합계</b><b>+${rep.xp} XP · +${rep.coins} 코인</b></div>`;
    for (const lv of rep.levelUps) h += `<div class="lvup">레벨 업! Lv ${lv} (+25 코인)</div>`;
    if (rep.promoted) h += `<div class="lvup">🏆 승급: ${esc(rep.promoted)}</div>`;
    for (const u of rep.unlocks) h += `<div class="unlock">🔓 ${esc(u)}</div>`;
    for (const a of rep.achievements) h += `<div class="unlock">🏅 도전 과제: ${esc(a.t)}${a.coins ? ` (+${a.coins} 코인)` : ''}</div>`;
    return h;
  }

  BB.Screens = { init: (renderer) => { R = renderer; }, portraits, charPicker, superPicker, careerRender, careerResultHTML, cv, STYLE_NAME, LEVEL_NAME };
})();

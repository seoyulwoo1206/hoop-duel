// 메뉴 화면(빠른 경기·커리어·온라인)의 선택 목록과 커리어 패널을 그린다. 경기 진행은 main.js 담당.
window.BB = window.BB || {};
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SUPER_ICON = { meteor: ['☄', '#ff6a00', '어디서든 날아가 내리꽂기'], rainbow: ['🌈', '#ff5df2', '반드시 들어가는 3점'], thunder: ['⚡', '#2fa8ff', '질주하며 수비 감전 → 덩크'], freeze: ['❄', '#38d6ff', '가까운 상대를 얼림 · 수비용'],
    tornado: ['🌀', '#22c870', '돌며 돌진 · 부딪힌 수비수 날림'], magnet: ['🧲', '#a24dff', '4.5m 안의 공을 끌어옴 · 공 없을 때'], fire: ['🔥', '#ff3d1a', '6초간 초록 넓게 · 초록이면 성공(페이더웨이는 92%)'] };
  const STYLE_NAME = { shooter: '슈터', slasher: '돌파', lockdown: '수비', big: '빅맨', trickster: '트릭스터' };
  const STYLE_HINT = {
    shooter: '원 밖에서 점프 슛을 노려요. 바짝 붙어 슛 견제, 점프에 맞춰 블록.',
    slasher: '대시로 파고들어 덩크해요. 골밑 길을 막고 덩크 점프에 블록.',
    lockdown: '스틸·블록을 노려요. 펌프 페이크로 띄우고, 대시·크로스오버로 스틸을 피하세요.',
    big: '블록 반응이 빠르고 리바운드를 잘 잡아요. 펌프 페이크로 먼저 띄우고, 원 밖에서 쏘세요.',
    trickster: '크로스오버·스텝백으로 흔들어요. 섣불리 손 뻗지 말고 슛 타이밍에 붙으세요.',
  };
  const LEVEL_NAME = new Proxy({}, { get: (o, k) => (BB.AI_LEVELS[k] ? BB.AI_LEVELS[k].name : k) });
  const SUPER_UNLOCK_TEXT = { rainbow: 'Lv 8 달성', thunder: '동네 코트 관장', freeze: '네온 시티 관장', tornado: '지역 대회 관장', magnet: 'Lv 18 달성', fire: '챔피언십 관장' };
  let R = null;

  function portraits(root) { (root || document).querySelectorAll('canvas[data-look]').forEach((cv) => R.drawPortrait(cv, cv.dataset.look, +cv.dataset.team, cv.dataset.kit || null, cv.dataset.face || null)); }

  // 선수 고르기 버튼들. opts: { all, selected, onPick, onBuy, coins }
  function charPicker(box, opts) {
    const d = BB.Career.load();
    box.innerHTML = '';
    for (const key of R.ROSTER) {
      const owned = opts.all || d.chars.indexOf(key) >= 0;
      const b = document.createElement('button');
      b.className = 'ch' + (key === opts.selected ? ' on' : '') + (owned ? '' : ' locked');
      if (!owned) b.title = '커리어에서 이 선수를 이기면 해금 · 코인으로도 살 수 있어요';
      const lockTxt = owned ? '' : `<span class="lock">🔒 ${BB.Career.CHAR_PRICE}코인</span>`;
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

  // 유니폼 고르기. opts: { all, selected, onPick, onBuy(있으면 잠긴 것도 가격과 함께 표시) }
  function kitPicker(box, opts) {
    const d = BB.Career.load();
    box.innerHTML = '';
    for (const key of Object.keys(BB.KITS)) {
      const K = BB.KITS[key], owned = opts.all || d.kits.indexOf(key) >= 0, price = BB.Career.KIT_PRICE[key];
      if (!owned && !opts.onBuy) continue;
      const T = K.main ? K : R.TEAMS[0];
      const b = document.createElement('button');
      b.className = 'kit' + (key === opts.selected ? ' on' : '') + (owned ? '' : ' locked');
      const tail = owned ? '' : price == null ? ` <small>🔒 ${key === 'blaze' ? '하드 ' : ''}월드 투어 우승</small>` : ` <small>${price}코인</small>`;
      b.innerHTML = `<i style="--a:${T.main};--b:${T.trim}"></i>${esc(K.name)}${tail}`;
      b.addEventListener('click', () => { if (owned) opts.onPick(key); else if (opts.onBuy && price != null) opts.onBuy(key); });
      box.appendChild(b);
    }
  }

  // 커리어 화면(도장 지도·랭크·미션·출석·상점·장비·기록)은 careerui.js

  BB.Screens = { init: (renderer) => { R = renderer; }, getR: () => R, portraits, charPicker, superPicker, kitPicker, STYLE_NAME, STYLE_HINT, LEVEL_NAME, SUPER_ICON, esc };
})();

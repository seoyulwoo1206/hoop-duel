// 솔로 커리어: 리그·상대·보상·레벨·해금·능력 카드·경기 목표·도전 과제·저장 (화면과 분리된 로직)
// 설계 원칙
//  - 성장은 '수치'가 아니라 '선택지'를 늘린다: 능력 카드(덩크 거리, 대시 빈도, 블록 방향 등), 특수기, 선수.
//    슛 게이지 속도·초록 폭·이동 속도 같은 조작감 수치는 레벨과 상관없이 항상 같다.
//  - 상대는 능력치가 아니라 스타일(슈터·돌파·수비)·난이도·능력 카드 조합이 달라 공략법이 다르다.
//  - 져도 기본 경험치와 달성한 목표 보상은 받는다. 이미 이긴 쉬운 상대를 반복하면 보상이 줄어,
//    아무 상대나 반복하는 것보다 다음 상대에 도전하고 경기 목표를 노리는 편이 효율적이다.
window.BB = window.BB || {};
(function () {
  const KEY = 'hd_career_v1';

  const LEAGUES = [
    { id: 'street', name: '동네 코트', desc: '길거리 농구의 시작. 세 명을 꺾으면 시티 리그로.',
      reward: { coins: 100, unlockSuper: 'thunder' },
      opps: [
        { id: 's1', char: 'tae', style: 'slasher', level: 'easy', perks: [], title: '동네 형' },
        { id: 's2', char: 'yuna', style: 'shooter', level: 'easy', perks: [], title: '놀이터 저격수' },
        { id: 's3', char: 'kofi', style: 'lockdown', level: 'easy', perks: ['pickpocket'], title: '코트 주인', boss: true },
      ] },
    { id: 'city', name: '시티 리그', desc: '능력 카드를 쓰는 상대가 나온다. 상대 카드를 보고 공략하자.',
      reward: { coins: 150, unlockSuper: 'freeze' },
      opps: [
        { id: 'c1', char: 'ray', style: 'shooter', level: 'normal', perks: ['clutch'], title: '장거리 포' },
        { id: 'c2', char: 'leo', style: 'slasher', level: 'normal', perks: ['quickstep'], title: '스텝 마스터' },
        { id: 'c3', char: 'max', style: 'lockdown', level: 'normal', perks: ['pickpocket'], title: '손이 빠른 녀석' },
        { id: 'c4', char: 'dre', style: 'slasher', level: 'normal', perks: ['dunker', 'battery'], title: '시티 덩크왕', boss: true },
      ] },
    { id: 'region', name: '지역 대회', desc: '토너먼트. 상대가 정확해지고 카드 조합을 쓴다.',
      reward: { coins: 150 },
      opps: [
        { id: 'r1', char: 'max', style: 'shooter', level: 'hard', perks: ['fake'], title: '8강 · 페이크 슈터' },
        { id: 'r2', char: 'kofi', style: 'lockdown', level: 'hard', perks: ['wall', 'rebound'], title: '4강 · 골밑 장벽' },
        { id: 'r3', char: 'dre', style: 'slasher', level: 'pro', perks: ['dunker', 'ankle'], title: '결승 · 브레이커', boss: true },
      ] },
    { id: 'champ', name: '챔피언십', desc: '최고의 무대. 프로급 상대들, 마지막은 전설.',
      reward: { coins: 400 },
      opps: [
        { id: 'p1', char: 'yuna', style: 'shooter', level: 'pro', perks: ['clutch', 'battery'], title: '클러치 퀸' },
        { id: 'p2', char: 'ray', style: 'lockdown', level: 'pro', perks: ['pickpocket', 'wall'], title: '수비의 신' },
        { id: 'p3', char: 'leo', style: 'slasher', level: 'pro', perks: ['ankle', 'quickstep'], title: '발목 사냥꾼' },
        { id: 'p4', char: 'jun', style: 'shooter', level: 'legend', perks: ['clutch', 'fake', 'battery'], title: '전설의 7번', boss: true },
      ] },
  ];

  const START_CHARS = ['jun', 'yuna', 'tae'];
  const CHAR_PRICE = 250;
  const PERK_PRICE = { battery: 150, quickstep: 200, dunker: 200, wall: 200, pickpocket: 200, rebound: 150, fake: 250, ankle: 300, clutch: 300 };
  const SLOT_LEVELS = [2, 5, 9];            // 이 레벨에 능력 카드 칸이 하나씩 열림
  const SUPER_UNLOCK_LEVEL = { rainbow: 3 }; // 나머지 특수기는 리그 승급으로
  const MAX_LEVEL = 20;
  const xpNeed = (lv) => 100 + 50 * (lv - 1);

  // 경기 목표
  const GOALS = {
    perfect3: { t: '퍼펙트 슛 3번', ok: (m) => m.perfect >= 3 },
    dunk2: { t: '덩크 2번', ok: (m) => m.dunks >= 2 },
    three2: { t: '3점 슛 2개', ok: (m) => m.threes >= 2 },
    block2: { t: '블록 2번', ok: (m) => m.blocks >= 2 },
    steal2: { t: '스틸 2번', ok: (m) => m.steals >= 2 },
    hold10: { t: '상대를 10점 이하로 막기', ok: (m) => m.allowed <= 10 },
    nosteal: { t: '한 번도 공을 안 뺏기기', ok: (m) => m.stolen === 0 },
    ankle1: { t: '대시·크로스오버로 스틸 피하기', ok: (m) => m.ankles >= 1 },
    superScore: { t: '특수기로 득점', ok: (m) => m.superScore >= 1 },
    score16: { t: '16점 이상 넣기', ok: (m) => m.points >= 16 },
    fake2: { t: '펌프 페이크 2번 쓰기', ok: (m) => m.fakes >= 2 },
  };
  // 상대 스타일마다 그 상대를 공략하는 목표를 하나씩 넣는다
  const STYLE_GOALS = { shooter: ['hold10', 'block2'], slasher: ['block2', 'steal2'], lockdown: ['nosteal', 'ankle1', 'fake2'] };
  const GENERAL_GOALS = ['perfect3', 'dunk2', 'three2', 'superScore', 'score16', 'steal2', 'block2'];

  // 누적 도전 과제
  const ACH = [
    { id: 'win1', t: '첫 승리', c: (st) => st.wins >= 1, coins: 30 },
    { id: 'win10', t: '10승', c: (st) => st.wins >= 10, coins: 70 },
    { id: 'win30', t: '30승', c: (st) => st.wins >= 30, coins: 150 },
    { id: 'streak3', t: '3연승', c: (st) => st.bestStreak >= 3, coins: 50 },
    { id: 'streak5', t: '5연승', c: (st) => st.bestStreak >= 5, coins: 90 },
    { id: 'perfect50', t: '퍼펙트 슛 50번', c: (st) => st.perfect >= 50, coins: 70 },
    { id: 'dunk30', t: '덩크 30번', c: (st) => st.dunks >= 30, coins: 70 },
    { id: 'three25', t: '3점 슛 25개', c: (st) => st.threes >= 25, coins: 70 },
    { id: 'block20', t: '블록 20번', c: (st) => st.blocks >= 20, coins: 70 },
    { id: 'steal20', t: '스틸 20번', c: (st) => st.steals >= 20, coins: 70 },
    { id: 'super10', t: '특수기로 10번 득점', c: (st) => st.superScore >= 10, coins: 90 },
    { id: 'goals30', t: '경기 목표 30개 달성', c: (st) => st.goals >= 30, coins: 120 },
    { id: 'chars6', t: '선수 6명 모으기', c: (st, d) => d.chars.length >= 6, coins: 90 },
    { id: 'league1', t: '시티 리그 진출', c: (st, d) => d.league >= 1, coins: 0 },
    { id: 'league2', t: '지역 대회 진출', c: (st, d) => d.league >= 2, coins: 0 },
    { id: 'league3', t: '챔피언십 진출', c: (st, d) => d.league >= 3, coins: 0 },
    { id: 'champion', t: '챔피언', c: (st, d) => d.champion, coins: 300 },
  ];

  function fresh() {
    return {
      v: 1, xp: 0, level: 1, coins: 0, league: 0, champion: false, cleared: {}, matchNo: 0,
      chars: START_CHARS.slice(), supers: ['meteor'], perks: [], equipped: [],
      char: 'jun', superKind: 'meteor',
      stats: { games: 0, wins: 0, losses: 0, points: 0, allowed: 0, perfect: 0, dunks: 0, threes: 0, blocks: 0, steals: 0, superScore: 0, goals: 0, streak: 0, bestStreak: 0 },
      ach: {},
    };
  }
  let D = null;
  function load() {
    if (D) return D;
    try { const raw = localStorage.getItem(KEY); D = raw ? Object.assign(fresh(), JSON.parse(raw)) : fresh(); } catch (e) { D = fresh(); }
    D.stats = Object.assign(fresh().stats, D.stats);
    return D;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); return true; } catch (e) { return false; } }
  function reset() { D = fresh(); save(); return D; }

  const slots = (lv) => SLOT_LEVELS.filter((l) => lv >= l).length;
  function allOpps() { const out = []; LEAGUES.forEach((L, li) => L.opps.forEach((o, oi) => out.push(Object.assign({ li, oi, league: L }, o)))); return out; }
  function oppById(id) { return allOpps().find((o) => o.id === id); }
  // 상대 상태: locked / next / cleared
  function oppStatus(o) {
    const d = load();
    if (d.cleared[o.id]) return 'cleared';
    if (o.li > d.league) return 'locked';
    const L = LEAGUES[o.li];
    for (let k = 0; k < o.oi; k++) if (!d.cleared[L.opps[k].id]) return 'locked';
    return 'next';
  }

  // 결정적 난수(경기 번호 + 상대)로 목표 3개
  function goalsFor(o) {
    const d = load();
    let h = 2166136261; for (const c of o.id + ':' + d.matchNo) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    const rnd = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; };
    const sg = STYLE_GOALS[o.style] || [];
    const out = [sg[Math.floor(rnd() * sg.length)]];
    const pool = GENERAL_GOALS.filter((k) => out.indexOf(k) < 0);
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    return out;
  }

  // 경기 설정(sim·AI에 넘길 값)
  function matchSetup(o) {
    const d = load();
    return {
      supers: [d.superKind, BB.AI_STYLES[o.style].superKind],
      perks: [d.equipped.slice(0, slots(d.level)), o.perks.slice()],
      looks: [d.char, o.char !== d.char ? o.char : ['tae', 'jun', 'yuna', 'kofi'].find((k) => k !== d.char)],
      level: o.level, style: o.style, goals: goalsFor(o),
    };
  }

  // 경기 기록(이벤트로 집계). me = 내 팀 번호
  function newMatchStats() { return { perfect: 0, dunks: 0, threes: 0, blocks: 0, steals: 0, stolen: 0, ankles: 0, superScore: 0, fakes: 0, points: 0, allowed: 0, won: false }; }
  function countEvents(m, events, me) {
    for (const e of events) {
      if (e.type === 'shot' && e.who === me && e.grade === 'perfect') m.perfect++;
      else if (e.type === 'score') {
        if (e.team === me) { if (e.dunk) m.dunks++; if (e.pts === 3) m.threes++; if (e.super) m.superScore++; }
      } else if (e.type === 'block' && e.who === me) m.blocks++;
      else if (e.type === 'steal') { if (e.who === me) m.steals++; else m.stolen++; }
      else if (e.type === 'ankle' && e.by === me) m.ankles++;
      else if (e.type === 'fake' && e.who === me) m.fakes++;
    }
  }

  // 경기 결과 반영 → 보상 보고서
  function finish(o, m, goalKeys) {
    const d = load();
    const rep = { lines: [], goals: [], xp: 0, coins: 0, levelUps: [], unlocks: [], achievements: [], promoted: null, firstWin: false };
    const won = m.won;
    const times = d.cleared[o.id] || 0;
    // 이미 이긴 상대를 반복하면 기본 보상이 줄어든다(목표 보상은 그대로)
    const repeatK = won && times >= 3 ? 0.3 : times >= 1 ? 0.5 : 1;
    let xp = 0, coins = 0;
    const add = (label, x, c) => { xp += x; coins += c; rep.lines.push({ label, xp: x, coins: c }); };
    add('경기 완료', Math.round(40 * repeatK), Math.round(10 * repeatK));
    if (won) add('승리', Math.round(45 * repeatK), Math.round(25 * repeatK));
    const play = Math.min(45, m.perfect * 3 + m.dunks * 3 + m.threes * 4 + m.blocks * 4 + m.steals * 3);
    if (play > 0) add('좋은 플레이', Math.round(play * repeatK), 0);
    for (const k of goalKeys) {
      const ok = GOALS[k].ok(m);
      rep.goals.push({ key: k, t: GOALS[k].t, ok });
      if (ok) { add('목표: ' + GOALS[k].t, 25, 15); d.stats.goals++; }
    }
    if (won && times === 0) { add('첫 승리 보너스', 30, 60); rep.firstWin = true; }
    if (repeatK < 1) rep.lines.push({ label: `이미 이긴 상대라 기본 보상 ×${repeatK}`, xp: 0, coins: 0, note: true });
    // 기록
    const st = d.stats;
    st.games++; if (won) { st.wins++; st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak); } else { st.losses++; st.streak = 0; }
    st.points += m.points; st.allowed += m.allowed; st.perfect += m.perfect; st.dunks += m.dunks; st.threes += m.threes;
    st.blocks += m.blocks; st.steals += m.steals; st.superScore += m.superScore;
    d.matchNo++;
    if (won) {
      d.cleared[o.id] = times + 1;
      if (d.chars.indexOf(o.char) < 0) { d.chars.push(o.char); rep.unlocks.push(`선수 해금: ${BB.CHAR_NAMES ? BB.CHAR_NAMES[o.char] : o.char}`); }
      // 리그 승급
      const L = LEAGUES[o.li];
      if (o.li === d.league && L.opps.every((q) => d.cleared[q.id])) {
        if (L.reward.coins) { coins += L.reward.coins; rep.lines.push({ label: `${L.name} 우승`, xp: 0, coins: L.reward.coins }); }
        if (L.reward.unlockSuper && d.supers.indexOf(L.reward.unlockSuper) < 0) { d.supers.push(L.reward.unlockSuper); rep.unlocks.push(`특수기 해금: ${BB.SUPERS[L.reward.unlockSuper].name}`); }
        if (d.league < LEAGUES.length - 1) { d.league++; rep.promoted = LEAGUES[d.league].name; }
        else { d.champion = true; rep.promoted = '챔피언!'; }
      }
    }
    // 경험치·레벨
    d.coins += coins; rep.xp = xp; rep.coins = coins;
    d.xp += xp;
    while (d.level < MAX_LEVEL && d.xp >= xpNeed(d.level)) {
      d.xp -= xpNeed(d.level); d.level++;
      d.coins += 25; rep.levelUps.push(d.level);
      if (SLOT_LEVELS.indexOf(d.level) >= 0) rep.unlocks.push(`능력 카드 칸 +1 (총 ${slots(d.level)}칸)`);
      for (const [k, lv] of Object.entries(SUPER_UNLOCK_LEVEL)) if (lv === d.level && d.supers.indexOf(k) < 0) { d.supers.push(k); rep.unlocks.push(`특수기 해금: ${BB.SUPERS[k].name}`); }
    }
    if (d.level >= MAX_LEVEL) d.xp = Math.min(d.xp, xpNeed(MAX_LEVEL));
    // 도전 과제
    for (const a of ACH) if (!d.ach[a.id] && a.c(st, d)) { d.ach[a.id] = true; d.coins += a.coins; rep.achievements.push(a); }
    save();
    return rep;
  }

  // 상점·장착
  function buyChar(k) { const d = load(); if (d.chars.indexOf(k) >= 0 || d.coins < CHAR_PRICE) return false; d.coins -= CHAR_PRICE; d.chars.push(k); checkAch(); save(); return true; }
  function buyPerk(k) { const d = load(); const pr = PERK_PRICE[k]; if (!pr || d.perks.indexOf(k) >= 0 || d.coins < pr) return false; d.coins -= pr; d.perks.push(k); save(); return true; }
  function toggleEquip(k) {
    const d = load(); if (d.perks.indexOf(k) < 0) return false;
    const i = d.equipped.indexOf(k);
    if (i >= 0) d.equipped.splice(i, 1); else { if (d.equipped.length >= slots(d.level)) return false; d.equipped.push(k); }
    save(); return true;
  }
  function setChar(k) { const d = load(); if (d.chars.indexOf(k) < 0) return false; d.char = k; save(); return true; }
  function setSuper(k) { const d = load(); if (d.supers.indexOf(k) < 0) return false; d.superKind = k; save(); return true; }
  function checkAch() { const d = load(); for (const a of ACH) if (!d.ach[a.id] && a.c(d.stats, d)) { d.ach[a.id] = true; d.coins += a.coins; } }

  BB.Career = {
    LEAGUES, GOALS, ACH, PERK_PRICE, CHAR_PRICE, SLOT_LEVELS, SUPER_UNLOCK_LEVEL, START_CHARS,
    load, save, reset, xpNeed, slots, allOpps, oppById, oppStatus, goalsFor, matchSetup,
    newMatchStats, countEvents, finish, buyChar, buyPerk, toggleEquip, setChar, setSuper,
    _set: (d) => { D = d; }, // 검사용
  };
})();

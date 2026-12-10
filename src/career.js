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
        { id: 'c5', char: 'mina', style: 'trickster', level: 'normal', perks: ['ankle'], title: '골목 마술사' },
        { id: 'c4', char: 'dre', style: 'slasher', level: 'normal', perks: ['dunker', 'battery'], title: '시티 덩크왕', boss: true },
      ] },
    { id: 'region', name: '지역 대회', desc: '토너먼트. 상대가 정확해지고 카드 조합을 쓴다.',
      reward: { coins: 150, unlockSuper: 'tornado' },
      opps: [
        { id: 'r1', char: 'max', style: 'shooter', level: 'hard', perks: ['fake'], title: '8강 · 페이크 슈터' },
        { id: 'r2', char: 'kofi', style: 'lockdown', level: 'hard', perks: ['wall', 'rebound'], title: '4강 · 골밑 장벽' },
        { id: 'r4', char: 'sol', style: 'big', level: 'hard', perks: ['putback'], title: '4강 · 골밑 거인' },
        { id: 'r3', char: 'dre', style: 'slasher', level: 'pro', perks: ['dunker', 'ankle'], title: '결승 · 브레이커', boss: true },
      ] },
    { id: 'champ', name: '챔피언십', desc: '최고의 무대. 프로급 상대들, 마지막은 전설.',
      reward: { coins: 400, unlockSuper: 'fire' },
      opps: [
        { id: 'p1', char: 'yuna', style: 'shooter', level: 'pro', perks: ['clutch', 'battery'], title: '클러치 퀸' },
        { id: 'p2', char: 'ray', style: 'lockdown', level: 'pro', perks: ['pickpocket', 'wall'], title: '수비의 신' },
        { id: 'p3', char: 'leo', style: 'slasher', level: 'pro', perks: ['ankle', 'quickstep'], title: '발목 사냥꾼' },
        { id: 'p5', char: 'zion', style: 'trickster', level: 'pro', perks: ['stepback', 'fake'], super: 'fire', title: '불꽃 마술사' },
        { id: 'p4', char: 'jun', style: 'shooter', level: 'legend', perks: ['clutch', 'fake', 'battery'], title: '전설의 7번', boss: true },
      ] },
    { id: 'world', name: '월드 투어', desc: '챔피언의 다음 무대. 전설급 상대들이 새 특수기와 카드 조합을 들고 온다.',
      reward: { coins: 500, unlockKit: 'gold' },
      opps: [
        { id: 'w1', char: 'kai', style: 'slasher', level: 'pro', perks: ['tough', 'quickstep'], super: 'tornado', kit: 'mint', title: '서핑 스피드스터' },
        { id: 'w2', char: 'sol', style: 'big', level: 'legend', perks: ['putback', 'rebound', 'wall'], kit: 'lava', title: '철벽 센터' },
        { id: 'w3', char: 'mina', style: 'trickster', level: 'legend', perks: ['stepback', 'ankle', 'battery'], kit: 'royal', title: '자석 마술사' },
        { id: 'w4', char: 'zion', style: 'shooter', level: 'legend', perks: ['clutch', 'fake', 'tough'], super: 'fire', kit: 'night', title: '월드 챔피언', boss: true },
      ] },
  ];
  const CHAMP_LEAGUE = 3; // 이 리그를 우승하면 '챔피언'

  const START_CHARS = ['jun', 'yuna', 'tae'];
  const CHAR_PRICE = 250;
  const PERK_PRICE = { battery: 150, quickstep: 200, dunker: 200, wall: 200, pickpocket: 200, rebound: 150, fake: 250, ankle: 300, clutch: 300, putback: 250, stepback: 250, tough: 200 };
  // 유니폼(꾸미기): 색만 바뀌고 경기에는 영향 없음. 가격 0 = 처음부터, null = 리그 보상으로만
  const KIT_PRICE = { classic: 0, night: 150, mint: 150, lava: 200, royal: 200, street: 250, gold: null };
  const SLOT_LEVELS = [2, 5, 9];            // 이 레벨에 능력 카드 칸이 하나씩 열림
  const SUPER_UNLOCK_LEVEL = { rainbow: 3, magnet: 7 }; // 나머지 특수기는 리그 우승으로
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
    comeback: { t: '5점 이상 뒤지다가 역전승', ok: (m) => m.won && m.maxDeficit >= 5 },
    super2: { t: '특수기 2번 쓰기', ok: (m) => m.supers >= 2 },
    noBlocked: { t: '블록 한 번도 안 당하기', ok: (m) => m.blocked === 0 },
  };
  // 상대 스타일마다 그 상대를 공략하는 목표를 하나씩 넣는다
  const STYLE_GOALS = { shooter: ['hold10', 'block2'], slasher: ['block2', 'steal2'], lockdown: ['nosteal', 'ankle1', 'fake2'], big: ['three2', 'fake2', 'noBlocked'], trickster: ['nosteal', 'hold10', 'block2'] };
  const GENERAL_GOALS = ['perfect3', 'dunk2', 'three2', 'superScore', 'score16', 'steal2', 'block2', 'super2', 'comeback'];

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
    { id: 'chars12', t: '선수 12명 모두 모으기', c: (st, d) => d.chars.length >= 12, coins: 150 },
    { id: 'supers7', t: '특수기 7개 모두 해금', c: (st, d) => d.supers.length >= 7, coins: 150 },
    { id: 'kits4', t: '유니폼 4벌 모으기', c: (st, d) => d.kits.length >= 4, coins: 80 },
    { id: 'comeback1', t: '역전승(5점 차 이상)', c: (st) => st.comebacks >= 1, coins: 60 },
    { id: 'league1', t: '시티 리그 진출', c: (st, d) => d.league >= 1, coins: 0 },
    { id: 'league2', t: '지역 대회 진출', c: (st, d) => d.league >= 2, coins: 0 },
    { id: 'league3', t: '챔피언십 진출', c: (st, d) => d.league >= 3, coins: 0 },
    { id: 'champion', t: '챔피언', c: (st, d) => d.champion, coins: 300 },
    { id: 'world', t: '월드 투어 정복', c: (st, d) => d.worldChamp, coins: 400 },
  ];

  function fresh() {
    return {
      v: 1, xp: 0, level: 1, coins: 0, league: 0, champion: false, worldChamp: false, cleared: {}, matchNo: 0,
      chars: START_CHARS.slice(), supers: ['meteor'], perks: [], equipped: [], kits: ['classic'], kit: 'classic', leagueDone: {},
      char: 'jun', superKind: 'meteor',
      stats: { games: 0, wins: 0, losses: 0, points: 0, allowed: 0, perfect: 0, dunks: 0, threes: 0, blocks: 0, steals: 0, superScore: 0, goals: 0, streak: 0, bestStreak: 0, comebacks: 0 },
      ach: {},
    };
  }
  let D = null;
  function load() {
    if (D) return D;
    try { const raw = localStorage.getItem(KEY); const o = raw ? JSON.parse(raw) : null; D = Object.assign(fresh(), o && typeof o === 'object' ? o : {}); } catch (e) { D = fresh(); }
    repair(D);
    return D;
  }
  // 저장 값이 깨졌거나 예전 버전이면 고친다(이전 저장에 새로 생긴 해금도 소급)
  function repair(d) {
    const f = fresh();
    d.stats = Object.assign(f.stats, d.stats && typeof d.stats === 'object' ? d.stats : {});
    for (const k of Object.keys(d.stats)) if (!Number.isFinite(d.stats[k]) || d.stats[k] < 0) d.stats[k] = 0;
    for (const k of ['chars', 'supers', 'perks', 'equipped', 'kits']) if (!Array.isArray(d[k])) d[k] = f[k].slice();
    for (const k of ['cleared', 'ach', 'leagueDone']) if (!d[k] || typeof d[k] !== 'object' || Array.isArray(d[k])) d[k] = {};
    for (const k of ['xp', 'coins', 'matchNo']) if (!Number.isFinite(d[k]) || d[k] < 0) d[k] = 0;
    d.level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(d.level) || 1));
    d.league = Math.max(0, Math.min(LEAGUES.length - 1, Math.floor(d.league) || 0));
    if (d.kits.indexOf('classic') < 0) d.kits.unshift('classic');
    if (d.kits.indexOf(d.kit) < 0) d.kit = 'classic';
    if (d.chars.indexOf(d.char) < 0) d.char = d.chars[0] || 'jun';
    if (d.supers.indexOf(d.superKind) < 0) d.superKind = d.supers[0] || 'meteor';
    d.equipped = d.equipped.filter((k, i, a) => d.perks.indexOf(k) >= 0 && a.indexOf(k) === i);
    // 새 리그·특수기가 생기기 전의 저장: 이미 지난 단계의 보상을 준다
    if (d.champion && d.league < CHAMP_LEAGUE + 1) d.league = CHAMP_LEAGUE + 1;
    LEAGUES.forEach((L, li) => { if (li < d.league) d.leagueDone[L.id] = true; });
    if (d.worldChamp) d.leagueDone[LEAGUES[LEAGUES.length - 1].id] = true;
    LEAGUES.forEach((L, li) => { if (li < d.league && L.reward.unlockSuper && d.supers.indexOf(L.reward.unlockSuper) < 0) d.supers.push(L.reward.unlockSuper); });
    for (const [k, lv] of Object.entries(SUPER_UNLOCK_LEVEL)) if (d.level >= lv && d.supers.indexOf(k) < 0) d.supers.push(k);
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
      supers: [d.superKind, o.super || BB.AI_STYLES[o.style].superKind],
      perks: [d.equipped.slice(0, slots(d.level)), o.perks.slice()],
      looks: [d.char, o.char !== d.char ? o.char : ['tae', 'jun', 'yuna', 'kofi'].find((k) => k !== d.char)],
      kits: [d.kit, o.kit && o.kit !== d.kit ? o.kit : null],
      level: o.level, style: o.style, goals: goalsFor(o),
    };
  }

  // 경기 기록(이벤트로 집계). me = 내 팀 번호
  function newMatchStats() { return { perfect: 0, dunks: 0, threes: 0, blocks: 0, blocked: 0, steals: 0, stolen: 0, ankles: 0, superScore: 0, supers: 0, fakes: 0, points: 0, allowed: 0, my: 0, opp: 0, maxDeficit: 0, won: false }; }
  function countEvents(m, events, me) {
    for (const e of events) {
      if (e.type === 'shot' && e.who === me && e.grade === 'perfect') m.perfect++;
      else if (e.type === 'score') {
        if (e.team === me) { m.my += e.pts; if (e.dunk) m.dunks++; if (e.pts === 3) m.threes++; if (e.super) m.superScore++; }
        else m.opp += e.pts;
        m.maxDeficit = Math.max(m.maxDeficit, m.opp - m.my);
      } else if (e.type === 'block') { if (e.who === me) m.blocks++; else m.blocked++; }
      else if (e.type === 'super' && e.who === me) m.supers++;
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
    if (won && m.maxDeficit >= 5) st.comebacks++;
    d.matchNo++;
    if (won) {
      d.cleared[o.id] = times + 1;
      if (d.chars.indexOf(o.char) < 0) { d.chars.push(o.char); rep.unlocks.push(`선수 해금: ${BB.CHAR_NAMES ? BB.CHAR_NAMES[o.char] : o.char}`); }
      // 리그 승급
      const L = LEAGUES[o.li];
      // [버그 수정] 리그 우승 보상은 한 번만(마지막 리그는 승급할 곳이 없어 이길 때마다 다시 받던 문제)
      if (!d.leagueDone[L.id] && L.opps.every((q) => d.cleared[q.id])) {
        d.leagueDone[L.id] = true;
        if (L.reward.coins) { coins += L.reward.coins; rep.lines.push({ label: `${L.name} 우승`, xp: 0, coins: L.reward.coins }); }
        if (L.reward.unlockSuper && d.supers.indexOf(L.reward.unlockSuper) < 0) { d.supers.push(L.reward.unlockSuper); rep.unlocks.push(`특수기 해금: ${BB.SUPERS[L.reward.unlockSuper].name}`); }
        if (L.reward.unlockKit && d.kits.indexOf(L.reward.unlockKit) < 0) { d.kits.push(L.reward.unlockKit); rep.unlocks.push(`유니폼 해금: ${KIT_NAME(L.reward.unlockKit)}`); }
        if (o.li === CHAMP_LEAGUE) d.champion = true;
        if (o.li === LEAGUES.length - 1) d.worldChamp = true;
        if (o.li === LEAGUES.length - 1) rep.promoted = '월드 챔피언!';
        else if (o.li === d.league) { d.league++; rep.promoted = (o.li === CHAMP_LEAGUE ? '챔피언! → ' : '') + LEAGUES[d.league].name; }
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
  function buyChar(k) { const d = load(); if ((BB.CHAR_NAMES && !BB.CHAR_NAMES[k]) || d.chars.indexOf(k) >= 0 || d.coins < CHAR_PRICE) return false; d.coins -= CHAR_PRICE; d.chars.push(k); checkAch(); save(); return true; }
  function buyPerk(k) { const d = load(); const pr = PERK_PRICE[k]; if (!pr || d.perks.indexOf(k) >= 0 || d.coins < pr) return false; d.coins -= pr; d.perks.push(k); save(); return true; }
  function toggleEquip(k) {
    const d = load(); if (d.perks.indexOf(k) < 0) return false;
    const i = d.equipped.indexOf(k);
    if (i >= 0) d.equipped.splice(i, 1); else { if (d.equipped.length >= slots(d.level)) return false; d.equipped.push(k); }
    save(); return true;
  }
  function setChar(k) { const d = load(); if (d.chars.indexOf(k) < 0) return false; d.char = k; save(); return true; }
  const KIT_NAME = (k) => (BB.KITS && BB.KITS[k] ? BB.KITS[k].name : k);
  function buyKit(k) { const d = load(); const pr = KIT_PRICE[k]; if (pr == null || d.kits.indexOf(k) >= 0 || d.coins < pr) return false; d.coins -= pr; d.kits.push(k); checkAch(); save(); return true; }
  function setKit(k) { const d = load(); if (d.kits.indexOf(k) < 0) return false; d.kit = k; save(); return true; }
  function setSuper(k) { const d = load(); if (d.supers.indexOf(k) < 0) return false; d.superKind = k; save(); return true; }
  function checkAch() { const d = load(); for (const a of ACH) if (!d.ach[a.id] && a.c(d.stats, d)) { d.ach[a.id] = true; d.coins += a.coins; } }

  BB.Career = {
    LEAGUES, GOALS, ACH, PERK_PRICE, KIT_PRICE, CHAR_PRICE, SLOT_LEVELS, SUPER_UNLOCK_LEVEL, START_CHARS, CHAMP_LEAGUE,
    load, save, reset, xpNeed, slots, allOpps, oppById, oppStatus, goalsFor, matchSetup,
    newMatchStats, countEvents, finish, buyChar, buyPerk, buyKit, setKit, toggleEquip, setChar, setSuper,
    _set: (d) => { D = d; }, // 검사용
  };
})();

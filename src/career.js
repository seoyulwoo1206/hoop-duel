// 솔로 커리어 v2: 도장깨기 지도·별·랭크 리그·데일리 미션·미션·출석·상점·아이템·레벨 (화면과 분리된 로직)
// 설계 원칙
//  - 성장은 '수치'가 아니라 '선택지'를 늘린다: 능력 카드, 특수기, 선수, 아이템(액티브 스킬).
//    슛 게이지 속도·초록 폭·이동 속도 같은 조작감 수치는 레벨과 상관없이 항상 같다.
//  - [사용자 피드백 2026-12-16] "커리어가 단순하고 MAX를 쉽게 찍는다" → 단계를 잘게 나누고(도장 30곳·별·랭크 디비전),
//    레벨은 천천히(최고 Lv 50), 매일 할 거리(데일리 미션·출석)와 오래 할 거리(미션 단계·랭크)를 둔다.
//  - 져도 기본 보상과 달성한 목표·미션 진행은 받는다. 같은 도장을 반복하면 보상이 줄고, 별·데일리·랭크가
//    더 효율적이라 아무 상대나 반복하는 것이 가장 좋은 방법이 되지 않게 했다.
//  - 아이템은 토큰으로 사고 레벨을 올리면 충전만 빨라진다(효과 크기는 같음). 친선전(빠른 경기·온라인)은 제한 없음.
window.BB = window.BB || {};
(function () {
  const KEY = 'hd_career_v2', OLD_KEY = 'hd_career_v1';

  // ── 도장 지도: 지역(장) 8곳 × 도장 7곳(마지막은 관장) ──────────────
  // 관장에게 도전하려면 그 지역에서 별을 BOSS_STARS개 모아야 한다. 관장을 이기면 다음 지역이 열린다.
  const BOSS_STARS = 10;
  // [사용자 피드백 2026-12-17] "커리어 좀 더 많이 + 스토리 형식" → 지역 8곳 × 도장 7곳(마지막은 관장), 장마다 이야기(story.js)
  //  도장 id는 저장과 이어지도록 n(예전 번호)을 그대로 쓴다. 새로 넣은 도장은 6·7번, 새 지역은 1~7번(관장 7번).
  const CHAPTERS = [
    { id: 'street', name: '동네 코트', arena: 'street', icon: '🏘️', desc: '7번 코트에서 시작하는 길거리 농구. 놀이터와 골목의 고수들.',
      reward: { coins: 120, tokens: 3, super: 'thunder' },
      stages: [
        { n: 1, char: 'tae', style: 'slasher', level: 'rookie', title: '놀이터 꼬마' },
        { n: 2, char: 'yuna', style: 'shooter', level: 'rookie', title: '줄넘기 저격수' },
        { n: 3, char: 'ray', style: 'lockdown', level: 'easy', title: '골목 수비수' },
        { n: 4, char: 'leo', style: 'trickster', level: 'easy', title: '편의점 앞 마술사' },
        { n: 6, char: 'max', style: 'shooter', level: 'easy', title: '이사 온 슈터' },
        { n: 7, char: 'dre', style: 'slasher', level: 'easy', perks: ['quickstep'], title: '배달 덩커' },
        { n: 5, char: 'kofi', style: 'lockdown', level: 'easy', perks: ['pickpocket'], title: '동네 관장 코피', boss: true },
      ] },
    { id: 'school', name: '학교 체육관', arena: 'school', icon: '🏫', desc: '교내 리그. 기본기 탄탄한 농구부와 각 동아리 에이스들.',
      reward: { coins: 140, tokens: 3, perk: 'quickstep' },
      stages: [
        { n: 1, char: 'tae', style: 'big', level: 'easy', perks: ['rebound'], title: '농구부 막내' },
        { n: 2, char: 'yuna', style: 'shooter', level: 'easy', perks: ['clutch'], title: '방송부 저격수' },
        { n: 3, char: 'kai', style: 'slasher', level: 'easy', title: '육상부 에이스' },
        { n: 4, char: 'mina', style: 'trickster', level: 'normal', title: '댄스부 마술사' },
        { n: 5, char: 'max', style: 'shooter', level: 'normal', perks: ['fake'], title: '전학생 슈터' },
        { n: 6, char: 'ray', style: 'lockdown', level: 'normal', perks: ['pickpocket'], title: '농구부 부주장' },
        { n: 7, char: 'sol', style: 'big', level: 'normal', perks: ['putback', 'wall'], item: 'pad', title: '농구부 주장 솔', boss: true },
      ] },
    { id: 'city', name: '네온 시티', arena: 'city', icon: '🏙️', desc: '밤거리 리그. 능력 카드를 쓰는 상대가 나온다.',
      reward: { coins: 160, tokens: 4, super: 'freeze' },
      stages: [
        { n: 1, char: 'max', style: 'shooter', level: 'easy', perks: ['clutch'], title: '네온 슈터' },
        { n: 2, char: 'dre', style: 'slasher', level: 'normal', title: '지하철 덩커' },
        { n: 3, char: 'mina', style: 'trickster', level: 'normal', perks: ['ankle'], title: '골목 마술사' },
        { n: 4, char: 'ray', style: 'lockdown', level: 'normal', perks: ['pickpocket'], title: '손이 빠른 녀석' },
        { n: 6, char: 'leo', style: 'slasher', level: 'normal', perks: ['quickstep'], item: 'shoes', title: '오토바이 배달왕' },
        { n: 7, char: 'zion', style: 'trickster', level: 'normal', perks: ['stepback'], title: '후드 쓴 녀석' },
        { n: 5, char: 'dre', style: 'slasher', level: 'normal', perks: ['dunker', 'battery'], item: 'shoes', title: '시티 관장 드레', boss: true },
      ] },
    { id: 'region', name: '지역 대회', arena: 'region', icon: '🏆', desc: '체육관 토너먼트. 상대가 아이템을 쓰기 시작한다.',
      reward: { coins: 200, tokens: 5, super: 'tornado' },
      stages: [
        { n: 6, char: 'yuna', style: 'shooter', level: 'normal', perks: ['battery'], title: '예선 · 3점 대회 우승자' },
        { n: 7, char: 'kai', style: 'slasher', level: 'hard', perks: ['quickstep'], title: '예선 결승 · 질주 본능' },
        { n: 1, char: 'sol', style: 'big', level: 'normal', perks: ['putback'], title: '16강 · 골밑 신입' },
        { n: 2, char: 'max', style: 'shooter', level: 'hard', perks: ['fake'], title: '8강 · 페이크 슈터' },
        { n: 3, char: 'kofi', style: 'lockdown', level: 'hard', perks: ['wall', 'rebound'], item: 'glove', title: '4강 · 골밑 장벽' },
        { n: 4, char: 'zion', style: 'trickster', level: 'hard', perks: ['stepback'], title: '결승 · 스텝백 장인' },
        { n: 5, char: 'leo', style: 'slasher', level: 'hard', perks: ['dunker', 'ankle'], item: 'spring', title: '지역 관장 레오', boss: true },
      ] },
    { id: 'beach', name: '해변 컵', arena: 'beach', icon: '🏖️', desc: '파도 옆 모래 코트. 아이템 싸움이 치열하다.',
      reward: { coins: 230, tokens: 5, perk: 'ankle' },
      stages: [
        { n: 1, char: 'ray', style: 'lockdown', level: 'hard', perks: ['pickpocket'], item: 'glove', title: '라이프가드' },
        { n: 2, char: 'yuna', style: 'shooter', level: 'hard', perks: ['clutch'], item: 'scope', title: '노을 저격수' },
        { n: 3, char: 'dre', style: 'slasher', level: 'hard', perks: ['dunker'], item: 'spring', title: '모래밭 덩커' },
        { n: 4, char: 'mina', style: 'trickster', level: 'hard', perks: ['ankle'], item: 'wax', title: '파도 스텝' },
        { n: 5, char: 'sol', style: 'big', level: 'hard', perks: ['putback', 'rebound'], item: 'pad', title: '구조대 센터' },
        { n: 6, char: 'max', style: 'shooter', level: 'hard', perks: ['fake', 'clutch'], item: 'scope', title: '선글라스 슈터' },
        { n: 7, char: 'kai', style: 'slasher', level: 'pro', perks: ['quickstep', 'tough'], item: 'shoes', super: 'thunder', title: '해변의 왕 카이', boss: true },
      ] },
    { id: 'nation', name: '전국 대회', arena: 'nation', icon: '🏟️', desc: '돔 스타디움. 카드·아이템 조합이 본격적이다.',
      reward: { coins: 260, tokens: 6, kit: 'royal' },
      stages: [
        { n: 1, char: 'kai', style: 'slasher', level: 'hard', perks: ['tough', 'quickstep'], item: 'shoes', title: '서핑 스피드스터' },
        { n: 2, char: 'yuna', style: 'shooter', level: 'hard', perks: ['clutch', 'battery'], item: 'scope', title: '클러치 퀸' },
        { n: 3, char: 'sol', style: 'big', level: 'hard', perks: ['putback', 'wall'], item: 'pad', title: '철벽 센터' },
        { n: 4, char: 'ray', style: 'lockdown', level: 'hard', perks: ['pickpocket', 'wall'], item: 'wax', title: '수비의 신' },
        { n: 6, char: 'leo', style: 'slasher', level: 'pro', perks: ['dunker', 'ankle'], item: 'spring', title: '지역 대표 레오' },
        { n: 7, char: 'zion', style: 'trickster', level: 'pro', perks: ['stepback', 'fake'], item: 'scope', title: 'AXIS 에이스 시온' },
        { n: 5, char: 'mina', style: 'trickster', level: 'pro', perks: ['stepback', 'ankle'], item: 'megaphone', super: 'magnet', title: '전국 관장 미나', boss: true },
      ] },
    { id: 'champ', name: '챔피언십', arena: 'champ', icon: '🥇', desc: '최고의 무대. 프로급 상대들, 마지막은 전설.',
      reward: { coins: 400, tokens: 8, super: 'fire' },
      stages: [
        { n: 1, char: 'dre', style: 'slasher', level: 'pro', perks: ['dunker', 'quickstep'], item: 'spring', title: '덩크왕' },
        { n: 2, char: 'zion', style: 'trickster', level: 'pro', perks: ['stepback', 'fake'], item: 'scope', super: 'fire', title: '불꽃 마술사' },
        { n: 3, char: 'kofi', style: 'lockdown', level: 'pro', perks: ['pickpocket', 'tough'], item: 'glove', title: '스틸 머신' },
        { n: 4, char: 'max', style: 'shooter', level: 'pro', perks: ['clutch', 'fake'], item: 'scope', title: '장거리 포' },
        { n: 6, char: 'sol', style: 'big', level: 'pro', perks: ['putback', 'wall', 'rebound'], item: 'pad', title: '골밑의 산' },
        { n: 7, char: 'yuna', style: 'shooter', level: 'pro', perks: ['clutch', 'battery'], item: 'scope', title: '무결점 슈터' },
        { n: 5, char: 'jun', style: 'shooter', level: 'legend', perks: ['clutch', 'fake', 'battery'], item: 'battery', title: '전설의 7번 준호', boss: true },
      ] },
    { id: 'world', name: '월드 투어', arena: 'world', icon: '🌍', desc: '챔피언의 다음 무대. 전설급 상대들이 모든 것을 쓴다.',
      reward: { coins: 600, tokens: 12, kit: 'gold' },
      stages: [
        { n: 1, char: 'kai', style: 'slasher', level: 'legend', perks: ['tough', 'quickstep'], super: 'tornado', item: 'shoes', kit: 'mint', title: '월드 스피드스터' },
        { n: 2, char: 'sol', style: 'big', level: 'legend', perks: ['putback', 'rebound', 'wall'], item: 'pad', kit: 'lava', title: '월드 센터' },
        { n: 3, char: 'mina', style: 'trickster', level: 'legend', perks: ['stepback', 'ankle', 'battery'], super: 'magnet', item: 'wax', kit: 'royal', title: '자석 마술사' },
        { n: 4, char: 'leo', style: 'slasher', level: 'legend', perks: ['dunker', 'ankle', 'tough'], item: 'spring', kit: 'street', title: '발목 사냥꾼' },
        { n: 6, char: 'dre', style: 'slasher', level: 'legend', perks: ['dunker', 'tough', 'quickstep'], item: 'spring', kit: 'lava', title: '하늘을 나는 드레' },
        { n: 7, char: 'max', style: 'shooter', level: 'legend', perks: ['clutch', 'fake', 'battery'], item: 'scope', kit: 'night', title: '월드 3점왕 맥스' },
        { n: 5, char: 'zion', style: 'shooter', level: 'genius', perks: ['clutch', 'fake', 'tough'], super: 'fire', item: 'scope', kit: 'night', title: '월드 챔피언 시온(학습형)', boss: true },
      ] },
  ];
  CHAPTERS.forEach((ch, ci) => ch.stages.forEach((st, si) => Object.assign(st, { id: `${ch.id}-${st.n}`, ci, si, perks: st.perks || [] })));
  const ALL_STAGES = [].concat(...CHAPTERS.map((c) => c.stages));
  const stageById = (id) => ALL_STAGES.find((s) => s.id === id);
  const ITEM_LV_OPP = (lv) => ({ rookie: 1, easy: 1, normal: 1, hard: 2, pro: 2, legend: 3, genius: 3 }[lv] || 1);

  // ── 레벨(천천히) ─────────────────────────────────────
  const MAX_LEVEL = 50;
  const xpNeed = (lv) => 200 + 30 * (lv - 1);              // Lv1→2: 200, Lv49→50: 1640 (합계 약 4만5천 = 꾸준히 400판 이상)
  const SLOT_LEVELS = [3, 12, 25];                          // 능력 카드 칸
  const SUPER_UNLOCK_LEVEL = { rainbow: 8, magnet: 18 };    // 나머지 특수기는 관장 보상
  const RANK_LEVEL = 5;                                     // 랭크 리그가 열리는 레벨

  // ── 가격 ───────────────────────────────────────────
  const START_CHARS = ['jun', 'yuna', 'tae'];
  const CHAR_PRICE = 300;
  const PERK_PRICE = { battery: 150, quickstep: 200, dunker: 200, wall: 200, pickpocket: 200, rebound: 150, fake: 250, ankle: 300, clutch: 300, putback: 250, stepback: 250, tough: 200 };
  const KIT_PRICE = { classic: 0, night: 150, mint: 150, lava: 200, royal: 200, street: 250, gold: null };
  // 아이템: 토큰으로 사고(Lv1), 토큰으로 레벨 올림(충전 시간만 짧아짐)
  const ITEM_PRICE = { shoes: 0, scope: 14, glove: 12, pad: 14, spring: 12, battery: 16, wax: 16, megaphone: 10 };
  const ITEM_UP = [0, 15, 25]; // Lv2로 15, Lv3으로 25 토큰
  // 소모품(코인): 다음 도장·랭크 경기에 자동으로 쓰임
  const CONSUMABLES = {
    xpBoost: { name: 'XP 부스터', icon: '📘', desc: '다음 3경기 경험치 ×1.5', price: 120, uses: 3 },
    coinBoost: { name: '코인 부스터', icon: '💰', desc: '다음 3경기 코인 ×1.5', price: 120, uses: 3 },
    drink: { name: '특수기 드링크', icon: '🥤', desc: '다음 도장 경기를 특수기 게이지 50%로 시작(랭크전 제외)', price: 80, uses: 1 },
    shield: { name: '랭크 방패', icon: '🔰', desc: '다음 랭크전에서 지면 그 판은 없던 걸로(시즌 판 수에 안 들어감)', price: 100, uses: 1 },
    reroll: { name: '목표 새로고침', icon: '🔄', desc: '도장 경기 목표 3개를 다시 뽑음(바로 사용)', price: 30, uses: 0 },
  };

  // ── 경기 목표 ──────────────────────────────────────
  const GOALS = {
    perfect3: { t: '퍼펙트 슛 3번', ok: (m) => m.perfect >= 3 },
    dunk2: { t: '덩크 2번', ok: (m) => m.dunks >= 2 },
    three2: { t: '3점 슛 2개', ok: (m) => m.threes >= 2 },
    block2: { t: '블록 2번', ok: (m) => m.blocks >= 2 },
    steal2: { t: '스틸 2번', ok: (m) => m.steals >= 2 },
    hold10: { t: '상대를 10점 이하로 막기', ok: (m) => m.allowed <= 10 },
    nosteal: { t: '한 번도 공을 안 뺏기기', ok: (m) => m.stolen === 0 },
    ankle1: { t: '대시·크로스오버로 스틸 피하기', ok: (m) => m.ankles >= 1 },
    superScore: { t: '특수기 쓰고 6초 안에 득점', ok: (m) => m.superScore >= 1 },
    score16: { t: '16점 이상 넣기', ok: (m) => m.points >= 16 },
    fake2: { t: '펌프 페이크 2번 쓰기', ok: (m) => m.fakes >= 2 },
    comeback: { t: '5점 이상 뒤지다가 역전승', ok: (m) => m.won && m.maxDeficit >= 5 },
    super2: { t: '특수기 2번 쓰기', ok: (m) => m.supers >= 2 },
    noBlocked: { t: '블록 한 번도 안 당하기', ok: (m) => m.blocked === 0 },
    item2: { t: '아이템 2번 쓰기', ok: (m) => m.items >= 2 },
    margin6: { t: '6점 차 이상으로 이기기', ok: (m) => m.won && m.points - m.allowed >= 6 },
  };
  // [사용자 피드백] "커리어 경기 중에 목표를 했는지 옆에 떠야 할 듯" → 경기 중 진행 상황
  //  state: 'done' 달성 / 'keep' 지키는 중(끝까지 지키면 달성) / 'ing' 진행 중 / 'fail' 실패
  const COUNT_GOALS = { perfect3: ['perfect', 3], dunk2: ['dunks', 2], three2: ['threes', 2], block2: ['blocks', 2], steal2: ['steals', 2], ankle1: ['ankles', 1],
    superScore: ['superScore', 1], fake2: ['fakes', 2], super2: ['supers', 2], item2: ['items', 2], score16: ['my', 16] };
  function goalLive(k, m, over, won) {
    const G = GOALS[k]; if (!G) return null;
    const out = { key: k, t: G.t, state: 'ing', prog: '' };
    if (COUNT_GOALS[k]) { const [f, n] = COUNT_GOALS[k], v = m[f] | 0; out.prog = `${Math.min(v, n)}/${n}`; out.state = v >= n ? 'done' : over ? 'fail' : 'ing'; return out; }
    if (k === 'hold10') { out.prog = `내준 점수 ${m.opp}/10`; out.state = m.opp > 10 ? 'fail' : over ? 'done' : 'keep'; return out; }
    if (k === 'nosteal') { out.prog = m.stolen ? `${m.stolen}번 뺏김` : '지키는 중'; out.state = m.stolen ? 'fail' : over ? 'done' : 'keep'; return out; }
    if (k === 'noBlocked') { out.prog = m.blocked ? `${m.blocked}번 막힘` : '지키는 중'; out.state = m.blocked ? 'fail' : over ? 'done' : 'keep'; return out; }
    if (k === 'comeback') {
      if (m.maxDeficit < 5) { out.prog = `최대 ${m.maxDeficit}점 뒤짐(5점 이상 뒤진 뒤 역전)`; out.state = over ? 'fail' : 'ing'; }
      else { out.prog = m.my > m.opp ? '역전 중! 이기면 달성' : '이제 역전하기'; out.state = over ? (won ? 'done' : 'fail') : m.my > m.opp ? 'keep' : 'ing'; }
      return out;
    }
    if (k === 'margin6') { const d = m.my - m.opp; out.prog = `지금 ${d > 0 ? '+' : ''}${d}점 / +6`; out.state = over ? (won && d >= 6 ? 'done' : 'fail') : d >= 6 ? 'keep' : 'ing'; return out; }
    out.state = G.ok(Object.assign({}, m, { points: m.my, allowed: m.opp, won })) ? 'done' : 'ing';
    return out;
  }
  function goalsLive(keys, m, s) {
    const over = s.phase === 'over', won = over && s.winner === 0;
    return (keys || []).map((k) => goalLive(k, m, over, won)).filter(Boolean);
  }
  const STYLE_GOALS = { shooter: ['hold10', 'block2'], slasher: ['block2', 'steal2'], lockdown: ['nosteal', 'ankle1', 'fake2'], big: ['three2', 'fake2', 'noBlocked'], trickster: ['nosteal', 'hold10', 'block2'] };
  const GENERAL_GOALS = ['perfect3', 'dunk2', 'three2', 'superScore', 'score16', 'steal2', 'block2', 'super2', 'item2', 'margin6'];

  // ── 랭크 리그: 17단계(브론즈 III → … → 다이아 I → 마스터 → MAX). 단계마다 10판 시즌, 쌓은 승점으로 승급·잔류·강등 ─────
  const TIERS = [
    { id: 'bronze', name: '브론즈', icon: '🥉', color: '#c98a52', level: 'easy', perks: 0, item: false, reward: { coins: 0, tokens: 0 } },
    { id: 'silver', name: '실버', icon: '🥈', color: '#c9d2e0', level: 'normal', perks: 0, item: false, reward: { coins: 150, tokens: 3 } },
    { id: 'gold', name: '골드', icon: '🥇', color: '#ffd23f', level: 'hard', perks: 1, item: false, reward: { coins: 250, tokens: 5 } },
    { id: 'plat', name: '플래티넘', icon: '💠', color: '#5ff0e0', level: 'hard', perks: 2, item: true, reward: { coins: 350, tokens: 7 } },
    { id: 'diamond', name: '다이아', icon: '💎', color: '#7fb6ff', level: 'pro', perks: 2, item: true, reward: { coins: 500, tokens: 10 } },
    { id: 'master', name: '마스터', icon: '👑', color: '#c86bff', level: 'legend', perks: 2, item: true, reward: { coins: 700, tokens: 14 } },
    { id: 'legend', name: 'MAX 레전드', icon: '🔥', color: '#ff5d3a', level: 'genius', perks: 3, item: true, reward: { coins: 1000, tokens: 20, kit: 'gold' } },
  ];
  // [사용자 요청 2026-12-22] "피파에서처럼 승급 단계를" + "10판을 플레이해서 쌓은 포인트 기준 강등·승급·잔류"
  //  이기면 3점, 연장에서 지면 1점, 지면 0점. up점이면 한 단계 승급, stay점이면 잔류, 모자라면 한 단계 강등. 결과가 정해지면 남은 판은 건너뜀
  //  [사용자 피드백 2026-12-22] "MAX 찍기 좀 쉬운 듯", "MAX는 학습형 출몰" → 위로 갈수록 승점이 많이 필요하고, 마스터부터 학습형이 섞여 나옴
  const SEASON_N = 10, PT_WIN = 3, PT_OT = 1, GENIUS_CHANCE = 40, STEP_N = 17;
  const SEASON = [{ up: 12, stay: 3 }, { up: 15, stay: 6 }, { up: 18, stay: 9 }, { up: 18, stay: 9 }, { up: 21, stay: 12 }, { up: 24, stay: 12 }, { up: 0, stay: 12 }]; // 티어별 기준(MAX는 승급 없음)
  const stepIdx = (r) => (r.tier >= 5 ? 10 + r.tier : r.tier * 3 + 3 - r.div); // 0(브론즈 III) ~ 14(다이아 I), 15 마스터, 16 MAX
  function stepAt(i) { const tier = i >= 15 ? i - 10 : Math.floor(i / 3), div = i >= 15 ? 0 : 3 - (i % 3), T = TIERS[tier]; return { i, tier, div, icon: T.icon, color: T.color, label: T.name + (div ? ' ' + ['', 'I', 'II', 'III'][div] : ''), coins: 30 + 20 * tier }; }
  const freshSeason = () => ({ pts: 0, log: [] }); // log: 'W' 승 / 'O' 연장 패 / 'L' 패
  function rankInfo(r) {
    const i = stepIdx(r), S = stepAt(i), Q = SEASON[r.tier], s = r.season || freshSeason(), left = SEASON_N - s.log.length, stay = i === 0 ? 0 : Q.stay;
    return { tier: TIERS[r.tier], tierIdx: r.tier, div: S.div, label: S.label, step: i, pts: s.pts, log: s.log, left, up: Q.up, stay, next: i < STEP_N - 1 ? stepAt(i + 1) : null, prev: i > 0 ? stepAt(i - 1) : null,
      winsUp: Q.up ? Math.ceil(Math.max(0, Q.up - s.pts) / PT_WIN) : 0, winsStay: Math.ceil(Math.max(0, stay - s.pts) / PT_WIN), canUp: Q.up > 0 && s.pts + left * PT_WIN >= Q.up, safe: s.pts >= stay, match: Q.up > 0 && s.pts + PT_WIN >= Q.up };
  }
  // 시즌 판정: null이면 아직 진행 중
  function seasonResult(r) {
    const I = rankInfo(r), max = I.pts + I.left * PT_WIN;
    if (I.up && I.pts >= I.up) return 'up';
    if (max < I.stay) return 'down';
    if (I.left === 0 || (I.safe && !I.canUp && I.up)) return I.safe ? 'stay' : 'down';
    return null;
  }

  // ── 데일리 미션(매일 3개) ─────────────────────────────
  const DAILY = {
    play3: { t: '도장·랭크 경기 3판 하기', n: 3, key: 'games' },
    win2: { t: '2번 이기기', n: 2, key: 'wins' },
    dunk4: { t: '덩크 4번', n: 4, key: 'dunks' },
    three3: { t: '3점 슛 3개', n: 3, key: 'threes' },
    steal3: { t: '스틸 3번', n: 3, key: 'steals' },
    block2: { t: '블록 2번', n: 2, key: 'blocks' },
    perfect5: { t: '퍼펙트 슛 5번', n: 5, key: 'perfect' },
    super2: { t: '특수기 2번 쓰기', n: 2, key: 'supers' },
    item3: { t: '아이템 3번 쓰기', n: 3, key: 'items' },
    star2: { t: '도장 별 2개 얻기', n: 2, key: 'stars' },
    rank1: { t: '랭크전 1번 이기기', n: 1, key: 'rankWins' },
    goal3: { t: '경기 목표 3개 달성', n: 3, key: 'goals' },
  };
  const DAILY_REWARD = { coins: 25, xp: 30, tokens: 0 }, DAILY_BONUS = { coins: 40, tokens: 2 };

  // ── 미션(단계형, 오래 하는 목표) ───────────────────────
  const MISSIONS = [
    { id: 'wins', t: '승리', icon: '🏀', stat: 'wins', tiers: [5, 20, 50, 100, 200] },
    { id: 'dunks', t: '덩크', icon: '💥', stat: 'dunks', tiers: [10, 40, 120, 300] },
    { id: 'threes', t: '3점 슛', icon: '🎯', stat: 'threes', tiers: [10, 40, 120, 300] },
    { id: 'blocks', t: '블록', icon: '✋', stat: 'blocks', tiers: [5, 25, 80, 200] },
    { id: 'steals', t: '스틸', icon: '🧤', stat: 'steals', tiers: [10, 40, 120, 300] },
    { id: 'perfect', t: '퍼펙트 슛', icon: '✨', stat: 'perfect', tiers: [20, 80, 250, 600] },
    { id: 'superScore', t: '특수기 득점', icon: '☄️', stat: 'superScore', tiers: [3, 15, 50] },
    { id: 'items', t: '아이템 사용', icon: '🎒', stat: 'items', tiers: [10, 50, 150] },
    { id: 'stars', t: '도장 별', icon: '⭐', stat: 'starsTotal', tiers: [10, 30, 60, 100, 168] },
    { id: 'rankWins', t: '랭크전 승리', icon: '🏅', stat: 'rankWins', tiers: [5, 25, 80, 200] },
    { id: 'comebacks', t: '역전승(5점 차)', icon: '🔥', stat: 'comebacks', tiers: [1, 5, 20] },
    { id: 'attend', t: '출석', icon: '📅', stat: 'attendDays', tiers: [7, 30, 60] },
    { id: 'goals', t: '경기 목표 달성', icon: '🎯', stat: 'goals', tiers: [20, 80, 200] },
  ];
  const missionReward = (n) => ({ coins: 30 * (n + 1), tokens: Math.max(1, n) });

  // ── 출석(7일 주기, 매일 한 번) ─────────────────────────
  const ATTEND = [
    { coins: 40 }, { tokens: 1 }, { coins: 60 }, { xp: 100 }, { tokens: 2 }, { coins: 80 }, { coins: 120, tokens: 3 },
  ];

  // ── 저장 ───────────────────────────────────────────
  function fresh() {
    return {
      v: 2, xp: 0, level: 1, coins: 0, tokens: 0, matchNo: 0,
      stars: {}, wins: {}, chapterDone: {},                    // 도장: 별(0~3), 이긴 횟수, 관장 깬 지역
      chars: START_CHARS.slice(), supers: ['meteor'], perks: [], equipped: [], kits: ['classic'], kit: 'classic',
      items: { shoes: 1 }, item: 'shoes', cons: { xpBoost: 0, coinBoost: 0, drink: 0, shield: 0 },
      char: 'jun', superKind: 'meteor',
      rank: { tier: 0, div: 3, rp: 0, promo: false, promoW: 0, best: 0, streak: 0, games: 0, n: 0, reached: { 0: true }, hist: [], season: null, top: null },
      daily: { date: '', picks: [], prog: {}, claimed: [], bonus: false },
      missions: {},                                            // 미션 id → 받은 단계 수
      attend: { last: '', days: 0 },
      weekly: { week: '', pts: 0, games: 0, wins: 0, last: null }, // 주간 리그(가상): 이번 주 포인트, 지난주 결과(보상)
      stats: { games: 0, wins: 0, losses: 0, points: 0, allowed: 0, perfect: 0, dunks: 0, threes: 0, blocks: 0, steals: 0, superScore: 0, goals: 0, streak: 0, bestStreak: 0, comebacks: 0, items: 0, rankWins: 0, starsTotal: 0, attendDays: 0 },
      goalSeed: 0,
      story: { seen: {} }, opened: {},                          // 본 이야기 장면, (예전 저장) 이미 열려 있던 지역
    };
  }
  let D = null;
  function load() {
    if (D) return D;
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { /* 저장소 없음 */ }
    try { const o = raw ? JSON.parse(raw) : null; D = Object.assign(fresh(), o && typeof o === 'object' ? o : {}); } catch (e) { D = fresh(); }
    if (!raw) { const old = migrate(); if (old) D = old; }
    repair(D);
    return D;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); return true; } catch (e) { return false; } }
  function reset() { D = fresh(); repair(D); save(); return D; }
  function reload() { D = null; load(); save(); return D; } // 불러오기(backup.js) 뒤: 저장소에서 다시 읽고 고칠 것을 고침

  // 예전(v1) 커리어 → v2: 모은 것(선수·특수기·카드·유니폼·기록)은 그대로, 레벨은 같은 총 경험치로 새 곡선에 맞춰 다시 계산,
  // 깨 둔 리그만큼 지도 지역을 별 1개로 열어 둠(별은 다시 모을 수 있음). 코인은 최대 1500까지만 옮김.
  function migrate() {
    let o = null;
    try { const raw = localStorage.getItem(OLD_KEY); o = raw ? JSON.parse(raw) : null; } catch (e) { o = null; }
    if (!o || typeof o !== 'object') return null;
    const d = fresh();
    const oldNeed = (lv) => 100 + 50 * (lv - 1);
    let total = Math.max(0, Number(o.xp) || 0);
    for (let l = 1; l < Math.min(20, Math.max(1, Number(o.level) || 1)); l++) total += oldNeed(l);
    while (d.level < MAX_LEVEL && total >= xpNeed(d.level)) { total -= xpNeed(d.level); d.level++; }
    d.xp = Math.floor(total);
    for (const k of ['chars', 'supers', 'perks', 'equipped', 'kits']) if (Array.isArray(o[k])) d[k] = o[k].slice();
    for (const k of ['char', 'superKind', 'kit']) if (typeof o[k] === 'string') d[k] = o[k];
    d.coins = Math.min(1500, Math.max(0, Number(o.coins) || 0));
    if (o.stats && typeof o.stats === 'object') d.stats = Object.assign(d.stats, o.stats);
    const chaptersDone = o.champion ? 4 : Math.max(0, Math.min(3, Number(o.league) || 0));
    for (let ci = 0; ci < chaptersDone; ci++) { const ch = CHAPTERS.find((c) => c.id === OLD_ORDER[ci]); d.chapterDone[ch.id] = true; for (const st of ch.stages) { d.stars[st.id] = 1; d.wins[st.id] = 1; } }
    d.tokens = 10; // 새 시스템 환영 토큰
    d.migrated = true;
    return d;
  }
  // 지역이 6곳(이 순서)이던 때의 저장: 그때 열려 있던 지역은 새 지역(학교·해변)을 안 깨도 계속 열어 둔다
  const OLD_ORDER = ['street', 'city', 'region', 'nation', 'champ', 'world'];
  // 저장 값이 깨졌거나 예전 버전이면 고친다
  function repair(d) {
    const f = fresh();
    if (!d.story || typeof d.story !== 'object' || !d.story.seen || typeof d.story.seen !== 'object') d.story = { seen: {} };
    if (!d.opened || typeof d.opened !== 'object' || Array.isArray(d.opened)) d.opened = {};
    d.stats = Object.assign(f.stats, d.stats && typeof d.stats === 'object' ? d.stats : {});
    for (const k of Object.keys(d.stats)) if (!Number.isFinite(d.stats[k]) || d.stats[k] < 0) d.stats[k] = 0;
    for (const k of ['chars', 'supers', 'perks', 'equipped', 'kits']) if (!Array.isArray(d[k])) d[k] = f[k].slice();
    for (const k of ['stars', 'wins', 'chapterDone', 'missions', 'items', 'cons']) if (!d[k] || typeof d[k] !== 'object' || Array.isArray(d[k])) d[k] = f[k];
    if (!(d.cv >= 3)) { // 콘텐츠 버전 3(지역 8곳) 전에 만든 저장
      for (let i = 1; i < OLD_ORDER.length; i++) if (d.chapterDone[OLD_ORDER[i - 1]]) d.opened[OLD_ORDER[i]] = true;
      d.cv = 3;
    }
    for (const k of ['xp', 'coins', 'tokens', 'matchNo', 'goalSeed']) if (!Number.isFinite(d[k]) || d[k] < 0) d[k] = 0;
    d.level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(d.level) || 1));
    if (!d.rank || typeof d.rank !== 'object') d.rank = f.rank;
    d.rank = Object.assign({}, f.rank, d.rank);
    d.rank.tier = Math.max(0, Math.min(TIERS.length - 1, Math.floor(d.rank.tier) || 0));
    d.rank.div = Math.max(1, Math.min(3, Math.floor(d.rank.div) || 3));
    if (!Number.isFinite(d.rank.rp) || d.rank.rp < 0) d.rank.rp = 0;
    if (!d.rank.reached || typeof d.rank.reached !== 'object') d.rank.reached = { 0: true };
    if (!Array.isArray(d.rank.hist)) d.rank.hist = [];
    { const r = d.rank, s = r.season; // 예전 100점제 기록 → 지금 단계의 시즌으로(쌓은 점수만큼 승리를 인정, 승급전 중이었으면 1승만 남긴 상태)
      if (!s || !Array.isArray(s.log) || !Number.isFinite(s.pts)) {
        const Q = SEASON[r.tier], w = Q.up ? Math.min(Q.up / PT_WIN - 1, r.promo ? 99 : Math.floor(r.rp / (r.tier === 5 ? 400 : 100) * Q.up / PT_WIN)) : 0;
        r.season = { pts: w * PT_WIN, log: Array(w).fill('W') }; r.hist = [];
      }
      if (!Number.isFinite(r.top)) { const t = Math.floor((r.best | 0) / 10), dv = 4 - (r.best | 0) % 10; r.top = Math.max(stepIdx(r), r.best ? stepIdx({ tier: Math.min(6, t), div: Math.max(1, Math.min(3, dv)) }) : 0); }
      delete r.promo; delete r.promoW; delete r.guard; r.rp = 0; }
    if (!d.daily || typeof d.daily !== 'object') d.daily = f.daily;
    d.daily = Object.assign({}, f.daily, d.daily);
    if (!d.attend || typeof d.attend !== 'object') d.attend = f.attend;
    if (!d.weekly || typeof d.weekly !== 'object') d.weekly = f.weekly;
    d.weekly = Object.assign({}, f.weekly, d.weekly);
    for (const k of ['pts', 'games', 'wins']) if (!Number.isFinite(d.weekly[k]) || d.weekly[k] < 0) d.weekly[k] = 0;
    if (d.weekly.last && typeof d.weekly.last !== 'object') d.weekly.last = null;
    for (const k of Object.keys(d.items)) if (!BB.ITEMS || !BB.ITEMS[k]) delete d.items[k]; else d.items[k] = Math.max(1, Math.min(3, d.items[k] | 0));
    if (!d.items.shoes) d.items.shoes = 1;
    if (d.item && !d.items[d.item]) d.item = '';
    for (const k of Object.keys(f.cons)) d.cons[k] = Math.max(0, d.cons[k] | 0);
    if (d.kits.indexOf('classic') < 0) d.kits.unshift('classic');
    if (d.kits.indexOf(d.kit) < 0) d.kit = 'classic';
    if (d.chars.indexOf(d.char) < 0) d.char = d.chars[0] || 'jun';
    if (d.supers.indexOf(d.superKind) < 0) d.superKind = d.supers[0] || 'meteor';
    d.equipped = d.equipped.filter((k, i, a) => d.perks.indexOf(k) >= 0 && a.indexOf(k) === i).slice(0, slots(d.level));
    // 이미 지난 단계의 해금은 소급
    CHAPTERS.forEach((ch) => { if (d.chapterDone[ch.id] && ch.reward.super && d.supers.indexOf(ch.reward.super) < 0) d.supers.push(ch.reward.super); });
    for (const [k, lv] of Object.entries(SUPER_UNLOCK_LEVEL)) if (d.level >= lv && d.supers.indexOf(k) < 0) d.supers.push(k);
    d.stats.starsTotal = Object.values(d.stars).reduce((a, b) => a + (b | 0), 0);
  }

  const slots = (lv) => SLOT_LEVELS.filter((l) => lv >= l).length;

  // ── 날짜(기기 시계 기준, 한국 사용자용 로컬 날짜) ─────────
  function today() { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; }
  function hashStr(t) { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function seededPick(seedStr, arr, n) {
    let h = hashStr(seedStr); const pool = arr.slice(), out = [];
    while (out.length < n && pool.length) { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; out.push(pool.splice((h >>> 0) % pool.length, 1)[0]); }
    return out;
  }
  // 데일리도 지금 할 수 없는 것은 뽑지 않는다: 랭크(Lv 5 전), 아이템(장착 안 함), 도장 별(거의 다 모음)
  function dailyPossible(k, d) {
    if (k === 'rank1') return d.level >= RANK_LEVEL;
    if (k === 'item3') return hasItem(d);
    if (k === 'star2') return (d.stats.starsTotal | 0) <= ALL_STAGES.length * 3 - 2;
    return true;
  }
  function dailyState() {
    const d = load(), day = today();
    const pool = () => Object.keys(DAILY).filter((k) => dailyPossible(k, d));
    if (d.daily.date !== day) d.daily = { date: day, picks: seededPick('daily:' + day, pool(), 3), prog: {}, claimed: [], bonus: false };
    else {
      // 이미 뽑힌 오늘 미션 중 시작도 안 했고 지금 할 수 없는 것은 할 수 있는 것으로 바꿔 준다
      const ds = d.daily, bad = ds.picks.filter((k) => !dailyPossible(k, d) && !(ds.prog[k] > 0) && ds.claimed.indexOf(k) < 0);
      if (bad.length) {
        const extra = seededPick('daily2:' + day, pool().filter((k) => ds.picks.indexOf(k) < 0), bad.length);
        ds.picks = ds.picks.map((k) => (bad.indexOf(k) >= 0 && extra.length ? extra.shift() : k));
        save();
      }
    }
    return d.daily;
  }

  // ── 도장 상태 ─────────────────────────────────────
  function chapterStars(ci) { const d = load(); return CHAPTERS[ci].stages.filter((s) => !s.boss).reduce((a, s) => a + (d.stars[s.id] | 0), 0); }
  function chapterOpen(ci) { const d = load(); return ci === 0 || !!d.chapterDone[CHAPTERS[ci - 1].id] || !!d.opened[CHAPTERS[ci].id]; }
  // locked / open / boss-locked(별 부족) / cleared
  function stageStatus(st) {
    const d = load();
    if (!chapterOpen(st.ci)) return 'locked';
    if (d.wins[st.id]) return 'cleared';
    const ch = CHAPTERS[st.ci];
    if (st.boss) { if (!ch.stages.filter((s) => !s.boss).every((s) => d.wins[s.id])) return 'locked'; return chapterStars(st.ci) >= BOSS_STARS ? 'open' : 'needStars'; }
    for (let k = 0; k < st.si; k++) if (!d.wins[ch.stages[k].id]) return 'locked';
    return 'open';
  }
  function nextStage() { return ALL_STAGES.find((s) => stageStatus(s) === 'open') || null; }
  // [사용자 피드백] 결과 화면에서 별을 얼마나 모았는지 + 다음 도장으로 바로
  function starSummary(ci) {
    const d = load(), ch = CHAPTERS[ci], normal = ch.stages.filter((s) => !s.boss);
    const total = Object.values(d.stars).reduce((a, b) => a + (b | 0), 0);
    return { name: ch.name, icon: ch.icon, got: chapterStars(ci), max: normal.length * 3, need: BOSS_STARS, bossDone: !!d.wins[ch.stages[ch.stages.length - 1].id],
      total, totalMax: ALL_STAGES.length * 3 };
  }
  // 방금 한 도장 다음에 할 곳: 새로 열린 도장 → (관장에 별이 모자라면) 별 3개를 못 받은 도장 다시 하기
  function nextPlay(curId) {
    const cur = stageById(curId); if (!cur) return null;
    const open = nextStage();
    if (open && open.id !== curId) return { stage: open, why: open.boss ? '관장 도전' : open.ci !== cur.ci ? '새 지역' : '다음 도장' };
    if (open && open.id === curId) return null; // 아직 못 이긴 도장: '다시 도전'으로
    const ch = CHAPTERS[cur.ci], boss = ch.stages[ch.stages.length - 1];
    if (stageStatus(boss) === 'needStars') {
      const d = load(), redo = ch.stages.filter((s) => !s.boss && s.id !== curId && (d.stars[s.id] | 0) < 3).sort((a, b) => (d.stars[a.id] | 0) - (d.stars[b.id] | 0))[0];
      if (redo) return { stage: redo, why: `별 모으기(관장까지 ${BOSS_STARS - chapterStars(cur.ci)}개 더)` };
    }
    return null;
  }
  // [사용자 피드백 2026-12-21] 조건을 채울 수 없는 목표가 뽑히지 않게(별 3개를 못 받는 일 방지): 지금 장비로 가능한 것만
  //  - 아이템 2번 쓰기: 아이템을 장착했을 때만
  const hasItem = (d) => !!(d.item && d.items[d.item]);
  function goalPossible(k, d) { return k !== 'item2' || hasItem(d); }
  function goalsFor(st) {
    const d = load();
    const sg = (STYLE_GOALS[st.style] || []).filter((k) => goalPossible(k, d));
    const pick = seededPick(st.id + ':' + d.matchNo + ':' + d.goalSeed, sg, 1);
    const rest = seededPick('g' + st.id + ':' + d.matchNo + ':' + d.goalSeed, GENERAL_GOALS.filter((k) => pick.indexOf(k) < 0 && goalPossible(k, d)), 2);
    return pick.concat(rest);
  }

  // ── 랭크 상대(랭크전 번호로 결정) ─────────────────────
  const RANK_STYLES = ['shooter', 'slasher', 'lockdown', 'big', 'trickster'];
  const RANK_CHARS = ['jun', 'max', 'dre', 'kofi', 'leo', 'tae', 'ray', 'yuna', 'sol', 'zion', 'mina', 'kai'];
  // 별명은 플레이 스타일에 맞게(전에는 아무거나 붙어서 '밤의 슈터'가 빅맨으로 나왔다)
  const RANK_NAMES = { shooter: ['밤의 슈터', '3점 저격수', '미스터 클러치'], slasher: ['코트의 늑대', '덩크 머신', '로켓 돌격대'], lockdown: ['그림자 가드', '철벽 수문장', '스틸 헌터'], big: ['골밑 탱크', '리바운드 왕', '페인트존 거인'], trickster: ['스텝 장인', '번개손', '코트의 마술사'] };
  function rankOpp() {
    const d = load(), r = d.rank, T = TIERS[r.tier];
    const h = (k) => hashStr(`rank:${r.n}:${k}`);
    const style = RANK_STYLES[h('s') % RANK_STYLES.length];
    let ch = RANK_CHARS[h('c') % RANK_CHARS.length]; if (ch === d.char) ch = RANK_CHARS[(RANK_CHARS.indexOf(ch) + 1) % RANK_CHARS.length];
    const perkKeys = Object.keys(PERK_PRICE);
    const perks = seededPick(`rank:${r.n}:p`, perkKeys, T.perks);
    const supers = Object.keys(BB.SUPERS || { meteor: 1 });
    const itemKeys = Object.keys(BB.ITEMS || {});
    const genius = T.level === 'genius' || (r.tier === 5 && (rankInfo(r).match || h('g') % 100 < GENIUS_CHANCE)); // 🧠 학습형 출몰
    return { kind: 'rank', id: 'rank-' + r.n, char: ch, style, level: genius ? 'genius' : T.level, perks, super: r.tier >= 2 ? supers[h('u') % supers.length] : null,
      item: T.item && itemKeys.length ? itemKeys[h('i') % itemKeys.length] : null, itemLv: r.tier >= 5 ? 3 : 2,
      title: `${T.name} · ${RANK_NAMES[style][h('n') % RANK_NAMES[style].length]}`, arena: ['street', 'city', 'region', 'nation', 'champ', 'world', 'world'][r.tier] };
  }

  // ── 경기 설정(sim·AI에 넘길 값) ──────────────────────
  function matchSetup(o) {
    const d = load();
    const isRank = o.kind === 'rank';
    const myItem = d.item && d.items[d.item] ? { k: d.item, lv: d.items[d.item] } : null;
    const oppItem = o.item ? { k: o.item, lv: o.itemLv || ITEM_LV_OPP(o.level) } : null;
    return {
      supers: [d.superKind, o.super || BB.AI_STYLES[o.style].superKind],
      perks: [d.equipped.slice(0, slots(d.level)), o.perks.slice()],
      items: [myItem, oppItem],
      looks: [d.char, o.char !== d.char ? o.char : ['tae', 'jun', 'yuna', 'kofi'].find((k) => k !== d.char)],
      kits: [d.kit, o.kit && o.kit !== d.kit ? o.kit : null],
      level: o.level, style: o.style, goals: isRank ? [] : goalsFor(o),
      arena: isRank ? o.arena : CHAPTERS[o.ci].arena,
      superStart: !isRank && d.cons.drink > 0 ? [0.5, 0] : null,
    };
  }

  // ── 경기 기록(이벤트로 집계). me = 내 팀 번호 ───────────
  function newMatchStats() { return { perfect: 0, dunks: 0, threes: 0, blocks: 0, blocked: 0, steals: 0, stolen: 0, ankles: 0, superScore: 0, supers: 0, items: 0, fakes: 0, points: 0, allowed: 0, my: 0, opp: 0, maxDeficit: 0, won: false }; }
  function countEvents(m, events, me) {
    for (const e of events) {
      if (e.type === 'shot' && e.who === me && e.grade === 'perfect') m.perfect++;
      else if (e.type === 'score') {
        if (e.team === me) { m.my += e.pts; if (e.dunk) m.dunks++; if (e.pts === 3) m.threes++; if (e.super || e.superAfter) m.superScore++; }
        else m.opp += e.pts;
        m.maxDeficit = Math.max(m.maxDeficit, m.opp - m.my);
      } else if (e.type === 'block') { if (e.who === me) m.blocks++; else m.blocked++; }
      else if (e.type === 'super' && e.who === me) m.supers++;
      else if (e.type === 'item' && e.who === me) m.items++;
      else if (e.type === 'steal') { if (e.who === me) m.steals++; else m.stolen++; }
      else if (e.type === 'ankle' && e.by === me) m.ankles++;
      else if (e.type === 'fake' && e.who === me) m.fakes++;
    }
  }

  // 레벨업 처리(보상 포함)
  function addXp(d, rep, xp) {
    d.xp += xp;
    while (d.level < MAX_LEVEL && d.xp >= xpNeed(d.level)) {
      d.xp -= xpNeed(d.level); d.level++;
      d.coins += 20; rep.levelUps.push(d.level);
      if (d.level % 5 === 0) { d.tokens += 2; rep.unlocks.push(`Lv ${d.level} 달성 보너스: 토큰 +2`); }
      if (SLOT_LEVELS.indexOf(d.level) >= 0) rep.unlocks.push(`능력 카드 칸 +1 (총 ${slots(d.level)}칸)`);
      if (d.level === RANK_LEVEL) rep.unlocks.push('랭크 리그 열림!');
      for (const [k, lv] of Object.entries(SUPER_UNLOCK_LEVEL)) if (lv === d.level && d.supers.indexOf(k) < 0) { d.supers.push(k); rep.unlocks.push(`특수기 해금: ${BB.SUPERS[k].name}`); }
    }
    if (d.level >= MAX_LEVEL) d.xp = Math.min(d.xp, xpNeed(MAX_LEVEL));
  }
  function dailyAdd(d, key, n) {
    if (!n) return;
    const ds = dailyState();
    for (const k of ds.picks) if (DAILY[k].key === key) ds.prog[k] = Math.min(DAILY[k].n, (ds.prog[k] || 0) + n);
  }

  // ── 경기 결과 반영 → 보고서 ─────────────────────────
  // o = 도장(stage) 또는 rankOpp(), m = 경기 기록, goalKeys = 목표
  function finish(o, m, goalKeys) {
    const d = load();
    const isRank = o.kind === 'rank';
    const rep = { kind: isRank ? 'rank' : 'stage', lines: [], goals: [], xp: 0, coins: 0, tokens: 0, levelUps: [], unlocks: [], stars: null, rank: null, daily: [], promoted: null, firstWin: false };
    const won = m.won;
    let xp = 0, coins = 0, tokens = 0;
    const add = (label, x, c, t) => { xp += x; coins += c; tokens += t || 0; rep.lines.push({ label, xp: x, coins: c, tokens: t || 0 }); };
    // 기본 보상(도장: 별을 다 모은 곳은 반복 보상이 크게 줆)
    const prevStars = isRank ? 0 : d.stars[o.id] | 0;
    const repeatK = isRank ? 1 : prevStars >= 3 ? 0.4 : d.wins[o.id] ? 0.7 : 1;
    add('경기 완료', Math.round(25 * repeatK), Math.round(8 * repeatK));
    if (won) add('승리', Math.round(25 * repeatK), Math.round(12 * repeatK));
    const play = Math.min(25, m.perfect * 2 + m.dunks * 2 + m.threes * 3 + m.blocks * 3 + m.steals * 2);
    if (play > 0) add('좋은 플레이', Math.round(play * repeatK), 0);
    let goalsOk = 0;
    for (const k of goalKeys || []) {
      const ok = GOALS[k].ok(m);
      rep.goals.push({ key: k, t: GOALS[k].t, ok });
      if (ok) { goalsOk++; add('목표: ' + GOALS[k].t, 10, 5); d.stats.goals++; }
    }
    if (repeatK < 1) rep.lines.push({ label: prevStars >= 3 ? '별 3개를 다 모은 도장이라 기본 보상 ×0.4' : '이미 이긴 도장이라 기본 보상 ×0.7', xp: 0, coins: 0, note: true });

    // 도장: 별 ★1 승리, ★2 승리+목표 2개, ★3 승리+목표 3개. 새로 얻은 별만 보상
    if (!isRank) {
      const got = won ? 1 + (goalsOk >= 2 ? 1 : 0) + (goalsOk >= 3 ? 1 : 0) : 0;
      rep.stars = { got, prev: prevStars, ci: o.ci };
      if (got > prevStars) {
        const newStars = got - prevStars;
        d.stars[o.id] = got; d.stats.starsTotal += newStars;
        add(`새 별 ${'★'.repeat(newStars)}`, 15 * newStars, 15 * newStars, got === 3 ? 1 : 0);
        dailyAdd(d, 'stars', newStars);
      }
      if (won) {
        if (!d.wins[o.id]) { rep.firstWin = true; add('첫 승리 보너스', 30, 40); if (d.chars.indexOf(o.char) < 0) { d.chars.push(o.char); rep.unlocks.push(`선수 해금: ${BB.CHAR_NAMES ? BB.CHAR_NAMES[o.char] : o.char}`); } }
        d.wins[o.id] = (d.wins[o.id] | 0) + 1;
        const ch = CHAPTERS[o.ci];
        if (o.boss && !d.chapterDone[ch.id]) {
          d.chapterDone[ch.id] = true;
          const R = ch.reward;
          add(`${ch.name} 관장 격파!`, 80, R.coins, R.tokens);
          if (R.super && d.supers.indexOf(R.super) < 0) { d.supers.push(R.super); rep.unlocks.push(`특수기 해금: ${BB.SUPERS[R.super].name}`); }
          if (R.perk) { if (d.perks.indexOf(R.perk) < 0) { d.perks.push(R.perk); rep.unlocks.push(`능력 카드 획득: ${BB.PERKS ? BB.PERKS[R.perk].name : R.perk}`); } else { d.coins += 150; rep.unlocks.push('이미 가진 능력 카드라 코인 +150'); } }
          if (R.kit && d.kits.indexOf(R.kit) < 0) { d.kits.push(R.kit); rep.unlocks.push(`유니폼 해금: ${BB.KITS ? BB.KITS[R.kit].name : R.kit}`); }
          rep.promoted = o.ci < CHAPTERS.length - 1 ? `새 지역 열림: ${CHAPTERS[o.ci + 1].name}` : '월드 투어 정복!';
        }
      }
      if (d.cons.drink > 0) d.cons.drink--;
    } else {
      // 랭크: 점수 변화
      const r = d.rank;
      const B0 = rankInfo(r), from = B0.step;
      r.games++; r.n++;
      let k = won ? 'W' : m.ot ? 'O' : 'L', gain = won ? PT_WIN : m.ot ? PT_OT : 0, shielded = false;
      if (won) { r.streak = Math.max(0, r.streak) + 1; d.stats.rankWins++; dailyAdd(d, 'rankWins', 1); }
      else {
        r.streak = Math.min(0, r.streak) - 1;
        if (d.cons.shield > 0) { d.cons.shield--; shielded = true; gain = 0; rep.unlocks.push('🔰 랭크 방패로 이번 판은 없던 걸로 했어요'); }
      }
      if (!shielded) { r.season.pts += gain; r.season.log.push(k); }
      const S0 = rankInfo(r), end = shielded ? null : seasonResult(r); let promoMsg = null, stepUp = null;
      if (end) {
        const line = `${r.season.log.length}판 ${r.season.pts}점`;
        if (end === 'up') {
          const spare = S0.left; if (r.tier < 5 && r.div > 1) r.div--; else { r.tier++; r.div = 3; }
          promoMsg = `승급! ${TIERS[r.tier].icon} ${rankInfo(r).label}`;
          if (spare) add(`⚡ 빠른 승급(${spare}판 남기고)`, 0, spare * 10, 0);
          const i = stepIdx(r); if (i > r.top) { stepUp = stepAt(i); r.top = i; if (r.reached[r.tier]) add(`${stepUp.icon} ${stepUp.label} 첫 도달`, 0, stepUp.coins, 1); }
        } else if (end === 'down') { if (r.tier >= 5 || r.div === 3) { r.tier--; r.div = 1; } else r.div++; promoMsg = `강등: ${TIERS[r.tier].icon} ${rankInfo(r).label}`; }
        else { promoMsg = `잔류 · ${S0.label} (${line})`; if (r.tier === 6 && S0.pts >= 24) add('🔥 MAX 시즌 8승 이상', 0, 300, 5); }
        r.season = freshSeason();
      }
      // 처음 도달한 티어 보상
      if (!r.reached[r.tier]) {
        r.reached[r.tier] = true;
        const T = TIERS[r.tier];
        add(`${T.icon} ${T.name} 첫 도달`, 100, T.reward.coins, T.reward.tokens);
        if (T.reward.kit && d.kits.indexOf(T.reward.kit) < 0) { d.kits.push(T.reward.kit); rep.unlocks.push(`유니폼 해금: ${BB.KITS ? BB.KITS[T.reward.kit].name : T.reward.kit}`); }
      }
      r.best = Math.max(r.best, r.tier * 10 + (4 - r.div));
      r.hist.unshift({ w: won, s: `${m.points}:${m.allowed}`, d: gain });
      if (r.hist.length > 8) r.hist.length = 8;
      rep.rank = { before: B0.label, after: rankInfo(r).label, gain, k, shielded, msg: promoMsg, end, from, to: stepIdx(r), info: S0 };
    }
    // 소모품: 부스터
    if (d.cons.xpBoost > 0) { const b = Math.round(xp * 0.5); if (b) add('📘 XP 부스터', b, 0); d.cons.xpBoost--; }
    if (d.cons.coinBoost > 0) { const b = Math.round(coins * 0.5); if (b) add('💰 코인 부스터', 0, b); d.cons.coinBoost--; }

    // 기록·데일리
    const st = d.stats;
    st.games++; if (won) { st.wins++; st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak); } else { st.losses++; st.streak = 0; }
    st.points += m.points; st.allowed += m.allowed; st.perfect += m.perfect; st.dunks += m.dunks; st.threes += m.threes;
    st.blocks += m.blocks; st.steals += m.steals; st.superScore += m.superScore; st.items += m.items;
    if (won && m.maxDeficit >= 5) st.comebacks++;
    dailyAdd(d, 'games', 1); if (won) dailyAdd(d, 'wins', 1);
    for (const k of ['dunks', 'threes', 'steals', 'blocks', 'perfect', 'supers', 'items']) dailyAdd(d, k, m[k]);
    dailyAdd(d, 'goals', goalsOk);
    // (서버가 있으면 주간 리그는 온라인 대전으로만 겨루므로 커리어 경기로는 포인트가 안 쌓임)
    // 주간 리그 포인트: 경기 10 + 승리 20 + 목표 하나당 5 + 랭크전 승리 10 + 이긴 점수 차(최대 10)
    if (!(BB.League && BB.League.on)) {
      const w = weeklyState(), margin = Math.max(0, m.points - m.allowed);
      const gain = 10 + (won ? 20 : 0) + 5 * goalsOk + (isRank && won ? 10 : 0) + (won ? Math.min(10, margin) : 0);
      const before = weeklyBoard().me;
      w.pts += gain; w.games++; if (won) w.wins++;
      const after = weeklyBoard().me;
      rep.weekly = { gain, pts: w.pts, rank: after.rank, prev: before.rank, size: WEEK_SIZE };
    }
    const ds = dailyState();
    rep.daily = ds.picks.map((k) => ({ t: DAILY[k].t, n: DAILY[k].n, p: ds.prog[k] || 0, done: (ds.prog[k] || 0) >= DAILY[k].n, claimed: ds.claimed.indexOf(k) >= 0 }));
    d.matchNo++;

    d.coins += coins; d.tokens += tokens; rep.xp = xp; rep.coins = coins; rep.tokens = tokens;
    addXp(d, rep, xp);
    if (rep.stars) rep.stars.sum = starSummary(rep.stars.ci); // 별 요약(지역·전체)
    save();
    return rep;
  }

  // ── 주간 리그(가상) ─────────────────────────────────
  // [사용자 요청 2026-12-21] "주간 랭크나 순위도 보여 주면 좋을 듯" → 서버가 없으므로 먼저 게임 안 가상 리그:
  //  이번 주(월요일 0시 ~ 다음 월요일 0시, 기기 시계) 도장·랭크 경기로 모은 포인트로 가상 선수 29명과 순위를 겨룬다.
  //  가상 선수 점수는 주(週)마다 정해지는 목표치까지 한 주 동안 조금씩 오른다(같은 주·같은 시각이면 늘 같은 값).
  //  주가 바뀌면 지난주 최종 순위로 보상을 받는다.
  const WEEK_SIZE = 30;
  const WEEK_REWARDS = [
    { upto: 1, coins: 300, tokens: 10, label: '1위' }, { upto: 2, coins: 200, tokens: 6, label: '2위' }, { upto: 3, coins: 150, tokens: 4, label: '3위' },
    { upto: 10, coins: 80, tokens: 2, label: '4~10위' }, { upto: 20, coins: 40, tokens: 1, label: '11~20위' }, { upto: 30, coins: 20, tokens: 0, label: '21~30위' },
  ];
  const weekReward = (rank) => WEEK_REWARDS.find((r) => rank <= r.upto) || null;
  const NPC_TAG = ['번개', '새벽', '골밑', '스텝', '레이업', '하늘', '불꽃', '강철', '바람', '그림자', '덩크', '패스', '리바운드', '클러치', '점프', '스핀', '로켓', '파도', '달빛', '모래'];
  const NPC_NAME = ['하람', '도윤', '서진', '지후', '민재', '예린', '수아', '태민', '시우', '윤서', '하린', '준서', '다온', '이안', '로아', '건우', '채원', '유찬', '나윤', '현우', '소율', '재희', '아린', '주원', '은호', '시아', '라온', '지안', '태오', '하율'];
  function weekStart(date) { const t = new Date(date.getFullYear(), date.getMonth(), date.getDate()); const wd = (t.getDay() + 6) % 7; t.setDate(t.getDate() - wd); return t; }
  const dayKey = (t) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  function weekKey(date) { return dayKey(weekStart(date || new Date())); }
  function weekFrac(key, now) {
    const [y, mo, da] = key.split('-').map(Number), s = new Date(y, mo - 1, da), e = new Date(y, mo - 1, da + 7);
    return Math.max(0, Math.min(1, (now - s) / (e - s)));
  }
  function weekNpcs(key) {
    const out = [], used = {};
    for (let i = 0; i < WEEK_SIZE - 1; i++) {
      const h = (k) => hashStr(`wk:${key}:${i}:${k}`) / 4294967296;
      let nm = NPC_TAG[Math.floor(h('t') * NPC_TAG.length)] + ' ' + NPC_NAME[Math.floor(h('n') * NPC_NAME.length)];
      if (used[nm]) nm += ' ' + (i + 2); used[nm] = 1;
      const r = h('p');
      out.push({ name: nm, char: (BB.AppR && BB.AppR.ROSTER ? BB.AppR.ROSTER : ['jun', 'max', 'dre', 'kofi', 'leo', 'tae', 'ray', 'yuna', 'sol', 'zion', 'mina', 'kai'])[Math.floor(h('c') * 12)],
        target: Math.round(30 + 1500 * r * r), a: 0.7 + h('a') * 0.65, wob: h('w') });
    }
    return out;
  }
  function npcPts(n, frac) {
    if (frac <= 0) return 0;
    // 하루 단위로 계단처럼(밤에는 덜 오름) + 사람마다 다른 속도
    const days = frac * 7, day = Math.floor(days), inDay = days - day;
    const f = Math.min(1, (day + Math.min(1, inDay * 1.4)) / 7);
    return Math.round(n.target * Math.pow(f, n.a) * (0.96 + 0.04 * n.wob));
  }
  function weeklyState() {
    const d = load(), key = weekKey();
    const w = d.weekly;
    if (w.week !== key) {
      // 지난주에 한 판이라도 했으면 최종 순위로 보상 남겨 두기(바로 전 주만)
      if (w.week && w.games > 0) {
        const rank = boardFor(w.week, 1, w.pts).me.rank, rw = weekReward(rank);
        w.last = { week: w.week, rank, pts: w.pts, coins: rw ? rw.coins : 0, tokens: rw ? rw.tokens : 0, claimed: false };
      } else if (w.last && w.last.claimed) w.last = null;
      w.week = key; w.pts = 0; w.games = 0; w.wins = 0;
      save();
    }
    return w;
  }
  function boardFor(key, frac, myPts) {
    const rows = weekNpcs(key).map((n) => ({ name: n.name, char: n.char, pts: npcPts(n, frac), me: false }));
    const me = { name: '', char: null, pts: myPts, me: true };
    rows.push(me);
    rows.sort((a, b) => b.pts - a.pts || (a.me ? -1 : b.me ? 1 : 0)); // 같은 점수면 내가 위
    rows.forEach((r, i) => { r.rank = i + 1; });
    return { rows, me };
  }
  function weeklyBoard() {
    const w = weeklyState(), now = new Date(), frac = weekFrac(w.week, now);
    const b = boardFor(w.week, frac, w.pts);
    const [y, mo, da] = w.week.split('-').map(Number), end = new Date(y, mo - 1, da + 7);
    const above = b.rows[b.me.rank - 2];
    return { week: w.week, rows: b.rows, me: b.me, games: w.games, wins: w.wins, endsIn: end - now, toNext: above ? above.pts - b.me.pts + 1 : 0, last: w.last };
  }
  function claimWeekly() {
    const d = load(); weeklyState();
    const L = d.weekly.last; if (!L || L.claimed) return null;
    L.claimed = true; d.coins += L.coins; d.tokens += L.tokens; save();
    return L;
  }

  function addReward(r) { const d = load(); d.coins += r.coins | 0; d.tokens += r.tokens | 0; save(); } // 진짜 사람들과 겨루는 주간 리그(league.js) 보상

  // ── 데일리·미션·출석 보상 받기 ────────────────────────
  function claimDaily(k) {
    const d = load(), ds = dailyState();
    if (ds.picks.indexOf(k) < 0 || ds.claimed.indexOf(k) >= 0 || (ds.prog[k] || 0) < DAILY[k].n) return null;
    ds.claimed.push(k);
    const rep = { levelUps: [], unlocks: [] };
    d.coins += DAILY_REWARD.coins; d.tokens += DAILY_REWARD.tokens; addXp(d, rep, DAILY_REWARD.xp);
    save(); return rep;
  }
  function claimDailyBonus() {
    const d = load(), ds = dailyState();
    if (ds.bonus || ds.claimed.length < ds.picks.length) return false;
    ds.bonus = true; d.coins += DAILY_BONUS.coins; d.tokens += DAILY_BONUS.tokens; save(); return true;
  }
  function missionState(ms) {
    const d = load(), got = d.missions[ms.id] | 0, val = d.stats[ms.stat] | 0;
    const target = ms.tiers[got];
    return { got, val, target, done: got >= ms.tiers.length, ready: target != null && val >= target, reward: missionReward(got) };
  }
  function claimMission(id) {
    const d = load(), ms = MISSIONS.find((x) => x.id === id); if (!ms) return false;
    const s = missionState(ms); if (!s.ready) return false;
    d.missions[id] = s.got + 1; d.coins += s.reward.coins; d.tokens += s.reward.tokens; save(); return true;
  }
  // [사용자 요청 2026-12-21] "미션 보상 모두 받기" → 받을 수 있는 데일리·보너스·미션(여러 단계가 쌓였으면 전부)을 한 번에
  function claimableCount() {
    const ds = dailyState();
    let n = ds.picks.filter((k) => ds.claimed.indexOf(k) < 0 && (ds.prog[k] || 0) >= DAILY[k].n).length;
    const dailyAll = ds.claimed.length + n === ds.picks.length;
    if (!ds.bonus && dailyAll) n++;
    const d = load();
    for (const ms of MISSIONS) { const val = d.stats[ms.stat] | 0; for (let g = d.missions[ms.id] | 0; g < ms.tiers.length && val >= ms.tiers[g]; g++) n++; }
    return n;
  }
  function claimAll() {
    const d = load(), ds = dailyState(), before = { coins: d.coins, tokens: d.tokens, xp: d.xp, level: d.level };
    const out = { count: 0, levelUps: [] };
    for (const k of ds.picks.slice()) { const r = claimDaily(k); if (r) { out.count++; out.levelUps.push(...r.levelUps); } }
    if (claimDailyBonus()) out.count++;
    for (const ms of MISSIONS) while (claimMission(ms.id)) out.count++;
    const a = load();
    out.coins = a.coins - before.coins; out.tokens = a.tokens - before.tokens;
    return out;
  }
  function attendState() {
    const d = load(), day = today();
    return { claimedToday: d.attend.last === day, days: d.attend.days, idx: d.attend.days % 7 };
  }
  function claimAttend() {
    const d = load(), day = today();
    if (d.attend.last === day) return null;
    const R = ATTEND[d.attend.days % 7];
    d.attend.last = day; d.attend.days++; d.stats.attendDays = d.attend.days;
    const rep = { levelUps: [], unlocks: [] };
    d.coins += R.coins || 0; d.tokens += R.tokens || 0; if (R.xp) addXp(d, rep, R.xp);
    save(); return R;
  }

  // ── 상점·장착 ─────────────────────────────────────
  function buyChar(k) { const d = load(); if ((BB.CHAR_NAMES && !BB.CHAR_NAMES[k]) || d.chars.indexOf(k) >= 0 || d.coins < CHAR_PRICE) return false; d.coins -= CHAR_PRICE; d.chars.push(k); save(); return true; }
  function buyPerk(k) { const d = load(); const pr = PERK_PRICE[k]; if (!pr || d.perks.indexOf(k) >= 0 || d.coins < pr) return false; d.coins -= pr; d.perks.push(k); save(); return true; }
  function buyKit(k) { const d = load(); const pr = KIT_PRICE[k]; if (pr == null || d.kits.indexOf(k) >= 0 || d.coins < pr) return false; d.coins -= pr; d.kits.push(k); save(); return true; }
  function buyItem(k) { const d = load(); const pr = ITEM_PRICE[k]; if (pr == null || d.items[k] || d.tokens < pr) return false; d.tokens -= pr; d.items[k] = 1; if (!d.item) d.item = k; save(); return true; }
  function upgradeItem(k) { const d = load(); const lv = d.items[k] | 0; if (!lv || lv >= 3 || d.tokens < ITEM_UP[lv]) return false; d.tokens -= ITEM_UP[lv]; d.items[k] = lv + 1; save(); return true; }
  function setItem(k) { const d = load(); if (k && !d.items[k]) return false; d.item = k || ''; save(); return true; }
  function buyCons(k, stage) {
    const d = load(), c = CONSUMABLES[k]; if (!c || d.coins < c.price) return false;
    d.coins -= c.price;
    if (k === 'reroll') d.goalSeed++; else d.cons[k] += c.uses;
    save(); return true;
  }
  function toggleEquip(k) {
    const d = load(); if (d.perks.indexOf(k) < 0) return false;
    const i = d.equipped.indexOf(k);
    if (i >= 0) d.equipped.splice(i, 1); else { if (d.equipped.length >= slots(d.level)) return false; d.equipped.push(k); }
    save(); return true;
  }
  function setChar(k) { const d = load(); if (d.chars.indexOf(k) < 0) return false; d.char = k; save(); return true; }
  function setSuper(k) { const d = load(); if (d.supers.indexOf(k) < 0) return false; d.superKind = k; save(); return true; }
  function setKit(k) { const d = load(); if (d.kits.indexOf(k) < 0) return false; d.kit = k; save(); return true; }

  BB.Career = { reload,
    CHAPTERS, ALL_STAGES, BOSS_STARS, GOALS, TIERS, DAILY, DAILY_REWARD, DAILY_BONUS, MISSIONS, ATTEND, CONSUMABLES,
    PERK_PRICE, KIT_PRICE, CHAR_PRICE, ITEM_PRICE, ITEM_UP, SLOT_LEVELS, SUPER_UNLOCK_LEVEL, START_CHARS, MAX_LEVEL, RANK_LEVEL,
    SEASON, SEASON_N, PT_WIN, PT_OT, GENIUS_CHANCE, STEP_N, stepAt, seasonResult,
    load, save, reset, xpNeed, slots, stageById, stageStatus, nextStage, starSummary, nextPlay, chapterStars, chapterOpen, goalsFor, matchSetup, rankOpp, rankInfo,
    newMatchStats, countEvents, goalsLive, finish, dailyState, claimDaily, claimDailyBonus, missionState, claimMission, claimableCount, claimAll, weeklyBoard, claimWeekly, addReward, WEEK_REWARDS, attendState, claimAttend, today,
    buyChar, buyPerk, buyKit, buyItem, upgradeItem, setItem, buyCons, toggleEquip, setChar, setSuper, setKit,
    _set: (d) => { D = d; }, // 검사용
  };
})();

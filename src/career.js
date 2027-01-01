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
    { id: 'region', name: '지역 대회', arena: 'region', icon: '🏆', desc: '체육관 토너먼트. 아이템을 쓰는 상대도 나온다.',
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
  // ── 하드 모드 ─────────────────────────────────────
  // [사용자 피드백 2026-12-28] "퀘스트 깨기 은근 쉽네, 하드 모드도 있으면 좋을 듯" → 한 번 이긴 도장을 더 센 상대로 다시 도전. 별은 보통과 따로 모은다
  //  상대의 능력치는 올리지 않는다(사람과 같은 규칙): 판단 난이도 두 단계 위, 3장부터 카드 한 장 더 + 아이템 Lv3, 5장부터 관장은 학습형 + 앞선 채로 시작
  //  [재 봄] tools/hard-test.js: 잘하는 봇의 승률이 보통 1장 97% → 8장 51%, 하드 85% → 28%. 5장부터는 난이도만 올려서는 차이가 없어 점수 차를 줬다
  const HARD_HEAD = [0, 0, 0, 0, 2, 2, 3, 3], HARD_PERKS = ['tough', 'quickstep', 'rebound', 'battery'];
  function hardOf(st) {
    const L = BB.AI_LEVEL_ORDER, late = st.ci >= 2;
    const level = st.boss && st.ci >= 4 ? 'genius' : L[Math.min(L.indexOf('legend'), L.indexOf(st.level) + 2)];
    const extra = late ? HARD_PERKS.filter((k) => st.perks.indexOf(k) < 0).slice(0, 1) : [];
    return Object.assign({}, st, { hard: true, level, perks: st.perks.concat(extra), item: st.item || (late ? 'battery' : null), itemLv: 3, head: HARD_HEAD[st.ci] });
  }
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
  const KIT_PRICE = { classic: 0, night: 150, mint: 150, lava: 200, royal: 200, street: 250, gold: null, blaze: null };
  // 아이템: 토큰으로 사고(Lv1), 토큰으로 레벨 올림(충전 시간만 짧아짐)
  const ITEM_PRICE = { shoes: 0, scope: 14, glove: 12, pad: 14, spring: 12, battery: 16, wax: 16, megaphone: 10 };
  const ITEM_UP = [0, 15, 25]; // Lv2로 15, Lv3으로 25 토큰
  // 소모품(코인): 다음 도장·랭크 경기에 자동으로 쓰임
  const CONSUMABLES = {
    xpBoost: { name: 'XP 부스터', icon: '📘', desc: '다음 3경기 경험치 ×1.5', price: 120, uses: 3 },
    coinBoost: { name: '코인 부스터', icon: '💰', desc: '다음 3경기 코인 ×1.5', price: 120, uses: 3 },
    drink: { name: '특수기 드링크', icon: '🥤', desc: '다음 도장 경기를 특수기 게이지 50%로 시작(랭크전 제외)', price: 80, uses: 1 },
    shield: { name: '랭크 방패', icon: '🔰', desc: '다음 랭크전에서 지면 그 판은 없던 걸로(시즌 판 수에 안 들어감)', price: 100, uses: 1 },
  };

  // ── 별: 몇 점 차로 이겼나 ───────────────────────────
  // [사용자 요청 2026-12-28] "미션이 게임을 이기는 거에 집중해야. 압도적으로 이기는 상황에서 골 말고 블록에 집중해야 하는 게 별로 → 점수 차를 기준으로 별을"
  //  → 블록 2번·스틸 2번 같은 경기 목표를 없애고 ★ 승리, ★★ 3점 차, ★★★ 6점 차로 바꿈
  //  [재 봄] 난이도를 섞은 AI끼리 1,200판: 이긴 판 중 3점 차 이상은 62~86%, 6점 차 이상은 33~65%
  const STAR_LEAD = [1, 3, 6];
  const GOALS = {};
  STAR_LEAD.forEach((n, i) => { GOALS['lead' + n] = { n, star: i + 1, t: n === 1 ? '이기기' : `${n}점 차 이상으로 이기기`, ok: (m) => m.won && m.points - m.allowed >= n }; });
  const starsOf = (m) => STAR_LEAD.filter((n) => m.won && m.points - m.allowed >= n).length;
  // [사용자 피드백] "커리어 경기 중에 목표를 했는지 옆에 떠야 할 듯" → 경기 중 진행 상황
  //  state: 'done' 달성 / 'keep' 지금 점수로 끝나면 달성 / 'ing' 진행 중 / 'fail' 실패
  function goalsLive(keys, s) {
    const over = s.phase === 'over', d = s.score[0] - s.score[1], max = !s.overtime ? 99 : d ? 0 : 3; // 연장은 첫 골로 끝나서 3점 차까지만
    return (keys || []).filter((k) => GOALS[k]).map((k) => {
      const G = GOALS[k], ok = d >= G.n, cant = !over && d + max < G.n;
      return { key: k, t: '★'.repeat(G.star) + ' ' + G.t, state: over ? (ok ? 'done' : 'fail') : ok ? 'keep' : cant ? 'fail' : 'ing', prog: ok ? '이대로 끝나면 달성' : cant ? '연장은 첫 골로 끝나요' : `${G.n - d}점 더` };
    });
  }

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
  // old: 이제 뽑지 않음(이기는 것과 상관없이 따로 신경 써야 하는 것). 바꾸기 전에 이미 뽑힌 오늘의 미션은 그대로 할 수 있게 남겨 둔다
  const DAILY = {
    goal3: { t: '경기 목표 3개 달성', n: 3, key: 'goals', old: true },
    play3: { t: '도장·랭크 경기 3판 하기', n: 3, key: 'games' },
    win2: { t: '2번 이기기', n: 2, key: 'wins' },
    dunk4: { t: '덩크 4번', n: 4, key: 'dunks' },
    three3: { t: '3점 슛 3개', n: 3, key: 'threes' },
    steal3: { t: '스틸 3번', n: 3, key: 'steals', old: true },
    block2: { t: '블록 2번', n: 2, key: 'blocks', old: true },
    perfect5: { t: '퍼펙트 슛 5번', n: 5, key: 'perfect' },
    super2: { t: '특수기 2번 쓰기', n: 2, key: 'supers', old: true },
    item3: { t: '아이템 3번 쓰기', n: 3, key: 'items', old: true },
    star2: { t: '도장 별 2개 얻기', n: 2, key: 'stars' },
    rank1: { t: '랭크전 1번 이기기', n: 1, key: 'rankWins' },
    lead2: { t: '3점 차 이상으로 2번 이기기', n: 2, key: 'lead3' },
    big1: { t: '6점 차 이상으로 1번 이기기', n: 1, key: 'lead6' },
    points30: { t: '모두 합쳐 30점 넣기', n: 30, key: 'points' },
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
    { id: 'hstars', t: '하드 별', icon: '🔥', stat: 'hstarsTotal', tiers: [3, 15, 40, 90, 168] },
    { id: 'rankWins', t: '랭크전 승리', icon: '🏅', stat: 'rankWins', tiers: [5, 25, 80, 200] },
    { id: 'comebacks', t: '역전승(5점 차)', icon: '🔥', stat: 'comebacks', tiers: [1, 5, 20] },
    { id: 'attend', t: '출석', icon: '📅', stat: 'attendDays', tiers: [7, 30, 60] },
    { id: 'goals', t: '큰 점수 차 승리(3점 차 · 6점 차)', icon: '📈', stat: 'goals', tiers: [20, 80, 200] },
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
      hstars: {}, hwins: {},                                   // 하드 모드: 별, 이긴 횟수
      stars: {}, wins: {}, chapterDone: {},                    // 도장: 별(0~3), 이긴 횟수, 관장 깬 지역
      chars: START_CHARS.slice(), supers: ['meteor'], perks: [], equipped: [], kits: ['classic'], kit: 'classic',
      items: { shoes: 1 }, item: 'shoes', cons: { xpBoost: 0, coinBoost: 0, drink: 0, shield: 0 },
      char: 'jun', superKind: 'meteor',
      rank: { tier: 0, div: 3, rp: 0, promo: false, promoW: 0, best: 0, streak: 0, games: 0, n: 0, reached: { 0: true }, hist: [], season: null, top: null },
      daily: { date: '', picks: [], prog: {}, claimed: [], bonus: false },
      missions: {},                                            // 미션 id → 받은 단계 수
      attend: { last: '', days: 0 },
      weekly: { week: '', pts: 0, games: 0, wins: 0, last: null }, // 주간 리그(가상): 이번 주 포인트, 지난주 결과(보상)
      stats: { games: 0, wins: 0, losses: 0, points: 0, allowed: 0, perfect: 0, dunks: 0, threes: 0, blocks: 0, steals: 0, superScore: 0, goals: 0, streak: 0, bestStreak: 0, comebacks: 0, items: 0, rankWins: 0, starsTotal: 0, hstarsTotal: 0, attendDays: 0 },
      goalSeed: 0,
      story: { seen: {} }, opened: {},                          // 본 이야기 장면, (예전 저장) 이미 열려 있던 지역
    };
  }
  let D = null;
  const ST = BB.Store;
  // 부를 때마다 다른 창이 기록을 바꿨는지 보고, 바뀌었으면 다시 읽는다(store.js). 그래서 돌려받은 값은 그 자리에서만 쓰고, 나중에 쓸 때는 다시 load()
  function load() {
    if (D && !ST.changed(KEY)) return D;
    D = ST.load(KEY, '커리어', (o, bad, raw) => {
      const d = Object.assign(fresh(), shape(o || (!raw && migrate()) || {}, o ? bad : () => {}));
      repair(d); return d;
    });
    return D;
  }
  // 저장 값의 모양(store.js의 is). 어긋난 칸만 처음 값으로 돌리고, 나머지는 그대로 쓴다. 규칙에 맞추는 일(장착 칸 수 등)은 아래 repair가 한다
  const I = ST.is, BIG = 1e9, cnt = I.num(0, 0, BIG, true), known = (T) => (k) => typeof k === 'string' && (!T() || Object.prototype.hasOwnProperty.call(T(), k));
  const DATE = /^(\d{4}-\d\d-\d\d)?$/, yes = I.bool(true), one = (T) => I.str(undefined, known(T)), CHARS = () => BB.CHAR_NAMES, SUP = () => BB.SUPERS, PERK = () => PERK_PRICE, KIT = () => KIT_PRICE, ITEM = () => ITEM_PRICE;
  // 모르는 이름(다음 버전에서 새로 생긴 카드 등)은 깨진 것이 아니다: d.later에 따로 두었다가, 그것을 아는 버전이 읽을 때 되돌린다
  //  (옛 버전 창을 켜 둔 채 새 버전에서 산 것을 옛 창이 지우지 않게)
  const NAME = /^[A-Za-z]\w{0,23}$/, isName = (x) => typeof x === 'string' && NAME.test(x);
  function part(o) {
    const L = o.later && typeof o.later === 'object' ? o.later : {}, later = {}, put = (k, x) => { (later[k] = later[k] || []).includes(x) || later[k].push(x); };
    const out = Object.assign({}, o), T = { chars: CHARS, supers: SUP, perks: PERK, kits: KIT };
    for (const k in T) { const know = known(T[k]), old = Array.isArray(L[k]) ? L[k].filter(isName) : []; if (Array.isArray(o[k])) out[k] = o[k].filter((x) => know(x) || !isName(x) || put(k, x)); for (const x of old) if (!know(x)) put(k, x); else if (Array.isArray(out[k]) && !out[k].includes(x)) out[k] = out[k].concat(x); }
    if (Array.isArray(o.equipped)) out.equipped = o.equipped.filter((x) => known(PERK)(x) || !isName(x));
    const it = o.items && typeof o.items === 'object' && !Array.isArray(o.items) ? Object.assign({}, o.items) : null, li = Object.assign({}, L.items && typeof L.items === 'object' && !Array.isArray(L.items) ? L.items : {}), lv = (x) => Number.isInteger(x) && x > 0 && x <= 9;
    if (it) { for (const k of Object.keys(it)) if (k !== '__proto__' && isName(k) && !known(ITEM)(k) && lv(it[k])) { li[k] = it[k]; delete it[k]; } for (const k of Object.keys(li)) if (!isName(k) || !lv(li[k])) delete li[k]; else if (known(ITEM)(k)) { if (!it[k]) it[k] = li[k]; delete li[k]; } out.items = it; }
    if (Object.keys(li).length) later.items = li; if (Object.keys(later).length) out.later = later; else delete out.later; return out;
  }
  const chosen = (def, T) => (v, bad) => (v === undefined || (isName(v) && !known(T)(v)) ? def : I.str(def, known(T))(v, bad)); // 고른 것이 모르는 이름이면 처음 것으로
  const uniq = (f) => (v, bad) => { const L = f(v, bad), U = [...new Set(L)]; if (U.length !== L.length) bad(); return U; };
  const statShape = () => I.map(I.num(0, 0, BIG)), counts = (max) => I.map(I.num(undefined, 0, max || BIG, true)), flags = () => I.map(yes);
  const shape = (o, bad) => I.obj({
    v: I.num(2, 0, 99), cv: I.num(undefined, 0, 99), xp: cnt, level: I.num(1, 1, MAX_LEVEL, true), coins: cnt, tokens: cnt, matchNo: cnt, goalSeed: I.num(0, 0, 1e15),
    stars: counts(3), hstars: counts(3), wins: counts(), hwins: counts(), chapterDone: flags(), opened: flags(), missions: counts(99),
    chars: uniq(I.list(one(CHARS), 200, () => START_CHARS.slice())), supers: uniq(I.list(one(SUP), 200, () => ['meteor'])), perks: uniq(I.list(one(PERK), 200)), equipped: uniq(I.list(one(PERK), 200)), kits: uniq(I.list(one(KIT), 200, () => ['classic'])),
    char: chosen('jun', CHARS), superKind: chosen('meteor', SUP), kit: chosen('classic', KIT), item: (v, bad) => (v === '' ? '' : chosen('shoes', ITEM)(v, bad)) /* ''는 일부러 뺀 것. 칸이 아예 없으면(처음 하는 사람) 로켓 운동화 */, items: counts(3), cons: counts(),
    rank: I.obj({ tier: I.num(0, 0, TIERS.length - 1, true), div: I.num(3, 1, 3, true), rp: I.num(0, 0, BIG), best: cnt, streak: I.num(0, -BIG, BIG, true), games: cnt, n: cnt, reached: flags(), top: I.or(null, I.num(null, 0, STEP_N - 1, true)),
      hist: I.list(I.obj({ w: I.bool(false), s: I.str('', 12), d: I.num(0, -BIG, BIG) }), 8), season: I.or(null, I.obj({ pts: I.num(0, 0, SEASON_N * PT_WIN, true), log: I.list(I.str(undefined, /^[WOL]$/), SEASON_N) }, ['pts', 'log'], () => null)) }),
    daily: I.obj({ date: I.str('', DATE), picks: I.list(I.str(undefined, NAME), 3), prog: counts(), claimed: I.list(I.str(undefined, NAME), 3), bonus: I.bool(false) }, ['date', 'picks', 'prog', 'claimed', 'bonus']), // 한 칸이라도 어긋나면 오늘 것을 새로 뽑음. 이름은 다음 버전의 것일 수 있어 모르는 것도 남기고, 쓰는 쪽(myPicks)에서 거른다
    attend: I.obj({ last: I.str('', DATE), days: cnt }),
    weekly: I.obj({ week: I.str('', DATE), pts: cnt, games: cnt, wins: cnt, last: I.or(null, I.obj({ week: I.str('', DATE), rank: I.num(30, 1, 99, true), pts: cnt, coins: I.num(0, 0, 1000, true), tokens: I.num(0, 0, 100, true), claimed: I.bool(true) }, ['week', 'rank', 'coins', 'tokens', 'claimed'], () => null)) }),
    stats: statShape(), story: I.obj({ seen: flags() }), migrated: I.bool(undefined), seenV2: I.bool(undefined),
  })(part(o), bad);
  function save() { load(); return ST.write(KEY, D); } // load(): 바로 앞에서 부르지 않았고 다른 창이 바꿨으면 새 기록을 쓴다
  function reset() { D = fresh(); repair(D); ST.write(KEY, D); return D; }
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
    for (const k of ['stars', 'wins', 'hstars', 'hwins', 'chapterDone', 'missions', 'items', 'cons']) if (!d[k] || typeof d[k] !== 'object' || Array.isArray(d[k])) d[k] = f[k];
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
    for (const k of Object.keys(d.items)) if (!BB.ITEMS || !Object.prototype.hasOwnProperty.call(BB.ITEMS, k)) delete d.items[k]; else d.items[k] = Math.max(1, Math.min(3, d.items[k] | 0));
    if (!d.items.shoes) d.items.shoes = 1;
    if (d.item && !d.items[d.item]) d.item = '';
    for (const k of Object.keys(f.cons)) d.cons[k] = Math.max(0, d.cons[k] | 0);
    for (const k of START_CHARS) if (d.chars.indexOf(k) < 0) d.chars.push(k); // 처음부터 가진 것은 빠질 수 없다
    if (d.supers.indexOf('meteor') < 0) d.supers.unshift('meteor');
    if (d.kits.indexOf('classic') < 0) d.kits.unshift('classic');
    if (d.kits.indexOf(d.kit) < 0) d.kit = 'classic';
    if (d.chars.indexOf(d.char) < 0) d.char = d.chars[0] || 'jun';
    if (d.supers.indexOf(d.superKind) < 0) d.superKind = d.supers[0] || 'meteor';
    d.equipped = d.equipped.filter((k, i, a) => d.perks.indexOf(k) >= 0 && a.indexOf(k) === i).slice(0, slots(d.level));
    // 이미 지난 단계의 해금은 소급
    CHAPTERS.forEach((ch) => { if (d.chapterDone[ch.id] && ch.reward.super && d.supers.indexOf(ch.reward.super) < 0) d.supers.push(ch.reward.super); });
    for (const [k, lv] of Object.entries(SUPER_UNLOCK_LEVEL)) if (d.level >= lv && d.supers.indexOf(k) < 0) d.supers.push(k);
    d.stats.starsTotal = Object.values(d.stars).reduce((a, b) => a + (b | 0), 0);
    d.stats.hstarsTotal = Object.values(d.hstars).reduce((a, b) => a + (b | 0), 0);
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
  // 데일리도 지금 할 수 없는 것은 뽑지 않는다: 랭크(Lv 5 전), 도장 별(거의 다 모음)
  const myPicks = (ds) => ds.picks.filter((k) => Object.prototype.hasOwnProperty.call(DAILY, k)); // 이 버전이 아는 것만
  function dailyPossible(k, d) {
    if (!Object.prototype.hasOwnProperty.call(DAILY, k)) return true; // 다음 버전의 미션: 건드리지 않음
    if (DAILY[k].old) return false;
    if (k === 'rank1') return d.level >= RANK_LEVEL;
    if (k === 'star2') return (d.stats.starsTotal | 0) + (d.stats.hstarsTotal | 0) <= ALL_STAGES.length * 6 - 2;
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
  // 하드: 보통에서 이긴 도장만 열린다(관장도 같음). locked / open / cleared
  function hardStatus(st) { const d = load(); return d.hwins[st.id] ? 'cleared' : d.wins[st.id] ? 'open' : 'locked'; }
  const hardStars = (ci) => { const d = load(); return CHAPTERS[ci].stages.reduce((a, s) => a + (d.hstars[s.id] | 0), 0); };
  function nextStage() { return ALL_STAGES.find((s) => stageStatus(s) === 'open') || null; }
  // [사용자 피드백] 결과 화면에서 별을 얼마나 모았는지 + 다음 도장으로 바로
  function starSummary(ci, hard) {
    const d = load(), ch = CHAPTERS[ci], normal = ch.stages.filter((s) => !s.boss);
    if (hard) return { hard, name: ch.name, icon: ch.icon, got: hardStars(ci), max: ch.stages.length * 3, total: d.stats.hstarsTotal, totalMax: ALL_STAGES.length * 3 };
    const total = Object.values(d.stars).reduce((a, b) => a + (b | 0), 0);
    return { name: ch.name, icon: ch.icon, got: chapterStars(ci), max: normal.length * 3, need: BOSS_STARS, bossDone: !!d.wins[ch.stages[ch.stages.length - 1].id],
      total, totalMax: ALL_STAGES.length * 3 };
  }
  // 방금 한 도장 다음에 할 곳: 새로 열린 도장 → (관장에 별이 모자라면) 별 3개를 못 받은 도장 다시 하기
  function nextPlay(curId, hard) {
    const cur = stageById(curId); if (!cur) return null;
    if (hard) { // 이겼을 때만, 이 도장 뒤에서 아직 하드로 못 이긴 곳
      const i = ALL_STAGES.indexOf(cur), n = hardStatus(cur) === 'cleared' && ALL_STAGES.slice(i + 1).concat(ALL_STAGES.slice(0, i)).find((s) => hardStatus(s) === 'open');
      return n ? { stage: hardOf(n), why: '하드 ' + (n.boss ? '관장' : '도장') } : null;
    }
    const open = nextStage();
    if (open && open.id !== curId) return { stage: open, why: open.boss ? '관장 도전' : open.ci > cur.ci ? '새 지역' : '다음 도장' };
    if (open && open.id === curId) return null; // 아직 못 이긴 도장: '다시 도전'으로
    const ch = CHAPTERS[cur.ci], boss = ch.stages[ch.stages.length - 1];
    if (stageStatus(boss) === 'needStars') {
      const d = load(), redo = ch.stages.filter((s) => !s.boss && s.id !== curId && (d.stars[s.id] | 0) < 3).sort((a, b) => (d.stars[a.id] | 0) - (d.stars[b.id] | 0))[0];
      if (redo) return { stage: redo, why: `별 모으기(관장까지 ${BOSS_STARS - chapterStars(cur.ci)}개 더)` };
    }
    return null;
  }
  const goalsFor = () => Object.keys(GOALS); // 모든 도장이 같은 기준(승리, 3점 차, 6점 차)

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
      level: o.level, style: o.style, goals: isRank ? [] : goalsFor(),
      arena: isRank ? o.arena : CHAPTERS[o.ci].arena,
      superStart: !isRank && d.cons.drink > 0 ? [0.5, 0] : null, head: o.head ? [0, o.head] : null,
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
    for (const k of myPicks(ds)) if (DAILY[k].key === key) ds.prog[k] = Math.min(DAILY[k].n, (ds.prog[k] || 0) + n);
  }

  // ── 경기 결과 반영 → 보고서 ─────────────────────────
  // o = 도장(stage) 또는 rankOpp(), m = 경기 기록, goalKeys = 목표
  // m.quit = 지다가 나감(giveUp): 패배와 랭크 판 수만 남고, 끝까지 해야 받는 것(기본 보상·미션·부스터·주간 포인트)은 없다
  function finish(o, m, goalKeys) {
    const d = load();
    const isRank = o.kind === 'rank', hard = !!o.hard, SR = hard ? d.hstars : d.stars, WN = hard ? d.hwins : d.wins;
    const rep = { hard, kind: isRank ? 'rank' : 'stage', lines: [], goals: [], xp: 0, coins: 0, tokens: 0, levelUps: [], unlocks: [], stars: null, rank: null, daily: [], promoted: null, firstWin: false };
    const won = m.won;
    let xp = 0, coins = 0, tokens = 0;
    const add = (label, x, c, t) => { xp += x; coins += c; tokens += t || 0; rep.lines.push({ label, xp: x, coins: c, tokens: t || 0 }); };
    // 기본 보상(도장: 별을 다 모은 곳은 반복 보상이 크게 줆)
    const prevStars = isRank ? 0 : SR[o.id] | 0;
    const repeatK = isRank ? 1 : prevStars >= 3 ? 0.4 : WN[o.id] ? 0.7 : 1;
    if (!m.quit) add('경기 완료', Math.round(25 * repeatK), Math.round(8 * repeatK));
    if (won) add('승리', Math.round(25 * repeatK), Math.round(12 * repeatK));
    if (won && hard) add('🔥 하드 승리', Math.round(25 * repeatK), Math.round(15 * repeatK));
    const play = Math.min(25, m.perfect * 2 + m.dunks * 2 + m.threes * 3 + m.blocks * 3 + m.steals * 2);
    if (play > 0 && !m.quit) add('좋은 플레이', Math.round(play * repeatK), 0);
    let goalsOk = 0;
    for (const k of goalKeys || []) {
      const ok = GOALS[k].ok(m);
      rep.goals.push({ key: k, t: GOALS[k].t, ok });
      if (ok && GOALS[k].n > 1) { goalsOk++; add(GOALS[k].n + '점 차 이상 승리', 15, 8); d.stats.goals++; } // 승리 자체의 보상은 위에서 이미 줌
    }
    if (isRank) for (const n of STAR_LEAD) if (n > 1 && GOALS['lead' + n].ok(m)) { goalsOk++; d.stats.goals++; } // 랭크전은 점수 차 보상은 없지만 '큰 점수 차 승리' 미션과 주간 포인트에는 센다
    if (repeatK < 1) rep.lines.push({ label: prevStars >= 3 ? '별 3개를 다 모은 도장이라 기본 보상 ×0.4' : '이미 이긴 도장이라 기본 보상 ×0.7', xp: 0, coins: 0, note: true });

    // 도장: 별 ★1 승리, ★2 3점 차, ★3 6점 차. 새로 얻은 별만 보상
    if (!isRank) {
      const got = starsOf(m);
      rep.stars = { got, prev: prevStars, ci: o.ci };
      if (got > prevStars) {
        const newStars = got - prevStars;
        SR[o.id] = got; d.stats[hard ? 'hstarsTotal' : 'starsTotal'] += newStars;
        const each = hard ? 25 : 15;
        add(`새 ${hard ? '하드 ' : ''}별 ${'★'.repeat(newStars)}`, each * newStars, each * newStars, got === 3 ? (hard ? 2 : 1) : 0);
        dailyAdd(d, 'stars', newStars);
      }
      if (won && hard) {
        if (!d.hwins[o.id]) {
          rep.firstWin = true; add('하드 첫 승리 보너스', 40, 50);
          const ch = CHAPTERS[o.ci];
          if (o.boss) {
            add(`🔥 하드 ${ch.name} 관장 격파!`, 100, ch.reward.coins, ch.reward.tokens);
            rep.promoted = `하드 ${ch.name} 관장 격파!`;
            if (o.ci === CHAPTERS.length - 1 && d.kits.indexOf('blaze') < 0) { d.kits.push('blaze'); rep.unlocks.push(`유니폼 해금: ${BB.KITS ? BB.KITS.blaze.name : 'blaze'}`); }
          }
        }
        d.hwins[o.id] = (d.hwins[o.id] | 0) + 1;
      } else if (won) {
        if (!d.wins[o.id]) { rep.firstWin = true; add('첫 승리 보너스', 30, 40); if (d.chars.indexOf(o.char) < 0) { d.chars.push(o.char); rep.unlocks.push(`선수 해금: ${BB.CHAR_NAMES ? BB.CHAR_NAMES[o.char] : o.char}`); } }
        d.wins[o.id] = (d.wins[o.id] | 0) + 1;
        const ch = CHAPTERS[o.ci];
        if (o.boss && !d.chapterDone[ch.id]) {
          d.chapterDone[ch.id] = true;
          const R = ch.reward;
          add(`${ch.name} 관장 격파!`, 80, R.coins, R.tokens);
          if (R.super && d.supers.indexOf(R.super) < 0) { d.supers.push(R.super); rep.unlocks.push(`특수기 해금: ${BB.SUPERS[R.super].name}`); }
          if (R.perk) { if (d.perks.indexOf(R.perk) < 0) { d.perks.push(R.perk); rep.unlocks.push(`능력 카드 획득: ${BB.PERKS ? BB.PERKS[R.perk].name : R.perk}`); } else { d.coins += 150; rep.unlocks.push('이미 가진 능력 카드라 코인 +150'); } }
          if (R.kit) { if (d.kits.indexOf(R.kit) < 0) { d.kits.push(R.kit); rep.unlocks.push(`유니폼 해금: ${BB.KITS ? BB.KITS[R.kit].name : R.kit}`); } else { d.coins += 150; rep.unlocks.push('이미 가진 유니폼이라 코인 +150'); } }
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
        if (T.reward.kit && d.kits.indexOf(T.reward.kit) < 0) { d.kits.push(T.reward.kit); rep.unlocks.push(`유니폼 해금: ${BB.KITS ? BB.KITS[T.reward.kit].name : T.reward.kit}`); } else if (T.reward.kit) { d.coins += 150; rep.unlocks.push('이미 가진 유니폼이라 코인 +150'); }
      }
      r.best = Math.max(r.best, r.tier * 10 + (4 - r.div));
      r.hist.unshift({ w: won, s: `${m.points}:${m.allowed}`, d: gain });
      if (r.hist.length > 8) r.hist.length = 8;
      rep.rank = { before: B0.label, after: rankInfo(r).label, gain, k, shielded, msg: promoMsg, end, from, to: stepIdx(r), info: S0 };
    }
    // 소모품: 부스터
    if (!m.quit && d.cons.xpBoost > 0 && d.level < MAX_LEVEL) { // 최고 레벨에서는 효과가 없으니 쓰지 않는다
      const b = Math.round(xp * 0.5); if (b) add('📘 XP 부스터', b, 0); d.cons.xpBoost--; }
    if (!m.quit && d.cons.coinBoost > 0) { const b = Math.round(coins * 0.5); if (b) add('💰 코인 부스터', 0, b); d.cons.coinBoost--; }

    // 기록·데일리
    const st = d.stats;
    st.games++; if (won) { st.wins++; st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak); } else { st.losses++; st.streak = 0; }
    st.points += m.points; st.allowed += m.allowed;
    if (!m.quit) {
      st.perfect += m.perfect; st.dunks += m.dunks; st.threes += m.threes;
      st.blocks += m.blocks; st.steals += m.steals; st.superScore += m.superScore; st.items += m.items;
      if (won && m.maxDeficit >= 5) st.comebacks++;
      dailyAdd(d, 'games', 1); if (won) dailyAdd(d, 'wins', 1);
      for (const k of ['dunks', 'threes', 'steals', 'blocks', 'perfect', 'supers', 'items']) dailyAdd(d, k, m[k]);
      dailyAdd(d, 'goals', goalsOk + (won ? 1 : 0)); dailyAdd(d, 'points', m.points); if (won) for (const n of [3, 6]) if (m.points - m.allowed >= n) dailyAdd(d, 'lead' + n, 1);
    }
    // (서버가 있으면 주간 리그는 온라인 대전으로만 겨루므로 커리어 경기로는 포인트가 안 쌓임)
    // 주간 리그 포인트: 경기 10 + 승리 20 + 3점 차·6점 차 승리마다 5 + 랭크전 승리 10 + 이긴 점수 차(최대 10)
    if (!m.quit && !(BB.League && BB.League.on)) {
      const w = weeklyState(), margin = Math.max(0, m.points - m.allowed);
      const gain = 10 + (won ? 20 : 0) + 5 * goalsOk + (isRank && won ? 10 : 0) + (won ? Math.min(10, margin) : 0);
      const before = weeklyBoard().me;
      w.pts += gain; w.games++; if (won) w.wins++;
      const after = weeklyBoard().me;
      rep.weekly = { gain, pts: w.pts, rank: after.rank, prev: before.rank, size: WEEK_SIZE };
    }
    const ds = dailyState();
    rep.daily = myPicks(ds).map((k) => ({ t: DAILY[k].t, n: DAILY[k].n, p: ds.prog[k] || 0, done: (ds.prog[k] || 0) >= DAILY[k].n, claimed: ds.claimed.indexOf(k) >= 0 }));
    d.matchNo++;

    d.coins += coins; d.tokens += tokens; rep.xp = xp; rep.coins = coins; rep.tokens = tokens;
    addXp(d, rep, xp);
    if (rep.stars) rep.stars.sum = starSummary(rep.stars.ci, hard); // 별 요약(지역·전체)
    save();
    return rep;
  }
  // [사용자 요청 2026-12-31] 랭크전에서 지다가 '나가기'나 '다시 시작'을 누르면 패배로 기록한다(전에는 아무것도 안 남아서 공짜 방패였다). 연장이어도 1점은 없다
  function giveUp(o, m) { return finish(o, Object.assign(m, { quit: true, won: false, ot: false }), []); }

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
    return { week: w.week, rows: b.rows, me: b.me, games: w.games, wins: w.wins, endsIn: end - now, toNext: above ? above.pts - b.me.pts : 0, last: w.last };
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
    if (myPicks(ds).indexOf(k) < 0 || ds.claimed.indexOf(k) >= 0 || (ds.prog[k] || 0) < DAILY[k].n) return null;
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
    let n = myPicks(ds).filter((k) => ds.claimed.indexOf(k) < 0 && (ds.prog[k] || 0) >= DAILY[k].n).length;
    const dailyAll = ds.claimed.length + n === ds.picks.length;
    if (!ds.bonus && dailyAll) n++;
    const d = load();
    for (const ms of MISSIONS) { const val = d.stats[ms.stat] | 0; for (let g = d.missions[ms.id] | 0; g < ms.tiers.length && val >= ms.tiers[g]; g++) n++; }
    return n;
  }
  function claimAll() {
    const d = load(), ds = dailyState(), before = { coins: d.coins, tokens: d.tokens, xp: d.xp, level: d.level };
    const out = { count: 0, levelUps: [], unlocks: [] };
    for (const k of ds.picks.slice()) { const r = claimDaily(k); if (r) { out.count++; out.levelUps.push(...r.levelUps); out.unlocks.push(...r.unlocks); } }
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
    save(); return Object.assign({}, R, rep); // rep: 오른 레벨과 새로 열린 것(화면에 알림)
  }

  // ── 상점·장착 ─────────────────────────────────────
  function buyChar(k) { const d = load(); if ((BB.CHAR_NAMES && !BB.CHAR_NAMES[k]) || d.chars.indexOf(k) >= 0 || d.coins < CHAR_PRICE) return false; d.coins -= CHAR_PRICE; d.chars.push(k); save(); return true; }
  function buyPerk(k) { const d = load(); const pr = PERK_PRICE[k]; if (!pr || d.perks.indexOf(k) >= 0 || d.coins < pr) return false; d.coins -= pr; d.perks.push(k); save(); return true; }
  function buyKit(k) { const d = load(); const pr = KIT_PRICE[k]; if (pr == null || d.kits.indexOf(k) >= 0 || d.coins < pr) return false; d.coins -= pr; d.kits.push(k); save(); return true; }
  function buyItem(k) { const d = load(); const pr = ITEM_PRICE[k]; if (pr == null || d.items[k] || d.tokens < pr) return false; d.tokens -= pr; d.items[k] = 1; if (!d.item) d.item = k; save(); return true; }
  function upgradeItem(k) { const d = load(); const lv = d.items[k] | 0; if (!lv || lv >= 3 || d.tokens < ITEM_UP[lv]) return false; d.tokens -= ITEM_UP[lv]; d.items[k] = lv + 1; save(); return true; }
  function setItem(k) { const d = load(); if (k && !d.items[k]) return false; d.item = k || ''; save(); return true; }
  function buyCons(k, stage) {
    const d = load(), c = CONSUMABLES[k]; if (!c || d.coins < c.price || (k === 'xpBoost' && d.level >= MAX_LEVEL)) return false;
    d.coins -= c.price;
    d.cons[k] += c.uses;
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
    CHAPTERS, ALL_STAGES, BOSS_STARS, GOALS, STAR_LEAD, TIERS, DAILY, DAILY_REWARD, DAILY_BONUS, MISSIONS, ATTEND, CONSUMABLES,
    PERK_PRICE, KIT_PRICE, CHAR_PRICE, ITEM_PRICE, ITEM_UP, SLOT_LEVELS, SUPER_UNLOCK_LEVEL, START_CHARS, MAX_LEVEL, RANK_LEVEL,
    SEASON, SEASON_N, PT_WIN, PT_OT, GENIUS_CHANCE, STEP_N, stepAt, seasonResult,
    load, save, reset, xpNeed, slots, stageById, stageStatus, nextStage, hardOf, hardStatus, hardStars, HARD_HEAD, starSummary, nextPlay, chapterStars, chapterOpen, goalsFor, matchSetup, rankOpp, rankInfo,
    newMatchStats, countEvents, goalsLive, finish, giveUp, dailyState, myPicks, claimDaily, claimDailyBonus, missionState, claimMission, claimableCount, claimAll, weeklyBoard, claimWeekly, addReward, WEEK_REWARDS, attendState, claimAttend, today,
    buyChar, buyPerk, buyKit, buyItem, upgradeItem, setItem, buyCons, toggleEquip, setChar, setSuper, setKit,
    _set: (d) => { D = d; }, // 검사용
  };
})();

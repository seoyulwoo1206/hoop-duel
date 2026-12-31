// 화면 그리기 (시뮬레이션 상태를 읽기만 한다)
// 그림은 전부 코드로 그린 독자 디자인. 원본 이미지·캐릭터·로고는 쓰지 않는다.
// 구성: 경기장 배경(캐시) → 관중(움직임) → 골대 → 선수(관절 애니메이션) → 공·그물 → 이펙트 → HUD
window.BB = window.BB || {};
(function () {
  const C = BB.CONFIG;
  const W = 1280, H = 720, FLOOR = 640;
  const PX = 104;
  const OX = (W - C.courtW * PX) / 2;
  const sx = (x) => OX + x * PX;
  const sy = (y) => FLOOR - y * PX;
  const FAR = 586, NEAR = 698;                       // 바닥 코트의 먼 쪽 / 가까운 쪽 라인
  const DEP0 = (FLOOR - FAR) / (NEAR - FAR);         // 선수가 서는 줄의 깊이
  const fpx = (x, d) => W / 2 + (sx(x) - W / 2) * (1 + (d - DEP0) * 0.1);
  const fpy = (d) => FAR + (NEAR - FAR) * d;
  const P3 = (xm, ym, z) => ({ x: W / 2 + (sx(xm) - W / 2) * (1 + z * 0.035), y: sy(ym) + z * 16 }); // 골대용 입체 투영
  const OUT = '#1c1230';
  const PS = 1.12; // 선수 그림 배율(모션이 잘 보이도록 키움)
  const SUPER_FX = {
    meteor: { name: '메테오 덩크', c1: '#fff1a8', c2: '#ff6a00', flash: '#ffd0a0' },
    rainbow: { name: '무지개 슛', c1: '#ffffff', c2: '#ff5df2', flash: '#ffe0ff' },
    thunder: { name: '번개 돌파', c1: '#ffffff', c2: '#2fa8ff', flash: '#d0ecff' },
    freeze: { name: '얼음 땡', c1: '#ffffff', c2: '#38d6ff', flash: '#e0fbff' },
    tornado: { name: '회오리 스핀', c1: '#ffffff', c2: '#22c870', flash: '#d8ffe6' },
    magnet: { name: '자석 손', c1: '#ffffff', c2: '#a24dff', flash: '#efe0ff' },
    fire: { name: '불꽃 손', c1: '#fff3b0', c2: '#ff3d1a', flash: '#ffd8c0' },
  };
  const RAINBOW = ['#ff4b4b', '#ff9a2e', '#ffe14a', '#5be36a', '#3bb3ff', '#7b6cff', '#d65dff'];
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const elastic = (t) => { t = clamp(t, 0, 1); return t === 1 ? 1 : 1 - Math.pow(2, -10 * t) * Math.cos(t * 10.5); };
  const FONT = '"Noto Sans KR","Malgun Gothic","Segoe UI",sans-serif'; // 굵기 800과 함께 쓴다
  const FONT_UI = '"Segoe UI","Malgun Gothic",sans-serif';
  const glow = (v) => (BB.lite ? 0 : v); // 빛 번짐: 휴대폰에서는 끈다(갤럭시 S21에서 초당 51장 → 60장 차이)

  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  const TEAMS = [
    { main: '#ff7a1a', dark: '#c24d06', light: '#ffb46e', trim: '#fff3df', shoe: '#ff7a1a', sole: '#ffffff', tag: 'BLAZE', glow: '#ffb020' },
    { main: '#17b3a3', dark: '#0a7469', light: '#73e6d8', trim: '#eafffb', shoe: '#17b3a3', sole: '#ffffff', tag: 'TIDE', glow: '#5ff0e0' },
  ];
  // 캐릭터: 모두 이 게임만의 가상 인물(실존 인물 아님). 얼굴형·코·눈 색·머리·수염·체형이 서로 다르다
  //  h = 키 배율, w = 몸통 폭 배율
  const CHARS = {
    jun:  { name: '준호', skin: '#f1c193', shade: '#d49a68', hair: '#24160e', hairHi: '#5a3a22', style: 'short', band: '#ffffff', brow: '#24160e', eye: '#3b2414', nose: 'round', face: 'round', h: 1, w: 1, num: '7' },
    max:  { name: '맥스', skin: '#f3cfa8', shade: '#d9a27a', hair: '#f2c84b', hairHi: '#fff0a0', style: 'spiky', goggles: true, brow: '#b08422', eye: '#3a7bd5', nose: 'long', face: 'long', freckles: true, h: 1.03, w: 0.92, num: '11' },
    dre:  { name: '드레', skin: '#7a4a2e', shade: '#5a3420', hair: '#120d0b', hairHi: '#3a2a22', style: 'mohawk', beard: 'full', brow: '#120d0b', eye: '#2a1608', nose: 'wide', face: 'square', h: 1.08, w: 1.06, num: '23',
            gear: { chain: '#f2c230', tattoo: true, kneeSleeve: '#1d1d22' } }, // gear: 3D 선수 소품(2D 입체 시안 r3d를 켜면 2D에도 그림)
    kofi: { name: '코피', skin: '#5b3a26', shade: '#432918', hair: '#0e0a09', hairHi: '#2e2420', style: 'afro', band: '#ffd23f', brow: '#0e0a09', eye: '#2a1608', nose: 'wide', face: 'round', h: 1.0, w: 1.0, num: '4' },
    leo:  { name: '레오', skin: '#d9a273', shade: '#b47c52', hair: '#3b2416', hairHi: '#6b4a30', style: 'bun', beard: 'goatee', brow: '#3b2416', eye: '#3f6b3a', nose: 'long', face: 'long', sleeve: '#1c1230', h: 1.05, w: 0.95, num: '10' },
    tae:  { name: '태오', skin: '#f0c8a0', shade: '#d4a17a', hair: '#1a1410', hairHi: '#3a302a', style: 'buzz', brow: '#1a1410', eye: '#2a1a10', nose: 'round', face: 'square', h: 0.95, w: 1.16, num: '34' },
    ray:  { name: '레이', skin: '#9a6844', shade: '#784c2e', hair: '#1b120c', hairHi: '#4a3322', style: 'dreads', beard: 'stubble', brow: '#1b120c', eye: '#2a1608', nose: 'round', face: 'long', h: 1.06, w: 0.9, num: '2' },
    sol:  { name: '솔', skin: '#c68a5e', shade: '#a36a42', hair: '#2a1c14', hairHi: '#5a4030', style: 'bald', beard: 'full', glasses: true, brow: '#2a1c14', eye: '#2a1608', nose: 'wide', face: 'square', h: 1.1, w: 1.14, num: '00' },
    zion: { name: '시온', skin: '#6b4430', shade: '#4f2f1f', hair: '#151010', hairHi: '#3a2c26', style: 'curly', earring: true, brow: '#151010', eye: '#2a1608', nose: 'wide', face: 'long', h: 1.12, w: 0.94, num: '1' },
    mina: { name: '미나', skin: '#f4d0ae', shade: '#d9aa84', hair: '#3a2018', hairHi: '#7a4a38', style: 'twin', lashes: true, brow: '#3a2018', eye: '#3b2414', nose: 'small', face: 'round', h: 0.93, w: 0.88, num: '13' },
    kai:  { name: '카이', skin: '#e0ad7e', shade: '#c08a5c', hair: '#4a2a18', hairHi: '#8a5a38', style: 'long', band: '#3bd1ff', beard: 'stubble', brow: '#4a2a18', eye: '#4a6a3a', nose: 'long', face: 'long', h: 1.02, w: 0.98, num: '8' },
    yuna: { name: '유나', skin: '#f6d2b0', shade: '#dcae88', hair: '#2a1a14', hairHi: '#6a4434', style: 'ponytail', lashes: true, band: '#ff5d8f', brow: '#2a1a14', eye: '#3b2414', nose: 'small', face: 'round', h: 0.96, w: 0.9, num: '9' },
  };
  // 스토리 전용(경기에는 안 나옴): 동네 농구 교실 오 코치
  CHARS.coach = { name: '오 코치', skin: '#e6b487', shade: '#c48f62', hair: '#8e8e8e', hairHi: '#c4c4c4', style: 'short', band: '#ff7a1a', beard: 'stubble', brow: '#6e6e6e', eye: '#3b2414', nose: 'round', face: 'square', h: 1, w: 1.04, num: '' };
  // 예전 이름 호환
  CHARS.band = CHARS.jun; CHARS.goggles = CHARS.max; CHARS.mohawk = CHARS.dre; CHARS.band2 = CHARS.kofi;
  const ROSTER = ['jun', 'max', 'dre', 'kofi', 'leo', 'tae', 'ray', 'yuna', 'sol', 'zion', 'mina', 'kai'];
  BB.CHAR_NAMES = {}; for (const k of ROSTER) BB.CHAR_NAMES[k] = CHARS[k].name;
  const LOOKS = { shooter: 'max', slasher: 'dre', lockdown: 'kofi', big: 'sol', trickster: 'zion' };
  // 유니폼(꾸미기): 팀 색 대신 입는 색 조합. classic = 팀 기본색
  const KITS = (BB.KITS = {
    classic: { name: '기본' },
    night: { name: '미드나잇', main: '#2b3a8c', dark: '#171f52', light: '#6a7fe0', trim: '#ffd23f', shoe: '#ffd23f', sole: '#1c1230' },
    mint: { name: '민트', main: '#3fe0b0', dark: '#1a9a76', light: '#a8ffe4', trim: '#ffffff', shoe: '#ffffff', sole: '#3fe0b0' },
    lava: { name: '용암', main: '#e0302a', dark: '#8a1010', light: '#ff8a5a', trim: '#1c1230', shoe: '#1c1230', sole: '#ff8a5a' },
    royal: { name: '로열', main: '#7b3dd6', dark: '#4a1f8f', light: '#c39bff', trim: '#ffffff', shoe: '#ffffff', sole: '#7b3dd6' },
    street: { name: '스트리트', main: '#2a2a2e', dark: '#141416', light: '#5a5a64', trim: '#ff5d8f', shoe: '#ff5d8f', sole: '#ffffff' },
    gold: { name: '골드', main: '#f0b429', dark: '#a8740a', light: '#ffe48a', trim: '#1c1230', shoe: '#ffffff', sole: '#f0b429' },
    blaze: { name: '하드 챔피언', main: '#f6f1ea', dark: '#cdbfb2', light: '#ffffff', trim: '#ff3d14', shoe: '#ff3d14', sole: '#1a0f14' },
  });
  // 경기장 테마: 도장(커리어 지역)마다 배경 색과 분위기가 바뀐다. 경기 규칙은 같음
  const ARENAS = (BB.ARENAS = {
    dusk: { name: '노을 체육관', led: '★ HOOP DUEL ★  후프 듀얼  ', wall: ['#1d2146', '#3a3f6e'], sky: ['#5b4b9a', '#d9718a', '#ffb36b'], city: 'rgba(40,30,80,0.85)', city2: 'rgba(30,24,60,0.95)', win: 'rgba(255,214,140,0.55)', stand: ['#1b1f3f', '#262c55'], seat: ['#2f4b9a', '#35529f'], fence: ['#20306b', '#141f4a'], floor: ['#b97b42', '#d9a15f', '#ebbb7c'], grain: '110,60,20', plank: true, light: '255,244,214' },
    street: { name: '동네 코트', led: '★ 동네 코트 ★  오늘도 한 판!  ', wall: ['#6e3426', '#8f4532'], sky: ['#4fa8ff', '#9fd8ff', '#e8f7ff'], city: 'rgba(46,110,70,0.85)', city2: 'rgba(30,86,52,0.95)', win: 'rgba(255,255,255,0.2)', stand: ['#4a2a20', '#5a3326'], seat: ['#c05a3a', '#d06a48'], fence: ['#2f7a4a', '#22603a'], floor: ['#5a5f6b', '#6c717d', '#7d8290'], grain: '20,20,30', plank: false, light: '255,255,230', brick: true },
    school: { name: '학교 체육관', led: '★ 교내 리그 ★  SCHOOL LEAGUE  ', wall: ['#2f4f7a', '#46689a'], sky: ['#8fc8ff', '#cfe8ff', '#f4fbff'], city: 'rgba(60,90,130,0.55)', city2: 'rgba(44,70,108,0.7)', win: 'rgba(255,255,255,0.55)', stand: ['#5a4632', '#6e5640'], seat: ['#d0a050', '#e0b260'], fence: ['#2f5f9a', '#22487a'], floor: ['#c98a48', '#dca262', '#efc084'], grain: '120,70,25', plank: true, light: '255,252,240' },
    beach: { name: '해변 코트', led: '★ BEACH CUP ★  해변 컵  ', wall: ['#0f6a8a', '#1a88a8'], sky: ['#2a8fe0', '#8fd8ff', '#ffe2a8'], city: 'rgba(20,110,150,0.75)', city2: 'rgba(12,86,120,0.85)', win: 'rgba(255,250,210,0.5)', stand: ['#c8a46a', '#d8b47a'], seat: ['#ff7a5a', '#ff9070'], fence: ['#1a9ab0', '#0f7a8e'], floor: ['#2f86b8', '#3a98ca', '#4aa8d8'], grain: '10,40,70', plank: false, light: '255,250,225' },
    city: { name: '네온 시티', led: '★ CITY LEAGUE ★  시티 리그  ', wall: ['#0d0a24', '#1d1540'], sky: ['#0b0626', '#2a0f4f', '#6a1f6f'], city: 'rgba(10,8,30,0.95)', city2: 'rgba(6,4,20,0.98)', win: 'rgba(255,90,220,0.7)', stand: ['#120d2c', '#1c1540'], seat: ['#6a2bbf', '#7b3cd0'], fence: ['#2a0f4f', '#160830'], floor: ['#3b2b5a', '#4d3a70', '#5e4a85'], grain: '200,120,255', plank: true, light: '255,140,240' },
    region: { name: '지역 체육관', led: '★ 지역 대회 ★  REGIONAL  ', wall: ['#a8946a', '#c9b48a'], sky: ['#bfe3ff', '#e6f4ff', '#ffffff'], city: 'rgba(110,140,160,0.6)', city2: 'rgba(90,120,140,0.7)', win: 'rgba(255,255,255,0.45)', stand: ['#7a5a30', '#8a6a3a'], seat: ['#2f8a5a', '#3aa06a'], fence: ['#2c5a8a', '#1e4570'], floor: ['#d9a45a', '#e8bb72', '#f3cd8c'], grain: '130,80,30', plank: true, light: '255,250,235' },
    nation: { name: '돔 스타디움', led: '★ 전국 대회 ★  NATIONALS  ', wall: ['#0e2a4a', '#1d4a7a'], sky: ['#1b3a6a', '#3a6aa8', '#8ec0ff'], city: 'rgba(10,30,60,0.85)', city2: 'rgba(6,22,46,0.95)', win: 'rgba(160,220,255,0.6)', stand: ['#0c2240', '#13325a'], seat: ['#1f6fd0', '#2a80e0'], fence: ['#0f3a7a', '#0a2a5c'], floor: ['#8a5a32', '#a8723f', '#c48a50'], grain: '80,40,15', plank: true, light: '220,240,255' },
    champ: { name: '챔피언 아레나', led: '★ CHAMPIONSHIP ★  챔피언십  ', wall: ['#2a0f14', '#4a1a22'], sky: ['#3a1020', '#8a2a2a', '#ffb347'], city: 'rgba(40,10,20,0.9)', city2: 'rgba(28,6,14,0.96)', win: 'rgba(255,200,90,0.75)', stand: ['#24090f', '#3a1018'], seat: ['#a8202a', '#c02a35'], fence: ['#5a1018', '#3a0a10'], floor: ['#6a3a1a', '#8a4e24', '#a8642e'], grain: '60,25,8', plank: true, light: '255,215,140' },
    world: { name: '오로라 돔', led: '★ WORLD TOUR ★  월드 투어  ', wall: ['#041a24', '#0a2e3e'], sky: ['#020b1f', '#0b3b4f', '#2bd1a0'], city: 'rgba(2,12,24,0.95)', city2: 'rgba(1,8,16,0.98)', win: 'rgba(120,255,220,0.6)', stand: ['#03141c', '#082230'], seat: ['#0f8a8a', '#13a0a0'], fence: ['#0a3a4a', '#052530'], floor: ['#2a3a55', '#34486a', '#3e5680'], grain: '150,200,255', plank: true, light: '180,255,240', aurora: true },
  });
  const kitColors = (team, kit) => (kit && KITS[kit] && KITS[kit].main ? Object.assign({}, TEAMS[team], KITS[kit]) : TEAMS[team]);

  // 7세그먼트 숫자
  const SEG = { '0': 0x3f, '1': 0x06, '2': 0x5b, '3': 0x4f, '4': 0x66, '5': 0x6d, '6': 0x7d, '7': 0x07, '8': 0x7f, '9': 0x6f, '-': 0x40, ' ': 0 };

  function makeRenderer(canvas) {
    let g = canvas.getContext('2d');
    let K = 1, bg = null, lastNow = 0, time = 0, curKits = [null, null], AR = ARENAS.dusk, curView = null;
    const fx = {
      banners: [], pops: [], parts: [], rings: [], shake: 0, flash: 0, flashColor: '#fff',
      frozen: [null, null], cheer: 0, fadeIn: 0, led: null, perfectBall: false, superBall: false,
      net: [{ swish: 0, sway: 0, swayV: 0, shake: 0 }, { swish: 0, sway: 0, swayV: 0, shake: 0 }],
      trail: [], anim: [newAnim(), newAnim()], ballAng: 0, camFlash: [], bolts: [], rainbowBall: false,
    };
    function newAnim() { return { phase: 0, blink: 2, sq: 1, sqV: 0, relT: 9, lean: 0, lastY: 0, held: false, wasHang: false, landT: 9, stealT: 9, zapT: 9, hist: [] }; }

    // 관중 배치 (고정 시드)
    // [사용자 피드백] "관중도 좀 더 입체적으로, 응원·환호하도록" → 음영 있는 몸·머리(미리 그려 둔 그림),
    //  응원 팀(옷 색)·옷 종류·소품, 박수·환호·파도타기·실점 때 머리 감싸기
    const crowd = [];
    (function () {
      const r = rng(7331);
      const skins = ['#f3c497', '#e0a877', '#c68a5c', '#8b5a3a', '#5d3b27', '#f7d7b5'];
      const hairs = ['#17110f', '#3a2213', '#6b3e1f', '#c9a04a', '#b33a2c', '#2a2a40', '#e7e1d6'];
      const neutral = ['#ffd23f', '#e8eaf6', '#ef476f', '#7b6cff', '#f1f1f1', '#ff5d8f', '#5b6b8a', '#3a3f58'];
      for (let row = 0; row < 4; row++) {
        const y = 344 + row * 40, sc = 0.82 + row * 0.07, gap = 30 * sc;
        for (let x = 12 + (row % 2) * gap / 2; x < W; x += gap) {
          if (r() < 0.1) continue;
          // 왼쪽 관중석은 주황 팀 팬이 많고, 오른쪽은 청록 팀 팬이 많다
          const side = x / W, tr = r();
          const team = tr < 0.42 * (1 - side) + 0.08 ? 0 : tr < 0.5 + 0.08 ? 1 : -1;
          const shirt = team === 0 ? (r() < 0.6 ? '#ff7a1a' : '#ff9f43') : team === 1 ? (r() < 0.6 ? '#17b3a3' : '#2ec4b6') : neutral[(r() * neutral.length) | 0];
          const pr = r();
          crowd.push({ x: x + (r() - 0.5) * 6, y, sc, row, team, skin: skins[(r() * skins.length) | 0], hair: hairs[(r() * hairs.length) | 0], shirt,
            ph: r() * TAU, arms: r() < 0.8, hairT: (r() * 6) | 0, sp: 7 + r() * 4, kind: (r() * 3) | 0, clap: r(), excite: 0.6 + r() * 0.7,
            prop: team >= 0 && pr < 0.12 ? 'sign' : team >= 0 && pr < 0.18 ? 'finger' : team >= 0 && pr < 0.26 ? 'towel' : null, spr: null });
        }
      }
    })();
    let crowdK = 0, waveT = 14, crowdBallX = W / 2; // 미리 그린 관중 그림의 해상도 / 다음 파도타기까지 남은 시간

    // ── 화면 크기 (고해상도 대응) ─────────────────────────
    // [사용자 피드백] "전체적으로 좀 느림" → 계산은 가볍고(한 프레임 2~4ms) 화면에 칠하는 양이 무겁다(고해상도 화면에서 2560px 넘게).
    //  실제 프레임 간격이 느리면 캔버스 해상도를 조금씩 낮추고(최저 75%: 너무 낮추면 흐리기만 함), 한동안 여유가 있으면 천천히 다시 올린다
    //  [사용자 피드백] "혼자 해도 엄청 끊김" → 해상도를 올렸다 내렸다 반복하면 바뀔 때마다 배경·관중 170명을 다시 그려 화면이 멈췄다.
    //  그래서 확실히 느릴 때(2초씩 두 번 연속) 한 단계만 내리고, 다시 올리지는 않는다(창 크기가 바뀔 때만 새로 맞춤)
    //  [2026-12-28 태블릿 실측] 해상도보다 먼저 관중석을 세 조각으로 나눠 한 프레임에 한 조각씩 그린다(parts). 터치 기기는 처음부터. 30장과 60장이 섞이면 중앙값은 멀쩡해 보여서 평균으로 본다
    let RQ = 1, rqT = [], rqBad = 0, parts = BB.touch ? 3 : 1;
    function autoRes(dtMs) {
      if (!(dtMs > 0 && dtMs < 120)) return;
      rqT.push(dtMs); if (rqT.length < 90) return;
      const avg = rqT.reduce((a, b) => a + b, 0) / rqT.length; rqT = [];
      if (avg <= 21) { rqBad = 0; return; }
      if (parts < 3) { parts = 3; rqBad = 0; } else if (RQ > 0.75 && ++rqBad >= 2) { RQ = 0.75; rqBad = 0; }
    }
    // 배경 + 관중석. 나눠 그릴 때는 따로 그려 둔 그림을 한 프레임에 한 조각씩 고친다(관중은 초당 20번, 선수·공·전광판은 매 프레임 그대로)
    //  한 프레임 걸러 통째로 그리면 그 프레임만 무거워져 한 장씩 놓쳤다 → 고르게 나눔
    let back = null, backOf = null, backSide = 0;
    function drawBack() {
      const dt = fx.dtCrowd || 0;
      if (parts === 1) { g.drawImage(bg, 0, 0, W, H); drawCrowd(dt, 0, W); return; }
      const all = backOf !== bg; backSide = (backSide + 1) % parts;
      if (!back) { const cv = document.createElement('canvas'); back = cv.getContext('2d', { alpha: false }); }
      if (back.canvas.width !== canvas.width || back.canvas.height !== canvas.height) { back.canvas.width = canvas.width; back.canvas.height = canvas.height; }
      const main = g, cut = (i) => Math.round(W * i / parts * K) / K, x0 = all ? 0 : cut(backSide), x1 = all ? W : cut(backSide + 1); g = back; g.setTransform(K, 0, 0, K, 0, 0);
      g.save();
      try { g.beginPath(); g.rect(x0, 0, x1 - x0, H); g.clip(); g.drawImage(bg, 0, 0, W, H); drawCrowd(dt, x0, x1); } finally { g.restore(); g = main; }
      backOf = bg;
      g.drawImage(back.canvas, 0, 0, W, H); g.lineCap = 'round'; // 관중 팔을 그린 뒤의 선 모양을 이어받던 것과 같게
    }
    function fit() {
      const dpr = Math.min(BB.lite ? 1.5 : 2, window.devicePixelRatio || 1) * RQ; // 휴대폰은 1.5배까지만
      const cw = Math.max(640, Math.round((canvas.clientWidth || W) * dpr / 16) * 16);
      if (canvas.width !== cw) { canvas.width = cw; canvas.height = Math.round(cw * H / W); bg = null; }
      K = canvas.width / W;
      g.setTransform(K, 0, 0, K, 0, 0);
    }

    // ── 미리 그려 두기 ───────────────────────────────────
    // [2026-12-28 갤럭시 탭 S6 Lite 실측] 전광판 점무늬(사각형 300여 개)·점수판·가만히 있는 골대를 매 프레임 새로 칠해 초당 30장까지 떨어졌다.
    //  → 내용(key)이 바뀔 때만 따로 그려 두고 그림 한 장으로 붙인다. 화면 픽셀에 맞춰 두어 모습은 그대로
    const LY = {}; let fontV = 0;
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { fontV++; }); // 글꼴이 늦게 오면 다시 그림
    function layer(name, key, x, y, w, h, paint, dx) {
      const kk = [K, fontV, g.lineCap, g.lineJoin, key].join('|'); let L = LY[name];
      if (!L) { const cv = document.createElement('canvas'); L = LY[name] = { cv, c: cv.getContext('2d') }; }
      if (L.k !== kk) {
        L.x = Math.floor(x * K); L.y = Math.floor(y * K); const pw = Math.ceil((x + w) * K) - L.x, ph = Math.ceil((y + h) * K) - L.y, c = L.c, main = g;
        if (L.cv.width !== pw || L.cv.height !== ph) { L.cv.width = pw; L.cv.height = ph; } else { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, pw, ph); }
        c.setTransform(K, 0, 0, K, -L.x, -L.y); c.lineCap = main.lineCap; c.lineJoin = main.lineJoin;
        g = c; try { paint(); } finally { g = main; }
        L.k = kk; L.cap = c.lineCap; L.join = c.lineJoin;
      }
      g.drawImage(L.cv, L.x / K + (dx || 0), L.y / K, L.cv.width / K, L.cv.height / K);
      g.lineCap = L.cap; g.lineJoin = L.join; // 뒤에 그리는 것들이 이어받던 선 모양까지 같게
    }

    // ── 공용 도형 ────────────────────────────────────────
    function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    function circle(x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
    function starPath(x, y, r, n, inner) { g.beginPath(); for (let k = 0; k < n * 2; k++) { const a = -Math.PI / 2 + k * Math.PI / n, q = k % 2 ? r * inner : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
    function limb(points, wOut, wIn, col) {
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(points[0], points[1]); for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
      g.strokeStyle = OUT; g.lineWidth = wOut; g.stroke();
      g.strokeStyle = col; g.lineWidth = wIn; g.stroke();
    }
    function ik(ax, ay, tx, ty, l1, l2, bend, stretch) {
      let dx = tx - ax, dy = ty - ay, d = Math.hypot(dx, dy);
      if (stretch && d > l1 + l2) { const k = Math.min(stretch, d / (l1 + l2)); l1 *= k; l2 *= k; } // 만화식으로 팔이 늘어남
      const mx = l1 + l2 - 0.5;
      if (d > mx) { dx *= mx / d; dy *= mx / d; d = mx; }
      if (d < 1) d = 1;
      const a = Math.atan2(dy, dx);
      const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
      const ang = a + bend * A;
      return [ax, ay, ax + Math.cos(ang) * l1, ay + Math.sin(ang) * l1, ax + dx, ay + dy];
    }

    // ── 경기장 배경 (한 번 그려 캐시) ─────────────────────
    function buildBackground() {
      bg = document.createElement('canvas'); bg.width = Math.round(W * K); bg.height = Math.round(H * K);
      const prev = g; g = bg.getContext('2d'); g.scale(K, K);
      const b = g;
      // 뒷벽: 해 질 녘 도시가 보이는 큰 유리창이 있는 실내 경기장
      let gr = b.createLinearGradient(0, 0, 0, 330);
      gr.addColorStop(0, AR.wall[0]); gr.addColorStop(1, AR.wall[1]);
      b.fillStyle = gr; b.fillRect(0, 0, W, 340);
      if (AR.brick) { // 벽돌 무늬(동네 코트)
        b.strokeStyle = 'rgba(0,0,0,0.18)'; b.lineWidth = 1.5;
        for (let y = 50, r0 = 0; y < 340; y += 16, r0++) { b.beginPath(); b.moveTo(0, y); b.lineTo(W, y); b.stroke(); for (let x = (r0 % 2) * 20; x < W; x += 40) { b.beginPath(); b.moveTo(x, y); b.lineTo(x, y + 16); b.stroke(); } }
      }
      // 창
      const winTop = 70, winBot = 268;
      for (let i = 0; i < 4; i++) {
        const x0 = 170 + i * 240, x1 = x0 + 220;
        const sky = b.createLinearGradient(0, winTop, 0, winBot);
        sky.addColorStop(0, AR.sky[0]); sky.addColorStop(0.55, AR.sky[1]); sky.addColorStop(1, AR.sky[2]);
        b.fillStyle = sky; b.fillRect(x0, winTop, x1 - x0, winBot - winTop);
        if (AR.aurora) { // 오로라 띠
          for (let k = 0; k < 3; k++) { b.strokeStyle = ['rgba(90,255,180,0.35)', 'rgba(120,200,255,0.28)', 'rgba(200,120,255,0.22)'][k]; b.lineWidth = 10 - k * 2; b.beginPath();
            for (let x = x0; x <= x1; x += 10) b.lineTo(x, winTop + 30 + k * 16 + Math.sin((x + i * 90) / 40 + k) * 10); b.stroke(); }
        }
        // 도시 실루엣
        const r = rng(91 + i);
        b.fillStyle = AR.city;
        for (let x = x0; x < x1; x += 14 + r() * 16) {
          const bw = 12 + r() * 20, bh = 30 + r() * 90;
          b.fillRect(x, winBot - bh, bw, bh);
          b.fillStyle = AR.win;
          for (let wy = winBot - bh + 6; wy < winBot - 6; wy += 9) for (let wx = x + 3; wx < x + bw - 3; wx += 6) if (r() < 0.35) b.fillRect(wx, wy, 2, 3);
          b.fillStyle = AR.city;
        }
        b.fillStyle = AR.city2;
        for (let x = x0; x < x1; x += 10 + r() * 12) { const bh = 10 + r() * 35; b.fillRect(x, winBot - bh, 9 + r() * 12, bh); }
        // 창틀
        b.strokeStyle = '#151833'; b.lineWidth = 8; b.strokeRect(x0, winTop, x1 - x0, winBot - winTop);
        b.lineWidth = 4; for (let k = 1; k < 3; k++) { b.beginPath(); b.moveTo(x0 + (x1 - x0) * k / 3, winTop); b.lineTo(x0 + (x1 - x0) * k / 3, winBot); b.stroke(); }
        b.beginPath(); b.moveTo(x0, (winTop + winBot) / 2); b.lineTo(x1, (winTop + winBot) / 2); b.stroke();
        // 유리 반사
        b.fillStyle = 'rgba(255,255,255,0.07)';
        b.beginPath(); b.moveTo(x0 + 20, winTop); b.lineTo(x0 + 70, winTop); b.lineTo(x0 + 10, winBot); b.lineTo(x0 - 40 < x0 ? x0 : x0, winBot); b.fill();
      }
      // 지붕 트러스
      b.strokeStyle = '#121531'; b.lineWidth = 6;
      b.beginPath(); b.moveTo(0, 46); b.lineTo(W, 46); b.moveTo(0, 18); b.lineTo(W, 18); b.stroke();
      b.lineWidth = 3;
      for (let x = 0; x < W; x += 40) { b.beginPath(); b.moveTo(x, 18); b.lineTo(x + 20, 46); b.lineTo(x + 40, 18); b.stroke(); }
      // 조명 빛줄기
      for (let i = 0; i < 5; i++) {
        const x = 128 + i * 256;
        const lg = b.createLinearGradient(x, 46, x, 520);
        lg.addColorStop(0, `rgba(${AR.light},0.22)`); lg.addColorStop(1, `rgba(${AR.light},0)`);
        b.fillStyle = lg; b.beginPath(); b.moveTo(x - 14, 46); b.lineTo(x + 14, 46); b.lineTo(x + 120, 520); b.lineTo(x - 120, 520); b.fill();
        b.fillStyle = '#fff6dc'; rrOn(b, x - 16, 44, 32, 8, 3); b.fill();
      }
      // 걸개(챔피언 배너) — 팀 색, 창 사이 기둥에
      for (const [x, t] of [[400, 0], [880, 1]]) {
        b.fillStyle = TEAMS[t].dark; b.beginPath(); b.moveTo(x - 18, 112); b.lineTo(x + 18, 112); b.lineTo(x + 18, 186); b.lineTo(x, 198); b.lineTo(x - 18, 186); b.closePath(); b.fill();
        b.strokeStyle = TEAMS[t].light; b.lineWidth = 2; b.stroke();
        b.fillStyle = '#ffe58a'; starPath(x, 138, 10, 5, 0.45); b.fill();
        b.fillStyle = '#fff'; b.font = `800 10px ${FONT}`; b.textAlign = 'center'; b.fillText(TEAMS[t].tag, x, 170);
      }
      // 관중석 벽 + 좌석 줄
      gr = b.createLinearGradient(0, 300, 0, 500);
      gr.addColorStop(0, AR.stand[0]); gr.addColorStop(1, AR.stand[1]);
      b.fillStyle = gr; b.fillRect(0, 300, W, 200);
      b.fillStyle = 'rgba(255,255,255,0.05)'; b.fillRect(0, 300, W, 3);
      for (let row = 0; row < 4; row++) {
        const y = 344 + row * 40, sc = 0.82 + row * 0.07;
        b.fillStyle = '#151936'; b.fillRect(0, y + 8 * sc, W, 30 * sc);
        b.fillStyle = row % 2 ? AR.seat[0] : AR.seat[1];
        for (let x = 4 + (row % 2) * 15 * sc; x < W; x += 30 * sc) { rrOn(b, x - 11 * sc, y + 2 * sc, 22 * sc, 14 * sc, 4); b.fill(); }
      }
      // 광고 펜스(패딩 벽) — 전광판 띠는 매 프레임 그림
      gr = b.createLinearGradient(0, 488, 0, 566);
      gr.addColorStop(0, AR.fence[0]); gr.addColorStop(1, AR.fence[1]);
      b.fillStyle = gr; b.fillRect(0, 488, W, 78);
      b.fillStyle = 'rgba(255,255,255,0.12)'; b.fillRect(0, 488, W, 3);
      for (let x = 0; x < W; x += 160) { b.fillStyle = 'rgba(0,0,0,0.25)'; b.fillRect(x, 488, 3, 78); }
      b.fillStyle = '#0b1230'; b.fillRect(0, 498, W, 44);
      // 바닥(나무)
      gr = b.createLinearGradient(0, 566, 0, H);
      gr.addColorStop(0, AR.floor[0]); gr.addColorStop(0.5, AR.floor[1]); gr.addColorStop(1, AR.floor[2]);
      b.fillStyle = gr; b.fillRect(0, 566, W, H - 566);
      // 판자 결
      const r2 = rng(5);
      for (let y = 568, k = 0; y < H; k++) {
        const step = 5 + (y - 566) / 22;
        b.strokeStyle = `rgba(${AR.grain},0.22)`; b.lineWidth = 1;
        if (AR.plank) { b.beginPath(); b.moveTo(0, y); b.lineTo(W, y); b.stroke(); }
        b.strokeStyle = `rgba(${AR.grain},0.16)`;
        if (AR.plank) for (let x = r2() * 120; x < W; x += 90 + r2() * 120) { b.beginPath(); b.moveTo(x, y); b.lineTo(x, y + step); b.stroke(); }
        else for (let k2 = 0; k2 < 10; k2++) { b.fillStyle = `rgba(${AR.grain},0.12)`; b.fillRect(r2() * W, y + r2() * step, 2, 1.5); } // 아스팔트 알갱이
        b.fillStyle = `rgba(${k % 2 ? '255,230,190' : '120,70,30'},0.05)`; b.fillRect(0, y, W, step);
        y += step;
      }
      // 조명 반사
      for (let i = 0; i < 5; i++) {
        const x = 128 + i * 256;
        const rg = b.createRadialGradient(x, 640, 4, x, 640, 150);
        rg.addColorStop(0, `rgba(${AR.light},0.28)`); rg.addColorStop(1, `rgba(${AR.light},0)`);
        b.fillStyle = rg; b.save(); b.translate(x, 640); b.scale(1, 0.28); b.translate(-x, -640); b.beginPath(); b.arc(x, 640, 150, 0, TAU); b.fill(); b.restore();
      }
      // 코트 라인
      const xL = 0.22, xR = C.courtW - 0.22;
      const quad = (x0, x1, d0, d1) => { b.beginPath(); b.moveTo(fpx(x0, d0), fpy(d0)); b.lineTo(fpx(x1, d0), fpy(d0)); b.lineTo(fpx(x1, d1), fpy(d1)); b.lineTo(fpx(x0, d1), fpy(d1)); b.closePath(); };
      // 페인트존 + 3점 원
      const threeLines = []; // 3점 라인은 센터 로고 위에 그린다(두 골대 라인이 가운데에서 교차하는 게 보이게)
      for (let hoop = 0; hoop < 2; hoop++) {
        const rx = hoop === 0 ? C.rimInset : C.courtW - C.rimInset, inward = hoop === 0 ? 1 : -1;
        const base = hoop === 0 ? xL : xR;
        // 이 게임만의 라인: 짧은 페인트존 + 큰 D자 3점 라인. D자 바깥 끝 = 3점 기준(threeDist)
        //  [사용자 피드백 2026-12-21] 3점 라인을 멀리(두 골대의 라인이 코트 가운데에서 교차) → 페인트존은 예전 크기 그대로, 3점 라인만 멀리
        const rc = 2.0, laneEnd = rx + inward * (C.threeDist - rc), paintEnd = rx + inward * 1.3;
        const T = TEAMS[hoop === 0 ? 1 : 0]; // 그 골대를 지키는 팀 색
        const cx = fpx(laneEnd, 0.53), cy = fpy(0.53), ry = (fpy(0.94) - fpy(0.12)) / 2;
        // 반원 안(2점 구역) 채우기
        b.beginPath(); b.ellipse(cx, cy, rc * PX, ry, 0, -Math.PI / 2, Math.PI / 2, inward < 0);
        b.fillStyle = hexA(T.main, 0.2); b.fill();
        quad(base, laneEnd, 0.12, 0.94); b.fillStyle = hexA(T.main, 0.2); b.fill();
        quad(base, paintEnd, 0.3, 0.76);
        b.fillStyle = hexA(T.main, 0.5); b.fill();
        b.strokeStyle = 'rgba(255,255,255,0.92)'; b.lineWidth = 3; b.stroke();
        threeLines.push(() => {
          // 3점 라인(굵게, 바깥에 그 골대를 지키는 팀 색 테)
          b.beginPath(); b.moveTo(fpx(base, 0.12), fpy(0.12)); b.lineTo(fpx(laneEnd, 0.12), fpy(0.12));
          b.ellipse(cx, cy, rc * PX, ry, 0, -Math.PI / 2, Math.PI / 2, inward < 0);
          b.lineTo(fpx(base, 0.94), fpy(0.94));
          b.strokeStyle = hexA(T.light, 0.85); b.lineWidth = 8; b.stroke();
          b.strokeStyle = '#ffffff'; b.lineWidth = 3.5; b.stroke();
          // 바닥 글씨 "3"(라인 바로 바깥)
          b.save(); b.translate(fpx(rx + inward * (C.threeDist - 0.2), 0.24), fpy(0.24)); b.scale(1, 0.45);
          b.font = `800 44px ${FONT}`; b.textAlign = 'center'; b.textBaseline = 'middle';
          b.fillStyle = hexA(T.light, 0.55); b.fillText('3', 0, 0); b.restore();
        });
      }
      b.strokeStyle = 'rgba(255,255,255,0.95)'; b.lineWidth = 3.5;
      quad(xL, xR, 0, 1); b.stroke();
      b.beginPath(); b.moveTo(fpx(C.courtW / 2, 0), fpy(0)); b.lineTo(fpx(C.courtW / 2, 1), fpy(1)); b.stroke();
      // 센터 서클 + 로고
      const ccx = W / 2, ccy = fpy(0.5);
      b.beginPath(); b.ellipse(ccx, ccy, 1.0 * PX, 44, 0, 0, TAU); b.fillStyle = 'rgba(32,48,107,0.55)'; b.fill(); b.stroke();
      b.save(); b.translate(ccx, ccy); b.scale(1, 0.42);
      // 센터 엠블럼: 공 모양 + 이름
      b.fillStyle = '#ff7a1a'; b.beginPath(); b.arc(0, 0, 62, 0, TAU); b.fill();
      b.strokeStyle = 'rgba(28,18,48,0.85)'; b.lineWidth = 5; b.stroke();
      b.lineWidth = 3.5; b.beginPath(); b.moveTo(-62, 0); b.lineTo(62, 0); b.moveTo(0, -62); b.lineTo(0, 62); b.stroke();
      b.beginPath(); b.arc(-80, 0, 58, -0.8, 0.8); b.stroke(); b.beginPath(); b.arc(80, 0, 58, Math.PI - 0.8, Math.PI + 0.8); b.stroke();
      b.fillStyle = '#fff3df'; b.font = `800 30px ${FONT}`; b.textAlign = 'center'; b.textBaseline = 'middle';
      b.lineWidth = 7; b.strokeStyle = 'rgba(28,18,48,0.9)'; b.strokeText('HOOP DUEL', 0, 4); b.fillText('HOOP DUEL', 0, 4);
      b.restore();
      for (const f3 of threeLines) f3();
      // 앞쪽 바깥 띠
      gr = b.createLinearGradient(0, 704, 0, H); gr.addColorStop(0, '#20306b'); gr.addColorStop(1, '#101a42');
      b.fillStyle = gr; b.fillRect(0, 704, W, H - 704);
      b.fillStyle = '#ff7a1a'; b.fillRect(0, 704, W, 3);
      g = prev;
    }
    function rrOn(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
    function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }

    // ── 관중 ────────────────────────────────────────────
    // 한 사람의 몸·머리를 음영(빛은 왼쪽 위)으로 미리 그려 둔다: 로컬 단위(s=1), 원점 = 몸 위쪽 가운데
    const FAN_BOX = { x: -16, y: -27, w: 32, h: 45 };
    // [2026-12-24 갤럭시 S21 실측] 관중마다 캔버스를 따로 두면(170여 장) 그래픽 칩이 한 장면에 그림을 190번 갈아 끼워 초당 9장까지 떨어졌다.
    //  → 모두 큰 그림 한 장(crowdCv)에 모아 두고 잘라 쓴다. 모습은 그대로
    //  [2026-12-28 갤럭시 탭 S6 Lite 실측] 팔·눈·입을 매번 선과 도형으로 그리면 한 장면에 곡선 계산이 30번 넘게 생겨 크롬이 못 따라왔다 → 이것도 같은 그림판에 담아 돌려 붙인다
    let crowdCv = null, bits = null;
    const ARM_P = 2.6, ARM_L = 20, ARM_S = 8; // 팔 그림의 여백 / 든 팔(소매 있음) 길이 / 박수 치는 팔 길이
    const BITS = { // 모두 같이 쓰는 작은 그림: [왼쪽, 위, 너비, 높이](머리 기준 단위), 그리기
      open: [-3, -3, 6, 6, (c) => { c.fillStyle = '#5a1420'; c.beginPath(); c.arc(0, 0, 2.3, 0, TAU); c.fill(); }],
      clap: [-2.5, -7, 5, 3.5, (c) => { c.fillStyle = '#5a1420'; c.beginPath(); c.arc(0, -6.2, 1.7, 0, Math.PI); c.fill(); }],
      smile: [0, 0, 1, 1, (c) => { c.strokeStyle = '#1b1020'; c.lineWidth = 1.1; c.lineCap = 'round'; c.beginPath(); for (const q of [-1, 1]) { c.moveTo(q * 4, -9); c.lineTo(q * 2.4, -10.5); c.lineTo(q * 0.9, -9); } c.stroke(); }],
      sad: [0, 0, 1, 1, (c) => { c.strokeStyle = '#1b1020'; c.lineWidth = 1.1; c.lineCap = 'round'; c.beginPath(); c.arc(0, -3.8, 2, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }],
    };
    const FAN_K = 2; // 아주 큰 화면에서도 그림판이 너무 커지지 않게(2배까지만)
    function paintArm(c, f, L, sleeve) {
      const m = L * 0.45, ln = (a, b, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(a, 0); c.lineTo(b, 0); c.stroke(); };
      c.lineCap = 'round'; ln(0, L, 4.4, 'rgba(15,10,30,0.55)'); ln(m, L, 3, shadeHex(f.skin, 0.85)); if (sleeve) ln(0, m, 3.4, f.shirt);
      c.fillStyle = f.skin; c.beginPath(); c.arc(L, 0, 2.1, 0, TAU); c.fill();
    }
    function buildFans() {
      const K = Math.min(FAN_K, canvas.width / W);
      const PAD = 2, cell = (f) => [Math.ceil(FAN_BOX.w * K * f.sc), Math.ceil(FAN_BOX.h * K * f.sc)], MAXW = 2048;
      let x = PAD, y = PAD, rowH = 0, wide = 0;
      const put = (w, h) => { w = Math.ceil(w); h = Math.ceil(h); if (x + w + PAD > MAXW) { x = PAD; y += rowH + PAD; rowH = 0; } const r = [x, y, w, h]; x += w + PAD; wide = Math.max(wide, x); rowH = Math.max(rowH, h); return r; };
      for (const f of crowd) { const [w, h] = cell(f); f.face = [0, 1, 2, 3, 4].map(() => put(w, h)); f.spr = f.face[1]; } // 얼굴 다섯: 왼쪽 보기·가운데·오른쪽 보기·눈웃음·시무룩
      for (const f of crowd) { const k = K * f.sc; f.armL = put((ARM_L + ARM_P * 2) * k, ARM_P * 2 * k); f.armS = put((ARM_S + ARM_P * 2) * k, ARM_P * 2 * k); }
      bits = {}; for (const n in BITS) bits[n] = put(BITS[n][2] * K, BITS[n][3] * K);
      crowdCv = document.createElement('canvas'); crowdCv.width = wide; crowdCv.height = y + rowH + PAD;
      const c = crowdCv.getContext('2d');
      const body = document.createElement('canvas'); body.width = wide; body.height = crowdCv.height; const bc = body.getContext('2d'); // 몸만 그린 판(같은 캔버스끼리 복사하면 한 번마다 통째로 복제돼 느리다)
      for (const f of crowd) { bc.save(); bc.beginPath(); bc.rect(f.spr[0], f.spr[1], f.spr[2], f.spr[3]); bc.clip(); bc.translate(f.spr[0], f.spr[1]); paintFan(bc, f); bc.restore(); }
      // 몸 그림 위에 눈(공 쪽 세 방향)·표정을 얹은 다섯 장을 만든다 → 경기 중에는 관중 한 명에 그림 한 장이면 된다
      for (const f of crowd) {
        const [x0, y0, w, h] = f.spr;
        for (let n = 0; n < 5; n++) {
          const r = f.face[n]; c.drawImage(body, x0, y0, w, h, r[0], r[1], w, h);
          c.save(); c.beginPath(); c.rect(r[0], r[1], w, h); c.clip(); c.translate(r[0], r[1]); c.scale(w / FAN_BOX.w, h / FAN_BOX.h); c.translate(-FAN_BOX.x, -FAN_BOX.y);
          if (n === 3) BITS.smile[4](c); else { const lk = n === 4 ? 0 : (n - 1) * 1.1; c.fillStyle = '#1b1020'; c.fillRect(-3.5 + lk, -11, 1.8, 2.2); c.fillRect(2 + lk, -11, 1.8, 2.2); }
          if (n === 4) BITS.sad[4](c); c.restore();
        }
      }
      const at = (r, w, h, ox, oy, fn) => { c.save(); c.beginPath(); c.rect(r[0], r[1], r[2], r[3]); c.clip(); c.translate(r[0], r[1]); c.scale(r[2] / w, r[3] / h); c.translate(ox, oy); fn(); c.restore(); };
      for (const f of crowd) { at(f.armL, ARM_L + ARM_P * 2, ARM_P * 2, ARM_P, ARM_P, () => paintArm(c, f, ARM_L, true)); at(f.armS, ARM_S + ARM_P * 2, ARM_P * 2, ARM_P, ARM_P, () => paintArm(c, f, ARM_S, false)); }
      for (const n in BITS) { const B = BITS[n]; at(bits[n], B[2], B[3], -B[0], -B[1], () => B[4](c)); }
    }
    function paintFan(x, f) {
      const k = Math.min(FAN_K, K) * f.sc; x.scale(k, k); x.translate(-FAN_BOX.x, -FAN_BOX.y);
      const sk = f.skin, shd = shadeHex(sk, 0.72), hl = mixHex(sk, '#ffffff', 0.28), sh = f.shirt, shD = shadeHex(sh, 0.58), shL = mixHex(sh, '#ffffff', 0.25);
      // 몸(어깨가 둥근 상체)
      const body = () => { x.beginPath(); x.moveTo(-10, 17); x.lineTo(-10.5, 4); x.quadraticCurveTo(-10.5, -2, -4, -2.5); x.lineTo(4, -2.5); x.quadraticCurveTo(10.5, -2, 10.5, 4); x.lineTo(10, 17); x.closePath(); };
      body(); let gr = x.createLinearGradient(-11, 0, 11, 0); gr.addColorStop(0, shL); gr.addColorStop(0.45, sh); gr.addColorStop(1, shD); x.fillStyle = gr; x.fill();
      gr = x.createLinearGradient(0, -3, 0, 17); gr.addColorStop(0, 'rgba(255,255,255,0.16)'); gr.addColorStop(0.35, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.35)'); x.fillStyle = gr; x.fill();
      x.strokeStyle = 'rgba(15,10,30,0.55)'; x.lineWidth = 1.1; x.stroke();
      if (f.kind === 0 && f.team >= 0) { x.fillStyle = 'rgba(255,255,255,0.75)'; x.fillRect(-10.3, 6, 20.6, 1.6); x.font = '900 7px sans-serif'; x.textAlign = 'center'; x.fillStyle = 'rgba(255,255,255,0.85)'; x.fillText(String(((f.x * 7) | 0) % 30 + 1), 0, 14); } // 유니폼: 줄·번호
      if (f.kind === 1) { x.strokeStyle = shD; x.lineWidth = 2.2; x.beginPath(); x.ellipse(0, -1.5, 6.5, 2.6, 0, Math.PI * 0.05, Math.PI * 0.95, true); x.stroke(); } // 후드
      // 목 + 머리 그림자
      x.fillStyle = shd; x.fillRect(-2.6, -5, 5.2, 4);
      x.fillStyle = 'rgba(0,0,0,0.28)'; x.beginPath(); x.ellipse(0.8, -1.2, 6.5, 2.2, 0, 0, TAU); x.fill();
      // 귀
      for (const ex of [-7.6, 7.6]) { x.fillStyle = ex < 0 ? sk : shd; x.beginPath(); x.ellipse(ex, -10, 1.6, 2.4, 0, 0, TAU); x.fill(); }
      // 머리(구): 왼쪽 위가 밝고 오른쪽 아래가 어둡게
      gr = x.createRadialGradient(-2.6, -13.2, 0.8, 0, -10, 8.4); gr.addColorStop(0, hl); gr.addColorStop(0.55, sk); gr.addColorStop(1, shd);
      x.fillStyle = gr; x.beginPath(); x.ellipse(0, -10, 7.4, 8, 0, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(15,10,30,0.5)'; x.lineWidth = 0.9; x.stroke();
      x.fillStyle = 'rgba(0,0,0,0.12)'; x.beginPath(); x.ellipse(0.6, -8.6, 1.2, 1.8, 0, 0, TAU); x.fill(); // 코 그림자
      // 머리카락(볼륨 + 빛 반사)
      const hc = f.hair, hD = shadeHex(hc, 0.6), hL = mixHex(hc, '#ffffff', 0.3);
      gr = x.createLinearGradient(-8, -19, 6, -8); gr.addColorStop(0, hL); gr.addColorStop(0.5, hc); gr.addColorStop(1, hD); x.fillStyle = gr;
      x.beginPath();
      if (f.hairT === 0) { x.ellipse(0, -11.6, 7.9, 6.6, 0, Math.PI, TAU); x.quadraticCurveTo(4, -12.5, -7.9, -11.6); }
      else if (f.hairT === 1) { x.ellipse(0, -14.5, 8.8, 7.4, 0, 0, TAU); } // 곱슬·아프로
      else if (f.hairT === 2) { x.ellipse(0, -11, 8.3, 7.6, 0, Math.PI * 0.92, Math.PI * 2.08); x.lineTo(8.6, -3); x.lineTo(6.5, -3); x.lineTo(6.5, -9); x.lineTo(-6.5, -9); x.lineTo(-6.5, -3); x.lineTo(-8.6, -3); x.closePath(); } // 긴 머리
      else if (f.hairT === 3) { x.ellipse(0, -12.4, 7.2, 5.6, 0, Math.PI, TAU); } // 짧은 머리
      else if (f.hairT === 4) { x.ellipse(0, -12.6, 7.9, 6, 0, Math.PI * 1.05, Math.PI * 1.95); x.lineTo(7.9, -11); x.lineTo(-7.9, -11); x.closePath(); x.fill(); x.beginPath(); x.fillStyle = f.team >= 0 ? (f.team === 0 ? '#ff7a1a' : '#17b3a3') : '#e8eaf6'; x.ellipse(0, -14, 8.2, 4.6, 0, Math.PI, TAU); x.lineTo(11.5, -13.6); x.lineTo(7, -12.4); x.closePath(); } // 모자
      else { x.ellipse(0, -13.6, 6.4, 4.6, 0, Math.PI, TAU); } // 까까머리
      x.fill();
      x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = 1; x.beginPath(); x.arc(-1.6, -12.5, 5, Math.PI * 1.15, Math.PI * 1.45); x.stroke(); // 머리 윤기
    }
    let armM = null; // 팔을 돌려 붙이기 전의 화면 변환
    function fanArm(x0, y0, x1, y1, f, s, sleeve) { // 팔: 소매(옷 색) → 맨팔 → 손
      const r = sleeve ? f.armL : f.armS, L = sleeve ? ARM_L : ARM_S, d = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / d, uy = (y1 - y0) / d, q = armM.a * d / (L * s);
      g.setTransform(ux * q, uy * q, -uy * armM.a, ux * armM.a, armM.e + x0 * armM.a, armM.f + y0 * armM.a);
      g.drawImage(crowdCv, r[0], r[1], r[2], r[3], -ARM_P * s, -ARM_P * s, (L + ARM_P * 2) * s, ARM_P * 2 * s);
    }
    function bit(n, x, y, s, sy) { const B = BITS[n], r = bits[n]; g.drawImage(crowdCv, r[0], r[1], r[2], r[3], x + B[0] * s, y + B[1] * (sy || s), B[2] * s, B[3] * (sy || s)); }
    function drawCrowd(dt0, x0, x1) { // x0~x1에 걸친 관중만
      const ch = Math.min(1, fx.cheer);
      if (crowdK !== K) { crowdK = K; buildFans(); }
      armM = g.getTransform();
      // 파도타기: 조용할 때 가끔 관중석을 따라 한 바퀴 지나간다
      waveT -= dt0; if (waveT < -4) waveT = 18 + Math.random() * 10;
      const waveX = waveT < 0 ? (-waveT / 4) * (W + 200) - 100 : -999;
      const tm = fx.cheerTeamT != null && time - fx.cheerTeamT < 2.6 ? fx.cheerTeam : -1; // 방금 점수 낸 팀
      const ballX = crowdBallX;
      for (let row = 0; row < 4; row++) {
        const list = [], s = 0.82 + row * 0.07;
        // 1) 상태 정하기 + 뒤쪽 팔(들어 올린 팔)
        for (const f of crowd) {
          if (f.row !== row || f.x < x0 - 34 || f.x > x1 + 34) continue;
          let mood = 'sit', lift = 0;
          const wv = Math.abs(f.x - waveX) < 70 ? 1 - Math.abs(f.x - waveX) / 70 : 0;
          if (tm >= 0 && f.team === 1 - tm && ch > 0.3) mood = 'sad';
          else if (ch > 0.25 && (f.arms || f.team === tm)) mood = 'cheer';
          else if (wv > 0) mood = 'wave';
          else if (ch > 0.05 || (f.clap < 0.22 && Math.sin(time * 0.5 + f.ph * 3) > 0.2)) mood = 'clap';
          const ex = mood === 'cheer' ? ch * f.excite * (f.team === tm ? 1.4 : 1) : 0;
          if (mood === 'cheer') lift = Math.max(0, Math.sin(time * f.sp + f.ph)) * 8 * ex * s;
          else if (mood === 'wave') lift = wv * 12 * s;
          else lift = Math.sin(time * 1.6 + f.ph) * 0.8;
          const x = f.x, y = f.y - lift, shY = y + 1 * s, shX = 8.5 * s;
          const it = { f, x, y, mood, ex, prop: null };
          if (mood === 'cheer' || mood === 'wave') {
            const w = mood === 'wave' ? 0 : Math.sin(time * 12 + f.ph) * 4 * s, up = mood === 'wave' ? 22 * s : 17 * s;
            if (f.prop === 'sign' && mood === 'cheer') {
              const sx0 = x + Math.sin(time * 6 + f.ph) * 3 * s, sy0 = y - 30 * s;
              fanArm(x - shX, shY, sx0 - 8 * s, sy0 + 7 * s, f, s, true); fanArm(x + shX, shY, sx0 + 8 * s, sy0 + 7 * s, f, s, true);
              it.prop = ['sign', sx0, sy0];
            } else if (f.prop === 'towel' && mood === 'cheer') {
              const hx = x + 10 * s + w, hy = y - up;
              fanArm(x - shX, shY, x - 12 * s - w * 0.5, y - 10 * s, f, s, true); fanArm(x + shX, shY, hx, hy, f, s, true);
              it.prop = ['towel', hx, hy];
            } else {
              fanArm(x - shX, shY, x - 12 * s + w, y - up, f, s, true); fanArm(x + shX, shY, x + 12 * s - w, y - up, f, s, true);
              if (f.prop === 'finger' && mood === 'cheer') it.prop = ['finger', x + 12 * s - w, y - up];
            }
          }
          list.push(it);
        }
        g.setTransform(armM);
        // 2) 소품(응원판·수건·폼 손가락)
        for (const it of list) {
          if (!it.prop) continue;
          const [kind, px, py] = it.prop, tc = TEAMS[it.f.team === 1 ? 1 : 0];
          if (kind === 'sign') {
            g.fillStyle = 'rgba(15,10,30,0.6)'; rr(px - 15 * s, py - 8 * s, 30 * s, 16 * s, 2 * s); g.fill();
            const sg2 = g.createLinearGradient(px, py - 8 * s, px, py + 8 * s); sg2.addColorStop(0, tc.light); sg2.addColorStop(1, tc.main);
            g.fillStyle = sg2; rr(px - 14 * s, py - 7 * s, 28 * s, 14 * s, 2 * s); g.fill();
            g.fillStyle = '#ffffff'; g.font = `800 ${Math.round(7 * s)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(tc.tag, px, py + 0.5);
          } else if (kind === 'towel') {
            const sw = Math.sin(time * 14 + it.f.ph); g.fillStyle = tc.main; g.beginPath(); g.moveTo(px, py);
            g.quadraticCurveTo(px + 10 * s, py - 10 * s * sw, px + 16 * s, py - 2 * s + 6 * s * sw); g.lineTo(px + 14 * s, py + 5 * s + 6 * s * sw); g.quadraticCurveTo(px + 8 * s, py + 2 * s, px, py + 4 * s); g.closePath(); g.fill();
            g.strokeStyle = 'rgba(15,10,30,0.5)'; g.lineWidth = 1; g.stroke();
          } else {
            g.fillStyle = 'rgba(15,10,30,0.6)'; rr(px - 5 * s, py - 14 * s, 10 * s, 15 * s, 3 * s); g.fill();
            g.fillStyle = tc.main; rr(px - 4.2 * s, py - 7 * s, 8.4 * s, 8 * s, 2.5 * s); g.fill(); rr(px - 1.8 * s, py - 13.5 * s, 3.6 * s, 8 * s, 1.8 * s); g.fill();
          }
        }
        // 3) 몸·머리(눈은 공 쪽을 본다) + 벌린 입
        for (const it of list) {
          const x = it.x, y = it.y, happy = it.mood === 'cheer' && it.ex > 0.8, lk = (ballX - x) / 400;
          const r = it.f.face[happy ? 3 : it.mood === 'sad' ? 4 : lk < -0.4 ? 0 : lk > 0.4 ? 2 : 1];
          g.drawImage(crowdCv, r[0], r[1], r[2], r[3], x + FAN_BOX.x * s, y + FAN_BOX.y * s, FAN_BOX.w * s, FAN_BOX.h * s);
          if (it.mood === 'cheer' || it.mood === 'wave') bit('open', x, y - 5.6 * s, s, (1.6 + 1.2 * Math.abs(Math.sin(time * 9 + it.f.ph))) / 2.3 * s);
          else if (it.mood === 'clap') bit('clap', x, y, s);
        }
        // 4) 앞쪽 팔: 박수 치는 손·머리 감싸는 손
        for (const it of list) {
          const f = it.f, x = it.x, y = it.y, shY = y + 1 * s, shX = 8.5 * s;
          if (it.mood === 'clap') { const cl = Math.abs(Math.sin(time * (ch > 0.05 ? 13 : 9) + f.ph)) * 3.2 * s; fanArm(x - shX, shY + 4 * s, x - 1.2 * s - cl, y + 3 * s, f, s, false); fanArm(x + shX, shY + 4 * s, x + 1.2 * s + cl, y + 3 * s, f, s, false); }
          else if (it.mood === 'sad') { fanArm(x - shX, shY, x - 7 * s, y - 16 * s, f, s, true); fanArm(x + shX, shY, x + 7 * s, y - 16 * s, f, s, true); }
        }
        g.setTransform(armM);
      }
      // 카메라 플래시
      for (const c of fx.camFlash) {
        const a = 1 - c.t / 0.25;
        if (c.t < 0 || a <= 0) continue; // 음수 = 아직 터질 차례가 아님(전에는 한꺼번에 크게 터졌다)
        g.fillStyle = `rgba(255,255,255,${a})`; starPath(c.x, c.y, 9 * a + 3, 4, 0.25); g.fill();
        const rg = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, 22); rg.addColorStop(0, `rgba(255,255,255,${a * 0.6})`); rg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = rg; circle(c.x, c.y, 22); g.fill();
      }
      // 경기장 공기(헤이즈): 관중과 창을 뒤로 물러나 보이게 해 선수·공이 눈에 띄게
      const hz = g.createLinearGradient(0, 40, 0, 492);
      hz.addColorStop(0, 'rgba(40,44,90,0.45)'); hz.addColorStop(0.55, 'rgba(60,62,110,0.38)'); hz.addColorStop(1, 'rgba(30,32,70,0.25)');
      g.fillStyle = hz; g.fillRect(0, 40, W, 452);
      // 관중석 앞쪽 그림자 (깊이감)
      const sg = g.createLinearGradient(0, 470, 0, 492); sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = sg; g.fillRect(0, 470, W, 22);
    }

    // 전광판 띠
    function drawLED() {
      g.save(); rr(6, 500, W - 12, 40, 6); g.clip();
      g.fillStyle = '#081026'; g.fillRect(0, 500, W, 40);
      let text = AR.led, col = '#ffb020', speed = 60;
      if (fx.led && fx.led.t < 2.4) { text = fx.led.text; col = fx.led.color; speed = 220; }
      g.font = `800 26px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left';
      const tw = g.measureText(text).width + 40;
      const off = -((time * speed) % tw);
      for (let x = Math.round(off * K) / K; x < W; x += Math.round(tw * K) / K) layer('ledText', text + col, -16, 500, tw - 8, 40, () => {
        g.font = `800 26px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left';
        g.fillStyle = col; g.shadowColor = col; g.shadowBlur = glow(10); g.fillText(text, 0, 521); g.shadowBlur = 0;
      }, x);
      g.restore();
      layer('ledDots', '', 0, 498, W, 44, () => {
        // LED 도트 질감
        g.save(); rr(6, 500, W - 12, 40, 6); g.clip();
        g.fillStyle = 'rgba(0,0,0,0.35)';
        for (let x = 6; x < W; x += 4) g.fillRect(x, 500, 1, 40);
        for (let y = 500; y < 540; y += 4) g.fillRect(0, y, W, 1);
        g.restore();
        g.strokeStyle = '#2d3f80'; g.lineWidth = 2; rr(6, 500, W - 12, 40, 6); g.stroke();
      });
    }

    // ── 골대 ────────────────────────────────────────────
    const rimXOf = (h) => (h === 0 ? C.rimInset : C.courtW - C.rimInset);
    function rimShakeY(h) { const n = fx.net[h]; return Math.sin(time * 60) * n.shake * 3; }
    const HOOPW = 240;
    function drawHoopBack(h) {
      if (fx.net[h].shake > 0) paintHoopBack(h); else layer('hoopB' + h, '', h ? W - HOOPW : 0, 100, HOOPW, 400, () => paintHoopBack(h));
    }
    function drawHoopFront(h) {
      const n = fx.net[h];
      if (n.shake > 0 || n.swish > 0 || Math.abs(n.sway) > 0.01) paintHoopFront(h); else { n.sway = 0; layer('hoopF' + h, '', h ? W - HOOPW : 0, 270, HOOPW, 140, () => paintHoopFront(h)); }
    }
    function paintHoopBack(h) {
      const rx = rimXOf(h), inward = h === 0 ? 1 : -1;
      const bxm = rx - inward * C.boardOffset;
      const dy = rimShakeY(h) * 0.4;
      // 지지대: 화면 가장자리 기둥 + 팔
      const postX = h === 0 ? 14 : W - 14;
      g.fillStyle = '#2a3366'; g.fillRect(postX - 10, sy(C.boardTop + 0.3), 20, 492 - sy(C.boardTop + 0.3));
      g.fillStyle = TEAMS[h === 0 ? 1 : 0].main; rr(postX - 13, 380, 26, 110, 6); g.fill();
      g.strokeStyle = OUT; g.lineWidth = 2; g.stroke();
      const armY = sy((C.boardBottom + C.boardTop) / 2);
      g.strokeStyle = '#8f9bc4'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(postX, armY - 24); g.lineTo(sx(bxm) - inward * 4, armY - 10 + dy); g.moveTo(postX, armY + 22); g.lineTo(sx(bxm) - inward * 4, armY + 8 + dy); g.stroke();
      g.strokeStyle = '#5d6894'; g.lineWidth = 3;
      for (let k = 0; k < 4; k++) { const t0 = k / 4, t1 = (k + 1) / 4; const xa = lerp(postX, sx(bxm), t0), xb = lerp(postX, sx(bxm), t1); g.beginPath(); g.moveTo(xa, armY - 22 + 14 * t0); g.lineTo(xb, armY + 20 - 12 * t1); g.stroke(); }
      // 백보드 (유리, 입체)
      const zA = -0.95, zB = 0.95;
      const p1 = P3(bxm, C.boardTop, zA), p2 = P3(bxm, C.boardTop, zB), p3 = P3(bxm, C.boardBottom - 0.05, zB), p4 = P3(bxm, C.boardBottom - 0.05, zA);
      const skew = inward * 22; // 보드 면이 코트 쪽을 향하게 기울임
      const q = [[p1.x - skew * 0.5, p1.y + dy], [p2.x + skew * 0.5, p2.y + dy], [p3.x + skew * 0.5, p3.y + dy], [p4.x - skew * 0.5, p4.y + dy]];
      g.beginPath(); g.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) g.lineTo(q[i][0], q[i][1]); g.closePath();
      const glass = g.createLinearGradient(q[0][0], q[0][1], q[2][0], q[2][1]);
      glass.addColorStop(0, 'rgba(200,235,255,0.55)'); glass.addColorStop(0.5, 'rgba(150,200,240,0.28)'); glass.addColorStop(1, 'rgba(200,235,255,0.5)');
      g.fillStyle = glass; g.fill();
      g.strokeStyle = OUT; g.lineWidth = 7; g.stroke();
      g.strokeStyle = '#e9f4ff'; g.lineWidth = 4; g.stroke();
      // 반사광 줄
      g.save(); g.clip();
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 6;
      g.beginPath(); g.moveTo(lerp(q[0][0], q[1][0], 0.2), q[0][1] - 10); g.lineTo(lerp(q[3][0], q[2][0], 0.05), q[3][1] + 10); g.stroke();
      g.lineWidth = 2; g.beginPath(); g.moveTo(lerp(q[0][0], q[1][0], 0.35), q[0][1] - 10); g.lineTo(lerp(q[3][0], q[2][0], 0.2), q[3][1] + 10); g.stroke();
      g.restore();
      // 슛 목표 사각형
      const t1 = P3(bxm, C.rimY + 0.48, -0.3), t2 = P3(bxm, C.rimY + 0.48, 0.3), t3 = P3(bxm, C.rimY + 0.05, 0.3), t4 = P3(bxm, C.rimY + 0.05, -0.3);
      g.strokeStyle = '#ff4b2b'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(t1.x - skew * 0.15, t1.y + dy); g.lineTo(t2.x + skew * 0.15, t2.y + dy); g.lineTo(t3.x + skew * 0.15, t3.y + dy); g.lineTo(t4.x - skew * 0.15, t4.y + dy); g.closePath(); g.stroke();
      // 림 연결부
      const rc = P3(rx, C.rimY, 0);
      g.strokeStyle = '#d23a12'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(P3(bxm, C.rimY + 0.02, 0).x, rc.y - 2 + dy); g.lineTo(rc.x - inward * C.rimR * PX * 1.15, rc.y + rimShakeY(h)); g.stroke();
      // 림 뒤쪽 반
      const rxp = C.rimR * PX * 1.18, ry = 8;
      g.lineWidth = 7; g.strokeStyle = OUT;
      g.beginPath(); g.ellipse(rc.x, rc.y + rimShakeY(h), rxp, ry, 0, Math.PI, TAU); g.stroke();
      g.lineWidth = 4; g.strokeStyle = '#d93c10';
      g.beginPath(); g.ellipse(rc.x, rc.y + rimShakeY(h), rxp, ry, 0, Math.PI, TAU); g.stroke();
    }
    function paintHoopFront(h) {
      const rx = rimXOf(h), n = fx.net[h];
      const rc = P3(rx, C.rimY, 0);
      const cy = rc.y + rimShakeY(h);
      const rxp = C.rimR * PX * 1.18, ry = 8;
      // 그물
      const len = 46 * (1 + n.swish * 0.28), narrow = 0.55 - n.swish * 0.12;
      const levels = 4, cols = 9;
      const pt = (i, lv) => {
        const t = lv / levels;
        const a = Math.PI * (i / (cols - 1));                  // 앞쪽 반원 0..π
        const rad = rxp * lerp(1, narrow, t);
        const sway = n.sway * t * 9;
        return [rc.x + Math.cos(a + Math.PI) * -rad + sway * Math.cos(time * 9), cy + Math.sin(a) * ry * lerp(1, 0.6, t) + len * t + Math.abs(n.sway) * t * 3];
      };
      g.strokeStyle = 'rgba(30,20,50,0.35)'; g.lineWidth = 3.2; drawNetLines(pt, levels, cols);
      g.strokeStyle = '#ffffff'; g.lineWidth = 1.8; drawNetLines(pt, levels, cols);
      // 림 앞쪽 반
      g.lineWidth = 7; g.strokeStyle = OUT;
      g.beginPath(); g.ellipse(rc.x, cy, rxp, ry, 0, 0, Math.PI); g.stroke();
      g.lineWidth = 4.5; g.strokeStyle = '#ff5a1f';
      g.beginPath(); g.ellipse(rc.x, cy, rxp, ry, 0, 0, Math.PI); g.stroke();
      g.lineWidth = 1.5; g.strokeStyle = '#ffb08a';
      g.beginPath(); g.ellipse(rc.x, cy - 1.5, rxp - 2, ry - 1, 0, 0.3, Math.PI - 0.3); g.stroke();
    }
    function drawNetLines(pt, levels, cols) {
      g.beginPath();
      for (let i = 0; i < cols; i++) {
        for (let lv = 0; lv < levels; lv++) {
          const a = pt(i, lv), b1 = pt(Math.min(cols - 1, i + 1), lv + 1), b2 = pt(Math.max(0, i - 1), lv + 1);
          g.moveTo(a[0], a[1]); g.lineTo(b1[0], b1[1]); g.moveTo(a[0], a[1]); g.lineTo(b2[0], b2[1]);
        }
      }
      const e0 = pt(0, levels), e1 = pt(cols - 1, levels);
      g.moveTo(e0[0], e0[1]); g.quadraticCurveTo((e0[0] + e1[0]) / 2, e0[1] + 6, e1[0], e1[1]);
      g.stroke();
    }

    // ── 공 ──────────────────────────────────────────────
    const BALL_R = 15.5;
    function drawBallAt(x, y, ang, glow) {
      const r = BALL_R;
      if (glow) {
        const rg = g.createRadialGradient(x, y, r * 0.5, x, y, r * 2.6);
        rg.addColorStop(0, hexA(glow, 0.7)); rg.addColorStop(1, hexA(glow, 0));
        g.fillStyle = rg; circle(x, y, r * 2.6); g.fill();
      }
      g.fillStyle = OUT; circle(x, y, r + 2.2); g.fill();
      const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
      gr.addColorStop(0, '#ffc07a'); gr.addColorStop(0.55, '#f27a24'); gr.addColorStop(1, '#b84a0c');
      g.fillStyle = gr; circle(x, y, r); g.fill();
      g.save(); g.translate(x, y); g.rotate(ang);
      g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip();
      g.strokeStyle = '#3c1704'; g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.moveTo(0, -r); g.lineTo(0, r); g.stroke();
      g.beginPath(); g.arc(-r * 1.3, 0, r * 0.95, -1.0, 1.0); g.stroke();
      g.beginPath(); g.arc(r * 1.3, 0, r * 0.95, Math.PI - 1.0, Math.PI + 1.0); g.stroke();
      g.restore();
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(x - r * 0.38, y - r * 0.45, r * 0.35, r * 0.2, -0.6, 0, TAU); g.fill();
    }
    function ballScreen(b) { return { x: sx(b.x), y: sy(b.y) }; }
    function drawBallShadow(b) {
      const x = sx(b.x), h = Math.max(0, b.y);
      const k = 1 - Math.min(0.7, h / 6);
      g.fillStyle = `rgba(30,15,5,${0.3 * k})`; g.beginPath(); g.ellipse(x, FLOOR + 4, BALL_R * k * 1.1, 4.5 * k, 0, 0, TAU); g.fill();
    }
    // 떠 있는 3D 공: 손에 있던 3D 공 자리에서 0.15초 동안 실제 공 자리로 이어 붙여 그린다(공이 툭 튀지 않게)
    let ballPic = null;
    function looseBall3d(b) {
      const p = ballScreen(b); if (p.y < -BALL_R || !BB.R3D.renderBall) return null;
      let x = p.x, y = p.y;
      if (fx.b3off) { const k = 1 - clamp((time - fx.b3off.t) / 0.15, 0, 1); x += fx.b3off.dx * k; y += fx.b3off.dy * k; if (k <= 0) fx.b3off = null; }
      const r3 = BB.R3D.renderBall(x, y, fx.ballAng, { K, light: AR.light }); return r3 && { r3, x, y };
    }
    function drawLooseBall(s) {
      const b = s.ball, p = ballScreen(b);
      if (p.y < -BALL_R) { // 화면 위로 나감
        g.fillStyle = '#ff8a2a'; g.strokeStyle = OUT; g.lineWidth = 2;
        g.beginPath(); g.moveTo(p.x, 4); g.lineTo(p.x - 10, 22); g.lineTo(p.x + 10, 22); g.closePath(); g.fill(); g.stroke();
        return;
      }
      const glow = fx.superBall ? '#ff6a00' : fx.perfectBall ? '#7dffa0' : null;
      if (ballPic) {
        const { r3, x, y } = ballPic;
        if (glow) { const rg = g.createRadialGradient(x, y, BALL_R * 0.5, x, y, BALL_R * 2.6); rg.addColorStop(0, hexA(glow, 0.7)); rg.addColorStop(1, hexA(glow, 0)); g.fillStyle = rg; circle(x, y, BALL_R * 2.6); g.fill(); }
        g.drawImage(r3.canvas, r3.sx, r3.sy, r3.sw, r3.sh, r3.x, r3.y, r3.w, r3.h); return;
      }
      drawBallAt(p.x, p.y, fx.ballAng, glow);
    }
    function drawTrail() {
      const t = fx.trail;
      if (t.length < 2) return;
      if (fx.rainbowBall) { // 무지개 띠
        for (let c = 0; c < 7; c++) {
          g.strokeStyle = RAINBOW[c]; g.lineWidth = 6; g.lineCap = 'round'; g.globalAlpha = 0.85;
          g.beginPath();
          for (let i = 0; i < t.length; i++) { const w = (i / t.length); g[i ? 'lineTo' : 'moveTo'](t[i].x, t[i].y + (c - 3) * 5.5 * w); }
          g.stroke();
        }
        g.globalAlpha = 1; return;
      }
      const col = fx.superBall ? [255, 120, 20] : fx.perfectBall ? [140, 255, 170] : [255, 220, 170];
      for (let i = 1; i < t.length; i++) {
        const a = i / t.length;
        g.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${a * 0.45})`;
        g.lineWidth = BALL_R * 1.6 * a; g.lineCap = 'round';
        g.beginPath(); g.moveTo(t[i - 1].x, t[i - 1].y); g.lineTo(t[i].x, t[i].y); g.stroke();
      }
    }

    // ── 선수 ────────────────────────────────────────────
    // 로컬 좌표: 발 가운데가 원점, 오른쪽을 본다(왼쪽을 보면 좌우 반전), 위쪽이 음수.
    // [사용자 피드백] "선수를 좀 더 사실적으로": 2등신 → 약 4.5등신 운동선수 체형(작은 머리, 긴 팔다리, 넓은 어깨)
    const HIP = -64, SHO = -106, NECK = -109, HEADC = -124, HEADK = 0.56, HEADR = 29; // HEADR: 얼굴 그림 기준 반지름(작게 줄여 그림)
    const L1 = 30, L2 = 30, A1 = 23, A2 = 22;
    const BR = BALL_R / PS; // 로컬 좌표의 공 반지름
    const BUSY = { super: 1, thunder: 1, spin: 1, hang: 1, stun: 1, frozen: 1, trip: 1, cast: 1 };
    const XNAMES = ['크로스오버!', '레그 스루!', '비하인드 백!'];

    // 실제 농구 동작을 참고한 자세: 드리블(공 위를 누르고 허리 높이에서 기다림·반대 팔로 보호),
    // 크로스오버(낮게 몸 앞·다리 사이·등 뒤로), 점프슛(가슴 → 이마 위 세트 포인트 → 손목 스냅·팔로스루),
    // 원핸드 덩크(머리 뒤로 젖혔다 내리꽂기), 수비(낮은 자세·슬라이드 스텝·손 들어 견제), 블록(한 손을 쭉)
    function poseOf(p, idx, s, look) {
      const A = fx.anim[idx], b = s.ball, hasBall = b.holder === idx, f = p.facing || 1;
      const PSK = PS * ((CHARS[look] || CHARS.jun).h || 1); // 캐릭터 키를 반영한 그림 배율
      const opp = s.players[1 - idx]; A.psk = PSK;
      const o = {
        hip: 0, lean: 0, sq: A.sq, spin: 0, footN: [10, -2], footF: [-9, -2], handN: [10, -62], handF: [-6, -62], toeN: 0, toeF: 0,
        face: 'normal', tilt: 0, stars: p.act === 'stun', turnX: 1, ballAt: null, ballBehind: false, snap: false,
      };
      // 스핀 무브: 공을 든 채 대시하면 몸을 한 바퀴 돌린다(좌우 폭이 1 → -1 → 1)
      if (hasBall && p.dashT > 0) {
        const k = 1 - p.dashT / Math.max(1, Math.round(C.dashTime / C.dt));
        o.turnX = Math.cos(k * TAU); if (Math.abs(o.turnX) < 0.18) o.turnX = 0.18 * Math.sign(o.turnX || 1); o.spinK = k;
      }
      if (p.act === 'spin') { // 회오리 스핀: 빠르게 계속 돈다
        o.turnX = Math.cos((s.tick % 16) / 16 * TAU); if (Math.abs(o.turnX) < 0.18) o.turnX = 0.18 * Math.sign(o.turnX || 1); o.spinK = (s.tick % 16) / 16;
      }
      // 월드 ↔ 로컬
      const [ox, oy] = playerOrigin(p);
      const toL = (wx, wy) => [(wx - ox) * f / (PSK * o.turnX), (wy - oy) / PSK];
      const setBall = (lx, ly) => { o.ballAt = [ox + lx * f * PSK * o.turnX, oy + ly * PSK]; };
      let ballL = hasBall ? toL(sx(b.x), sy(b.y)) : null;
      if (hasBall && o.turnX !== 1) { // 공도 몸과 함께 돈다
        o.ballAt = [ox + (sx(b.x) - ox) * o.turnX, sy(b.y)];
        ballL = [(sx(b.x) - ox) * f / PSK, (sy(b.y) - oy) / PSK];
      }
      const running = p.onGround && Math.abs(p.vx) > 0.25 && s.phase !== 'over';
      const ph = A.phase, sp = clamp(Math.abs(p.vx) / C.runSpeed, 0.4, 1.7);
      const defending = !hasBall && b.holder === 1 - idx && p.onGround && Math.abs(opp.x - p.x) < 3.2 && !BUSY[p.act];
      const oppShooting = b.holder === 1 - idx && (opp.charging || opp.dunk);

      if (p.onGround) {
        if (defending) {
          // 수비 자세: 다리를 넓게 벌리고 엉덩이를 낮춤. 다리를 꼬지 않고 옆으로 미끄러지듯(슬라이드 스텝)
          const sl = running ? Math.sin(ph * 1.3) : 0;
          o.hip = 9 + Math.abs(sl) * 2; o.lean = 0.16;
          o.footN = [17 + sl * 7, -2 - Math.max(0, sl) * 5]; o.footF = [-15 + sl * 7, -2 - Math.max(0, -sl) * 5];
          o.handN = [34, -68 + Math.sin(time * 6) * 3]; o.handF = [30, -124 + Math.cos(time * 6) * 3]; // 한 손은 낮게 공 쪽, 한 손은 높이 슛 견제
          o.face = 'focus';
          // 상대가 슛·덩크를 준비하면 가까이 있을 때 손을 위로 쭉 뻗어 견제(컨테스트)
          if (oppShooting && Math.abs(opp.x - p.x) < 1.6) { o.handN = [24, -150]; o.handF = [-18, -84]; o.hip = 7; o.face = 'effort'; }
        } else if (running) {
          // 달리기: 보폭·무릎 올리기·뒤꿈치 차올리기 + 반대쪽 팔 흔들기(팔꿈치 90도)
          const st = 17 * sp, lift = 16 * sp;
          o.footN = [Math.sin(ph) * st, -2 - Math.max(0, Math.cos(ph)) * lift];
          o.footF = [Math.sin(ph + Math.PI) * st, -2 - Math.max(0, Math.cos(ph + Math.PI)) * lift];
          o.toeN = Math.max(0, Math.cos(ph)) * 0.55; o.toeF = Math.max(0, -Math.cos(ph)) * 0.55;
          o.hip = 4 - Math.abs(Math.sin(ph)) * 4;
          o.lean = 0.1 + 0.06 * sp;
          const sw = Math.sin(ph + Math.PI) * 15, sw2 = Math.sin(ph) * 15;
          o.handN = [8 + sw, -66 - Math.max(0, sw) * 0.7]; o.handF = [-2 + sw2, -66 - Math.max(0, sw2) * 0.7];
        } else {
          // 서 있을 때: 무릎을 살짝 굽힌 준비 자세 + 숨쉬기
          o.hip = 2 + Math.sin(time * 3 + idx) * 1.2;
          o.handN = [10, -60]; o.handF = [-6, -61];
        }
      } else {
        // 공중: 올라갈 때 무릎을 당기고 발끝은 아래로
        const rising = p.vy > 0;
        o.footN = rising ? [8, -9] : [6, -4]; o.footF = rising ? [-4, -3] : [-6, -7]; // [사용자 피드백] 공중에서 쭈그려 앉은 듯 보임 → 실제 선수처럼 다리를 아래로 뻗음
        o.toeN = 0.6; o.toeF = 0.5;
        o.handN = [16, -86]; o.handF = [-10, -82];
        if (!hasBall) {
          const blocking = oppShooting || (b.state === 'flight' && b.shooter === 1 - idx && b.vy > 0);
          if (blocking) { // 블록: 한 손은 쭉 위로, 다른 손은 아래로 균형
            o.handN = [34, -214]; o.handF = [-30, -66]; o.wrN = 0.35; o.footN = [9, -4]; o.footF = [-11, -8]; o.toeN = 0.9; o.toeF = 0.95; o.face = 'roar'; o.lean = 0.08; o.tilt = -0.1; // (영상 참고) 한 팔은 끝까지, 반대 팔은 아래로
          } else { o.handN = [24, -160]; o.handF = [10, -158]; o.footN = [8, -9]; o.footF = [-6, -5]; o.face = 'effort'; } // 리바운드: 두 손을 쭉 위로
        }
      }
      if (p.dashT > 0 && !hasBall) { // 대시: 몸을 확 낮추고 앞으로 쏠리며 크게 내딛기(앞발 멀리, 뒷발은 차고 나감)
        // [사용자 피드백] "대시할 때 모션이 잘 안 보임" → 자세를 더 크게, 팔을 크게 앞뒤로 벌림
        const k = 1 - p.dashT / Math.max(1, Math.round(C.dashTime / C.dt));
        o.lean = 0.5; o.face = 'effort'; o.hip += 10;
        o.footN = [30 + k * 6, -3]; o.footF = [-30, -20 + k * 8]; o.toeN = 0; o.toeF = 0.7; o.handN = [38, -80]; o.handF = [-36, -58];
      } else if (p.onGround && !hasBall && (p.evadeT || 0) > 0 && !BUSY[p.act]) { // 대시 끝: 앞발로 버티며 멈춤(제동)
        o.lean = Math.max(o.lean, 0.05); o.hip += 7; o.footN = [24, -2]; o.footF = [-16, -2];
      }

      // ── 공 다루기(드리블) ──
      if (hasBall && ballL && p.onGround && !p.charging && !p.dunk && p.act !== 'fake' && !BUSY[p.act]) {
        o.snap = true;
        o.hip += 4; o.lean = Math.max(o.lean, 0.12);
        if (!running) { o.footN = [15, -2]; o.footF = [-12, -2]; }
        // 공이 올라오면 손바닥으로 공 위를 누르고, 내려가면 허리 높이에서 기다린다
        const top = ballL[1] - BR;
        o.handN = [ballL[0] - 1, Math.min(top + 2, -60)];
        o.handF = [24, -72]; // 반대 팔로 공을 감싸 보호(암 바)
        if (p.dashT > 0) { o.handN = [ballL[0], ballL[1] - BR + 2]; o.handF = [-26, -80]; o.lean = 0.38; o.hip += 5; o.face = 'effort'; if (running) { o.footN = [28, -3]; o.footF = [-26, -16]; o.toeF = 0.6; } }
        if (p.xoverT > 0) {
          // 크로스오버: 낮게 내려앉아 새 방향으로 크게 내딛으며 공을 반대 손으로(몸 앞 / 다리 사이 / 등 뒤)
          const t = clamp(1 - p.xoverT / C.crossoverTime, 0, 1), kind = A.xKind || 0;
          o.hip += 6; o.lean = 0.2; o.face = 'smirk';
          o.footN = [24, -2]; o.footF = [-15, -2];
          let bx, by;
          if (kind === 1) { bx = lerp(-20, 26, t); by = -BR - 4 - Math.abs(1 - 2 * t) * 26; o.ballBehind = t < 0.6; o.footN = [27, -2]; o.footF = [-19, -2]; o.hip += 4; }
          else if (kind === 2) { bx = lerp(-26, 26, t); by = -50 - Math.sin(t * Math.PI) * 4; o.ballBehind = t < 0.8; }
          else { bx = lerp(-26, 28, t); by = -BR - Math.abs(1 - 2 * t) * 40; }
          setBall(bx, by);
          if (t < 0.5) { o.handF = [bx, by - BR + 2]; o.handN = [30, -58]; } else { o.handN = [bx, by - BR + 2]; o.handF = [-20, -62]; }
        }
      }
      // ── 공중에서 잡은 공(리바운드·블록 후 잡기): 두 손으로 가슴 앞에 끌어안음 ──
      if (hasBall && !p.onGround && !p.charging && !p.dunk && !BUSY[p.act]) {
        o.snap = true; setBall(22, -88);
        o.handN = [24, -88 + BR - 2]; o.handF = [12, -92]; o.face = 'effort';
      }
      // ── 슛: 가슴 → 이마 위 세트 포인트(0.16초) → 무릎(제자리 슛)·점프로 힘을 실어 릴리스 ──
      if (hasBall && p.charging && !p.dunk) {
        o.snap = true;
        // [사용자 요청 2026-12-22] "슛 모션 좀 더 자세히" → ① 공을 허리로 내리며 모으기 ② 몸 가까이로 끌어올리기 ③ 이마 위에서 손목을 젖히고 버티기
        const t = p.chargeT, dip = ease(clamp(t / 0.08, 0, 1)), rise = ease(clamp((t - 0.1) / 0.17, 0, 1)), hang = ease(clamp((t - 0.25) / 0.4, 0, 1));
        const bx = lerp(lerp(24, 19, dip), 13, rise) + Math.sin(rise * Math.PI) * 5 - hang * 2, by = lerp(lerp(-82, -58, dip), -154, rise) - hang * 6;
        setBall(bx, by);
        o.handN = [bx - 3, by + BR + 1]; o.handF = [bx - 6, by + 3]; if (rise > 0.45) o.elN = -1;                      // 슛하는 손은 공 밑, 다른 손은 옆에서 받침
        o.wrN = -0.8 * rise; o.wrF = -0.3 * rise; o.outU = -0.36 * dip; o.outF = -0.55 * dip;     // 손목을 뒤로 젖혀 공을 얹음
        o.face = 'focus';
        if (p.charging === 2) { // 제자리 슛: 무릎을 깊이 굽혔다가 발끝까지 펴며 힘을 공에 싣기
          const up2 = ease(clamp((p.marker - 0.4) / 0.4, 0, 1)); o.hip += 5 + 15 * dip * (1 - up2) - 6 * up2; o.legK = lerp(1, 1.2, up2); o.footN = [12, -2]; o.footF = [-9, -2]; o.toeN = o.toeF = 0.45 * up2; o.lean = lerp(0.1 * dip, -0.03, up2);
        } else { // 점프 슛: 무릎을 당기며 뛰어 → 두 다리를 곧게 뻗고 발끝은 아래 → 꼭대기에서 종아리가 살짝 뒤로
          const c = dip * (1 - rise); o.legK = lerp(1.2, 1, c);
          o.footN = [lerp(8, 6, rise) - hang * 4, lerp(-30 * dip, 1, rise) - hang * 7]; o.footF = [lerp(-8, 0, rise) - hang * 13, lerp(-26 * dip, 1, rise) - hang * 15];
          o.toeN = lerp(0.1, 0.95, rise); o.toeF = lerp(0.1, 0.95, rise); o.lean = lerp(0.3 * dip, -0.07, rise); o.tilt = lerp(0.1 * dip, -0.08, rise) - 0.04 * hang;
        }
      }
      // ── 펌프 페이크: 공을 세트 포인트까지 번쩍 올렸다 내림 ──
      if (hasBall && p.act === 'fake') {
        o.snap = true;
        const t = 1 - p.actT / Math.max(1, Math.round(C.fakeTime / C.dt)), up = Math.sin(clamp(t, 0, 1) * Math.PI);
        const bx = lerp(22, 16, up), by = lerp(-84, -138, up);
        setBall(bx, by);
        o.handN = [bx - 5, by + BR - 1]; o.handF = [bx - 12, by + 1];
        o.hip += 6 - up * 5; o.face = 'smirk'; o.footN = [12, -2]; o.footF = [-10, -2];
      }
      // ── 덩크: 한 손으로 공을 머리 뒤로 젖혔다가(올라갈 때) 정점에서 림에 내리꽂음 ──
      if (hasBall && p.dunk) {
        o.snap = true;
        const vy0 = C.jumpV * C.dunkJumpMul * (p.stats.jump || 1);
        const k = clamp(1 - p.vy / vy0, 0, 1);
        // [사용자 제공 경기 영상 참고 2026-12-22] ① 두 손으로 모아 뛰기 ② 팔을 거의 편 채 공을 머리 뒤로 크게 젖히고 버티기 ③ 크게 휘둘러 꽂기. 다리는 앞무릎을 높이 들었다가 아래로 편다
        const ga = ease(clamp(k / 0.2, 0, 1)), sw = ease(clamp((k - 0.16) / 0.36, 0, 1)), sl = ease(clamp((k - 0.64) / 0.28, 0, 1)), leg = ease(clamp((k - 0.4) / 0.4, 0, 1));
        const an = lerp(lerp(0.15, 2.2, sw), 1.05, sl), rr = lerp(lerp(26, 56, sw), 56, sl); // 어깨를 중심으로 한 각도(앞 0 → 위 1.57 → 뒤)와 길이
        const bx = 7 + Math.cos(an) * rr, by = -97 - Math.sin(an) * rr + (1 - sw) * lerp(8, 14, ga);
        setBall(bx, by);
        const two = 1 - sw; o.handN = [bx - Math.cos(an) * BR * 0.8, by + Math.sin(an) * BR * 0.8 + two * 6];
        o.handF = [lerp(lerp(bx - 4, 44, sw), -24, sl), lerp(lerp(by + 6, -118, sw), -74, sl)]; // 반대 팔: 공을 받치다 → 앞으로 뻗어 균형 → 아래로
        o.wrN = lerp(-0.3 * sw, 1.1, sl); o.outU = -0.3 * two; o.outF = -0.5 * two;
        o.footN = [lerp(22, 5, leg), lerp(-46 * ga, -5, leg)]; o.footF = [lerp(-20, -10, leg), lerp(-6, 0, leg)]; o.toeN = 0.85; o.toeF = 1; o.legK = lerp(1, 1.2, leg);
        o.face = 'roar'; o.lean = lerp(lerp(0.12 * ga, -0.24, sw), 0.2, sl); o.tilt = lerp(-0.12 * sw, 0.12, sl);
      }
      // 페이더웨이: 몸을 뒤로 젖히고 앞다리를 들어 공간을 만듦
      if (hasBall && p.charging === 1 && p.fade) { const k = ease(clamp(p.chargeT / 0.24, 0, 1)); o.lean = -0.27 * k; o.tilt = -0.12 * k; o.footN = [10 + 9 * k, -8 - 9 * k]; o.footF = [-6, -2 + k]; o.toeN = 0.6; o.toeF = 0.8; }
      // 더블 클러치: 머리 위의 공을 허리 아래로 끌어내렸다가 반대 손으로 다시 올림
      if (hasBall && p.act === 'clutch') {
        o.snap = true;
        const tt = 1 - p.clutchT / Math.max(1, Math.round(C.clutchTime / C.dt));
        let bx, by;
        if (tt < 0.55) { const e = ease(tt / 0.55); bx = lerp(20, -12, e); by = lerp(-132, -64, e); }
        else { const e = ease((tt - 0.55) / 0.45); bx = lerp(-12, 26, e); by = lerp(-64, -120, e); }
        setBall(bx, by);
        o.handN = [bx - 3, by + BR * 0.6]; o.handF = [bx + 4, by + BR * 0.3];
        o.footN = [16, -30]; o.footF = [-8, -8]; o.toeN = 0.8; o.toeF = 0.9;
        o.face = 'focus'; o.lean = 0.12; o.tilt = 0.08 - tt * 0.12;
      }
      // 유로 스텝: 공을 가슴에 끼고 크게 한 걸음 → 반대로 한 걸음
      if (hasBall && p.act === 'euro') {
        o.snap = true;
        const tt = 1 - p.actT / Math.max(1, Math.round(C.euroTime / C.dt));
        setBall(12, -104);
        o.handN = [8, -100]; o.handF = [18, -98];
        const st2 = tt < 0.5;
        o.footN = st2 ? [24, -2] : [-6, -6]; o.footF = st2 ? [-16, -6] : [20, -2];
        o.hip += 10; o.lean = st2 ? 0.2 : 0.08; o.tilt = st2 ? 0.14 : -0.14; o.face = 'focus';
      }
      // 수비 손 들기(↓): 두 손을 머리 위로 쭉, 무릎을 살짝 굽힌 수비 자세
      if (!hasBall && p.hands && p.onGround && (p.act === 'idle' || p.act === 'run')) {
        o.snap = true; o.handN = [16, -182]; o.handF = [-2, -178]; o.hip += 5; o.lean = 0.02; o.face = 'effort';
        o.footN = [16, -2]; o.footF = [-14, -2];
      }
      // 플로터: 한 손으로 공을 높이 띄워 놓고 팔을 뻗은 채 살짝 뜀
      if (!hasBall && p.act === 'float') { o.snap = true; o.handN = [26, -178]; o.handF = [4, -112]; o.footN = [12, -18]; o.footF = [-6, -4]; o.face = 'focus'; o.lean = 0.04; }
      // 셀프 앨리웁: 공을 띄운 뒤 두 손을 머리 위로 뻗고 림을 향해 날아오름
      if (p.oop && !hasBall) {
        o.snap = true;
        o.handN = [30, -170]; o.handF = [16, -176];
        o.footN = [14, -24]; o.footF = [-10, -2]; o.toeN = 0.8; o.toeF = 0.9;
        o.face = 'roar'; o.lean = -0.12; o.tilt = -0.08;
      }
      // 번개 돌파: 공을 끼고 몸을 숙여 질주
      if (p.act === 'thunder') {
        o.lean = 0.45; o.hip += 6; o.face = 'roar'; o.snap = true;
        if (ballL) { o.handN = [ballL[0], ballL[1] + 4]; o.handF = [ballL[0] - 9, ballL[1] + 2]; }
      }
      if (p.act === 'spin') {
        o.lean = 0.2; o.hip += 6; o.face = 'roar'; o.footN = [14, -4]; o.footF = [-12, -10]; o.snap = true;
        if (ballL) { o.handN = [ballL[0], ballL[1] + 4]; o.handF = [-20, -86]; }
      }
      // 얼음 땡·자석 손·불꽃 손 시전: 두 손을 앞으로
      if (p.act === 'cast') { o.handN = [44, -100]; o.handF = [40, -94]; o.face = 'roar'; o.lean = -0.05; }
      // 특수기 비행: 공 든 손을 들고 몸을 돌린다
      if (p.act === 'super') {
        o.spin = (A.superT || 0) * TAU * 1.1; o.face = 'roar'; o.snap = true;
        if (ballL) { // 공도 손과 함께 돈다(joints의 회전과 같은 식)
          const [X, Y] = [ballL[0], ballL[1] + 70], cs = Math.cos(o.spin), sn = Math.sin(o.spin);
          o.handN = [ballL[0] + 5, ballL[1] + 4]; o.handF = [ballL[0] - 10, ballL[1] + 2]; setBall(X * cs - Y * sn, X * sn + Y * cs - 70);
        }
      }
      // 슛 뒤 팔로스루: 슛한 팔을 쭉 뻗고 손목을 꺾은 채(구스넥) 잠깐 유지
      //  ④ 팔을 끝까지 펴며 손목을 앞으로 꺾기(0.1초) → 받치던 손은 옆으로 떨어짐 → 꺾은 채 버티기 → 착지하며 내리기
      if (!hasBall && A.relT < 1.02 && !BUSY[p.act] && !(p.dashT > 0)) {
        const t = A.relT, kN = 1 - ease(clamp((t - (running ? 0.35 : 0.72)) / 0.3, 0, 1)), kF = 1 - ease(clamp((t - 0.24) / 0.4, 0, 1)), gd = ease(clamp((t - 0.1) / 0.35, 0, 1)), snapK = ease(clamp(t / 0.1, 0, 1));
        if (!p.onGround) { o.handN = [16, -92]; o.handF = [2, -92]; } // (공중 기본 자세는 두 손을 든 리바운드 자세라, 내릴 때는 편하게 내린 팔로)
        o.handN = [lerp(o.handN[0], lerp(16, 62, snapK), kN), lerp(o.handN[1], lerp(-158, -222, snapK), kN)];
        o.handF = [lerp(o.handF[0], lerp(lerp(8, 34, snapK), 24, gd), kF), lerp(o.handF[1], lerp(lerp(-150, -178, snapK), -128, gd), kF)]; // (영상 참고) 받치던 손도 잠깐 위에 남았다가 내려옴
        o.wrN = lerp(-0.8, 1.3, snapK) * kN; o.wrF = 0.15 * kF; o.outU = lerp(-0.36, -0.16, snapK) * kN; o.outF = lerp(-0.55, 0, snapK) * kN;
        if (!p.onGround) { o.footN = [lerp(o.footN[0], 7, kN), lerp(o.footN[1], -1, kN)]; o.footF = [lerp(o.footF[0], -5, kN), lerp(o.footF[1], -2, kN)]; o.toeN = 0.85; o.toeF = 0.8; o.lean = lerp(o.lean, p.fade ? -0.2 : 0.03, kN); }
        else if (!running) { const q = Math.exp(-A.landT * 6); o.hip += 20 * q; o.lean += 0.16 * q; o.legK = lerp(1.2, 1, q); o.footN = [14, -2]; o.footF = [-12, -2]; } // 두 발로 무릎을 굽히며 착지
        o.face = 'hope';
      }
      // 림에 매달리기
      if (p.act === 'hang' || A.hk > 0) {
        const h = BB.Sim.targetHoop(p.team), rc = P3(rimXOf(h), C.rimY, 0);
        const rl = toL(rc.x - f * C.rimR * PX * 0.9, rc.y);
        o.handN = [rl[0], rl[1] + 2]; o.handF = [rl[0] - 7, rl[1]];
        const sg = Math.sin(A.landT * 9) * 11; o.footN = [10 + sg, -8]; o.footF = [-4 + sg, -16]; // 다리가 앞뒤로 흔들림
        o.toeN = 0.8; o.toeF = 0.8; o.face = 'roar'; o.lean = -0.06; o.snap = true;
      }
      // 스틸 시도 / 헛손질: 앞발을 내딛고 낮게 손을 뻗어 공을 쳐냄
      if (p.act === 'whiff' || A.stealT < 0.25) {
        o.lean = 0.36; o.hip += 9; o.handN = [56, -50]; o.handF = [-22, -86]; o.face = 'effort';
        o.footN = [32, -2]; o.footF = [-20, -2]; o.toeF = 0.5;
      }
      // 발목 브레이커: 크로스오버에 속아 주저앉을 뻔함
      if (p.act === 'trip') {
        const k = 1 - p.actT / Math.max(1, Math.round(C.ankleBreakTime / C.dt));
        const fall = Math.sin(clamp(k * 1.25, 0, 1) * Math.PI);
        o.hip = 10 + 26 * fall; o.lean = -0.3 * fall; o.tilt = -0.15 * fall;
        o.footN = [28, -2 - fall * 6]; o.footF = [-4, -2]; o.toeN = -0.3 * fall;
        o.handN = [-20, -96 - 14 * fall]; o.handF = [-30, -56]; o.face = 'hope';
      }
      // 어지러움
      if (p.act === 'stun') { o.face = 'dizzy'; o.tilt = Math.sin(time * 9) * 0.18; o.handN = [8, -58]; o.handF = [-6, -58]; o.hip += 4; }
      // 얼음: 깜짝 놀란 채 굳음
      if (p.act === 'frozen') { o.face = 'hope'; o.tilt = 0; o.lean = 0; o.handN = [26, -112]; o.handF = [-18, -106]; o.stars = false; }
      // 득점 후 세리머니 / 실점(무릎 짚기)
      if (s.phase === 'scored' || s.phase === 'over') {
        const win = s.phase === 'over' ? s.winner === p.team : s.scoredTeam === p.team;
        if (p.act !== 'hang' && !(A.hk > 0)) { // 림을 놓아도 몸이 내려오기 전까지는 매달린 자세 그대로
          if (win) { o.face = 'happy'; o.handN = [28, -164 + Math.sin(time * 14) * 10]; o.handF = [-26, -150 + Math.cos(time * 14) * 10]; if (p.onGround) o.hip -= Math.max(0, Math.sin(time * 9)) * 3; }
          else if (p.onGround) { o.face = 'sad'; o.hip = 14; o.lean = 0.42; o.handN = [20, -34]; o.handF = [10, -34]; o.footN = [12, -2]; o.footF = [-10, -2]; o.tilt = 0.08; }
          if (hasBall && s.phase === 'over' && p.onGround) { if (win) { setBall(4, -172); o.handN = [14, -164]; o.handF = [-8, -164]; } else { setBall(22, -46); o.handN = [26, -42]; o.handF = [14, -42]; } } // 공을 든 채 끝나면 공이 허공에 멈춰 있었다
        }
      }
      // 착지 충격
      o.hip += (1 - A.sq) * 26;
      // 부드럽게 이어지도록 직전 자세에서 따라감(공에 붙은 손은 바로)
      const S = A.sm, k = fx.dtK;
      if (S && k < 1) {
        const keys = o.snap ? ['footN', 'footF'] : ['footN', 'footF', 'handN', 'handF'];
        for (const key of keys) o[key] = [lerp(S[key][0], o[key][0], k), lerp(S[key][1], o[key][1], k)];
        o.hip = lerp(S.hip, o.hip, k); o.lean = lerp(S.lean, o.lean, k);
      }
      A.sm = { footN: o.footN, footF: o.footF, handN: o.handN, handF: o.handF, hip: o.hip, lean: o.lean };
      return o;
    }

    // 블록 타이밍 도우미: 지금 뛰면 손이 공에 닿는지 미리 계산(상대가 공을 든 채 계속 올라간다고 가정)
    // [사용자 피드백] "블록을 언제 해야 할지 동작이 보이면 편할 듯"
    function blockNow(s, d) {
      const p = s.players[d], a = s.players[1 - d], b = s.ball;
      if (b.holder !== 1 - d || !(a.charging || a.dunk) || !p.onGround || p.charging) return false;
      if (BUSY[p.act] || p.act === 'whiff' || a.act === 'super' || a.act === 'hang') return false;
      if (Math.abs(a.x - p.x) > 2.6) return false;
      const dt = C.dt;
      let pvy = C.jumpV * (p.stats.jump || 1) * (p.springT > 0 ? 1.2 : 1), py = 0;
      let ay = a.y, avy = a.vy, ax = a.x;
      for (let k = 1; k <= 40; k++) {
        pvy -= C.gravity * dt; py += pvy * dt; if (py <= 0) return false;
        if (!a.onGround) { avy -= C.gravity * dt; ay += avy * dt; ax += a.vx * dt; if (ay <= 0) return false; }
        const bx = ax + (a.facing || 1) * 0.18, by = ay + C.playerH + 0.12;
        const x0 = p.x - 0.38, x1 = p.x + 0.38, y0 = py + C.playerH * 0.55, y1 = py + C.playerH + C.handReach;
        const cx = clamp(bx, x0, x1), cy = clamp(by, y0, y1);
        if ((bx - cx) * (bx - cx) + (by - cy) * (by - cy) <= C.ballR * C.ballR) return true;
      }
      return false;
    }
    function drawBlockCue(s, view) {
      for (let d = 0; d < 2; d++) {
        if (!view.ring || !view.ring[d] || !blockNow(s, d)) continue;
        const p = s.players[d], x = sx(p.x), y = sy(p.y) - 196 + Math.sin(time * 20) * 3;
        g.save();
        g.globalAlpha = 0.75 + Math.sin(time * 20) * 0.25;
        g.fillStyle = '#7dff8a'; g.strokeStyle = OUT; g.lineWidth = 3;
        g.beginPath(); g.moveTo(x, y - 16); g.lineTo(x + 13, y); g.lineTo(x + 5, y); g.lineTo(x + 5, y + 12); g.lineTo(x - 5, y + 12); g.lineTo(x - 5, y); g.lineTo(x - 13, y); g.closePath();
        g.fill(); g.stroke();
        g.font = `800 20px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 5;
        g.strokeText('지금 블록!', x, y + 28); g.fillText('지금 블록!', x, y + 28);
        g.restore();
      }
    }

    // 기술 배우기: 내 선수 머리 위 '지금 누를 키' 말풍선(키캡 크게 + 짧은 설명). now면 초록으로 통통 튐
    function drawCoach(s, c, low) { // low = 위쪽 설명 상자(#trainHud)의 아랫변. 휴대폰에서는 상자가 커서 그 아래로 내려 그린다
      const p = s.players[0];
      const keys = c.k || [], now = !!c.now;
      const bob = now ? Math.abs(Math.sin(time * 9)) * 6 : 0;
      const act = (c.demo ? c.steal : s.ball.holder === 1) ? '스틸' : '제자리'; if (BB.touch && c.t) c = Object.assign({}, c, { t: BB.keyText(c.t, act) }); // X는 공이 있으면 제자리 슛, 상대가 들고 있으면 스틸
      const nm = (k) => (BB.keyName ? BB.keyName(k, act) : k), kw = (k) => (nm(k).length > 1 ? 74 : 50);
      g.font = `bold 15px ${FONT_UI}`;
      const tw = g.measureText(c.t || '').width;
      const keysW = keys.reduce((a, k) => a + kw(k) + 8, 0) - (keys.length ? 8 : 0);
      const w = Math.max(keysW, tw) + 28, hh = (keys.length ? 58 : 0) + (c.t ? 30 : 4);
      const cx = clamp(sx(p.x), w / 2 + 10, W - w / 2 - 10), top = clamp(sy(p.y) - 262 - hh - bob, Math.max(112, (low || 0) + 8), H); // 기술 이름 글자(페이크! 등)보다 위
      // 말풍선
      g.fillStyle = now ? 'rgba(14,40,22,0.92)' : 'rgba(10,10,34,0.86)'; rr(cx - w / 2, top, w, hh, 14); g.fill();
      g.strokeStyle = now ? '#7dff8a' : 'rgba(201,207,245,0.7)'; g.lineWidth = now ? 3 : 2; rr(cx - w / 2, top, w, hh, 14); g.stroke();
      g.fillStyle = now ? 'rgba(14,40,22,0.92)' : 'rgba(10,10,34,0.86)'; g.beginPath(); g.moveTo(cx - 10, top + hh - 1); g.lineTo(cx, top + hh + 12); g.lineTo(cx + 10, top + hh - 1); g.closePath(); g.fill();
      // 키캡
      let kx = cx - keysW / 2;
      for (const k of keys) {
        const w2 = kw(k), ky = top + 10;
        g.fillStyle = '#0a0c22'; rr(kx, ky + 5, w2, 42, 9); g.fill();
        g.fillStyle = now ? '#7dff8a' : '#e8ecff'; rr(kx, ky, w2, 42, 9); g.fill();
        g.fillStyle = '#1c1230'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${nm(k).length > 1 ? 20 : 28}px ${FONT}`; g.fillText(nm(k), kx + w2 / 2, ky + 22);
        kx += w2 + 8;
      }
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold 15px ${FONT_UI}`; g.fillStyle = now ? '#b9ffc2' : '#ffffff';
      g.fillText(c.t || '', cx, top + hh - 16); return top;
    }
    function drawShadowOf(p, idx, view) {
      const x = sx(p.x), h = Math.max(0, p.y), k = 1 - Math.min(0.6, h / 3.5);
      g.fillStyle = `rgba(30,15,5,${0.32 * k})`; g.beginPath(); g.ellipse(x, FLOOR + 6, 36 * k, 8 * k, 0, 0, TAU); g.fill();
      // 조작 선수 표시 링
      const ring = view.ring && view.ring[idx];
      if (ring && view.cdIdx === idx) { // 쿨타임 막대: 대시(하늘색)·스틸(초록), 쿨타임 중일 때만
        const bars = [['dash', '#5fd3ff'], ['steal', '#7dff8a']];
        bars.forEach(([k, col], n) => { const cd = cooldownOf(p, k); if (cd <= 0) return; const by = FLOOR + 22 + n * 6;
          g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x - 26, by, 52, 4); g.fillStyle = col; g.fillRect(x - 26, by, 52 * (1 - cd), 4); });
      }
      if (ring) {
        const pulse = 0.65 + Math.sin(time * 5) * 0.2;
        g.strokeStyle = hexA(ring, pulse); g.lineWidth = 3.5;
        g.beginPath(); g.ellipse(x, FLOOR + 6, 42, 10, 0, 0, TAU); g.stroke();
        g.strokeStyle = hexA(ring, 0.25); g.lineWidth = 8;
        g.beginPath(); g.ellipse(x, FLOOR + 6, 42, 10, 0, 0, TAU); g.stroke();
      }
    }

    // 화면에서 선수를 그리는 기준점(림에 매달릴 때는 림 앞쪽으로 살짝 옮김)
    function playerOrigin(p) {
      let x = sx(p.x), y = sy(p.y);
      const A = fx.anim[p.team]; // [영상 참고 2026-12-22] 덩크 뒤 림이 배 높이에 있어 서 있는 듯 보임 → 팔을 뻗어 림을 잡은 높이로 몸을 내려 매달림(판정 위치는 그대로, 그림만)
      if (p.act === 'hang' || (A && A.hk > 0)) { x -= (p.facing || 1) * 4; if (A && A.hk > 0) y = Math.max(y, A.hy); }
      return [x, y];
    }
    // 굵기가 줄어드는 팔다리(위쪽 마디 w1, 아래쪽 마디 w2)
    function limb2(pt, w1, w2, col, hi) {
      g.lineCap = 'round'; g.lineJoin = 'round';
      const segA = () => { g.beginPath(); g.moveTo(pt[0], pt[1]); g.lineTo(pt[2], pt[3]); g.stroke(); };
      const segB = () => { g.beginPath(); g.moveTo(pt[2], pt[3]); g.lineTo(pt[4], pt[5]); g.stroke(); };
      g.strokeStyle = OUT; g.lineWidth = w1 + 3.2; segA(); g.lineWidth = w2 + 3.2; segB();
      g.strokeStyle = col; g.lineWidth = w2; segB(); g.lineWidth = w1; segA();
      if (hi) { // 근육 결(밝은 선)
        g.strokeStyle = hi; g.lineWidth = w1 * 0.28;
        g.beginPath(); g.moveTo(lerp(pt[0], pt[2], 0.2), lerp(pt[1], pt[3], 0.2) - w1 * 0.18); g.lineTo(lerp(pt[0], pt[2], 0.75), lerp(pt[1], pt[3], 0.75) - w1 * 0.18); g.stroke();
      }
    }
    // ── 입체 그림(r3d 선수): 빛은 앞쪽 위(선수가 보는 쪽)에서, 반대쪽 가장자리에는 경기장 조명 테두리빛 ──
    const LGT = [0.5, -0.87];
    function mixHex(a, b, t) {
      const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
      const c = (sh) => Math.round(((A >> sh) & 255) * (1 - t) + ((B >> sh) & 255) * t);
      return `rgb(${c(16)},${c(8)},${c(0)})`;
    }
    const rimCol = (a) => `rgba(${AR.light},${a})`;
    // 원기둥처럼 보이는 팔다리: 어두운 바탕 → 빛 받는 쪽으로 밝은 면 → 반사광 → 반대쪽 테두리빛
    function limb3(pt, w1, w2, base, far) {
      g.lineCap = 'round'; g.lineJoin = 'round';
      const segs = [[pt[0], pt[1], pt[2], pt[3], w1], [pt[2], pt[3], pt[4], pt[5], w2]];
      const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
      const nrm = (x0, y0, x1, y1) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1; let nx = -dy / l, ny = dx / l; if (nx * LGT[0] + ny * LGT[1] < 0) { nx = -nx; ny = -ny; } return [nx, ny]; };
      const dark = mixHex(base, '#000000', far ? 0.5 : 0.36), lit = far ? mixHex(base, '#000000', 0.18) : base;
      g.save();
      if (!far) { g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 7 * K; g.shadowOffsetX = -2 * K; g.shadowOffsetY = 2 * K; }
      g.strokeStyle = mixHex(base, '#000000', 0.72); for (const [x0, y0, x1, y1, w] of segs) { g.lineWidth = w + 1.6; line(x0, y0, x1, y1); }
      g.restore();
      g.strokeStyle = dark; for (const [x0, y0, x1, y1, w] of segs) { g.lineWidth = w; line(x0, y0, x1, y1); }
      for (const [x0, y0, x1, y1, w] of segs) {
        const [nx, ny] = nrm(x0, y0, x1, y1), sh = (k, t0, t1) => line(lerp(x0, x1, t0) + nx * w * k, lerp(y0, y1, t0) + ny * w * k, lerp(x0, x1, t1) + nx * w * k, lerp(y0, y1, t1) + ny * w * k);
        g.strokeStyle = lit; g.lineWidth = w * 0.64; sh(0.15, 0, 1);
        g.strokeStyle = `rgba(255,255,255,${far ? 0.08 : 0.24})`; g.lineWidth = w * 0.18; sh(0.27, 0.18, 0.78);
        g.strokeStyle = rimCol(far ? 0.18 : 0.45); g.lineWidth = w * 0.12; sh(-0.41, 0.12, 0.88);
      }
    }
    // pass 0: 몸(앞팔 제외), pass 1: 앞팔·손
    function drawPlayer(p, idx, s, look, pass, o) {
      const T = kitColors(p.team, curKits[idx]), ch = CHARS[look] || CHARS.band, f = p.facing || 1;
      const [x, feet] = playerOrigin(p);
      const HK = PS * (ch.h || 1), WK = ch.w || 1;
      g.save(); g.translate(x, feet);
      g.scale(f * HK * o.turnX, HK);
      // 슈퍼: 몸통 중심 기준 회전
      if (o.spin) { g.translate(0, -70); g.rotate(o.spin); g.translate(0, 70); }
      // 찌그러짐(착지/도약)
      g.scale(1 + (1 - o.sq) * 0.4, o.sq);
      const hipY = HIP + o.hip, shY = SHO + o.hip * 0.92;
      // 몸 기울기: 엉덩이를 축으로
      const ang = o.lean + o.tilt * 0.3, ca = Math.cos(ang), sa = Math.sin(ang);
      const up = (lx, ly) => { const vy = ly - hipY; return [lx * ca - vy * sa, lx * sa + vy * ca + hipY]; };
      const shN = up(7 * WK, shY), shF = up(-6 * WK, shY);
      const armCol = ch.skin, armFar = ch.shade, hiCol = hexA('#ffffff', 0.2);
      // 손이 목보다 높으면 앞팔은 머리 뒤로 올라가고 손만 앞에 보인다(얼굴을 가리지 않게)
      const nearHigh = o.handN[1] < NECK - 16, farHigh = o.handF[1] < NECK - 16;
      const an = ik(shN[0], shN[1], o.handN[0], o.handN[1], A1, A2, o.elN || 1, 1.22);
      const af = ik(shF[0], shF[1], o.handF[0], o.handF[1], A1, A2, 1, 1.22);
      const R3 = !!ch.r3d, gear = (R3 && ch.gear) || {};
      const hand = (a, col, r) => {
        g.fillStyle = col; g.beginPath(); g.ellipse(a[4], a[5], r, r * 0.9, 0, 0, TAU); g.fill(); g.strokeStyle = OUT; g.lineWidth = R3 ? 1.4 : 2; g.stroke();
        if (R3) { const hg = g.createRadialGradient(a[4] + r * 0.35, a[5] - r * 0.4, 0, a[4], a[5], r * 1.1); hg.addColorStop(0, 'rgba(255,255,255,0.3)'); hg.addColorStop(0.5, 'rgba(255,255,255,0)'); hg.addColorStop(1, 'rgba(0,0,0,0.3)'); g.fillStyle = hg; g.fill(); }
      };
      const arm = (a, col, near) => {
        g.fillStyle = col; g.strokeStyle = OUT; g.lineWidth = R3 ? 1.5 : 2.2;
        g.beginPath(); g.ellipse(a[0] - 1, a[1] + 3, 5.5 * WK, 6.5, 0, 0, TAU); g.fill(); g.stroke();
        if (R3) {
          limb3(a, 9.5 * WK, 7.5, ch.skin, !near);
          // 어깨 근육(삼각근) 둥근 빛
          const dg = g.createRadialGradient(a[0] + 2, a[1], 0, a[0], a[1] + 3, 8 * WK); dg.addColorStop(0, near ? 'rgba(255,255,255,0.26)' : 'rgba(255,255,255,0.06)'); dg.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = dg; g.beginPath(); g.ellipse(a[0] - 1, a[1] + 3, 6.5 * WK, 7.5, 0, 0, TAU); g.fill();
          if (gear.tattoo && near) { // 위팔 문신(부족 무늬)
            g.strokeStyle = 'rgba(15,8,5,0.4)'; g.lineWidth = 1.1; g.lineCap = 'round';
            const dx = a[2] - a[0], dy = a[3] - a[1], dl = Math.hypot(dx, dy) || 1, px = -dy / dl * 4.2, py = dx / dl * 4.2;
            for (const t of [0.56, 0.66]) { const x = lerp(a[0], a[2], t), y = lerp(a[1], a[3], t); g.beginPath(); g.moveTo(x - px, y - py); g.quadraticCurveTo(x + dx / dl * 1.5, y + dy / dl * 1.5, x + px, y + py); g.stroke(); }
            const x2 = lerp(a[0], a[2], 0.42), y2 = lerp(a[1], a[3], 0.42); g.beginPath(); g.moveTo(x2 - px * 0.6, y2 - py * 0.6); g.lineTo(x2 + dx / dl * 3, y2 + dy / dl * 3); g.lineTo(x2 + px * 0.6, y2 + py * 0.6); g.stroke();
          }
        } else limb2(a, 9.5 * WK, 7.5, col, near ? hiCol : null);
        if (ch.sleeve) { g.strokeStyle = ch.sleeve; g.lineCap = 'round'; g.lineWidth = 7.5; g.beginPath(); g.moveTo(lerp(a[0], a[2], 0.3), lerp(a[1], a[3], 0.3)); g.lineTo(a[2], a[3]); g.lineTo(lerp(a[2], a[4], 0.7), lerp(a[3], a[5], 0.7)); g.stroke(); }
        // 손목 밴드
        g.strokeStyle = T.main; g.lineWidth = 7.5; g.lineCap = 'butt';
        g.beginPath(); g.moveTo(lerp(a[2], a[4], 0.76), lerp(a[3], a[5], 0.76)); g.lineTo(lerp(a[2], a[4], 0.88), lerp(a[3], a[5], 0.88)); g.stroke();
      };
      if (pass === 0) {
        // 뒤팔·뒷다리
        arm(af, armFar, false);
        if (!farHigh) hand(af, armFar, 5.2);
        drawLeg(-4, hipY, o.footF, o.toeF, T, ch, true, WK);
        // 몸통
        g.save(); g.translate(0, hipY); g.rotate(ang); g.translate(0, -hipY);
        const top = shY - 3, wst = hipY - 8;
        // 맨살 상체(어깨·가슴이 넓고 허리가 좁은 역삼각형)
        g.beginPath();
        g.moveTo(-13 * WK, top + 3); g.quadraticCurveTo(-14 * WK, top - 3, -6 * WK, top - 3);
        g.lineTo(7 * WK, top - 3); g.quadraticCurveTo(15 * WK, top - 3, 15 * WK, top + 6);
        g.quadraticCurveTo(15 * WK, top + 20, 12 * WK, wst); g.lineTo(-11 * WK, wst); g.quadraticCurveTo(-13 * WK, top + 22, -13 * WK, top + 3); g.closePath();
        if (R3) { // 몸통: 옆면은 어둡고 가슴 앞쪽에 빛
          const tg = g.createLinearGradient(-13 * WK, 0, 15 * WK, 0);
          tg.addColorStop(0, mixHex(ch.skin, '#000000', 0.42)); tg.addColorStop(0.45, ch.skin); tg.addColorStop(0.8, mixHex(ch.skin, '#ffffff', 0.1)); tg.addColorStop(1, mixHex(ch.skin, '#000000', 0.12));
          g.fillStyle = tg; g.fill(); g.strokeStyle = mixHex(ch.skin, '#000000', 0.7); g.lineWidth = 1.6; g.stroke();
          // 쇄골
          g.strokeStyle = mixHex(ch.skin, '#000000', 0.35); g.lineWidth = 1.2;
          g.beginPath(); g.moveTo(-2 * WK, top + 1); g.quadraticCurveTo(4 * WK, top + 3, 9 * WK, top + 0.5); g.stroke();
        } else { g.fillStyle = ch.skin; g.fill(); g.strokeStyle = OUT; g.lineWidth = 2.5; g.stroke(); }
        // 민소매 유니폼: 어깨끈이 좁고 겨드랑이가 깊게 파임
        g.beginPath();
        g.moveTo(-8 * WK, top - 2); g.quadraticCurveTo(-11 * WK, top + 12, -12.5 * WK, top + 16);
        g.quadraticCurveTo(-12.5 * WK, top + 28, -12 * WK, wst + 3); g.lineTo(13 * WK, wst + 3);
        g.quadraticCurveTo(14 * WK, top + 26, 14 * WK, top + 16); g.quadraticCurveTo(10 * WK, top + 12, 8.5 * WK, top - 2);
        g.lineTo(5.5 * WK, top - 2); g.quadraticCurveTo(1, top + 12, -4 * WK, top - 2); g.closePath();
        const jg = g.createLinearGradient(-13 * WK, 0, 14 * WK, 0); jg.addColorStop(0, T.dark); jg.addColorStop(0.4, T.main); jg.addColorStop(1, T.light);
        g.fillStyle = jg; g.fill(); g.strokeStyle = R3 ? mixHex(T.dark, '#000000', 0.55) : OUT; g.lineWidth = R3 ? 1.6 : 2.5; g.stroke();
        if (R3) { // 유니폼 천: 앞가슴 광택, 등 쪽 그림자, 겨드랑이 그늘, 메시 결, 주름
          g.save(); g.clip();
          const sg = g.createRadialGradient(6 * WK, top + 12, 1, 4 * WK, top + 16, 22 * WK); sg.addColorStop(0, 'rgba(255,255,255,0.3)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = sg; g.fillRect(-16 * WK, top - 4, 32 * WK, wst - top + 10);
          const bg2 = g.createLinearGradient(-13 * WK, 0, -2 * WK, 0); bg2.addColorStop(0, 'rgba(0,0,0,0.38)'); bg2.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = bg2; g.fillRect(-16 * WK, top - 4, 16 * WK, wst - top + 10);
          const vg = g.createLinearGradient(0, top, 0, wst + 3); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.75, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.25)');
          g.fillStyle = vg; g.fillRect(-16 * WK, top - 4, 32 * WK, wst - top + 10);
          g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(13.5 * WK, top + 15, 3.5, 7, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(-12.5 * WK, top + 16, 3, 7, 0, 0, TAU); g.fill();
          g.fillStyle = 'rgba(255,255,255,0.07)'; for (let yy = top + 4; yy < wst; yy += 3.2) for (let xx = -12 * WK + ((yy | 0) % 2); xx < 14 * WK; xx += 3.2) g.fillRect(xx, yy, 1, 1);
          for (const [y0, k] of [[wst - 10, 1], [wst - 4, -1]]) {
            g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-8 * WK, y0); g.quadraticCurveTo(1, y0 + 3 * k, 9 * WK, y0 - 2); g.stroke();
            g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-7 * WK, y0 - 1.5); g.quadraticCurveTo(1, y0 + 3 * k - 1.5, 8 * WK, y0 - 3.5); g.stroke();
          }
          g.strokeStyle = rimCol(0.5); g.lineWidth = 2; g.beginPath(); g.moveTo(-12.5 * WK, top + 18); g.quadraticCurveTo(-13 * WK, top + 28, -12 * WK, wst + 2); g.stroke();
          g.restore();
        }
        // 목선·겨드랑이 트림
        g.strokeStyle = T.trim; g.lineWidth = 2;
        g.beginPath(); g.moveTo(5.5 * WK, top); g.quadraticCurveTo(1, top + 10, -4 * WK, top); g.stroke();
        g.beginPath(); g.moveTo(8.5 * WK, top); g.quadraticCurveTo(10 * WK, top + 12, 13.2 * WK, top + 16); g.stroke();
        // 옷 주름(가슴 아래)
        g.strokeStyle = hexA('#000000', 0.18); g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(-6 * WK, wst - 6); g.quadraticCurveTo(0, wst - 3, 7 * WK, wst - 7); g.stroke();
        // 등번호: 좌우 반전된 상태에서도 글자는 바로 보이게
        g.save(); g.translate(2 * WK, (top + wst) / 2 + 3); g.scale(f * (o.turnX < 0 ? -1 : 1), 1);
        g.fillStyle = T.trim; g.strokeStyle = OUT; g.lineWidth = 2; g.font = `800 14px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        const num = ch.num || (idx === 0 ? '7' : '23');
        g.strokeText(num, 0, 0); g.fillText(num, 0, 0);
        g.restore();
        // 반바지 허리(헐렁한 농구 반바지)
        g.fillStyle = T.dark; rr(-13 * WK, hipY - 11, 26 * WK, 15, 5); g.fill(); g.strokeStyle = OUT; g.lineWidth = R3 ? 1.8 : 2.5; g.stroke();
        if (R3) { const shg = g.createLinearGradient(-13 * WK, 0, 13 * WK, 0); shg.addColorStop(0, 'rgba(0,0,0,0.35)'); shg.addColorStop(0.6, 'rgba(255,255,255,0.1)'); shg.addColorStop(1, 'rgba(0,0,0,0.1)'); g.fillStyle = shg; rr(-13 * WK, hipY - 11, 26 * WK, 15, 5); g.fill(); }
        g.fillStyle = T.trim; g.fillRect(-13 * WK + 2, hipY - 10, 26 * WK - 4, 2.5);
        if (gear.chain) { // 금 목걸이
          g.fillStyle = gear.chain; g.strokeStyle = 'rgba(90,60,0,0.9)'; g.lineWidth = 0.8;
          for (let k = 0; k <= 8; k++) { const t = k / 8, cx0 = lerp(-3 * WK, 7.5 * WK, t), cy0 = top + 1 + Math.sin(t * Math.PI) * 9; circle(cx0, cy0, 1.3); g.fill(); g.stroke(); }
          g.beginPath(); g.moveTo(2.2 * WK, top + 10); g.lineTo(4.2 * WK, top + 13.5); g.lineTo(2.2 * WK, top + 17); g.lineTo(0.2 * WK, top + 13.5); g.closePath(); g.fill(); g.stroke();
          g.fillStyle = 'rgba(255,255,255,0.8)'; circle(2.8 * WK, top + 12.5, 0.8); g.fill();
        }
        g.restore();
        // 앞다리
        drawLeg(5, hipY, o.footN, o.toeN, T, ch, false, WK);
        if (nearHigh) { arm(an, armCol, true); }
        // 목·머리
        const nb = up(1, shY - 2);
        g.save(); g.translate(nb[0], nb[1]);
        g.rotate(o.lean * 0.5 + o.tilt);
        g.lineCap = 'round'; g.strokeStyle = OUT; g.lineWidth = 12.5; g.beginPath(); g.moveTo(0, 2); g.lineTo(1, -9); g.stroke();
        g.strokeStyle = ch.skin; g.lineWidth = 9; g.stroke();
        g.strokeStyle = hexA(ch.shade, 0.8); g.lineWidth = 3; g.beginPath(); g.moveTo(-2, 1); g.lineTo(-1.5, -6); g.stroke();
        if (R3) { g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 8; g.beginPath(); g.moveTo(0.5, -8); g.lineTo(1, -10); g.stroke(); } // 턱 아래 그늘
        g.translate(1, HEADC - NECK); const hk = ch.headK || HEADK; g.scale(hk, hk);
        drawHead(0, 0, ch, o, p, s, idx);
        g.restore();
      } else {
        if (!nearHigh) arm(an, armCol, true);
        if (farHigh) hand(af, armFar, 5.2);
        hand(an, armCol, 5.8);
      }
      g.restore();
      if (pass === 0) statusFx(p, idx, o, 0); else statusFx(p, idx, o, 1);
    }
    function statusFx(p, idx, o, only) {
      const [x, feet] = playerOrigin(p);
      if (only !== 1 && o.stars) {
        g.fillStyle = '#ffe04a'; g.strokeStyle = OUT; g.lineWidth = 1.5;
        for (let k = 0; k < 3; k++) { const a = time * 6 + k * 2.1; starPath(x + Math.cos(a) * 26, feet - 176 + Math.sin(a) * 7, 9, 5, 0.45); g.fill(); g.stroke(); }
        // 감전이면 몸 둘레에 전기
        if (fx.anim[idx].zapT < 1.2) electric(x, feet - 80, 46, 92, '#8fd8ff');
      }
      // 얼음 덩어리
      if (only !== 0 && p.act === 'frozen') {
        const w = 88, h = 190, x0 = x - w / 2, y0 = feet - h + 6;
        g.fillStyle = 'rgba(150,230,255,0.38)'; rr(x0, y0, w, h, 14); g.fill();
        g.strokeStyle = 'rgba(230,252,255,0.95)'; g.lineWidth = 3; g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 5;
        g.beginPath(); g.moveTo(x0 + 14, y0 + 20); g.lineTo(x0 + 14, y0 + 70); g.moveTo(x0 + 24, y0 + 14); g.lineTo(x0 + 24, y0 + 34); g.stroke();
        g.fillStyle = '#ffffff';
        for (let k = 0; k < 5; k++) { const a = time * 2 + k * 1.3; starPath(x + Math.cos(a) * 40, y0 + 20 + ((k * 37) % h), 4, 6, 0.4); g.fill(); }
      }
    }
    // ── 3D 그리기(시험판)용: drawPlayer와 똑같은 계산으로 관절 위치를 화면 좌표로 돌려준다 ──
    function joints(p, idx, s, look, o) {
      const ch = CHARS[look] || CHARS.band, f = p.facing || 1;
      const [x, feet] = o.org || playerOrigin(p);
      const HK = PS * (ch.h || 1), WK = ch.w || 1;
      const kx = f * HK * o.turnX, sqx = 1 + (1 - o.sq) * 0.4, sqy = o.sq, cs = Math.cos(o.spin || 0), sn = Math.sin(o.spin || 0);
      const M = (l) => { let X = l[0] * sqx, Y = l[1] * sqy; if (o.spin) { Y += 70; const X2 = X * cs - Y * sn; Y = X * sn + Y * cs - 70; X = X2; } return [x + X * kx, feet + Y * HK]; };
      const hipY = HIP + o.hip, shY = SHO + o.hip * 0.92, ang = o.lean + o.tilt * 0.3, ca = Math.cos(ang), sa = Math.sin(ang);
      const up = (lx, ly) => { const vy = ly - hipY; return [lx * ca - vy * sa, lx * sa + vy * ca + hipY]; };
      const shN = up(7 * WK, shY), shF = up(-6 * WK, shY);
      const an = ik(shN[0], shN[1], o.handN[0], o.handN[1], A1, A2, o.elN || 1, 1.22), af = ik(shF[0], shF[1], o.handF[0], o.handF[1], A1, A2, 1, 1.22);
      const ln = ik(5, hipY + 2, o.footN[0], o.footN[1] - 7, L1, L2, -1), lf = ik(-4, hipY + 2, o.footF[0], o.footF[1] - 7, L1, L2, -1);
      const nb = up(1, shY - 2), ha = o.lean * 0.5 + o.tilt, hc = [nb[0] + Math.cos(ha) * 1 - Math.sin(ha) * (HEADC - NECK), nb[1] + Math.sin(ha) * 1 + Math.cos(ha) * (HEADC - NECK)];
      const P = (a, i) => M([a[i], a[i + 1]]);
      return {
        look, ch, f: Math.sign(kx) || 1, scale: HK, WK, face: o.face, x, feet,
        hip: M([0, hipY]), chest: M(up(1, (hipY + shY) / 2)), neck: M(nb), head: M(hc), headAng: (ang * 0 + ha) * Math.sign(kx), bodyAng: ang * Math.sign(kx),
        shN: P(an, 0), elN: P(an, 2), haN: P(an, 4), shF: P(af, 0), elF: P(af, 2), haF: P(af, 4),
        hpN: P(ln, 0), knN: P(ln, 2), anN: P(ln, 4), hpF: P(lf, 0), knF: P(lf, 2), anF: P(lf, 4),
        toeN: (o.toeN || 0) * Math.sign(kx), toeF: (o.toeF || 0) * Math.sign(kx), spin: o.spin || 0,
      };
    }
    // 지그재그 전기 테두리
    function electric(cx, cy, rx, ry, col) {
      g.strokeStyle = col; g.lineWidth = 2.5; g.shadowColor = col; g.shadowBlur = glow(12);
      g.beginPath();
      for (let k = 0; k <= 24; k++) { const a = (k / 24) * TAU, j = (Math.random() - 0.5) * 14; g.lineTo(cx + Math.cos(a) * (rx + j), cy + Math.sin(a) * (ry + j)); }
      g.stroke(); g.shadowBlur = 0;
    }
    function bolt(x0, y0, x1, y1, col, w) {
      const n = 9;
      g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'miter'; g.shadowColor = col; g.shadowBlur = glow(18);
      g.beginPath(); g.moveTo(x0, y0);
      for (let k = 1; k < n; k++) { const t = k / n; g.lineTo(lerp(x0, x1, t) + (Math.random() - 0.5) * 40, lerp(y0, y1, t) + (Math.random() - 0.5) * 12); }
      g.lineTo(x1, y1); g.stroke();
      g.strokeStyle = '#ffffff'; g.lineWidth = w * 0.4; g.stroke(); g.shadowBlur = 0;
    }
    // 다리: 허벅지(반바지가 덮음) → 무릎 → 종아리 → 양말 → 하이탑 농구화(발끝 각도 toe)
    function drawLeg(hx, hipY, foot, toe, T, ch, far, WK) {
      const leg = ik(hx, hipY + 2, foot[0], foot[1] - 7, L1, L2, -1);
      const skin = far ? ch.shade : ch.skin, R3 = !!ch.r3d, gear = (R3 && ch.gear) || {};
      if (R3) limb3(leg, 12.5 * WK, 9.5, ch.skin, far);
      else limb2(leg, 12.5 * WK, 9.5, skin, far ? null : hexA('#ffffff', 0.16));
      // 무릎 뼈 음영
      g.fillStyle = hexA(ch.shade, far ? 0.5 : 0.6); g.beginPath(); g.ellipse(leg[2] + 2, leg[3], 3, 4, 0, 0, TAU); g.fill();
      if (gear.kneeSleeve) { // 무릎 보호대(압박 슬리브)
        const k0x = lerp(leg[0], leg[2], 0.8), k0y = lerp(leg[1], leg[3], 0.8), k1x = lerp(leg[2], leg[4], 0.18), k1y = lerp(leg[3], leg[5], 0.18);
        g.lineCap = 'round'; g.strokeStyle = OUT; g.lineWidth = 14 * WK; g.beginPath(); g.moveTo(k0x, k0y); g.lineTo(leg[2], leg[3]); g.lineTo(k1x, k1y); g.stroke();
        g.strokeStyle = far ? mixHex(gear.kneeSleeve, '#000000', 0.3) : gear.kneeSleeve; g.lineWidth = 11.5 * WK; g.stroke();
        g.strokeStyle = far ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.28)'; g.lineWidth = 3; g.beginPath(); g.moveTo(k0x + 3, k0y - 1); g.lineTo(leg[2] + 3.5, leg[3]); g.lineTo(k1x + 3, k1y); g.stroke();
      }
      // 양말(크루 삭스)
      g.lineCap = 'round';
      const s0x = lerp(leg[2], leg[4], 0.6), s0y = lerp(leg[3], leg[5], 0.6);
      g.strokeStyle = OUT; g.lineWidth = 12.5; g.beginPath(); g.moveTo(s0x, s0y); g.lineTo(leg[4], leg[5]); g.stroke();
      g.strokeStyle = far ? '#d9dbe6' : '#ffffff'; g.lineWidth = 9.5; g.stroke();
      g.strokeStyle = T.main; g.lineWidth = 2; g.lineCap = 'butt';
      const s1x = lerp(leg[2], leg[4], 0.66), s1y = lerp(leg[3], leg[5], 0.66), dx = (leg[5] - leg[3]) * 0.12, dy = -(leg[4] - leg[2]) * 0.12;
      g.beginPath(); g.moveTo(s1x - dx, s1y - dy); g.lineTo(s1x + dx, s1y + dy); g.stroke();
      // 반바지 다리(허벅지 위쪽을 넓게 덮음)
      g.lineCap = 'round';
      const kx = lerp(leg[0], leg[2], 0.7), ky = lerp(leg[1], leg[3], 0.7);
      g.strokeStyle = OUT; g.lineWidth = 17.5 * WK; g.beginPath(); g.moveTo(leg[0], leg[1] - 2); g.lineTo(kx, ky); g.stroke();
      g.strokeStyle = far ? shadeHex(T.dark, 0.8) : T.dark; g.lineWidth = 14 * WK; g.stroke();
      if (R3) { // 반바지 천의 빛과 그늘
        const tx = kx - leg[0], ty = ky - leg[1], tl = Math.hypot(tx, ty) || 1; let px = -ty / tl, py = tx / tl; if (px * LGT[0] + py * LGT[1] < 0) { px = -px; py = -py; }
        g.strokeStyle = far ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.2)'; g.lineWidth = 4 * WK; g.beginPath(); g.moveTo(leg[0] + px * 4, leg[1] + py * 4); g.lineTo(kx + px * 4, ky + py * 4); g.stroke();
        g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 4 * WK; g.beginPath(); g.moveTo(leg[0] - px * 5, leg[1] - py * 5); g.lineTo(kx - px * 5, ky - py * 5); g.stroke();
      }
      g.strokeStyle = T.trim; g.lineWidth = 2.2; g.lineCap = 'butt';
      const nx = (ky - leg[1]), ny = -(kx - leg[0]), nl = Math.hypot(nx, ny) || 1;
      g.beginPath(); g.moveTo(kx + nx / nl * 6.5 * WK, ky + ny / nl * 6.5 * WK); g.lineTo(kx - nx / nl * 6.5 * WK, ky - ny / nl * 6.5 * WK); g.stroke();
      // 신발
      g.save(); g.translate(leg[4], leg[5] + 3); g.rotate(toe || 0);
      g.beginPath(); g.moveTo(-8, -10); g.lineTo(-9.5, 3); g.lineTo(15, 3); g.quadraticCurveTo(17.5, -2.5, 10, -4.5); g.quadraticCurveTo(4, -6, 2.5, -11); g.closePath();
      g.fillStyle = far ? shadeHex(T.shoe, 0.75) : T.shoe; g.fill(); g.strokeStyle = OUT; g.lineWidth = R3 ? 1.6 : 2.2; g.stroke();
      if (R3) { const sg = g.createLinearGradient(0, -11, 0, 3); sg.addColorStop(0, 'rgba(255,255,255,0.35)'); sg.addColorStop(0.45, 'rgba(255,255,255,0)'); sg.addColorStop(1, 'rgba(0,0,0,0.3)'); g.fillStyle = sg; g.fill(); }
      g.fillStyle = T.sole; g.fillRect(-10, 0.5, 26, 3);
      g.strokeStyle = far ? hexA(T.trim, 0.6) : T.trim; g.lineWidth = 2; g.beginPath(); g.moveTo(-5, -2); g.quadraticCurveTo(3, -1, 10, -4); g.stroke();
      g.restore();
    }
    function shadeHex(hex, k) { const n = parseInt(hex.slice(1), 16); return `rgb(${((n >> 16) * k) | 0},${(((n >> 8) & 255) * k) | 0},${((n & 255) * k) | 0})`; }

    // 얼굴(3/4 방향, 오른쪽을 봄). 얼굴형·눈·코·입·머리·수염을 캐릭터마다 다르게 그린다
    function facePath(cx, cy, r, shape) {
      const jw = shape === 'square' ? 0.95 : shape === 'long' ? 0.7 : 0.82; // 턱 폭
      const jh = shape === 'long' ? 1.2 : shape === 'square' ? 1.02 : 1.06; // 턱 길이
      g.beginPath();
      g.moveTo(cx - r * 0.98, cy + r * 0.05);
      g.bezierCurveTo(cx - r * 1.02, cy - r * 1.36, cx + r * 1.1, cy - r * 1.36, cx + r * 1.04, cy - r * 0.02);
      g.bezierCurveTo(cx + r * 1.02, cy + r * 0.5, cx + r * (0.35 + jw * 0.55), cy + r * jh, cx + r * 0.12, cy + r * jh);
      g.bezierCurveTo(cx - r * jw * 0.55, cy + r * jh, cx - r * 0.98, cy + r * 0.62, cx - r * 0.98, cy + r * 0.05);
      g.closePath();
    }
    function capPath(cx, cy, r, hairline, front) {
      // 머리 윗부분(이마선 hairline: 0 = 눈썹 근처, 1 = 정수리)
      const hy = cy - r * (0.2 + hairline * 0.55);
      g.beginPath();
      g.moveTo(cx - r * 1.02, cy + r * 0.25);
      g.bezierCurveTo(cx - r * 1.08, cy - r * 1.42, cx + r * 1.14, cy - r * 1.42, cx + r * (front || 1.02), hy);
      g.quadraticCurveTo(cx + r * 0.45, hy - r * 0.18, cx - r * 0.1, hy + r * 0.02);
      g.quadraticCurveTo(cx - r * 0.55, hy + r * 0.12, cx - r * 0.62, cy + r * 0.25);
      g.closePath();
    }
    function hairShine(cx, cy, r, ch) {
      g.strokeStyle = hexA(ch.hairHi || '#ffffff', 0.55); g.lineWidth = 2.2; g.lineCap = 'round';
      g.beginPath(); g.arc(cx + r * 0.05, cy - r * 0.2, r * 0.95, Math.PI * 1.22, Math.PI * 1.42); g.stroke();
      g.beginPath(); g.arc(cx + r * 0.05, cy - r * 0.2, r * 0.82, Math.PI * 1.5, Math.PI * 1.62); g.stroke();
    }
    function drawHead(cx, cy, ch, o, p, s, idx) {
      const r = HEADR;
      const A = fx.anim[idx] || fx.anim[0];
      const hair = ch.hair, outW = ch.r3d ? 2.2 : 3;
      // ── 뒤쪽 머리(얼굴 뒤에 그림) ──
      g.strokeStyle = OUT; g.lineWidth = outW; g.fillStyle = hair;
      if (ch.style === 'afro') {
        g.beginPath();
        for (let k = 0; k <= 18; k++) { const a = Math.PI * 0.8 + (k / 18) * Math.PI * 1.4, q = r + 12 + (k % 2) * 3.5; g.lineTo(cx - 2 + Math.cos(a) * q, cy - 6 + Math.sin(a) * q); }
        g.closePath(); g.fill(); g.stroke();
      } else if (ch.style === 'dreads') {
        for (let k = 0; k < 7; k++) { // 뒤로 늘어진 굵은 가닥 + 구슬
          const bx = cx - r * 0.85 + k * 5, sw = Math.sin(time * 3 + k) * 2;
          g.strokeStyle = OUT; g.lineWidth = 7.5; g.lineCap = 'round';
          g.beginPath(); g.moveTo(bx + 8, cy - r * 0.7); g.quadraticCurveTo(bx - 4 + sw, cy + 4, bx - 2 + sw, cy + 18 + (k % 3) * 4); g.stroke();
          g.strokeStyle = hair; g.lineWidth = 4.5; g.stroke();
          g.fillStyle = k % 2 ? '#ffd23f' : '#e0503c'; circle(bx - 2 + sw, cy + 12 + (k % 3) * 4, 2); g.fill();
        }
      } else if (ch.style === 'ponytail') {
        const sw = Math.sin(time * 4) * 4 + (p.vx || 0) * -2;
        g.beginPath(); g.moveTo(cx - r * 0.7, cy - r * 0.75);
        g.bezierCurveTo(cx - r * 1.6 + sw, cy - r * 0.6, cx - r * 1.5 + sw, cy + r * 0.5, cx - r * 1.15 + sw * 1.4, cy + r * 1.0);
        g.bezierCurveTo(cx - r * 1.05 + sw, cy + r * 0.3, cx - r * 0.95, cy - r * 0.2, cx - r * 0.6, cy - r * 0.45);
        g.closePath(); g.fill(); g.stroke();
        g.fillStyle = ch.band || '#ff5d8f'; circle(cx - r * 0.88, cy - r * 0.62, 3.5); g.fill(); g.stroke();
      } else if (ch.style === 'bun') {
        circle(cx - r * 0.35, cy - r * 1.22, 9.5); g.fill(); g.stroke();
      } else if (ch.style === 'twin') { // 양쪽 머리 위 동그란 번
        circle(cx - r * 0.75, cy - r * 1.0, 9); g.fill(); g.stroke();
        circle(cx + r * 0.45, cy - r * 1.22, 9); g.fill(); g.stroke();
      } else if (ch.style === 'curly') { // 위로 풍성한 곱슬머리
        for (let k = 0; k < 9; k++) { const a = Math.PI * 0.95 + (k / 8) * Math.PI * 1.1; circle(cx + Math.cos(a) * (r + 3), cy - 8 + Math.sin(a) * (r + 3), 9); g.fill(); g.stroke(); }
      } else if (ch.style === 'long') { // 어깨까지 내려오는 긴 머리
        const sw = Math.sin(time * 3) * 2 + (p.vx || 0) * -1.5;
        g.beginPath(); g.moveTo(cx - r * 0.9, cy - r * 0.8);
        g.bezierCurveTo(cx - r * 1.35 + sw, cy - r * 0.2, cx - r * 1.3 + sw, cy + r * 0.9, cx - r * 0.9 + sw, cy + r * 1.35);
        g.lineTo(cx - r * 0.2 + sw * 0.5, cy + r * 1.2); g.quadraticCurveTo(cx - r * 0.6, cy + r * 0.2, cx - r * 0.3, cy - r * 0.6);
        g.closePath(); g.fill(); g.stroke();
      }
      // ── 귀 ──
      g.fillStyle = ch.skin; g.strokeStyle = OUT; g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(cx - 7, cy + 3, 6, 8.5, -0.1, 0, TAU); g.fill(); g.stroke();
      g.strokeStyle = ch.shade; g.lineWidth = 2; g.beginPath(); g.arc(cx - 7.5, cy + 3, 3.5, -1.2, 1.4); g.stroke();
      if (ch.earring) { g.fillStyle = '#ffd23f'; g.strokeStyle = OUT; g.lineWidth = 1.2; circle(cx - 8, cy + 12.5, 2.6); g.fill(); g.stroke(); }
      // ── 얼굴 ──
      facePath(cx + 2, cy, r, ch.face);
      const fg = g.createRadialGradient(cx + 10, cy - 8, 4, cx + 2, cy + 2, r * 1.25);
      fg.addColorStop(0, ch.skin); fg.addColorStop(0.7, ch.skin); fg.addColorStop(1, ch.shade);
      g.fillStyle = fg; g.fill(); g.strokeStyle = ch.r3d ? mixHex(ch.shade, '#000000', 0.6) : OUT; g.lineWidth = outW; g.stroke();
      // 볼·턱 그림자(입체감)
      g.save(); facePath(cx + 2, cy, r, ch.face); g.clip();
      g.fillStyle = hexA('#000000', 0.08); g.beginPath(); g.ellipse(cx - 6, cy + 6, r * 0.5, r * 0.9, 0, 0, TAU); g.fill();
      g.fillStyle = hexA('#ff7a7a', 0.16); g.beginPath(); g.ellipse(cx + 20, cy + 9, 6, 3.5, 0, 0, TAU); g.fill();
      if (ch.r3d) { // 공처럼 둥근 얼굴: 앞이마·광대에 빛, 뒤통수 쪽과 턱 아래·눈두덩에 그늘
        const lg = g.createRadialGradient(cx + 14, cy - 14, 1, cx + 10, cy - 6, r * 0.95); lg.addColorStop(0, 'rgba(255,255,255,0.3)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = lg; g.fillRect(cx - r * 1.2, cy - r * 1.5, r * 2.6, r * 3);
        const bk = g.createLinearGradient(cx - r, 0, cx + 6, 0); bk.addColorStop(0, 'rgba(0,0,0,0.42)'); bk.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = bk; g.fillRect(cx - r * 1.2, cy - r * 1.5, r * 1.3, r * 3);
        const jw = g.createLinearGradient(0, cy + 8, 0, cy + r * 1.2); jw.addColorStop(0, 'rgba(0,0,0,0)'); jw.addColorStop(1, 'rgba(0,0,0,0.32)');
        g.fillStyle = jw; g.fillRect(cx - r * 1.2, cy + 8, r * 2.6, r);
        g.fillStyle = 'rgba(0,0,0,0.16)'; g.beginPath(); g.ellipse(cx + 13, cy - 3, 13, 5.5, 0, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.ellipse(cx + 21, cy + 5, 4.5, 2.5, -0.3, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx + 25, cy + 1); g.quadraticCurveTo(cx + 28, cy + 6, cx + 28, cy + 9); g.stroke();
        g.strokeStyle = rimCol(0.3); g.lineWidth = 2; g.beginPath(); g.arc(cx + 3, cy + 2, r * 0.96, Math.PI * 0.7, Math.PI * 1.05); g.stroke();
      }
      g.restore();
      if (ch.freckles) { g.fillStyle = hexA('#a0522d', 0.55); for (const [fx0, fy0] of [[14, 6], [18, 8], [22, 6], [25, 9], [16, 10]]) { circle(cx + fx0, cy + fy0, 0.9); g.fill(); } }
      // ── 수염 ──
      if (ch.beard === 'full') {
        g.fillStyle = hair;
        g.beginPath(); g.moveTo(cx - 13, cy + 2);
        g.quadraticCurveTo(cx - 8, cy + r * 1.15, cx + 12, cy + r * 1.05); g.quadraticCurveTo(cx + 27, cy + 21, cx + 30, cy + 8);
        g.quadraticCurveTo(cx + 22, cy + 13, cx + 15, cy + 12); g.quadraticCurveTo(cx + 2, cy + 16, cx - 13, cy + 2); g.fill();
        g.strokeStyle = OUT; g.lineWidth = 1.5; g.stroke();
        if (ch.r3d) {
          g.save(); g.clip();
          const bgd = g.createRadialGradient(cx + 14, cy + 14, 1, cx + 10, cy + 18, 20); bgd.addColorStop(0, hexA(ch.hairHi, 0.7)); bgd.addColorStop(1, hexA(ch.hairHi, 0));
          g.fillStyle = bgd; g.fillRect(cx - 16, cy, 50, 40);
          g.strokeStyle = hexA(ch.hairHi, 0.6); g.lineWidth = 1; for (let k = 0; k < 9; k++) { const bx2 = cx - 6 + k * 4; g.beginPath(); g.moveTo(bx2, cy + 14 + (k % 2) * 2); g.lineTo(bx2 + 1.5, cy + 24 + (k % 3) * 2); g.stroke(); }
          g.restore();
        }
      } else if (ch.beard === 'goatee') {
        g.fillStyle = hair; g.beginPath(); g.ellipse(cx + 17, cy + 24, 6, 5, 0.2, 0, TAU); g.fill();
        g.strokeStyle = hair; g.lineWidth = 2.5; g.beginPath(); g.moveTo(cx + 9, cy + 13); g.quadraticCurveTo(cx + 16, cy + 11, cx + 24, cy + 13); g.stroke();
      } else if (ch.beard === 'stubble') {
        g.fillStyle = hexA(hair, 0.35); g.beginPath(); g.moveTo(cx - 10, cy + 6); g.quadraticCurveTo(cx - 4, cy + r, cx + 14, cy + r * 1.02); g.quadraticCurveTo(cx + 28, cy + 18, cx + 29, cy + 8); g.quadraticCurveTo(cx + 10, cy + 16, cx - 10, cy + 6); g.fill();
      }
      // ── 앞머리 ──
      g.fillStyle = hair; g.strokeStyle = OUT; g.lineWidth = 2.5;
      if (ch.style === 'short') {
        capPath(cx + 1, cy, r, 0.55, 1.0); g.fill(); g.stroke(); hairShine(cx, cy, r, ch);
        g.fillStyle = hexA(hair, 0.45); g.beginPath(); g.ellipse(cx - 6, cy - 2, 5, 9, 0, 0, TAU); g.fill(); // 옆머리(페이드)
      } else if (ch.style === 'buzz') {
        const ga = g.globalAlpha; g.globalAlpha = ga * 0.8; capPath(cx + 1, cy, r, 0.62, 0.98); g.fill(); g.globalAlpha = ga; // 잔상에서는 원래 옅다
        g.fillStyle = hexA('#000000', 0.25); for (let k = 0; k < 22; k++) { const a = Math.PI * 1.1 + (k / 22) * Math.PI * 0.8; circle(cx + Math.cos(a) * r * 0.8, cy - 6 + Math.sin(a) * r * 0.8, 0.8); g.fill(); }
      } else if (ch.style === 'mohawk') {
        g.fillStyle = hexA(hair, 0.4); capPath(cx + 1, cy, r, 0.62, 0.98); g.fill();
        g.fillStyle = hair; g.beginPath(); g.moveTo(cx - 18, cy - 20);
        for (let k = 0; k < 5; k++) { const t = k / 4; g.lineTo(cx - 16 + t * 30, cy - r - 13 - Math.sin(t * Math.PI) * 7); g.lineTo(cx - 12 + t * 30, cy - r + 2); }
        g.lineTo(cx + 18, cy - 20); g.closePath(); g.fill(); g.stroke();
        if (ch.r3d) { // 모히칸 결: 빛 받는 가닥
          g.strokeStyle = hexA(ch.hairHi, 0.9); g.lineWidth = 1.4; g.lineCap = 'round';
          for (let k = 0; k < 5; k++) { const t = k / 4; g.beginPath(); g.moveTo(cx - 12 + t * 30, cy - r + 1); g.lineTo(cx - 14 + t * 30, cy - r - 9 - Math.sin(t * Math.PI) * 6); g.stroke(); }
          g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.ellipse(cx + 6, cy - r * 0.75, 12, 4, -0.2, 0, TAU); g.fill();
        }
      } else if (ch.style === 'spiky') {
        g.beginPath(); g.moveTo(cx - 27, cy - 2);
        for (let k = 0; k < 7; k++) { const a = Math.PI * 1.02 + (k / 6) * Math.PI * 0.96; g.lineTo(cx + 1 + Math.cos(a) * (r + 14), cy - 4 + Math.sin(a) * (r + 14)); g.lineTo(cx + 1 + Math.cos(a + 0.22) * (r - 1), cy - 4 + Math.sin(a + 0.22) * (r - 1)); }
        g.lineTo(cx + 28, cy - 6); g.quadraticCurveTo(cx + 6, cy - 14, cx - 27, cy - 2); g.closePath(); g.fill(); g.stroke(); hairShine(cx, cy, r, ch);
      } else if (ch.style === 'afro') {
        capPath(cx + 1, cy, r, 0.5, 1.02); g.fill();
      } else if (ch.style === 'dreads') {
        capPath(cx + 1, cy, r, 0.55, 1.0); g.fill(); g.stroke();
        g.strokeStyle = hexA(ch.hairHi, 0.7); g.lineWidth = 1.6;
        for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(cx - 16 + k * 7, cy - r * 1.05); g.lineTo(cx - 20 + k * 7, cy - r * 0.45); g.stroke(); }
      } else if (ch.style === 'bald') { // 민머리: 머리 위 반짝임
        g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 3; g.lineCap = 'round';
        g.beginPath(); g.arc(cx + 4, cy - 6, r * 0.88, Math.PI * 1.3, Math.PI * 1.55); g.stroke();
        g.fillStyle = hexA(hair, 0.35); g.beginPath(); g.ellipse(cx - 6, cy - 1, 4, 7, 0, 0, TAU); g.fill();
      } else if (ch.style === 'curly') {
        capPath(cx + 1, cy, r, 0.5, 1.0); g.fill(); g.stroke();
        for (let k = 0; k < 6; k++) { circle(cx - 14 + k * 8, cy - r * 0.78 + (k % 2) * 3, 6); g.fill(); }
        g.strokeStyle = hexA(ch.hairHi, 0.8); g.lineWidth = 1.4;
        for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(cx - 10 + k * 8, cy - r * 0.9, 3, 0, Math.PI); g.stroke(); }
      } else if (ch.style === 'long' || ch.style === 'twin') {
        capPath(cx + 1, cy, r, 0.45, 1.03); g.fill(); g.stroke(); hairShine(cx, cy, r, ch);
        // 앞머리: 이마 위로 내려온 결
        g.fillStyle = hair; g.beginPath(); g.moveTo(cx - 6, cy - r * 0.9);
        g.quadraticCurveTo(cx + 10, cy - r * 0.55, cx + 8, cy - 8); g.quadraticCurveTo(cx + 18, cy - r * 0.5, cx + 29, cy - 9);
        g.quadraticCurveTo(cx + 24, cy - r * 1.05, cx + 2, cy - r * 1.02); g.closePath(); g.fill();
      } else if (ch.style === 'bun' || ch.style === 'ponytail') {
        capPath(cx + 1, cy, r, 0.5, 1.03); g.fill(); g.stroke(); hairShine(cx, cy, r, ch);
        if (ch.style === 'ponytail') { // 옆으로 넘긴 앞머리
          g.fillStyle = hair; g.beginPath(); g.moveTo(cx + 4, cy - r * 0.95); g.quadraticCurveTo(cx + 26, cy - r * 0.85, cx + 30, cy - 6); g.quadraticCurveTo(cx + 18, cy - 14, cx + 2, cy - 12); g.closePath(); g.fill(); g.stroke();
        }
      }
      // 머리띠
      if (ch.band) {
        g.fillStyle = ch.band; g.strokeStyle = OUT; g.lineWidth = 2;
        g.beginPath(); g.moveTo(cx - 27, cy - 9); g.quadraticCurveTo(cx + 2, cy - 21, cx + 30, cy - 11); g.lineTo(cx + 30, cy - 4); g.quadraticCurveTo(cx + 2, cy - 14, cx - 27, cy - 2); g.closePath(); g.fill(); g.stroke();
      }
      // ── 눈(공을 바라봄) ──
      const bx = sx(s.ball.x) - sx(p.x), by = sy(s.ball.y) - (sy(p.y) - 100);
      const bl = Math.hypot(bx, by) || 1;
      const lx = clamp(bx * (p.facing || 1) / bl, -1, 1) * 2.0, ly = clamp(by / bl, -1, 1) * 1.6;
      const ex1 = cx + 7, ex2 = cx + 20, ey = cy - 2;
      const blink = A.blink < 0.12;
      if (o.face === 'dizzy') {
        g.strokeStyle = OUT; g.lineWidth = 2;
        for (const ex of [ex1, ex2]) { g.beginPath(); for (let k = 0; k < 14; k++) { const a = k * 0.9 + time * 8, q = k * 0.4; g.lineTo(ex + Math.cos(a) * q, ey + Math.sin(a) * q); } g.stroke(); }
      } else if (blink || o.face === 'happy') {
        g.strokeStyle = OUT; g.lineWidth = 2.4;
        for (const ex of [ex1, ex2]) { g.beginPath(); if (o.face === 'happy') g.arc(ex, ey + 2.5, 5, Math.PI * 1.15, Math.PI * 1.85); else { g.moveTo(ex - 5.5, ey); g.quadraticCurveTo(ex, ey + 2, ex + 5.5, ey); } g.stroke(); }
      } else {
        const wide = o.face === 'hope' || o.face === 'normal' || o.face === 'smirk' || o.face === 'focus';
        const eh = o.face === 'effort' || o.face === 'roar' ? 2.4 : o.face === 'focus' ? 2.9 : 3.4;
        for (const [ex, sc] of [[ex1, 0.9], [ex2, 1]]) { // 안쪽 눈은 약간 작게(3/4 방향)
          const w = 5.8 * sc, h = eh * (wide ? 1.05 : 1);
          g.save();
          g.beginPath(); g.moveTo(ex - w, ey); g.quadraticCurveTo(ex, ey - h * 2, ex + w, ey - 0.5); g.quadraticCurveTo(ex, ey + h * 1.5, ex - w, ey); g.closePath();
          g.fillStyle = '#fbf8f2'; g.fill(); g.clip();
          g.fillStyle = ch.eye || '#3b2414'; circle(ex + lx * sc, ey - 0.6 + ly * 0.6, 3.2 * sc); g.fill();
          g.fillStyle = '#100808'; circle(ex + lx * sc, ey - 0.6 + ly * 0.6, 1.5 * sc); g.fill();
          g.fillStyle = 'rgba(255,255,255,0.95)'; circle(ex + lx * sc + 1.1, ey - 1.8 + ly * 0.6, 0.9); g.fill();
          g.restore();
          // 윗눈꺼풀(굵게) + 쌍꺼풀 선
          g.strokeStyle = OUT; g.lineWidth = 2.3; g.lineCap = 'round';
          g.beginPath(); g.moveTo(ex - w - 0.5, ey + 0.4); g.quadraticCurveTo(ex, ey - h * 2.1, ex + w + 0.8, ey - 0.6); g.stroke();
          g.strokeStyle = hexA(ch.shade, 0.9); g.lineWidth = 1.2;
          g.beginPath(); g.moveTo(ex - w + 1, ey - h * 1.2); g.quadraticCurveTo(ex, ey - h * 2.6, ex + w, ey - h * 1.4); g.stroke();
          if (ch.lashes) { g.strokeStyle = OUT; g.lineWidth = 1.5; g.beginPath(); g.moveTo(ex + w, ey - 0.8); g.lineTo(ex + w + 3, ey - 3); g.moveTo(ex + w - 1.5, ey - 2); g.lineTo(ex + w + 1, ey - 5); g.stroke(); }
        }
      }
      if (ch.goggles) {
        g.strokeStyle = OUT; g.lineWidth = 2.5; g.fillStyle = 'rgba(80,200,255,0.3)';
        for (const ex of [ex1, ex2]) { g.beginPath(); g.ellipse(ex, ey, 7.8, 7, 0, 0, TAU); g.fill(); g.stroke(); }
        g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.beginPath(); g.moveTo(ex1 - 7.5, ey); g.lineTo(cx - 24, ey - 3); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.5; for (const ex of [ex1, ex2]) { g.beginPath(); g.arc(ex - 1, ey - 1, 4.5, Math.PI * 1.1, Math.PI * 1.5); g.stroke(); }
      }
      if (ch.glasses) { // 동그란 안경테
        g.strokeStyle = OUT; g.lineWidth = 2.2;
        for (const ex of [ex1, ex2]) { g.beginPath(); g.arc(ex, ey - 0.5, 6.8, 0, TAU); g.stroke(); }
        g.beginPath(); g.moveTo(ex1 + 6.8, ey - 1); g.lineTo(ex2 - 6.8, ey - 1); g.moveTo(ex1 - 6.8, ey - 1); g.lineTo(cx - 6, ey - 3); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.2; for (const ex of [ex1, ex2]) { g.beginPath(); g.arc(ex - 1, ey - 1.5, 4, Math.PI * 1.1, Math.PI * 1.45); g.stroke(); }
      }
      // ── 눈썹(두껍게, 표정 반영) ──
      const angry = o.face === 'effort' || o.face === 'roar' || o.face === 'focus', sad = o.face === 'sad' || o.face === 'hope';
      g.fillStyle = ch.brow;
      for (const [ex, side] of [[ex1, -1], [ex2, 1]]) {
        const inner = side < 0 ? ex + 5 : ex - 5, outer = side < 0 ? ex - 6 : ex + 6;
        const iy = ey - 9 + (angry ? 2.5 : sad ? -2.5 : 0), oy = ey - 10 + (angry ? -1.5 : sad ? 2 : 0);
        g.beginPath(); g.moveTo(outer, oy); g.quadraticCurveTo((inner + outer) / 2, oy - 3, inner, iy); g.lineTo(inner, iy + 2.6); g.quadraticCurveTo((inner + outer) / 2, oy - 0.5, outer, oy + 2); g.closePath(); g.fill();
      }
      // ── 코(옆에서 본 콧등과 콧방울) ──
      const nk = ch.nose === 'wide' ? 1.25 : ch.nose === 'long' ? 1.1 : ch.nose === 'small' ? 0.8 : 1;
      g.strokeStyle = hexA(OUT, 0.85); g.lineWidth = 2.2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx + 24, ey + 1); g.quadraticCurveTo(cx + 24 + 6 * nk, ey + 9 * nk, cx + 25 + 2 * nk, ey + 11 * nk); g.quadraticCurveTo(cx + 22, ey + 12 * nk, cx + 19, ey + 10 * nk); g.stroke();
      g.fillStyle = hexA(ch.shade, 0.6); g.beginPath(); g.ellipse(cx + 21, ey + 6 * nk, 2, 4 * nk, -0.2, 0, TAU); g.fill();
      // ── 입 ──
      const mx = cx + 16, my = cy + 17 + (ch.face === 'long' ? 3 : 0);
      g.strokeStyle = OUT; g.lineWidth = 2.2; g.fillStyle = '#5a1720';
      if (o.face === 'happy' || o.face === 'roar') {
        g.beginPath(); g.moveTo(mx - 9, my - 3); g.quadraticCurveTo(mx, my + 12, mx + 9, my - 3); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#fff'; g.fillRect(mx - 6, my - 2.5, 12, 3);
        g.fillStyle = '#e0607a'; g.beginPath(); g.ellipse(mx, my + 5, 4, 2, 0, 0, TAU); g.fill();
      } else if (o.face === 'effort') {
        g.fillStyle = '#fff'; rr(mx - 7, my - 3, 14, 7, 2.5); g.fill(); g.stroke();
        g.lineWidth = 1.2; g.beginPath(); g.moveTo(mx - 7, my + 0.5); g.lineTo(mx + 7, my + 0.5); g.moveTo(mx - 2, my - 3); g.lineTo(mx - 2, my + 4); g.moveTo(mx + 3, my - 3); g.lineTo(mx + 3, my + 4); g.stroke();
      } else if (o.face === 'sad') {
        g.beginPath(); g.arc(mx, my + 6, 6, Math.PI * 1.2, Math.PI * 1.8); g.stroke();
      } else if (o.face === 'dizzy') {
        g.beginPath(); for (let k = 0; k <= 8; k++) g.lineTo(mx - 8 + k * 2, my + Math.sin(k * 1.6 + time * 10) * 2); g.stroke();
      } else if (o.face === 'hope') {
        g.beginPath(); g.ellipse(mx, my, 3.5, 4.5, 0, 0, TAU); g.fill(); g.stroke();
      } else if (o.face === 'smirk') {
        g.beginPath(); g.moveTo(mx - 6, my); g.quadraticCurveTo(mx + 2, my + 4, mx + 8, my - 4); g.stroke();
      } else {
        // 입술: 윗입술 선 + 아랫입술 음영
        g.beginPath(); g.moveTo(mx - 6, my); g.quadraticCurveTo(mx, my + 3.5, mx + 6, my - 0.5); g.stroke();
        g.fillStyle = hexA(ch.shade, 0.7); g.beginPath(); g.ellipse(mx, my + 3.5, 4, 1.6, 0, 0, TAU); g.fill();
      }
    }

    // ── 슛 게이지 ────────────────────────────────────────
    function drawGauge(p, marker, flash, grade, half) {
      const x = sx(p.x) - (p.facing || 1) * 66, top = sy(p.y) - 196, h = 112, w = 18;
      g.fillStyle = OUT; rr(x - w / 2 - 5, top - 5, w + 10, h + 10, 8); g.fill();
      g.fillStyle = '#2a2550'; rr(x - w / 2 - 2, top - 2, w + 4, h + 4, 6); g.fill();
      const gc = C.greenCenter, ph = half || p.greenHalf || C.perfectHalf;
      const gr = g.createLinearGradient(0, top + h, 0, top);
      gr.addColorStop(0, '#d0182a'); gr.addColorStop(Math.max(0, gc - ph * 3.2), '#ffc93c');
      gr.addColorStop(Math.max(0, gc - ph * 1.01), '#ffe266'); gr.addColorStop(Math.max(0, gc - ph), '#35e05a'); gr.addColorStop(Math.min(1, gc + ph), '#35e05a');
      gr.addColorStop(Math.min(1, gc + ph * 1.01), '#ffe266'); gr.addColorStop(Math.min(1, gc + ph * 3.2), '#ffc93c'); gr.addColorStop(1, '#d0182a');
      g.save(); rr(x - w / 2, top, w, h, 5); g.clip();
      g.fillStyle = gr; g.fillRect(x - w / 2, top, w, h);
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x - w / 2, top, w / 3, h);
      g.restore();
      // 초록 구간 테두리
      g.strokeStyle = '#ffffff'; g.lineWidth = 1.5;
      g.strokeRect(x - w / 2, top + h - (gc + ph) * h, w, ph * 2 * h);
      const my = top + h - marker * h;
      g.fillStyle = OUT; g.beginPath(); g.moveTo(x + w / 2 + 3, my); g.lineTo(x + w / 2 + 13, my - 7); g.lineTo(x + w / 2 + 13, my + 7); g.closePath(); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(x + w / 2 + 5, my); g.lineTo(x + w / 2 + 11, my - 4); g.lineTo(x + w / 2 + 11, my + 4); g.closePath(); g.fill();
      g.fillStyle = OUT; g.fillRect(x - w / 2 - 4, my - 3, w + 8, 6);
      g.fillStyle = '#fff'; g.fillRect(x - w / 2 - 3, my - 1.5, w + 6, 3);
      if (flash > 0) {
        const col = grade === 'perfect' ? '#5dff7a' : '#ffb84a';
        g.strokeStyle = hexA(col, flash); g.lineWidth = 4;
        rr(x - w / 2 - 7, top - 7, w + 14, h + 14, 10); g.stroke();
      }
    }

    // ── 이펙트 ──────────────────────────────────────────
    function banner(text, c1, c2, big, sub) { fx.banners = [{ text, c1, c2, t: 0, big, sub, rot: (Math.random() - 0.5) * 0.08 }]; }
    function pop(x, y, text, color) { while (fx.pops.some((q) => q.t < 0.3 && Math.abs(q.x - x) < 1.4 && Math.abs(q.y - y) < 0.4)) y += 0.42; /* 같은 때 나온 글자가 겹치지 않게 */ fx.pops.push({ x, y, text, color, t: 0 }); if (fx.pops.length > 3) fx.pops.shift(); }
    function part(o) { if (fx.hold) return; /* 일시정지 중에는 불꽃과 먼지를 새로 만들지 않는다 */ fx.parts.push(Object.assign({ t: 0, life: 0.6, vx: 0, vy: 0, grav: 0, size: 4, rot: 0, vr: 0, color: '#fff', type: 'dust' }, o)); }
    function dust(x, y, n, dir) {
      for (let k = 0; k < n; k++) part({ type: 'dust', x: x + (Math.random() - 0.5) * 24, y: y - 2, vx: (dir || (Math.random() - 0.5) * 2) * (30 + Math.random() * 80), vy: -12 - Math.random() * 36, life: 0.5 + Math.random() * 0.3, size: 8 + Math.random() * 8, color: 'rgba(240,215,175,' });
    }
    function sparks(x, y, n, colors, spd) {
      for (let k = 0; k < n; k++) { const a = Math.random() * TAU, v = (0.4 + Math.random()) * (spd || 380); part({ type: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, grav: 500, life: 0.4 + Math.random() * 0.4, size: 2 + Math.random() * 2.5, color: colors[(Math.random() * colors.length) | 0] }); }
    }
    function confetti(x, y, n, spread) {
      const cols = ['#ff7a1a', '#17b3a3', '#ffd23f', '#ff5d8f', '#7b6cff', '#ffffff'];
      for (let k = 0; k < n; k++) part({ type: 'confetti', x: x + (Math.random() - 0.5) * (spread || 40), y, vx: (Math.random() - 0.5) * 300, vy: -200 - Math.random() * 300, grav: 420, life: 1.6 + Math.random(), size: 5 + Math.random() * 4, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 14, color: cols[(Math.random() * cols.length) | 0] });
    }
    function ring(x, y, col, max, w) { fx.rings.push({ x, y, col, t: 0, max: max || 90, w: w || 6 }); }
    function cameraFlashes(n) { for (let k = 0; k < n; k++) fx.camFlash.push({ x: Math.random() * W, y: 340 + Math.random() * 150, t: -Math.random() * 0.6 }); }

    function onEvents(s, events) {
      for (const e of events) {
        const p = e.who != null ? s.players[e.who] : null;
        const A = e.who != null ? fx.anim[e.who] : null;
        switch (e.type) {
          case 'score': {
            const hoop = e.team === 0 ? 1 : 0;
            const rc = P3(rimXOf(hoop), C.rimY, 0);
            fx.net[hoop].swish = 1;
            fx.cheer = e.dunk || e.pts === 3 ? 1.6 : 1.1; fx.cheerTeam = e.team; fx.cheerTeamT = time;
            const T = TEAMS[e.team];
            if (e.super && e.pts === 3) { banner('레인보우 3점!!!', '#ffffff', '#ff5df2', true, '★ 무지개 슛 ★'); for (let k = 0; k < 7; k++) ring(rc.x, rc.y, RAINBOW[k], 120 + k * 22, 6); confetti(rc.x, rc.y, 90, 80); cameraFlashes(18); fx.led = { text: '★ RAINBOW 3 ★  ', color: '#ff5df2', t: 0 }; }
            else if (e.super) {
              const kind = s.players[e.team].superKind === 'thunder' ? 'thunder' : 'meteor';
              banner(kind === 'thunder' ? '썬더 덩크!!!' : '메테오 슬램!!!', '#fff1a8', kind === 'thunder' ? '#2fa8ff' : '#ff6a00', true, '★ 특수기 ★');
              confetti(rc.x, rc.y, 70, 80); cameraFlashes(18); fx.led = { text: kind === 'thunder' ? '★ THUNDER DUNK ★  ' : '★ METEOR SLAM ★  ', color: kind === 'thunder' ? '#5fc8ff' : '#ff8a2a', t: 0 };
            }
            else if (e.touch === 'clutch') { banner('더블 클러치!!', '#f6f0ff', '#a26bff', true, '공중에서 손을 바꿔 레이업'); confetti(rc.x, rc.y, 30, 40); cameraFlashes(8); fx.led = { text: '★ DOUBLE CLUTCH ★  ', color: '#c9a6ff', t: 0 }; }
            else if (e.touch === 'floater') { banner('플로터!!', '#f0fbff', '#38b6ff', false, '블록 위로 사뿐히'); fx.led = { text: '★ FLOATER ★  ', color: '#7dd3ff', t: 0 }; }
            else if (e.touch === 'fade' && e.pts === 2 && !e.bank) { banner('페이더웨이!!', '#fff4e8', '#ff8a3d', false, '물러서며 쏙'); fx.led = { text: '★ FADEAWAY ★  ', color: '#ffb36b', t: 0 }; }
            else if (e.alley) { banner('앨리웁!!!', '#f4fff0', '#2fd07a', true, '★ 셀프 앨리웁 ★'); confetti(rc.x, rc.y, 50, 60); cameraFlashes(14); fx.led = { text: '★ ALLEY-OOP ★  ', color: '#7dff8a', t: 0 }; }
            else if (e.dunk) { banner(['덩크!!!', '쾅!!!', '슬램 덩크!!!'][s.tick % 3], '#fff4b0', '#ff8a00', true); cameraFlashes(12); fx.led = { text: '★ DUNK ★  ', color: T.glow, t: 0 }; }
            else if (e.pts === 3) { banner(e.bank ? '뱅크 3점!!!' : '3점 슛!!!', '#e8fdff', '#1fb6ff', true, e.bank ? '백보드 맞고 3점!' : '먼 거리에서!'); confetti(rc.x, rc.y, 40, 40); cameraFlashes(6); fx.led = { text: '★ 3 POINTS ★  ', color: '#4fe3ff', t: 0 }; }
            else if (e.bank) { banner('뱅크슛!!', '#f2fff0', '#3fd07a', false, '백보드를 맞고 쏙!'); fx.led = { text: `★ BANK SHOT ★  `, color: '#7dff8a', t: 0 }; }
            else { banner(fx.perfectBall ? '클린 슛!!' : '골!!!', '#fff7c2', '#ffb020', false); fx.led = { text: `★ ${T.tag} +2 ★  `, color: T.glow, t: 0 }; }
            for (let k = 0; k < 14; k++) part({ type: 'spark', x: rc.x + (Math.random() - 0.5) * 30, y: rc.y + 30, vx: (Math.random() - 0.5) * 120, vy: 40 + Math.random() * 120, grav: 200, life: 0.5, size: 2, color: '#ffffff' });
            fx.shake = Math.max(fx.shake, e.dunk ? 4 : 3);
            break;
          }
          case 'oopToss': { // 공을 띄우는 순간: 손에서 위로 바람 줄기
            const b = s.ball;
            for (let k = 0; k < 8; k++) part({ type: 'line', x: sx(b.x) + (Math.random() - 0.5) * 20, y: sy(b.y) + 10, vx: (Math.random() - 0.5) * 40, vy: -260 - Math.random() * 120, life: 0.3, size: 14, color: 'rgba(255,255,255,' });
            break;
          }
          case 'slam': {
            const hoop = BB.Sim.targetHoop(p.team);
            const rc = P3(rimXOf(hoop), C.rimY, 0);
            fx.net[hoop].shake = 1.6; fx.net[hoop].sway = 1;
            fx.shake = e.super ? 22 : 14; fx.flash = e.super ? 0.55 : 0.3; fx.flashColor = e.super ? '#ffd0ff' : '#fff6d0';
            ring(rc.x, rc.y, '#ffffff', e.super ? 220 : 140, 10);
            ring(rc.x, rc.y, TEAMS[p.team].glow, e.super ? 300 : 190, 6);
            sparks(rc.x, rc.y, e.super ? 60 : 32, ['#fff7c2', '#ffb020', '#ffffff', TEAMS[p.team].light], e.super ? 560 : 420);
            break;
          }
          case 'rim': {
            const h = s.ball.x < C.courtW / 2 ? 0 : 1;
            if (e.board) { const bxp = sx(rimXOf(h) - (h === 0 ? 1 : -1) * C.boardOffset); sparks(bxp, sy(C.rimY + C.bankHitY), 8, ['#ffffff', '#bfefff'], 200); ring(bxp, sy(C.rimY + C.bankHitY), '#ffffff', 46, 4); }
            fx.net[h].shake = Math.min(1.2, fx.net[h].shake + 0.6); fx.net[h].sway = 0.8;
            sparks(sx(rimXOf(h)), sy(C.rimY), 5, ['#ffd0a0', '#ffffff'], 160);
            break;
          }
          case 'block': {
            banner('블록!!!', '#ffe0e0', '#ff3b4f', false);
            const b = s.ball; ring(sx(b.x), sy(b.y), '#ff6464', 90, 6);
            sparks(sx(b.x), sy(b.y), 22, ['#ffffff', '#ff6464', '#ffd23f'], 380);
            fx.shake = Math.max(fx.shake, 8); fx.cheer = 0.9;
            break;
          }
          case 'steal': {
            pop(p.x, 2.15, '스틸!', '#7dff8a');
            const o = s.players[1 - e.who];
            sparks(sx(o.x) + (p.facing || 1) * 20, sy(o.y + 0.5), 14, ['#ffffff', '#7dff8a', '#ffd23f'], 260);
            ring(sx(o.x), sy(o.y + 0.5), '#7dff8a', 60, 4);
            fx.cheer = Math.max(fx.cheer, 0.6); A.stealT = 0;
            break;
          }
          case 'reach': A.stealT = 0; if (e.beat) pop(p.x, 2.15, e.read ? '읽혔어요! 뚫렸다!' : '뚫렸다!', '#ffb84a'); break;
          case 'shot': {
            if (e.touch) { pop(p.x, p.y + 2.25, e.touch === 'clutch' ? '반대 손!' : '플로터!', '#7dd3ff'); fx.perfectBall = false; A.relT = 0; break; }
            if (e.bankAim) pop(p.x, p.y + 2.65, '백보드 조준', '#9dffb0');
            fx.frozen[e.who] = { marker: p.marker, until: s.tick + 40, grade: e.grade, born: s.tick, half: p.greenHalf };
            const label = e.fire && e.grade === 'perfect' ? '🔥 불꽃 슛!' : { perfect: 'PERFECT!', early: '빨라요', late: '늦어요' }[e.grade];
            pop(p.x, p.y + 2.25, label, e.grade === 'perfect' ? '#5dff7a' : '#ffb84a');
            fx.perfectBall = e.grade === 'perfect';
            A.relT = 0;
            if (e.grade === 'perfect') { const gx = sx(p.x) - (p.facing || 1) * 58; ring(gx, sy(p.y) - 118, '#5dff7a', 50, 4); }
            break;
          }
          case 'jump': A.sqV = 6; A.sq = 1.12; dust(sx(p.x), FLOOR, 4); break;
          case 'land': A.sq = 0.82; A.sqV = 0; A.landT = 0; dust(sx(p.x), FLOOR + 4, 6); break;
          case 'dash': dust(sx(p.x), FLOOR + 4, 14, -(p.facing || 1)); for (let k = 0; k < 6; k++) part({ type: 'line', x: sx(p.x) - (p.facing || 1) * (20 + k * 12), y: sy(p.y) - 20 - k * 22, vx: -(p.facing || 1) * 420, vy: 0, life: 0.22, size: 34 + Math.random() * 26, color: 'rgba(255,255,255,' }); break; // 대시 순간 바람 줄기
          case 'super': {
            const SF = SUPER_FX[e.kind] || SUPER_FX.meteor;
            fx.banners = []; // 이름은 시간 멈춤 컷인에서 보여 줌
            fx.flash = 0.35; fx.flashColor = SF.flash; fx.shake = Math.max(fx.shake, 6); fx.cheer = 1.2; A.superT = 0;
            const px0 = sx(p.x), py0 = sy(p.y) - 80;
            if (e.kind === 'meteor') { fx.superBall = true; ring(px0, py0, '#ff8a2a', 160, 8); sparks(px0, py0, 30, ['#fff1a8', '#ff8a2a', '#ff3d00'], 420); }
            if (e.kind === 'rainbow') { for (let k = 0; k < 7; k++) ring(px0, py0, RAINBOW[k], 80 + k * 18, 5); confetti(px0, py0, 30, 40); }
            if (e.kind === 'thunder') { for (let k = 0; k < 3; k++) fx.bolts.push({ x0: px0 + (k - 1) * 60, y0: 0, x1: px0, y1: py0, t: -k * 0.06, life: 0.3, col: '#5fc8ff', w: 7 }); sparks(px0, py0, 30, ['#ffffff', '#5fc8ff', '#bfe9ff'], 420); }
            if (e.kind === 'tornado') { ring(px0, py0, '#22c870', 170, 9); ring(px0, py0, '#ffffff', 120, 5); sparks(px0, py0, 26, ['#ffffff', '#7dffb0', '#22c870'], 380); }
            if (e.kind === 'magnet') { ring(px0, py0, '#a24dff', 200, 8); ring(px0, py0, '#ffffff', 140, 4); }
            if (e.kind === 'fire') { ring(px0, py0, '#ff8a2a', 180, 9); for (let k = 0; k < 24; k++) part({ type: 'fire', x: px0 + (Math.random() - 0.5) * 70, y: py0 + (Math.random() - 0.5) * 90, vx: (Math.random() - 0.5) * 60, vy: -80 - Math.random() * 80, life: 0.6, size: 12 + Math.random() * 12 }); }
            if (e.kind === 'freeze') { ring(px0, py0, '#bff6ff', 260, 10); ring(px0, py0, '#38d6ff', 200, 6); for (let k = 0; k < 40; k++) { const a = Math.random() * TAU, v = 150 + Math.random() * 300; part({ type: 'snow', x: px0, y: py0, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5, life: 0.9, size: 3 + Math.random() * 4, color: '#ffffff' }); } }
            break;
          }
          case 'zap': {
            const by = s.players[e.by];
            fx.anim[e.who].zapT = 0;
            fx.bolts.push({ x0: sx(by.x), y0: sy(by.y) - 70, x1: sx(p.x), y1: sy(p.y) - 70, t: 0, life: 0.35, col: '#8fd8ff', w: 6 });
            fx.bolts.push({ x0: sx(p.x) + 30, y0: 0, x1: sx(p.x), y1: sy(p.y) - 90, t: 0.05, life: 0.3, col: '#5fc8ff', w: 8 });
            pop(p.x, p.y + 2.3, '찌릿!', '#8fd8ff'); fx.shake = Math.max(fx.shake, 10); fx.flash = 0.25; fx.flashColor = '#d0ecff';
            break;
          }
          case 'blown': {
            const by = s.players[e.by];
            pop(p.x, p.y + 2.3, '날아감!', '#7dffb0'); ring(sx(p.x), sy(p.y) - 70, '#22c870', 130, 8);
            sparks(sx(p.x), sy(p.y) - 70, 24, ['#ffffff', '#7dffb0', '#22c870'], 380);
            for (let k = 0; k < 10; k++) part({ type: 'line', x: sx(by.x), y: sy(by.y) - 20 - k * 12, vx: (by.facing || 1) * 420, vy: 0, life: 0.3, size: 30 + Math.random() * 30, color: 'rgba(200,255,220,' });
            fx.shake = Math.max(fx.shake, 12); fx.cheer = Math.max(fx.cheer, 1);
            break;
          }
          case 'magnet': {
            fx.magnetT = 0; fx.magnetBy = e.who;
            pop(p.x, p.y + 2.3, e.from === 1 - e.who ? '자석 강탈!' : '자석!', '#d7b0ff');
            ring(sx(s.ball.x), sy(s.ball.y), '#a24dff', 110, 7); sparks(sx(s.ball.x), sy(s.ball.y), 20, ['#ffffff', '#d7b0ff', '#a24dff'], 300);
            fx.shake = Math.max(fx.shake, 6);
            break;
          }
          case 'item': {
            const IT = BB.ITEMS[e.kind] || {};
            pop(p.x, p.y + 2.45, `${IT.icon || ''} ${IT.name || ''}`, '#9dffb0');
            ring(sx(p.x), sy(p.y) - 70, '#7dff8a', 90, 5); A.itemT = 0; A.itemK = e.kind;
            break;
          }
          case 'itemNo': pop(p.x, p.y + 2.3, '지고 있을 때만!', '#ffb84a'); break;
          case 'guard': pop(p.x, p.y + 2.3, '🛡️ 막음!', '#bfe9ff'); ring(sx(p.x), sy(p.y) - 70, '#bfe9ff', 110, 7); break;
          case 'slip': pop(p.x, p.y + 2.3, '미끌!', '#ffe14a'); sparks(sx(p.x), FLOOR, 14, ['#ffffff', '#ffe14a', '#9dffb0'], 220); fx.shake = Math.max(fx.shake, 5); break;
          case 'magnetMiss': pop(p.x, p.y + 2.3, '허공…', '#d7b0ff'); break;
          case 'handsNoX': pop(p.x, p.y + 2.3, '✋ 손 든 수비 앞이라 제자리슛 불가!', '#9fd8ff'); break;
          case 'handsShot': pop(p.x, p.y + 2.3, '✋ 손 든 수비: 초록 좁아짐', '#9fd8ff'); break;
          case 'magnetFar': pop(p.x, p.y + 2.3, '🧲 너무 멀어요 (4.5m 안)', '#d7b0ff'); break;
          case 'clutch': pop(p.x, p.y + 2.5, '더블 클러치!', '#c9a6ff'); ring(sx(p.x), sy(p.y) - 90, '#c9a6ff', 70, 4); fx.cheer = Math.max(fx.cheer, 0.8); break;
          case 'euro': pop(p.x, p.y + 2.2, '유로 스텝!', '#ffd23f'); dust(sx(p.x), FLOOR + 4, 10, p.facing || 1); break;
          case 'fadeaway': pop(p.x, p.y + 2.1, '페이더웨이', '#ffb36b'); dust(sx(p.x), FLOOR + 4, 6, -(p.facing || 1)); break;
          case 'putback': pop(p.x, p.y + 2.4, '풋백!', '#ffd23f'); fx.cheer = Math.max(fx.cheer, 0.8); break;
          case 'stepback': pop(p.x, p.y + 2.1, '스텝백!', '#7dd3ff'); break;
          case 'frozen': pop(p.x, p.y + 2.3, '꽁꽁!', '#bff6ff'); ring(sx(p.x), sy(p.y) - 80, '#bff6ff', 120, 8); fx.shake = Math.max(fx.shake, 6); break;
          case 'freezeMiss': pop(p.x, p.y + 2.3, '빗나감…', '#bff6ff'); break;
          case 'crossover': {
            // 동작 3가지를 번갈아: 크로스오버 → 레그 스루 → 크로스오버 → 비하인드 백
            A.xN = (A.xN || 0) + 1; A.xKind = [0, 1, 0, 2][A.xN % 4];
            dust(sx(p.x), FLOOR + 4, 5, p.facing);
            const q = s.players[1 - e.who];
            if (Math.abs(q.x - p.x) < 1.8 && time - (A.xPop || -9) > 0.9) { A.xPop = time; pop(p.x, p.y + 2.1, XNAMES[A.xKind], '#ffd23f'); }
            break;
          }
          case 'broke': {
            pop(p.x, p.y + 2.3, e.euro ? '유로 스텝에 휘청!' : '발목 브레이커!', '#ff7ad9'); fx.cheer = Math.max(fx.cheer, 1); fx.shake = Math.max(fx.shake, 4);
            dust(sx(p.x), FLOOR + 4, 12, 0); ring(sx(p.x), FLOOR - 10, '#ff7ad9', 90, 6);
            break;
          }
          case 'fake': pop(p.x, p.y + 2.1, '페이크!', '#ffe14a'); break;
          case 'pickup': fx.perfectBall = false; fx.superBall = false; break;
          case 'inbound': fx.fadeIn = 0.35; fx.perfectBall = false; fx.superBall = false; fx.trail = []; break;
          case 'tipoff': banner('시작!', '#ffffff', '#ffd23f', false); fx.cheer = 0.8; break;
          case 'overtime': banner('연장전!', '#ffffff', '#ff7a1a', false, '먼저 넣으면 승리'); break;
          case 'final': {
            banner('경기 종료', '#ffffff', '#ffd23f', true);
            confetti(W / 2, 300, 120, W * 0.8); fx.cheer = 2;
            break;
          }
        }
      }
    }

    function updateFx(dt, s) {
      time += dt;
      fx.dtCrowd = dt; fx.dtK = dt > 0 ? 1 - Math.exp(-dt * 30) : 0; // 자세가 부드럽게 따라가는 정도
      fx.cheer = Math.max(0, fx.cheer - dt * 0.45);
      if (fx.led) fx.led.t += dt;
      fx.flash = Math.max(0, fx.flash - dt * 1.8);
      fx.fadeIn = Math.max(0, fx.fadeIn - dt);
      for (const n of fx.net) { n.swish = Math.max(0, n.swish - dt * 2.2); n.shake = Math.max(0, n.shake - dt * 3); n.sway *= Math.pow(0.04, dt); }
      for (const c of fx.camFlash) c.t += dt;
      fx.camFlash = fx.camFlash.filter((c) => c.t < 0.25);
      for (const q of fx.parts) {
        q.t += dt; q.vy += q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
        if (q.type === 'dust') { q.vx *= 0.9; q.vy *= 0.9; }
        if (q.type === 'confetti') { q.vx *= 0.985; if (q.vy > 120) q.vy = 120; }
      }
      fx.parts = fx.parts.filter((q) => q.t < q.life);
      for (const r of fx.rings) r.t += dt;
      fx.rings = fx.rings.filter((r) => r.t < 0.5);
      if (!s) return;
      // 선수 애니메이션 상태
      for (let i = 0; i < 2; i++) {
        const p = s.players[i], A = fx.anim[i];
        if (!(s.freezeT > 0)) A.phase += Math.abs(p.vx) * dt / 0.8 * TAU; // 시간이 멈춘 동안 제자리에서 뛰지 않게
        A.blink -= dt; if (A.blink < 0) A.blink = 2 + Math.random() * 2.5;
        // 스프링으로 찌그러짐 복원
        A.sqV += (1 - A.sq) * 260 * dt; A.sqV *= Math.pow(0.0005, dt); A.sq += A.sqV * dt;
        if (p.act === 'hang') { A.hk = Math.min(1, (A.hk || 0) + dt / 0.12); A.hy = lerp(sy(p.y), sy(C.rimY) + 150 * (A.psk || PS), ease(A.hk)); } else if (A.hk > 0 && (p.onGround || sy(p.y) >= A.hy)) A.hk = 0;
        if (s.freezeT > 0 && s.freezeKind === 'rainbow' && s.freezeBy === i) A.relT = 0; else A.relT += dt; // 레인보우 슛도 팔을 뻗어 던지는 자세로
        A.landT += dt; A.stealT += dt; A.zapT += dt;
        if (dt > 0) { A.hist.push([p.x, p.y]); if (A.hist.length > 8) A.hist.shift(); }
        if (p.act === 'thunder' && Math.random() < 0.5) sparks(sx(p.x), sy(p.y) - 60 - Math.random() * 60, 2, ['#bfe9ff', '#ffffff', '#5fc8ff'], 200);
        if (p.act === 'frozen' && Math.random() < 0.3) part({ type: 'snow', x: sx(p.x) + (Math.random() - 0.5) * 90, y: sy(p.y) - 180, vx: (Math.random() - 0.5) * 20, vy: 40 + Math.random() * 30, life: 1.2, size: 3 + Math.random() * 3, color: '#ffffff' });
        A.superT = p.act === 'super' ? p.dunkT / (p.superFlight || C.superFlightTime) : 0; // 0 → 1: 꽂는 순간에 회전이 끝난다(전에는 시간이 멈춘 동안에도 돌아 거꾸로 꽂았다)
        if (p.act === 'spin' && Math.random() < 0.8) part({ type: 'line', x: sx(p.x) + (Math.random() - 0.5) * 80, y: sy(p.y) - 10 - Math.random() * 130, vx: (Math.random() < 0.5 ? -1 : 1) * 260, vy: 0, life: 0.2, size: 16 + Math.random() * 20, color: 'rgba(190,255,215,' });
        if (p.fireT > 0 && Math.random() < 0.55) part({ type: 'fire', x: sx(p.x) + (Math.random() - 0.5) * 50, y: sy(p.y) - 40 - Math.random() * 100, vx: (Math.random() - 0.5) * 30, vy: -70 - Math.random() * 50, life: 0.4, size: 7 + Math.random() * 7 });
        if (p.dashT > 0 && Math.random() < 0.6) part({ type: 'line', x: sx(p.x) - (p.facing || 1) * 30, y: sy(p.y) - 20 - Math.random() * 90, vx: -(p.facing || 1) * 300, vy: 0, life: 0.18, size: 18 + Math.random() * 22, color: 'rgba(255,255,255,' });
        if (p.act === 'super') for (let k = 0; k < 3; k++) part({ type: 'fire', x: sx(p.x) + (Math.random() - 0.5) * 40, y: sy(p.y) - 60 + (Math.random() - 0.5) * 60, vx: -p.vx * 30, vy: -40, life: 0.35, size: 10 + Math.random() * 10 });
      }
      // 공 회전·궤적
      const b = s.ball;
      if (b.state === 'held') fx.ballAng += (s.players[b.holder].facing || 1) * dt * 6;
      else fx.ballAng += (b.vx * dt) / (C.ballR * 1.1);
      const fast = (b.state === 'flight' || b.state === 'loose') && (Math.hypot(b.vx, b.vy) > 4 || b.rainbow);
      if (fast && dt > 0) { fx.trail.push(ballScreen(b)); if (fx.trail.length > (b.rainbow ? 40 : 10)) fx.trail.shift(); }
      else if (fx.trail.length && dt > 0) fx.trail.shift();
      fx.rainbowBall = !!b.rainbow;
      if (b.rainbow && Math.random() < 0.7) part({ type: 'star', x: sx(b.x) + (Math.random() - 0.5) * 30, y: sy(b.y) + (Math.random() - 0.5) * 30, vx: (Math.random() - 0.5) * 40, vy: 30, life: 0.7, size: 5 + Math.random() * 4, color: RAINBOW[(Math.random() * 7) | 0] });
      fx.frz = s.freezeT > 0; if (fx.magnetT != null && !fx.frz) fx.magnetT += dt;
      for (const bo of fx.bolts) bo.t += dt;
      fx.bolts = fx.bolts.filter((bo) => bo.t < bo.life);
      if (fx.superBall && b.state !== 'held') for (let k = 0; k < 2; k++) part({ type: 'fire', x: sx(b.x) + (Math.random() - 0.5) * 12, y: sy(b.y) + (Math.random() - 0.5) * 12, vx: -b.vx * 12, vy: -30, life: 0.3, size: 8 + Math.random() * 8 });
      if (b.state === 'held' || b.state === 'dead') { if (s.ball.holder >= 0 && !s.players[s.ball.holder].charging && s.players[s.ball.holder].act !== 'super') fx.superBall = false; }
    }

    function drawParticles() {
      for (const q of fx.parts) {
        const k = q.t / q.life, a = 1 - k;
        if (q.type === 'dust') { g.fillStyle = q.color + (a * 0.55) + ')'; circle(q.x, q.y, q.size * (1 + k * 1.5)); g.fill(); }
        else if (q.type === 'spark') { g.strokeStyle = q.color; g.globalAlpha = a; g.lineWidth = q.size; g.lineCap = 'round'; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - q.vx * 0.03, q.y - q.vy * 0.03); g.stroke(); g.globalAlpha = 1; }
        else if (q.type === 'confetti') { g.save(); g.translate(q.x, q.y); g.rotate(q.rot); g.scale(1, Math.cos(q.rot * 2)); g.globalAlpha = Math.min(1, a * 2); g.fillStyle = q.color; g.fillRect(-q.size / 2, -q.size / 3, q.size, q.size * 0.66); g.restore(); g.globalAlpha = 1; }
        else if (q.type === 'snow') { g.fillStyle = `rgba(255,255,255,${a})`; starPath(q.x, q.y, q.size, 6, 0.35); g.fill(); }
        else if (q.type === 'star') { g.fillStyle = q.color; g.globalAlpha = a; starPath(q.x, q.y, q.size * (1 - k * 0.5), 5, 0.45); g.fill(); g.globalAlpha = 1; }
        else if (q.type === 'line') { g.strokeStyle = q.color + (a * 0.6) + ')'; g.lineWidth = 2; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x + q.size * Math.sign(q.vx || 1), q.y); g.stroke(); }
        else if (q.type === 'fire') {
          const rg = g.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.size * (1 - k * 0.5));
          rg.addColorStop(0, `rgba(255,250,200,${a})`); rg.addColorStop(0.4, `rgba(255,150,30,${a * 0.8})`); rg.addColorStop(1, 'rgba(255,40,0,0)');
          g.fillStyle = rg; circle(q.x, q.y, q.size); g.fill();
        }
      }
      for (const bo of fx.bolts) { if (bo.t >= 0) { g.globalAlpha = 1 - bo.t / bo.life; bolt(bo.x0, bo.y0, bo.x1, bo.y1, bo.col, bo.w); g.globalAlpha = 1; } }
      for (const r of fx.rings) {
        const k = ease(r.t / 0.5);
        g.strokeStyle = hexA(r.col, 1 - r.t / 0.5); g.lineWidth = r.w * (1 - k) + 1;
        g.beginPath(); g.ellipse(r.x, r.y, r.max * k, r.max * k * 0.55, 0, 0, TAU); g.stroke();
      }
    }

    // 입체 큰 글씨(점수·덩크·특수기 이름·아이템 이름 등)
    // [사용자 피드백] "C(아이템) 누르면 버벅임" → 원인: 입체 글씨를 매 프레임 테두리 10여 겹으로 다시 그리고,
    //  아이템 이름 앞 그림문자(🚀 등)에 굵은 테두리를 그리는 게 아주 느렸다(2D에서도 한 프레임 수십 ms~1초).
    //  → 글씨 모양을 한 번만 그려 저장해 두고(크기는 12px 단위) 매 프레임은 그림만 붙인다. 그림문자는 테두리 없이.
    const CT = new Map();
    const EMOJI = /^((?:\p{Extended_Pictographic}|\uFE0F|\u200D)+)\s*/u;
    function comicSprite(text, bs, c1, c2) {
      const m = text.match(EMOJI), emo = m ? m[1] : '', body = m ? text.slice(m[0].length) : text;
      const dep = Math.max(3, Math.round(bs * 0.1)), c2h = c2.length === 7 ? c2 : '#ffb020';
      const mc = document.createElement('canvas').getContext('2d'); mc.font = `800 ${bs}px ${FONT}`;
      const ew = emo ? mc.measureText(emo + ' ').width : 0, tw = mc.measureText(body).width, w = ew + tw + bs * 0.8 + dep, h = bs * 1.9 + dep;
      const c = document.createElement('canvas'), k = Math.min(bs > 120 ? 1.6 : 3, Math.max(1, K)); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
      const x = c.getContext('2d'); x.scale(k, k); x.translate(bs * 0.4 + ew / 2 + tw / 2 - ew / 2 + ew / 2, h / 2 - dep / 2);
      const cx = ew / 2; // 글자 몸통 가운데(그림문자 폭의 절반만큼 오른쪽)
      x.font = `800 ${bs}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
      if (body) {
        x.fillStyle = 'rgba(10,5,25,0.45)'; x.fillText(body, cx + dep * 0.6 + 4, dep + 6);
        x.lineWidth = bs * 0.3;
        for (let q = dep; q >= 1; q--) { x.strokeStyle = q === dep ? OUT : shadeHex('#ffffff', 0.62 + 0.3 * (1 - q / dep)); x.strokeText(body, cx + q * 0.35, q); }
        x.strokeStyle = '#ffffff'; x.strokeText(body, cx, 0);
        x.lineWidth = bs * 0.17;
        for (let q = dep; q >= 1; q--) { x.strokeStyle = OUT; x.strokeText(body, cx + q * 0.35, q); x.fillStyle = shadeHex(c2h, 0.42 + 0.2 * (1 - q / dep)); x.fillText(body, cx + q * 0.35, q); }
        x.strokeStyle = OUT; x.strokeText(body, cx, 0);
        const gr = x.createLinearGradient(0, -bs * 0.5, 0, bs * 0.5); gr.addColorStop(0, c1); gr.addColorStop(0.5, c2); gr.addColorStop(1, shadeHex(c2h, 0.7));
        x.fillStyle = gr; x.fillText(body, cx, 0);
        x.save(); x.beginPath(); x.rect(-w, -bs, w * 2, bs * 0.52); x.clip(); x.fillStyle = 'rgba(255,255,255,0.32)'; x.fillText(body, cx, 0); x.restore(); // 윗부분 빛 반사
      }
      if (emo) { x.font = `${bs * 0.9}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`; x.fillText(emo, cx - tw / 2 - ew / 2, 2); }
      return { c, w, h, ox: bs * 0.4 + ew / 2 + tw / 2 + ew / 2 - ew / 2, oy: h / 2 - dep / 2 };
    }
    // [사용자 피드백 2026-12-22] "승리 세리머니 좀 끊김" → 글자가 커졌다 작아지는 동안 크기마다(12픽셀 간격) 글자 그림을 새로 만들었고, 큰 글자는 한 장에 1초까지 걸렸다.
    //  이제 크기는 몇 단계뿐이고, 움직이는 글자는 최종 크기(base) 한 장만 만들어 늘였다 줄였다 한다
    // [사용자 피드백 2026-12-22] "앨리웁에서 웁이 이상하게 뜸" → 글꼴은 글자 조각을 처음 쓸 때 받는데, 받기 전에 다른 글꼴로 그린 글자 그림을 계속 다시 썼다.
    //  → 화면에 뜨는 글자를 시작할 때 미리 받고, 조각이 새로 도착하면 글자 그림을 버리고 다시 만든다
    if (document.fonts && document.fonts.load) {
      const names = () => [...new Set(([BB.SUPERS, BB.ITEMS, BB.Ceremony && BB.Ceremony.MOVES, CHARS].map((o) => Object.values(o || {}).map((v) => (v && v.name) || '').join('')).join('') + (BB.Ceremony ? String(BB.Ceremony.choose) : '')).match(/[가-힣]/g) || [])].join(''); // choose의 코드 글자에서 세리머니 문구를 통째로 뽑음
      const pre = () => document.fonts.load('800 40px "Noto Sans KR"', '크로스오버레그루비하인드백보우점무지개슛썬더덩메테슬램특수기블클러치공중에서손을바꿔이업플터록위사뿐히페웨물며쏙앨리웁셀프쾅뱅맞고먼거를린골틸반대조준불꽃빨라요늦어찌릿날아감자석강탈있때만막음미끌허든앞가초좁짐너멀안유텝풋꽁빗나휘청발목브커시작연장전저넣으면승경종료템상다는제직접해세패배엔꼭긴선수입장중' + names()).then(() => CT.clear()).catch(() => {});
      pre(); window.addEventListener('load', pre); if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => CT.clear());
    }
    const CT_SIZES = [16, 24, 36, 52, 76, 108, 160, 216];
    function comicGet(text, size, c1, c2) {
      const bs = CT_SIZES.find((v) => v >= size) || 216, key = text + '|' + bs + '|' + c1 + '|' + c2 + '|' + Math.min(3, Math.max(1, K)).toFixed(2);
      let e = CT.get(key);
      if (!e) { e = comicSprite(text, bs, c1, c2); e.bs = bs; CT.set(key, e); if (CT.size > 90) CT.delete(CT.keys().next().value); }
      return e;
    }
    function comicText(text, x, y, size, c1, c2, rot, alpha, scaleX, base) {
      if (!(alpha > 0.01) || !(size > 1) || !text) return;
      const e = comicGet(text, base || size, c1, c2), bs = e.bs;
      const sc = size / bs;
      g.save(); g.translate(x, y); g.rotate(rot || 0); g.scale((scaleX || 1) * sc, sc); g.globalAlpha = alpha;
      g.drawImage(e.c, -e.ox, -e.oy, e.w, e.h);
      g.restore(); g.globalAlpha = 1;
    }
    function drawBanners(dt) {
      for (const b of fx.banners) {
        b.t += dt;
        const inK = elastic(b.t / 0.45), out = b.t > 1.15 ? clamp((b.t - 1.15) / 0.3, 0, 1) : 0;
        const a = 1 - out, sc = (0.3 + 0.7 * inK) * (1 + out * 0.4);
        const size = b.big ? 104 : 80, y = 214;
        // 뒤 폭발 모양
        g.save(); g.translate(W / 2, y); g.rotate(time * 0.6); g.scale(sc, sc * 0.62); g.globalAlpha = a * 0.95;
        g.fillStyle = OUT; starPath(0, 0, size * 1.9 + 8, 14, 0.62); g.fill();
        const bg2 = g.createRadialGradient(0, 0, 10, 0, 0, size * 1.9);
        bg2.addColorStop(0, '#fff2a8'); bg2.addColorStop(1, b.c2);
        g.fillStyle = bg2; starPath(0, 0, size * 1.9, 14, 0.62); g.fill();
        g.restore(); g.globalAlpha = 1;
        comicText(b.text, W / 2, y, size * sc, b.c1, b.c2, b.rot + Math.sin(b.t * 7) * 0.02, a, 1, size);
        if (b.sub) comicText(b.sub, W / 2, y + size * 0.72, 30 * sc, '#ffffff', '#ffd23f', 0, a, 1, 30);
      }
      fx.banners = fx.banners.filter((b) => b.t < 1.45);
      for (const p of fx.pops) {
        if (!(fx.frz && p.t > 0.3)) p.t += dt; // 시간이 멈춘 동안에는 글자도 남아 있다
        const a = Math.max(0, 1 - p.t / 0.9), k = elastic(p.t / 0.3), hw = Math.min(W / 2, p.text.length * 18 + 12);
        comicText(p.text, clamp(sx(p.x), hw, W - hw), sy(p.y) - p.t * 50, 36 * (0.5 + 0.5 * k), '#ffffff', p.color, 0, a, 1, 36);
      }
      fx.pops = fx.pops.filter((p) => p.t < 0.9);
    }

    // ── HUD ─────────────────────────────────────────────
    function seg(str, x, y, h, col) {
      const w = h * 0.55, t = h * 0.13;
      g.lineCap = 'round';
      let cx = x;
      for (const chh of str) {
        if (chh === '.') { g.fillStyle = col; circle(cx - w * 0.15, y + h, t * 0.7); g.fill(); cx += w * 0.25; continue; }
        const m = SEG[chh] || 0;
        const L = [[cx + t, y, cx + w - t, y], [cx + w, y + t, cx + w, y + h / 2 - t], [cx + w, y + h / 2 + t, cx + w, y + h - t], [cx + t, y + h, cx + w - t, y + h], [cx, y + h / 2 + t, cx, y + h - t], [cx, y + t, cx, y + h / 2 - t], [cx + t, y + h / 2, cx + w - t, y + h / 2]];
        for (let k = 0; k < 7; k++) {
          const on = m & (1 << k);
          g.strokeStyle = on ? col : 'rgba(255,255,255,0.06)'; g.lineWidth = t;
          if (on) { g.shadowColor = col; g.shadowBlur = glow(10); }
          g.beginPath(); g.moveTo(L[k][0], L[k][1]); g.lineTo(L[k][2], L[k][3]); g.stroke(); g.shadowBlur = 0;
        }
        cx += w + t * 2.2;
      }
      return cx;
    }
    // 3D 선수 파일을 아직 받는 중인가(3D를 끄거나 받기에 실패하면 아님)
    function wait3d(look) { return !!BB.use3d && (BB.R3D ? !!BB.R3D.state && BB.R3D.state(look) === 'wait' : !BB.r3dFail); }
    // 받는 동안 얼굴 자리에 넣는 그림자 실루엣
    function silhouette(c, x, y, r, T) { c.fillStyle = hexA(T.dark, 0.9); c.beginPath(); c.arc(x, y - r * 0.22, r * 0.36, 0, TAU); c.fill(); c.beginPath(); c.ellipse(x, y + r * 0.78, r * 0.72, r * 0.6, 0, Math.PI, TAU); c.fill(); }
    function emblem(x, y, team, superM, ready, look) {
      const T = TEAMS[team];
      // 슈퍼 게이지 링
      g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 7; circle(x, y, 33); g.stroke();
      if (superM > 0) {
        g.strokeStyle = ready ? (Math.sin(time * 12) > 0 ? '#ff5df2' : '#ffd23f') : '#b07cff';
        if (ready) { g.shadowColor = '#ff5df2'; g.shadowBlur = glow(16); }
        g.beginPath(); g.arc(x, y, 33, -Math.PI / 2, -Math.PI / 2 + TAU * superM); g.stroke(); g.shadowBlur = 0;
      }
      g.fillStyle = OUT; circle(x, y, 28); g.fill();
      const eg = g.createRadialGradient(x - 8, y - 10, 2, x, y, 26); eg.addColorStop(0, T.light); eg.addColorStop(1, T.dark);
      g.fillStyle = eg; circle(x, y, 26); g.fill();
      // 선수 얼굴 미니 초상(3D를 켜면 사람 모델 얼굴 사진)
      const ph = curView && curView.use3d && BB.R3D && BB.R3D.portrait ? BB.R3D.portrait(look, kitColors(team, curKits[team])) : null;
      if (ph) { g.save(); circle(x, y, 25); g.clip(); g.save(); if (team === 1) { g.translate(x * 2, 0); g.scale(-1, 1); } g.drawImage(ph, x - 27, y - 27, 54, 54); g.restore(); g.restore(); return; }
      if (curView && curView.use3d && wait3d(look)) { g.save(); circle(x, y, 25); g.clip(); silhouette(g, x, y, 26, T); g.restore(); return; }
      g.save(); circle(x, y, 25); g.clip();
      g.translate(x - 2, y + 30); g.scale(0.62 * (team === 0 ? 1 : -1), 0.62);
      drawHead(0, -44, CHARS[look] || CHARS.band, { face: ready ? 'roar' : 'normal', tilt: 0 }, { x: 0, y: 0, facing: 1 }, { ball: { x: 0, y: 1.0 } }, team);
      g.restore();
    }
    // 아이템 배지: 아이콘 + 충전 링(다 차면 빛남) + 키
    function itemBadge(x, y, p, key) {
      const IT = BB.ITEMS[p.item]; if (!IT) return;
      const ready = p.itemM >= 1;
      g.fillStyle = 'rgba(8,6,24,0.8)'; circle(x, y, 19); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.15)'; g.lineWidth = 4; circle(x, y, 19); g.stroke();
      g.strokeStyle = ready ? (Math.sin(time * 10) > 0 ? '#7dff8a' : '#ffffff') : '#5fd3ff';
      if (ready) { g.shadowColor = '#7dff8a'; g.shadowBlur = glow(12); }
      g.beginPath(); g.arc(x, y, 19, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, p.itemM)); g.stroke(); g.shadowBlur = 0;
      g.globalAlpha = ready ? 1 : 0.55; g.font = `19px "Segoe UI Emoji","Apple Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(IT.icon, x, y + 1); g.globalAlpha = 1;
      if (key && ready) { keycap(x - 11, y + 20, key); }
    }
    function drawHUD(s, view) {
      const cx = W / 2, top = 8;
      const clk = s.overtime ? '연장' : s.clock >= 10 ? String(Math.ceil(s.clock - 0.0001)).padStart(2, ' ') : s.clock.toFixed(1);
      layer('hud', [s.score, clk, view.names, s.clock < 10].join('|'), cx - 270, 0, 540, 116, () => paintBoard(s, view, clk));
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        const p = s.players[i], sm = Math.round(p.superM * 90) / 90, im = p.itemM >= 1 ? 1 : Math.min(0.99, Math.round(p.itemM * 60) / 60), kn = view.itemKeys && (BB.keyName && view.cdIdx !== null ? BB.keyName(view.itemKeys[i]) : view.itemKeys[i]);
        const face = view.use3d && BB.R3D && BB.R3D.portrait ? BB.R3D.portrait(view.looks[i], kitColors(i, curKits[i])) : null, kc = kitColors(i, curKits[i]);
        // 게이지는 눈금이 바뀔 때만 다시 그린다
        layer('face' + i, [view.looks[i], kc.main, kc.dark, face ? 1 : view.use3d && wait3d(view.looks[i]) ? 2 : 0, p.superM >= 1 ? 'r' + (Math.sin(time * 12) > 0) : Math.min(0.99, sm), p.item, im, im === 1 && Math.sin(time * 10) > 0, kn].join(), cx + side * 240 - 90, 0, 180, 112, () => {
          emblem(cx + side * 210, top + 44, i, p.superM >= 1 ? 1 : Math.min(0.99, sm), p.superM >= 1, view.looks[i]);
          if (p.item) itemBadge(cx + side * 290, top + 36, { item: p.item, itemM: im }, kn);
        });
      }
      drawHUD2(s, view, cx, top);
    }
    function paintBoard(s, view, clk) {
      const cx = W / 2, top = 8;
      // 점수판 몸체
      g.fillStyle = 'rgba(0,0,0,0.35)'; rr(cx - 262, top + 6, 524, 92, 20); g.fill();
      const pg = g.createLinearGradient(0, top, 0, top + 90); pg.addColorStop(0, '#2b2f63'); pg.addColorStop(1, '#141737');
      g.fillStyle = pg; rr(cx - 260, top, 520, 88, 18); g.fill();
      g.strokeStyle = '#c9cff5'; g.lineWidth = 3; g.stroke();
      g.strokeStyle = OUT; g.lineWidth = 1.5; rr(cx - 255, top + 5, 510, 78, 14); g.stroke();
      // 점수 창
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        const bx = cx + side * 102 - 46;
        g.fillStyle = '#05060f'; rr(bx, top + 14, 92, 60, 8); g.fill();
        g.strokeStyle = TEAMS[i].main; g.lineWidth = 2; g.stroke();
        const str = String(s.score[i]).padStart(2, ' ');
        seg(str, bx + 14, top + 22, 42, '#ffc93c');
      }
      // 시계
      g.fillStyle = '#05060f'; rr(cx - 50, top + 14, 100, 40, 8); g.fill();
      const clockCol = s.overtime ? '#ff7a1a' : s.clock < 10 ? '#ff5a4a' : '#7dff8a';
      if (s.overtime) { g.fillStyle = clockCol; g.font = `800 24px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('연장', cx, top + 35); }
      else seg(clk, cx - (clk.length > 2 ? 32 : 26), top + 22, 24, clockCol);
      // 이름표
      g.font = `800 14px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1, x = cx + side * 102;
        g.fillStyle = TEAMS[i].main; rr(x - 54, top + 78, 108, 22, 8); g.fill(); g.strokeStyle = OUT; g.lineWidth = 2; g.stroke();
        let fs2 = 14; g.font = `800 ${fs2}px ${FONT}`;
        while (fs2 > 9 && g.measureText(view.names[i]).width > 98) { fs2--; g.font = `800 ${fs2}px ${FONT}`; }
        g.fillStyle = '#fff'; g.fillText(view.names[i], x, top + 89.5);
      }
      g.fillStyle = 'rgba(255,255,255,0.6)'; g.font = `12px ${FONT_UI}`; g.fillText(s.overtime ? 'GOLDEN GOAL' : 'TIME', cx, top + 66);
    }
    function drawHUD2(s, view, cx, top) {
      // 불꽃 손 남은 시간
      for (let i = 0; i < 2; i++) {
        const q = s.players[i];
        if (q.fireT > 0 && !(q.superM >= 1 && view.superKeys[i])) comicText(`🔥 불꽃 ${Math.ceil(q.fireT * C.dt)}초`, cx + (i === 0 ? -1 : 1) * 210, top + 100, 16, '#fff3b0', '#ff3d1a', 0, 1);
      }
      // 슈퍼 준비 안내
      for (let i = 0; i < 2; i++) {
        if (s.players[i].superM >= 1 && view.superKeys[i]) {
          const side = i === 0 ? -1 : 1, x = cx + side * 210;
          const k = 1 + Math.sin(time * 10) * 0.06;
          const nm = (SUPER_FX[s.players[i].superKind] || SUPER_FX.meteor).name;
          comicText(`${nm}! ${BB.keyName ? BB.keyName(view.superKeys[i]) : view.superKeys[i]}`, x, top + 100, 17 * k, '#ffffff', '#ff5df2', 0, 1, 1, 17);
        }
      }
      // 조작 안내(왼쪽 위)
      if (view.keys && !BB.touch) { // 간단한 키 칩: [키] 동작
        let x = 14, y = 14;
        for (const row of view.keys) {
          x = 14;
          for (const [k, label] of row) {
            g.font = `bold 12px ${FONT_UI}`;
            const lw = g.measureText(label).width, kw = Math.max(22, k.length * 8 + 10), w = kw + lw + 16;
            g.fillStyle = 'rgba(12,14,40,0.8)'; rr(x, y, w, 24, 12); g.fill();
            keycap(x + 3, y + 3, k);
            g.fillStyle = '#e8ecff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(label, x + kw + 9, y + 12.5);
            // 쿨타임: 남은 만큼 칩을 어둡게 덮음
            const cdk = label === '대시' ? 'dash' : label === '스틸' ? 'steal' : label === '아이템' ? 'item' : null;
            const cd = cdk && view.cdIdx != null ? cooldownOf(s.players[view.cdIdx], cdk) : 0;
            if (cd > 0) { g.fillStyle = 'rgba(0,0,0,0.6)'; g.save(); rr(x, y, w, 24, 12); g.clip(); g.fillRect(x + w * (1 - cd), y, w * cd, 24); g.restore(); }
            x += w + 5;
          }
          y += 28;
        }
      }
      // 온라인: 지연(핑)과 기다림 표시
      if (view.net) {
        const n = view.net, ms = Math.round(n.rtt || 0);
        g.font = `bold 12px ${FONT_UI}`; g.textAlign = 'right'; g.textBaseline = 'middle';
        g.fillStyle = ms < 80 ? '#7dff8a' : ms < 160 ? '#ffd23f' : '#ff7a7a';
        g.fillText(`온라인 · 핑 ${ms}ms`, W - 16, 74);
        if (n.lost || n.waiting) { g.fillStyle = 'rgba(8,6,20,0.55)'; g.fillRect(0, H / 2 - 40, W, 80); comicText(n.lost ? '다시 연결하는 중…' : '상대를 기다리는 중…', W / 2, H / 2, 36, '#ffffff', '#ffd23f', 0, 1); }
        if (n.desync != null) { g.fillStyle = '#ff7a7a'; g.textAlign = 'center'; g.fillText('⚠ 두 화면이 어긋났어요(프레임 ' + n.desync + '). 재대전을 눌러 다시 시작하세요', W / 2, H - 14); }
      }
      if (view.debug && s.lastShotInfo) {
        const L = s.lastShotInfo;
        g.textAlign = 'left'; g.font = '13px Consolas, monospace'; g.fillStyle = '#fff';
        g.fillText(`마지막 슛: ${L.kind} ${L.value}점 거리 ${L.dist.toFixed(2)}m 게이지 ${L.marker.toFixed(2)} (${L.grade}) 성공확률 ${(L.prob * 100) | 0}%`, 16, H - 14);
      }
    }
    // 쿨타임 남은 비율(0 = 사용 가능)
    function cooldownOf(p, k) {
      const has = (q) => p.perks && p.perks.indexOf(q) >= 0;
      if (k === 'item') return p.item ? clamp(1 - p.itemM, 0, 1) : 0;
      if (k === 'dash') { const mx = Math.round(C.dashCooldown * (has('quickstep') ? 0.45 : 1) / C.dt); return mx ? clamp(p.dashCD / mx, 0, 1) : 0; }
      const mx = Math.round(C.stealCooldown * (has('pickpocket') ? 0.6 : 1) / C.dt); return mx ? clamp(p.stealCD / mx, 0, 1) : 0;
    }
    function keycap(x, y, label) {
      const w = Math.max(22, label.length * 8 + 10);
      g.fillStyle = '#0a0c22'; rr(x, y + 2, w, 18, 4); g.fill();
      g.fillStyle = '#e8ecff'; rr(x, y, w, 17, 4); g.fill();
      g.fillStyle = '#1c1230'; g.font = `bold 11px ${FONT_UI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x + w / 2, y + 9);
    }

    // ── 메인 그리기 ─────────────────────────────────────
    function draw(s, view) {
      const now = performance.now();
      const dt = view.fixedDt || (lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 1 / 60); // fixedDt: 화면 검사 도구용
      if (!view.fixedDt && lastNow && !view.paused) autoRes(now - lastNow);
      lastNow = now;
      fit();
      if (!bg) buildBackground();
      curKits = view.kits || [null, null]; curView = view;
      updateFx(view.paused ? 0 : dt, s);
      g.save();
      if (fx.shake > 0) { g.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake); fx.shake *= Math.pow(0.0001, dt); if (fx.shake < 0.3) fx.shake = 0; }
      if (fx.shake > 0) g.drawImage(bg, -24, -24, W + 48, H + 48); // 흔들릴 때 가장자리 빈틈 방지
      crowdBallX = s.ball ? sx(s.ball.x) : W / 2;
      drawBack(); drawLED();
      drawHoopBack(0); drawHoopBack(1);
      if (view.debug) drawDebug(s);
      drawBallShadow(s.ball);
      // [사용자 피드백] "마지막 승리 모션에서 겹침" → 득점·경기 끝 세리머니 때 두 선수가 붙어 서 있으면 화면에서만 살짝 벌린다(경기 계산은 그대로)
      { const cele = s.phase === 'scored' || s.phase === 'over', dx0 = s.players[1].x - s.players[0].x, gap = 1.6;
        fx.hold = !!view.paused; const want = cele && s.ball.holder < 0 && !s.players.some((p, i) => p.act === 'hang' || fx.anim[i].hk > 0) && Math.abs(dx0) < gap ? (gap - Math.abs(dx0)) / 2 : 0;
        fx.sep = (fx.sep || 0) + (want - (fx.sep || 0)) * (1 - Math.exp(-(view.paused ? 0 : dt) * 6));
        if (fx.sep > 0.002) { const sg = dx0 >= 0 ? 1 : -1; s = Object.assign({}, s, { players: s.players.map((p, i) => Object.assign({}, p, { x: p.x + (i === 0 ? -sg : sg) * fx.sep })) }); } }
      const poses = [0, 1].map((i) => poseOf(s.players[i], i, s, view.looks[i]));
      for (let i = 0; i < 2; i++) drawShadowOf(s.players[i], i, view);
      for (const t of s.traps || []) { // 미끄럼 왁스
        const x = sx(t.x), a = Math.min(1, t.t / 30), T2 = TEAMS[s.players[t.owner].team];
        g.fillStyle = hexA(T2.light, 0.45 * a); g.beginPath(); g.ellipse(x, FLOOR + 6, 30, 8, 0, 0, TAU); g.fill();
        g.strokeStyle = `rgba(255,255,255,${0.7 * a})`; g.lineWidth = 2; g.stroke();
        g.fillStyle = `rgba(255,255,255,${0.9 * a})`; starPath(x - 10 + Math.sin(time * 4) * 6, FLOOR + 3, 4, 4, 0.4); g.fill();
      }
      // 공이 림 근처면 림 앞부분·그물 뒤에 그린다
      const b = s.ball;
      const nearRim = b.holder < 0 && [0, 1].some((h) => Math.abs(b.x - rimXOf(h)) < C.rimR + 0.2 && b.y < C.rimY + 0.15 && b.y > C.rimY - 0.7);
      drawTrail();
      const order = b.holder === 0 ? [1, 0] : [0, 1];
      // [2026-12-28 태블릿 실측] 3D 캔버스는 "그리기 → 옮기기"를 번갈아 하면 옮길 때마다 기다리느라 아주 느리다(초당 38장 ↔ 48장).
      //  → 선수 둘과 공을 한 캔버스의 다른 칸에 먼저 다 그려 두고, 붙이는 일은 나중에 한다
      const pics = [null, null]; ballPic = null;
      if (view.use3d && BB.R3D && BB.R3D.ready) {
        for (const i of order) {
          const p = s.players[i], o = poses[i]; if (wait3d(view.looks[i]) && view.hold3d) continue;
          const ballInfo = b.holder === i ? { at: o.ballAt || [sx(b.x), sy(b.y)], behind: !!o.ballBehind, ang: fx.ballAng } : null;
          pics[i] = BB.R3D.renderPlayer(i, Object.assign(joints(p, i, s, view.looks[i], o), { outU: o.outU, outF: o.outF, wrN: o.wrN, wrF: o.wrF, legK: o.legK }), kitColors(p.team, curKits[i]), ballInfo, { K, face: p.facing || 1, light: AR.light, dt: view.paused ? 0 : (view.fixedDt || fx.dtCrowd || 1 / 60), spin: o.spinK || 0, fast: p.dashT > 0 || p.act === 'spin' || p.xoverT > 0 || !!p.oop || p.act === 'clutch' || p.act === 'euro' });
        }
        if (b.holder < 0) ballPic = looseBall3d(b);
      }
      const drawOne = (i) => {
        const p = s.players[i], o = poses[i], A = fx.anim[i];
        // 잔상: 대시·번개 돌파·메테오 비행
        const ghost = p.dashT > 0 || p.act === 'thunder' || p.act === 'super' || p.act === 'spin';
        if (p.act === 'spin') { // 회오리: 몸 둘레를 도는 바람 고리
          g.strokeStyle = 'rgba(120,255,180,0.75)'; g.lineWidth = 4;
          for (let k = 0; k < 3; k++) { const yy = sy(p.y) - 30 - k * 45, a0 = time * 18 + k; g.beginPath(); g.ellipse(sx(p.x), yy, 52 - k * 6, 12, 0, a0, a0 + Math.PI * 1.3); g.stroke(); }
        }
        // 아이템 효과 표시
        if (p.guardT > 0) { g.strokeStyle = `rgba(190,235,255,${0.5 + Math.sin(time * 8) * 0.2})`; g.lineWidth = 3; g.fillStyle = 'rgba(160,220,255,0.12)'; g.beginPath(); g.ellipse(sx(p.x), sy(p.y) - 78, 62, 96, 0, 0, TAU); g.fill(); g.stroke(); }
        if (p.spdT > 0 && Math.random() < 0.7) part({ type: 'line', x: sx(p.x) - (p.facing || 1) * 30, y: sy(p.y) - 10 - Math.random() * 60, vx: -(p.facing || 1) * 260, vy: 0, life: 0.16, size: 14 + Math.random() * 16, color: 'rgba(255,200,120,' });
        if (p.springT > 0) { g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.beginPath(); for (let k = 0; k <= 12; k++) g.lineTo(sx(p.x) + (k % 2 ? 10 : -10), sy(p.y) + 4 - k * 2); g.stroke(); }
        if (p.scopeT > 0 || p.scopeOn) { const rx0 = sx(p.x) + (p.facing || 1) * 40, ry0 = sy(p.y) - 150; g.strokeStyle = '#ff5a5a'; g.lineWidth = 2; circle(rx0, ry0, 12); g.stroke(); g.beginPath(); g.moveTo(rx0 - 18, ry0); g.lineTo(rx0 + 18, ry0); g.moveTo(rx0, ry0 - 18); g.lineTo(rx0, ry0 + 18); g.stroke(); }
        if (p.gloveT > 0 && Math.random() < 0.4) sparks(sx(p.x) + (p.facing || 1) * 34, sy(p.y) - 50, 1, ['#9dffb0', '#ffffff'], 80);
        if (p.hopeT > 0 && Math.random() < 0.25) part({ type: 'star', x: sx(p.x) + (Math.random() - 0.5) * 60, y: sy(p.y) - 170, vx: (Math.random() - 0.5) * 40, vy: -60, life: 0.8, size: 6, color: '#ffd23f' });
        if (p.fireT > 0) { // 불꽃 손: 몸에 은은한 불빛
          const fg2 = g.createRadialGradient(sx(p.x), sy(p.y) - 80, 10, sx(p.x), sy(p.y) - 80, 110); fg2.addColorStop(0, 'rgba(255,140,40,0.28)'); fg2.addColorStop(1, 'rgba(255,60,0,0)');
          g.fillStyle = fg2; circle(sx(p.x), sy(p.y) - 80, 110); g.fill();
        }
        const wait = view.use3d && wait3d(view.looks[i]);
        if (wait && view.hold3d) { // [사용자 피드백 2026-12-22] "시작할 때 자꾸 2D가 나옴" → 3D 선수를 받는 동안은 옛 2D 그림 대신 입장 조명만
          const T2 = TEAMS[p.team], X = sx(p.x), q = 0.55 + 0.25 * Math.sin(time * 5 + i), lg = g.createLinearGradient(0, sy(p.y) - 260, 0, sy(p.y));
          lg.addColorStop(0, hexA(T2.light, 0)); lg.addColorStop(1, hexA(T2.light, q)); g.fillStyle = lg; g.beginPath(); g.moveTo(X - 26, sy(p.y) - 260); g.lineTo(X + 26, sy(p.y) - 260); g.lineTo(X + 56, sy(p.y)); g.lineTo(X - 56, sy(p.y)); g.closePath(); g.fill();
          return;
        }
        // [버그 수정 2026-12-22] "대시 같은 빠른 동작에서 3D와 2D가 겹쳐 나옴" → 2D 잔상은 2D 그래픽일 때만(3D 잔상은 아래에서 따로 그림)
        const in3d = view.use3d && BB.R3D && BB.R3D.ready;
        if (in3d && p.act === 'thunder') { g.globalCompositeOperation = 'lighter'; electric(sx(p.x), sy(p.y) - 75, 50, 90, '#5fc8ff'); g.globalCompositeOperation = 'source-over'; }
        if (ghost && !in3d && A.hist.length) {
          const tint = p.act === 'thunder' ? '#5fc8ff' : p.act === 'super' ? '#ff8a2a' : '#ffffff';
          for (let k = 0; k < A.hist.length; k += 2) {
            const hpos = A.hist[k], q = Object.assign({}, p, { x: hpos[0], y: hpos[1] });
            g.globalAlpha = 0.12 + 0.2 * (k / A.hist.length);
            drawPlayer(q, i, s, view.looks[i], 0, o); drawPlayer(q, i, s, view.looks[i], 1, o);
            g.globalAlpha = 1;
          }
          if (p.act === 'thunder') { g.globalCompositeOperation = 'lighter'; electric(sx(p.x), sy(p.y) - 75, 50, 90, tint); g.globalCompositeOperation = 'source-over'; }
        }
        // 3D 그래픽(시험판): 선수와 들고 있는 공을 3D로 그려 이 자리에 붙인다
        if (view.use3d && BB.R3D && BB.R3D.ready) {
          const ballInfo = b.holder === i ? { at: o.ballAt || [sx(b.x), sy(b.y)], behind: !!o.ballBehind, ang: fx.ballAng } : null;
          if (ballInfo && (p.act === 'super' || p.act === 'thunder')) { const gl = p.act === 'super' ? '#ff6a00' : '#5fc8ff', rg = g.createRadialGradient(ballInfo.at[0], ballInfo.at[1], 8, ballInfo.at[0], ballInfo.at[1], 40); rg.addColorStop(0, hexA(gl, 0.7)); rg.addColorStop(1, hexA(gl, 0)); g.fillStyle = rg; circle(ballInfo.at[0], ballInfo.at[1], 40); g.fill(); }
          const R3 = pics[i];
          if (R3) {
            if (R3.ball && b.holder === i) fx.b3off = { dx: R3.ball[0] - sx(b.x), dy: R3.ball[1] - sy(b.y), t: time };
            if (ghost && A.hist.length) {
              for (let k = 0; k < A.hist.length; k++) { const hp = A.hist[k]; if (Math.hypot(sx(hp[0]) - sx(p.x), sy(hp[1]) - sy(p.y)) < 6) continue; g.globalAlpha = 0.1 + 0.38 * (k / A.hist.length); g.drawImage(R3.canvas, R3.sx, R3.sy, R3.sw, R3.sh, R3.x + sx(hp[0]) - sx(p.x), R3.y + sy(hp[1]) - sy(p.y), R3.w, R3.h); }
              g.globalAlpha = 1;
            }
            g.drawImage(R3.canvas, R3.sx, R3.sy, R3.sw, R3.sh, R3.x, R3.y, R3.w, R3.h);
            statusFx(p, i, o);
            return;
          }
        }
        if (b.holder === i && o.ballBehind) { const bp = o.ballAt || [sx(b.x), sy(b.y)]; drawBallAt(bp[0], bp[1], fx.ballAng, null); } // 레그 스루·비하인드 백: 공이 몸 뒤로
        drawPlayer(p, i, s, view.looks[i], 0, o);
        if (b.holder === i && !o.ballBehind) {
          const bp = o.ballAt || [sx(b.x), sy(b.y)];
          drawBallAt(bp[0], bp[1], fx.ballAng, p.act === 'super' ? '#ff6a00' : p.act === 'thunder' ? '#5fc8ff' : null);
        }
        drawPlayer(p, i, s, view.looks[i], 1, o);
      };
      const onRim = (i) => s.players[i].act === 'hang' || fx.anim[i].hk > 0;
      for (const i of order) if (!onRim(i)) drawOne(i);
      if (b.holder < 0 && nearRim) drawLooseBall(s);
      drawHoopFront(0); drawHoopFront(1);
      for (const i of order) if (onRim(i)) drawOne(i); // 림에 매달린 선수는 림 앞에
      if (b.holder < 0 && !nearRim) drawLooseBall(s);
      // 자석 손: 공에서 끌어가는 선수 손까지 보라색 전기 줄
      if (b.magnet >= 0 && b.holder < 0 && fx.magnetT != null && fx.magnetT < 0.9) {
        const mp = s.players[b.magnet];
        g.globalAlpha = 1 - fx.magnetT / 0.9; bolt(sx(b.x), sy(b.y), sx(mp.x) + (mp.facing || 1) * 30, sy(mp.y) - 100, '#c08bff', 4); g.globalAlpha = 1;
      }
      drawParticles();
      if (view.coach) view.coachTop = drawCoach(s, view.coach, view.hudY); else drawBlockCue(s, view);
      // 게이지
      for (let i = 0; i < 2; i++) {
        const p = s.players[i], fr = fx.frozen[i];
        if (p.charging && !p.dunk) drawGauge(p, p.marker, 0);
        else if (fr && s.tick < fr.until) drawGauge(p, fr.marker, 1 - (s.tick - fr.born) / 40, fr.grade, fr.half);
      }
      // 특수기 시간 멈춤: 화면을 어둡게 하고 쓰는 선수만 밝게
      const frz = s.freezeT > 0 ? s.freezeT / Math.round(C.superFreeze / C.dt) : 0; // 1 → 0
      if (frz > 0 && s.freezeBy >= 0) {
        const sp = s.players[s.freezeBy], SF = SUPER_FX[s.freezeKind] || SUPER_FX.meteor;
        const dark = Math.min(1, (1 - frz) * 6) * Math.min(1, frz * 6);
        g.fillStyle = `rgba(6,4,20,${0.62 * dark})`; g.fillRect(-30, -30, W + 60, H + 60);
        const px0 = sx(sp.x), py0 = sy(sp.y) - 80;
        const rg = g.createRadialGradient(px0, py0, 10, px0, py0, 190); rg.addColorStop(0, hexA(SF.c2, 0.5 * dark)); rg.addColorStop(1, hexA(SF.c2, 0));
        g.fillStyle = rg; circle(px0, py0, 190); g.fill();
        drawOne(s.freezeBy);
      }
      g.restore();
      // 화면 전체 효과
      if (fx.flash > 0) { g.fillStyle = hexA(fx.flashColor, Math.min(0.7, fx.flash)); g.fillRect(0, 0, W, H); }
      vignette();
      drawHUD(s, view);
      if (frz > 0 && s.freezeBy >= 0) drawCutIn(s, view, frz);
      if (view.hold3d) comicText('선수 입장 중…', W / 2, 232, 40, '#ffffff', '#7dd3ff', 0, 0.75 + 0.25 * Math.sin(time * 5), 1, 40);
      drawBanners(view.paused ? 0 : dt);
      if (view.replay) drawReplayBars(view.replay);
      if (view.goals && view.goals.length && !view.replay) drawGoals(view.goals);
      if (view.demo) { if (view.demo.hold) { drawDemoCard(view.demo.hold, s); if (view.coach) drawCoach(s, view.coach, view.hudY); } drawDemoBars(view.demo); }
      // 득점 후 화면 전환(어두워졌다 밝아짐)
      let fade = 0;
      if (s.phase === 'scored' && !(s.clock <= 0 || s.overtime)) fade = clamp((s.phaseT - (C.scoreDelay - 0.3)) / 0.3, 0, 1);
      if (fx.fadeIn > 0) fade = Math.max(fade, fx.fadeIn / 0.35);
      if (fade > 0) { g.fillStyle = `rgba(8,6,20,${fade * 0.85})`; g.fillRect(0, 0, W, H); }
      if (s.phase === 'countdown') {
        const n = Math.ceil(C.countdown - s.phaseT), fr = 1 - ((C.countdown - s.phaseT) % 1);
        if (n > 0) {
          g.fillStyle = 'rgba(8,6,20,0.35)'; g.fillRect(0, 0, W, H);
          g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 10; circle(W / 2, 330, 90); g.stroke();
          g.strokeStyle = '#ffd23f'; g.beginPath(); g.arc(W / 2, 330, 90, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - fr)); g.stroke();
          comicText(String(n), W / 2, 334, 120 * (1 + (1 - elastic(fr / 0.4)) * 0.5), '#ffffff', '#ffd23f', 0, 1, 1, 120);
          comicText('준비', W / 2, 460, 34, '#ffffff', '#7dd3ff', 0, 1);
        }
      }
    }
    // 특수기 컷인: 화면을 가로지르는 띠 + 큰 얼굴 + 기술 이름
    function drawCutIn(s, view, frz) {
      const i = s.freezeBy, team = s.players[i].team, SF = SUPER_FX[s.freezeKind] || SUPER_FX.meteor;
      const k = 1 - frz;                                     // 0 → 1
      const slideIn = ease(clamp(k / 0.18, 0, 1)), slideOut = clamp((k - 0.85) / 0.15, 0, 1);
      const dir = team === 0 ? 1 : -1;
      const off = (1 - slideIn) * -W * dir + slideOut * W * dir;
      const y0 = 250, hBand = 170;
      g.save(); g.translate(off, 0);
      // 띠
      g.beginPath(); g.moveTo(-40, y0 + 30); g.lineTo(W + 40, y0 - 30); g.lineTo(W + 40, y0 - 30 + hBand); g.lineTo(-40, y0 + 30 + hBand); g.closePath();
      const bg3 = g.createLinearGradient(0, y0, 0, y0 + hBand); bg3.addColorStop(0, shadeHex(SF.c2, 0.55)); bg3.addColorStop(0.5, SF.c2); bg3.addColorStop(1, shadeHex(SF.c2, 0.45));
      g.fillStyle = bg3; g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.stroke();
      g.strokeStyle = OUT; g.lineWidth = 2; g.stroke();
      g.save(); g.clip();
      // 속도선
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 3;
      for (let n = 0; n < 26; n++) {
        const yy = y0 - 30 + ((n * 37) % (hBand + 60)), xx = ((n * 211 + time * 1800 * dir) % (W + 400) + W + 400) % (W + 400) - 200;
        g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + 160 * dir, yy - 8 * dir); g.stroke();
      }
      // 큰 얼굴
      const fxp = team === 0 ? 250 : W - 250;
      const ph3 = view.use3d && BB.R3D && BB.R3D.portrait ? BB.R3D.portrait(view.looks[i], kitColors(team, curKits[i])) : null;
      if (ph3) { // [사용자 피드백] "Z로 특수기 쓸 때 얼굴이 안 바뀜" → 3D를 켜면 사람 모델 얼굴
        const cyy = y0 + hBand / 2 - 4, rr = 96;
        g.save(); g.fillStyle = OUT; circle(fxp, cyy, rr + 7); g.fill(); g.fillStyle = '#ffffff'; circle(fxp, cyy, rr + 4); g.fill();
        circle(fxp, cyy, rr); g.clip(); const bgc = g.createRadialGradient(fxp, cyy - 30, 10, fxp, cyy, rr); bgc.addColorStop(0, '#fff2a8'); bgc.addColorStop(1, SF.c2); g.fillStyle = bgc; g.fillRect(fxp - rr, cyy - rr, rr * 2, rr * 2);
        if (dir < 0) { g.translate(fxp * 2, 0); g.scale(-1, 1); } g.drawImage(ph3, fxp - rr * 1.08, cyy - rr * 1.08, rr * 2.16, rr * 2.16); g.restore();
      } else {
      g.save(); g.translate(fxp, y0 + hBand / 2 + 26); g.scale(2.9 * dir, 2.9);
      drawHead(0, -10, CHARS[view.looks[i]] || CHARS.jun, { face: 'roar', tilt: 0 }, { x: 0, y: 0, facing: 1, vx: 0 }, { ball: { x: 0.4, y: 1.15 } }, i);
      g.restore();
      }
      g.restore();
      // 기술 이름
      const tx = team === 0 ? W * 0.64 : W * 0.36;
      const pop = elastic(clamp((k - 0.08) / 0.35, 0, 1));
      comicText(SF.name + '!', tx, y0 + 70, 84 * (0.5 + 0.5 * pop), SF.c1, SF.c2, -0.06 * dir, 1, 1, 84);
      comicText('★ SUPER ★', tx, y0 + 134, 28, '#ffffff', '#ffd23f', -0.06 * dir, pop);
      g.restore();
    }
    // 하이라이트 리플레이: 위아래 검은 띠, REPLAY 표시, 장면 이름, 진행 막대
    function drawReplayBars(rp) {
      g.fillStyle = 'rgba(0,0,0,0.82)'; g.fillRect(0, 0, W, 30); g.fillRect(0, H - 56, W, 56);
      g.fillStyle = Math.sin(time * 6) > 0 ? '#ff3b3b' : '#8a1f1f'; circle(24, 15, 7); g.fill();
      g.font = `800 16px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
      g.fillText(`REPLAY · ${rp.kind || '명장면'}  ${rp.idx + 1} / ${rp.n}`, 40, 16);
      if (rp.slow) { g.fillStyle = '#ffd23f'; g.fillText('슬로모션', 300, 16); }
      g.textAlign = 'center';
      g.font = `800 30px ${FONT}`; const lw = g.measureText(rp.label).width;
      comicText(rp.label, W / 2, H - 30, lw > W - 80 ? Math.max(14, 30 * (W - 80) / lw) : 30, '#ffffff', '#ffd23f', 0, 1);
      g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(0, H - 4, W, 4);
      g.fillStyle = '#ffd23f'; g.fillRect(0, H - 4, W * clamp(rp.prog, 0, 1), 4);
    }
    // 기술 배우기 시범: 위·아래 띠, 자막, 누르는 키, 슬로모션 표시
    // 키 이름(큰 글자)과 같은 일을 하는 다른 키(작은 글자: WASD 쪽)
    const KEYNAME = [[BB.BTN.L, '←', 'A'], [BB.BTN.R, '→', 'D'], [BB.BTN.UP, '↑', 'W'], [BB.BTN.DOWN, '↓', 'S'], [BB.BTN.ACT, 'X', 'J'], [BB.BTN.SUP, 'Z', 'K'], [BB.BTN.DASH, 'Shift', ''], [BB.BTN.ITEM, 'C', '']];
    // 누른 순서대로 키캡을 늘어놓음: 지금 누르고 있는 키는 밝게(눌린 모양), 뗀 키는 점점 흐려짐. 같은 키를 두 번 누르면 두 개가 따로 보임
    function drawKeyStrip(x, y, presses) {
      let kx = x;
      if (!presses.length) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.font = `800 16px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('—', kx + 4, y + 17); return; }
      for (const p of presses) {
        const K = KEYNAME.find((k) => k[0] === p.bit); if (!K) continue;
        const w = K[1].length > 1 ? 58 : 40, down = p.held ? 3 : 0;
        g.globalAlpha = p.held ? 1 : Math.max(0.25, 1 - p.age * 0.8);
        g.fillStyle = '#0a0c22'; rr(kx, y + 4, w, 34, 7); g.fill();
        g.fillStyle = p.held ? '#ffd23f' : '#c9b98a'; rr(kx, y + down, w, 34 - down, 7); g.fill();
        if (p.held) { g.strokeStyle = '#ffffff'; g.lineWidth = 2; rr(kx, y + down, w, 34 - down, 7); g.stroke(); }
        g.fillStyle = '#1c1230'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = `800 ${K[1].length > 1 ? 15 : 20}px ${FONT}`; g.fillText(K[1], kx + w / 2, y + 13 + down);
        if (K[2]) { g.font = `bold 9px ${FONT_UI}`; g.fillStyle = 'rgba(28,18,48,0.7)'; g.fillText('또는 ' + K[2], kx + w / 2, y + 27 + down * 0.5); }
        g.globalAlpha = 1; kx += w + 6;
      }
    }
    // 시범 설명 카드: 화면을 멈추고, 그 동작을 하는 선수만 밝게 + 반대편에 '몇 단계 · 무엇을 · 왜'
    function wrapText(t, max) {
      const out = []; let line = '';
      for (const w of t.split(' ')) { const n = line ? line + ' ' + w : w; if (line && g.measureText(n).width > max) { out.push(line); line = w; } else line = n; }
      if (line) out.push(line); return out;
    }
    function drawDemoCard(h, s) {
      if (BB.touch) h = Object.assign({}, h, { text: BB.keyText(h.text, h.steal ? '스틸' : ''), why: BB.keyText(h.why, h.steal ? '스틸' : '') });
      const p = s.players[h.who === 1 ? 1 : 0], px = sx(p.x), py = sy(p.y) - 85;
      g.save(); // 스포트라이트
      const sp = g.createRadialGradient(px, py, 105, px, py, 210); sp.addColorStop(0, 'rgba(5,3,20,0)'); sp.addColorStop(1, 'rgba(5,3,20,0.55)');
      g.fillStyle = sp; g.fillRect(0, 30, W, H - 100);
      const w = 450, x = px > W / 2 ? 36 : W - w - 36, col = h.k.length ? '#7dff8a' : h.post ? '#ffd23f' : '#7dd3ff';
      g.font = `bold 19px ${FONT_UI}`; const lines = wrapText(h.why, w - 44), hh = 92 + lines.length * 28 + 14, y = H - 90 - hh;
      g.fillStyle = 'rgba(10,10,34,0.94)'; rr(x, y, w, hh, 16); g.fill();
      g.strokeStyle = col; g.lineWidth = 3; rr(x, y, w, hh, 16); g.stroke();
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillStyle = col; g.font = `bold 14px ${FONT_UI}`;
      g.fillText(`${h.no} / ${h.of} · ${h.no === 1 ? '언제 써요?' : h.k.length ? '이렇게 눌러요' : '이렇게 돼요'}`, x + 22, y + 24);
      g.fillStyle = '#ffffff'; g.font = `800 27px ${FONT}`; const tw = g.measureText(h.text).width;
      if (tw > w - 44) g.font = `800 ${Math.floor(27 * (w - 44) / tw)}px ${FONT}`;
      g.fillText(h.text, x + 22, y + 58);
      g.fillStyle = '#dfe4ff'; g.font = `bold 19px ${FONT_UI}`; lines.forEach((l, i) => g.fillText(l, x + 22, y + 100 + i * 28));
      g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(x + 22, y + hh - 9, w - 44, 3); // 다음으로 넘어갈 때까지 남은 시간
      g.fillStyle = col; g.fillRect(x + 22, y + hh - 9, (w - 44) * clamp(h.left, 0, 1), 3);
      g.restore();
    }
    function drawDemoBars(dm) {
      if (BB.touch) dm = Object.assign({}, dm, { caption: BB.keyText(dm.caption, dm.steal ? '스틸' : '') });
      g.fillStyle = 'rgba(0,0,0,0.82)'; g.fillRect(0, 0, W, 30); g.fillRect(0, H - 70, W, 70);
      g.fillStyle = dm.slow ? '#ffd23f' : '#7dff8a'; g.beginPath(); g.moveTo(16, 7); g.lineTo(30, 15); g.lineTo(16, 23); g.closePath(); g.fill();
      g.font = `800 16px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
      g.fillText(dm.pass === 1 ? '시범 영상 1/2' : '슬로모션 설명 2/2', 40, 16);
      if (dm.hold || dm.slow) { g.fillStyle = '#ffd23f'; g.fillText(dm.hold ? '⏸ 설명' : '🐢 슬로모션', 230, 16); }
      // 자막
      g.font = `800 28px ${FONT}`; const lw = g.measureText(dm.caption).width, room = W - 120;
      comicText(dm.caption, W / 2, H - 35, lw > room ? Math.max(14, 28 * room / lw) : 28, '#ffffff', dm.slow ? '#ffd23f' : '#7dd3ff', 0, 1);
      g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(0, H - 4, W, 4);
      g.fillStyle = dm.pass === 1 ? '#7dff8a' : '#ffd23f'; g.fillRect(0, H - 4, W * clamp(dm.prog, 0, 1), 4);
      if (dm.outro) { g.fillStyle = 'rgba(8,6,20,0.45)'; g.fillRect(0, 30, W, H - 100); comicText('이제 직접 해 보세요!', W / 2, H / 2 - 20, 64, '#ffffff', '#7dff8a', -0.03, 1); }
    }
    // 커리어 별 기준판(오른쪽 위): 승리 ★, 3점 차 ★★, 6점 차 ★★★. 지금 점수로 끝나면 몇 개인지 보여 줌
    function drawGoals(goals) {
      const w = 270, x = W - w - 12, y = 76, rowH = 34, h = 30 + goals.length * rowH + 6;
      const done = goals.filter((q) => q.state === 'done' || q.state === 'keep').length;
      g.fillStyle = 'rgba(8,8,28,0.74)'; rr(x, y, w, h, 12); g.fill();
      g.strokeStyle = 'rgba(201,207,245,0.45)'; g.lineWidth = 1.5; rr(x, y, w, h, 12); g.stroke();
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillStyle = '#ffd23f'; g.font = `800 15px ${FONT}`; g.fillText('⭐ 별 목표', x + 12, y + 16);
      g.fillStyle = 'rgba(255,255,255,0.7)'; g.font = `bold 11px ${FONT_UI}`; g.textAlign = 'right';
      g.fillText(done ? `지금 끝나면 별 ${done}개` : '이기면 별을 받아요', x + w - 10, y + 16);
      goals.forEach((q, i) => {
        const ry = y + 30 + i * rowH;
        if (q.flash > 0) { g.fillStyle = `rgba(125,255,138,${0.35 * q.flash})`; rr(x + 5, ry, w - 10, rowH - 4, 8); g.fill(); }
        const col = q.state === 'done' ? '#7dff8a' : q.state === 'fail' ? '#ff6b6b' : q.state === 'keep' ? '#ffd23f' : '#c9cff5';
        // 상태 아이콘: ✓ 달성 / ✕ 실패 / ◎ 지키는 중 / ○ 진행 중
        const cx0 = x + 20, cy0 = ry + 14;
        g.strokeStyle = col; g.lineWidth = 2.5; g.fillStyle = q.state === 'done' ? col : 'transparent';
        g.beginPath(); g.arc(cx0, cy0, 8, 0, TAU); if (q.state === 'done') g.fill(); g.stroke();
        g.strokeStyle = q.state === 'done' ? '#0b2a12' : col; g.lineWidth = 2.5; g.beginPath();
        if (q.state === 'done') { g.moveTo(cx0 - 4, cy0); g.lineTo(cx0 - 1, cy0 + 3.5); g.lineTo(cx0 + 4.5, cy0 - 3.5); }
        else if (q.state === 'fail') { g.moveTo(cx0 - 3.5, cy0 - 3.5); g.lineTo(cx0 + 3.5, cy0 + 3.5); g.moveTo(cx0 + 3.5, cy0 - 3.5); g.lineTo(cx0 - 3.5, cy0 + 3.5); }
        else if (q.state === 'keep') { g.arc(cx0, cy0, 3.5, 0, TAU); }
        g.stroke();
        g.textAlign = 'left'; g.fillStyle = q.state === 'fail' ? 'rgba(255,255,255,0.45)' : '#ffffff'; g.font = `bold 13px ${FONT_UI}`;
        g.fillText(q.t, x + 36, ry + 8);
        g.fillStyle = col; g.font = `bold 11px ${FONT_UI}`;
        g.fillText(q.state === 'done' ? '달성!' : q.state === 'fail' ? '실패 · ' + q.prog : q.prog, x + 36, ry + 22);
      });
    }
    function vignette() {
      const vg = g.createRadialGradient(W / 2, H * 0.55, H * 0.45, W / 2, H * 0.55, H * 1.0);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(5,3,20,0.45)');
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
    }
    function drawDebug(s) {
      for (let hoop = 0; hoop < 2; hoop++) {
        const rx = rimXOf(hoop), inward = hoop === 0 ? 1 : -1;
        g.strokeStyle = '#4fe3ff'; g.setLineDash([6, 6]); g.lineWidth = 2;
        g.beginPath(); g.moveTo(sx(rx + inward * C.threeDist), 120); g.lineTo(sx(rx + inward * C.threeDist), FLOOR); g.stroke();
        g.strokeStyle = '#ffb020';
        g.beginPath(); g.moveTo(sx(rx + inward * C.dunkRange), 220); g.lineTo(sx(rx + inward * C.dunkRange), FLOOR); g.stroke();
        g.setLineDash([]);
      }
      for (const p of s.players) {
        g.strokeStyle = 'rgba(255,255,0,0.8)'; g.lineWidth = 1;
        g.strokeRect(sx(p.x - 0.38), sy(p.y + C.playerH + C.handReach), 0.76 * PX, (C.playerH * 0.45 + C.handReach) * PX);
        g.strokeStyle = 'rgba(0,255,0,0.6)';
        g.strokeRect(sx(p.x - C.playerW / 2), sy(p.y + C.playerH), C.playerW * PX, C.playerH * PX);
      }
    }

    // ── 승리 세리머니 ── c: { look, team, kit, name, t, slide(0→1 결과 카드가 뜨면 왼쪽으로) } → 3D가 준비 안 됐으면 false
    // 경기 시작 카운트다운 때 미리 한 번 그려 두면(그림·셰이더를 GPU에 올림) 끝났을 때 멈칫하지 않는다
    let warmCv = null;
    function warmCeremony(c) {
      const r = ceremonyShot(Object.assign({}, c, { warm: true })).shot; if (!r || !r.warm) return false;
      r.warm.then(() => setTimeout(() => { // 컴파일이 끝나면 한 번 실제로 그려서 결과를 가져와야 GPU가 진짜로 준비한다
        const q = ceremonyShot(c), s = q.shot; if (!s || !s.canvas) return;
        if (!warmCv) { warmCv = document.createElement('canvas'); warmCv.width = 32; warmCv.height = 18; } const wx = warmCv.getContext('2d');
        wx.drawImage(s.canvas, s.sx, s.sy, s.sw, s.sh, 0, 0, 32, 18);
        // 큰 글자·빛살도 경기 중 한가할 때 한 장씩 미리 만든다(이기는 경우·지는 경우 모두)
        const T = q.T, L1 = q.LC1, L2 = q.LC2, jobs = [() => comicGet('승', 216, T.light, T.main).c, () => comicGet('리!', 216, T.light, T.main).c, () => comicGet('패', 216, L1, L2).c, () => comicGet('배', 216, L1, L2).c,
          () => comicGet(q.M.name, 38, '#ffffff', '#fff3c4').c, () => comicGet('다음엔 꼭 이긴다!', 38, '#ffffff', L1).c, () => raySprite(T.light, 0.22, T.main), () => raySprite(T.light, 0.5, T.main), () => raySprite('#7f8fc8', 0.2, L2)];
        const next = () => { const j = jobs.shift(); if (!j) return; wx.drawImage(j(), 0, 0, 32, 18); setTimeout(next, 90); }; next();
      }, 0)).catch(() => {});
      return true;
    }
    function ceremonyShot(c) {
      const CE = BB.Ceremony, T = kitColors(c.team, c.kit), P = CE.at(CE.key(c), c.t), M = P.M;
      const o = { org: [P.x, -P.y], hip: P.hip, lean: P.lean, tilt: P.tilt, sq: 1, spin: 0, turnX: 1, footN: P.fN, footF: P.fF, handN: P.hN, handF: P.hF, toeN: P.toe, toeF: P.toe, face: 'happy' };
      const hit = c.t >= M.ti ? c.t - M.ti + (c.held || 0) : -1, J = Object.assign(joints({ facing: 1 }, 0, null, c.look, o), { outU: P.oU, outF: P.oF });
      const lost = !!c.lost, LC1 = '#dfe6ff', LC2 = '#5d6b9e'; // [사용자 피드백 2026-12-22] "진 사람은 왜 패배 모션이 안 뜨냐" → 내가 졌을 때: 좌절하는 내 선수를 비추고 차가운 색으로
      if (lost) { const u = clamp((c.t - M.ti - 0.35) / 0.8, 0, 1), e = u * u * (3 - 2 * u), Z = [0.5 + Math.sin(Math.max(0, c.t - M.end) * 0.5) * 0.1, 0.05, 500, -84 + (M.ox || 0), 78]; P.cam = P.cam.map((v, k) => lerp(v, Z[k], e)); }
      let foe = null;
      if (c.foe) {
        const Q = CE.foeAt(c.foe.look, c.t - M.ti, c.scene, c.how), o2 = { org: [Q.x, -Q.y], hip: Q.hip, lean: Q.lean, tilt: Q.tilt, sq: 1, spin: 0, turnX: 1, footN: Q.fN, footF: Q.fF, handN: Q.hN, handF: Q.hF, toeN: Q.toe, toeF: Q.toe, face: 'sad' };
        foe = { J: Object.assign(joints({ facing: 1 }, 1, null, c.foe.look, o2), { outU: Q.oU, outF: Q.oF, bend: Q.bend }), T: kitColors(c.foe.team, c.foe.kit), spin: Q.spin, z: Q.z };
      }
      const shot = BB.R3D && BB.R3D.hero && (!foe || BB.R3D.ready) && BB.R3D.hero(J, T, { warm: c.warm, foe, ball: P.ball, ballAng: P.ballAng, spinBall: M.loop === 'fingerspin', cam: P.cam, spin: P.spin, flip: P.flip, hoop: M.hoop, hx: M.hx || CE.HX, hit, shift: 0.23 * (c.slide || 0), roll: hit >= 0 ? 0.05 * Math.exp(-hit * 5) : 0 });
      return { shot, M, T, P, hit, lost, LC1, LC2 };
    }
    // 뒤에서 도는 빛살: 매 프레임 그라데이션 14장을 칠하면 무거워서 한 번 그려 두고 돌리기만 함
    const RAYS = new Map();
    function raySprite(c1, a1, c2) {
      const key = c1 + a1 + c2; let s = RAYS.get(key); if (s) return s;
      s = document.createElement('canvas'); s.width = s.height = 1024; const x = s.getContext('2d'), n = 14; x.translate(512, 512);
      const gr = x.createRadialGradient(0, 0, 28, 0, 0, 512 * 0.9); gr.addColorStop(0, hexA(c1, a1)); gr.addColorStop(1, hexA(c2, 0)); x.fillStyle = gr;
      for (let k = 0; k < n; k++) { const a0 = (k / n) * TAU, b = a0 + TAU / n / 2; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a0) * 520, Math.sin(a0) * 520); x.lineTo(Math.cos(b) * 520, Math.sin(b) * 520); x.closePath(); x.fill(); }
      RAYS.set(key, s); if (RAYS.size > 8) RAYS.delete(RAYS.keys().next().value); return s;
    }
    function drawCeremony(c, dtReal) {
      const { shot, M, T, P, hit, lost, LC1, LC2 } = ceremonyShot(c);
      if (!shot) return false;
      time += dtReal; fit(); if (!bg) buildBackground(); lastNow = performance.now();
      const sh = hit >= 0 ? Math.exp(-hit * 7) * 16 : 0, slide = c.slide || 0, cx = lerp(W / 2, W * 0.27, slide), after = hit >= 0;
      g.save(); g.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
      g.drawImage(bg, 0, 0, W, H); g.fillStyle = 'rgba(8,6,24,0.72)'; g.fillRect(-20, -20, W + 40, H + 40);
      // 뒤에서 도는 빛살(팀 색)
      g.save(); g.translate(cx, H * 0.52); g.rotate(time * 0.18); const RR = 860;
      g.drawImage(raySprite(lost && after ? '#7f8fc8' : T.light, after ? (lost ? 0.2 : 0.5) : 0.22, lost && after ? LC2 : T.main), -RR, -RR, RR * 2, RR * 2);
      g.restore();
      const glow = g.createRadialGradient(cx, H * 0.55, 20, cx, H * 0.55, 420); glow.addColorStop(0, hexA(lost && after ? '#3a4a8c' : T.main, 0.55)); glow.addColorStop(1, hexA(lost && after ? '#3a4a8c' : T.main, 0)); g.fillStyle = glow; g.fillRect(0, 0, W, H);
      // 선수 뒤에 꽂히는 큰 글자
      if (after) { const k = clamp(hit / 0.16, 0, 1), big = lerp(2.6, 1, 1 - (1 - k) * (1 - k)), sz = lerp(270, 165, slide); const dx = lerp(290, 205, slide), y = lerp(H * 0.4, H * 0.34, slide); if (lost) { const u = clamp((hit - 0.35) / 0.7, 0, 1), dr = u * u * (3 - 2 * u), s2 = sz * lerp(1, 0.86, dr), y2 = lerp(y, H * lerp(0.23, 0.2, slide), dr), xa = lerp(-dx, lerp(-350, -232, slide), dr), xb = lerp(dx, lerp(-112, -72, slide), dr);
          g.fillStyle = `rgba(16,22,64,${0.35 * dr})`; g.fillRect(-20, -20, W + 40, H + 40);
          comicText('패', cx + xa - (1 - k) * 260, y2, s2 * big, LC1, LC2, -0.05 - dr * 0.06, k, 1, 216); comicText('배', cx + xb + (1 - k) * 260, y2 + dr * 16, s2 * big, LC1, LC2, 0.05 + dr * 0.09, k, 1, 216); } // 글자도 힘없이 기울어짐
        else { comicText('승', cx - dx - (1 - k) * 260, y, sz * big, T.light, T.main, -0.09, k, 1, 216); comicText('리!', cx + dx + (1 - k) * 260, y, sz * big, T.light, T.main, 0.07, k, 1, 216); } }
      else { // 달려오는 동안: 속도선
        g.strokeStyle = hexA('#ffffff', 0.25); g.lineWidth = 3; for (let k = 0; k < 22; k++) { const y = (k * 97.3) % H, l = 120 + (k * 53) % 260, x = W + 300 - ((time * 2600 + k * 313) % (W + 700)); g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y); g.stroke(); }
      }
      const hw = W, z = 1 + (hit >= 0 ? 0.08 * Math.exp(-hit * 6) : 0); g.imageSmoothingQuality = 'high';
      g.drawImage(shot.canvas, shot.sx, shot.sy, shot.sw, shot.sh, W / 2 - hw * z / 2, H / 2 - H * z / 2, hw * z, H * z);
      if (lost && after) { // 만화의 '좌절' 세로줄 + 차가운 그늘
        const u = clamp((hit - 0.7) / 0.6, 0, 1); g.lineWidth = 3; g.lineCap = 'round';
        for (let k = 0; k < 17; k++) { const x = cx - lerp(225, 250, slide) + k * 21, len = (70 + ((k * 47) % 60)) * u; const gr = g.createLinearGradient(0, H * 0.4, 0, H * 0.4 + len + 1); gr.addColorStop(0, 'rgba(150,175,255,0.75)'); gr.addColorStop(1, 'rgba(150,175,255,0)'); g.strokeStyle = gr; g.beginPath(); g.moveTo(x, H * 0.4); g.lineTo(x, H * 0.4 + len); g.stroke(); }
      }
      // 색종이·불꽃(맞은 순간부터)
      if (lost && after && !c.fired) { c.fired = true; fx.parts = []; sparks(cx + 30, H * 0.4, 30, [T.light, '#ffffff'], 560); }
      if (after && !c.fired) { c.fired = true; fx.parts = []; confetti(W * 0.15, H * 0.75, 70, 160); confetti(W * 0.85, H * 0.75, 70, 160); sparks(cx + 30, H * 0.4, 40, [T.light, '#ffffff', '#ffd23f'], 620); }
      if (after && !lost && Math.random() < dtReal * 9) confetti(Math.random() * W, -10, 3, 200);
      drawCeremonyParts(dtReal);
      g.restore();
      // 기술 이름표
      if (after) {
        const label = lost ? c.lostTag || '다음엔 꼭 이긴다!' : M.name, TC = lost ? '#46538a' : T.main;
        const k = elastic(clamp((hit - (lost ? 1.1 : 0.12)) / 0.5, 0, 1)), y = H - 46;
        g.save(); g.translate(cx, y); g.scale(Math.max(0.01, k), 1); g.font = `800 40px ${FONT}`; const tw = Math.min(520, g.measureText(label).width + 90);
        g.fillStyle = OUT; g.beginPath(); g.moveTo(-tw / 2 - 6, 34); g.lineTo(-tw / 2 + 18, -34); g.lineTo(tw / 2 + 6, -34); g.lineTo(tw / 2 - 18, 34); g.closePath(); g.fill();
        g.fillStyle = TC; g.beginPath(); g.moveTo(-tw / 2 + 2, 28); g.lineTo(-tw / 2 + 22, -28); g.lineTo(tw / 2 - 2, -28); g.lineTo(tw / 2 - 22, 28); g.closePath(); g.fill(); g.restore();
        comicText(label, cx, y + 1, 38 * Math.max(0.01, k), '#ffffff', lost ? LC1 : '#fff3c4', 0, 1, 1, 38);
        comicText(c.name + (!lost && c.tag ? ' · ' + c.tag : ''), cx, y - 54, 26, '#ffffff', lost ? LC1 : T.light, 0, clamp((hit - (lost ? 1.3 : 0.3)) * 4, 0, 1));
      }
      if (!slide && c.t > 0.4) { g.font = `bold 14px ${FONT_UI}`; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillText(BB.touch ? '화면을 누르면 넘어가요' : 'Space · 클릭: 넘기기', W - 20, H - 20); }
      if (hit >= 0 && hit < 0.22) { g.fillStyle = `rgba(255,255,255,${0.9 * (1 - hit / 0.22)})`; g.fillRect(0, 0, W, H); }
      if (c.t < 0.22) { g.fillStyle = `rgba(0,0,0,${1 - c.t / 0.22})`; g.fillRect(0, 0, W, H); }
      return true;
    }
    function drawCeremonyParts(dt) {
      for (const p of fx.parts) {
        p.t += dt; if (p.t < 0) continue; p.vy += p.grav * dt; if (p.type === 'confetti') p.vy = Math.min(p.vy, 170); p.x += p.vx * dt; p.y += p.vy * dt; p.rot += (p.vr || 0) * dt;
        const a = clamp((p.life - p.t) * 3, 0, 1); g.save(); g.globalAlpha = a; g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.color;
        if (p.type === 'confetti') g.fillRect(-p.size, -p.size * 0.5 * Math.abs(Math.cos(p.t * 9)) - 0.6, p.size * 2, p.size * Math.abs(Math.cos(p.t * 9)) + 1.2); else { g.beginPath(); g.arc(0, 0, p.size, 0, TAU); g.fill(); }
        g.restore();
      }
      fx.parts = fx.parts.filter((p) => p.t < p.life);
    }

    // 메뉴 뒤 배경(경기 없음)
    function drawIdle() {
      const now = performance.now();
      const dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 1 / 60;
      lastNow = now;
      fit(); if (!bg) buildBackground();
      updateFx(dt, null);
      if (Math.random() < dt * 0.6) cameraFlashes(1);
      fx.cheer = Math.max(fx.cheer, 0.3 + Math.sin(time * 0.7) * 0.3);
      drawBack(); drawLED();
      drawHoopBack(0); drawHoopBack(1); drawHoopFront(0); drawHoopFront(1);
      vignette();
      g.fillStyle = 'rgba(8,6,24,0.35)'; g.fillRect(0, 0, W, H);
    }

    // 메뉴 카드용 초상화
    function drawPortrait(cv, look, team, kit, face) {
      const stage = cv.dataset.stage === 'story'; // 스토리 장면: 네모난 조명 배경 없이 인물만, 아래쪽은 부드럽게 사라짐
      const tok = cv.__r3dWait = (cv.__r3dWait || 0) + 1; // 같은 칸에 다른 얼굴을 그리면 앞 얼굴의 '잠시 뒤 다시 그리기'는 그만둔다(이야기에서 두 얼굴이 번갈아 나왔다)
      if (BB.use3d) { // 3D: 사람 모델 얼굴 사진(3D 파일·모델이 아직 준비 안 됐으면 2D로 그리고 잠시 뒤 다시)
        // [사용자 피드백] "캐릭터 화면도 예쁘게, 3D가 적용이 안 됨" → 팀 색 조명 무대 위에 사람 모델 얼굴 사진
        const T3 = kitColors(team, kit), big = Math.max(cv.width, cv.height) > 200;
        // 휴대폰: 얼굴을 보여 주려고 모델을 새로 받지는 않는다(이미 받은 선수만 3D 얼굴)
        const skip = BB.lite && BB.R3D && BB.R3D.has && !BB.R3D.has(look);
        const ph = !skip && BB.R3D && BB.R3D.portrait ? BB.R3D.portrait(look, T3, big ? 512 : 320) : null;
        if (ph) {
          const c2 = cv.getContext('2d'), w = cv.width, h = cv.height, sz = Math.max(h * 1.5, w * 0.58);
          c2.setTransform(1, 0, 0, 1, 0, 0); c2.clearRect(0, 0, w, h);
          if (stage) {
            const s2 = Math.max(w, h) * 1.12;
            c2.save(); if (team === 1) { c2.translate(w, 0); c2.scale(-1, 1); }
            c2.shadowColor = 'rgba(0,0,0,0.4)'; c2.shadowBlur = h * 0.04; c2.drawImage(ph, (w - s2) / 2, h - s2 * 0.95, s2, s2); c2.restore();
            c2.save(); c2.globalCompositeOperation = 'destination-out'; // 네 변을 투명하게 녹여 잘린 선이 안 보이게
            const cut = (x0, y0, x1, y1, a, b) => { const q = c2.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(a, 'rgba(0,0,0,0.9)'); q.addColorStop(b, 'rgba(0,0,0,0)'); c2.fillStyle = q; c2.fillRect(0, 0, w, h); };
            cut(0, h, 0, 0, 0.02, 0.16); cut(0, 0, w, 0, 0.01, 0.12); cut(w, 0, 0, 0, 0.01, 0.12);
            c2.restore(); return;
          }
          const sp = c2.createRadialGradient(w / 2, h * 1.02, 4, w / 2, h * 0.9, Math.max(w, h) * 0.75); // 뒤에서 비추는 팀 색 조명
          sp.addColorStop(0, hexA(T3.light, 0.75)); sp.addColorStop(0.45, hexA(T3.main, 0.35)); sp.addColorStop(1, hexA(T3.dark, 0));
          c2.fillStyle = sp; c2.fillRect(0, 0, w, h);
          c2.save(); c2.globalAlpha = 0.16; c2.fillStyle = '#ffffff'; c2.beginPath(); c2.moveTo(w * 0.38, 0); c2.lineTo(w * 0.62, 0); c2.lineTo(w * 0.8, h); c2.lineTo(w * 0.2, h); c2.closePath(); c2.fill(); c2.restore(); // 위에서 내려오는 빛줄기
          c2.save(); if (team === 1) { c2.translate(w, 0); c2.scale(-1, 1); }
          c2.shadowColor = 'rgba(0,0,0,0.45)'; c2.shadowBlur = h * 0.06; c2.shadowOffsetY = h * 0.02;
          c2.drawImage(ph, (w - sz) / 2, h - sz * 0.88, sz, sz); c2.restore();
          const fl = c2.createLinearGradient(0, h * 0.72, 0, h); fl.addColorStop(0, 'rgba(10,8,30,0)'); fl.addColorStop(1, 'rgba(10,8,30,0.55)'); c2.fillStyle = fl; c2.fillRect(0, h * 0.72, w, h * 0.28); // 아래쪽 그늘(이름표와 이어지게)
          return;
        }
        if (!skip && wait3d(look)) { // 받는 중: 2D 얼굴 대신 팀 색 조명 + 실루엣, 다 받으면 바로 3D 얼굴로
          const c2 = cv.getContext('2d'), w = cv.width, h = cv.height; c2.setTransform(1, 0, 0, 1, 0, 0); c2.clearRect(0, 0, w, h);
          if (!stage) { const sp = c2.createRadialGradient(w / 2, h, 4, w / 2, h * 0.9, Math.max(w, h) * 0.75); sp.addColorStop(0, hexA(T3.light, 0.6)); sp.addColorStop(0.5, hexA(T3.main, 0.3)); sp.addColorStop(1, hexA(T3.dark, 0)); c2.fillStyle = sp; c2.fillRect(0, 0, w, h); }
          c2.globalAlpha = 0.55; silhouette(c2, w / 2, h * 0.56, h * 0.56, T3); c2.globalAlpha = 1;
          setTimeout(() => { if (cv.isConnected && cv.__r3dWait === tok) drawPortrait(cv, look, team, kit, face); }, 150); return;
        }
        if (!cv.__r3dTry || cv.__r3dTry < 150) { cv.__r3dTry = (cv.__r3dTry || 0) + 1; setTimeout(() => { if (cv.isConnected && cv.__r3dWait === tok) drawPortrait(cv, look, team, kit, face); }, 400); }
      }
      const prev = g; g = cv.getContext('2d');
      const w = cv.width, h = cv.height;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      const sc = h / 150;
      g.translate(w / 2 - 6 * sc, h + 18 * sc); g.scale(sc, sc);
      const T = kitColors(team, kit);
      // 어깨·유니폼
      g.beginPath(); g.moveTo(-46, 0); g.quadraticCurveTo(-44, -52, 0, -56); g.quadraticCurveTo(44, -52, 46, 0); g.closePath();
      const jg = g.createLinearGradient(-46, 0, 46, 0); jg.addColorStop(0, T.dark); jg.addColorStop(0.4, T.main); jg.addColorStop(1, T.light);
      g.fillStyle = jg; g.fill(); g.strokeStyle = OUT; g.lineWidth = 3; g.stroke();
      g.strokeStyle = T.trim; g.lineWidth = 4; g.beginPath(); g.moveTo(-14, -55); g.lineTo(2, -36); g.lineTo(16, -55); g.stroke();
      g.save(); g.scale(1.25, 1.25);
      drawHead(0, -70, CHARS[look] || CHARS.band, { face: face || 'smirk', tilt: 0 }, { x: 0, y: 0, facing: 1 }, { ball: { x: 0.25, y: 1.2 } }, 0);
      g.restore();
      g = prev;
    }

    return {
      draw, drawIdle, drawPortrait, drawCeremony, warmCeremony, onEvents,
      reset: () => { fx.banners = []; fx.pops = []; fx.parts = []; fx.rings = []; fx.frozen = [null, null]; fx.trail = []; fx.anim = [newAnim(), newAnim()]; fx.perfectBall = false; fx.superBall = false; fx.fadeIn = 0; fx.led = null; fx.bolts = []; fx.magnetT = null; fx.flash = 0; fx.shake = 0; fx.camFlash = []; },
      rebuild: () => { bg = null; }, LOOKS, TEAMS, CHARS, ROSTER, KITS, ARENAS, _fx: fx, _pose: (s, i, look) => poseOf(s.players[i], i, s, look),
      setArena: (k) => { const n = ARENAS[k] || ARENAS.dusk; if (n !== AR) { AR = n; bg = null; } },
    };
  }

  BB.Render = { makeRenderer, W, H };
})();

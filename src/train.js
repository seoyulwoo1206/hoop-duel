// 기술 배우기(연습 모드): 레슨마다 장면을 세워 놓고, 연습 상대(정해진 규칙대로 움직이는 봇)와
// 한 가지 기술만 반복해서 익힌다. 성공은 시뮬레이션 이벤트로 센다. 시계는 멈춰 있고 지는 일은 없다.
// [사용자 요청] "기술 배우는 것도 필요할 듯"
window.BB = window.BB || {};
(function () {
  const C = BB.CONFIG, B = BB.BTN;
  const RIM_ME = () => BB.Sim.rimX(1);   // 내가(0팀) 공격하는 골대(오른쪽)
  const RIM_BOT = () => BB.Sim.rimX(0);  // 연습 상대가 공격하는 골대(왼쪽)
  const KEY = 'hd_train_v1', REWARD = 30;

  // bot: 연습 상대 행동 / place: 한 번 할 때마다 다시 세우는 위치 / count: 이벤트로 성공 세기
  const LESSONS = [
    { id: 'dash', cat: 'basic', icon: '💨', name: '대시', goal: 3,
      how: '같은 방향키를 빠르게 두 번(← ← 또는 → →), 또는 Shift + 방향키',
      tip: '대시는 1.4초마다 한 번. 대시 중에는 스틸을 당하지 않아요.',
      bot: 'away', place: (s) => setPos(s, 4.0, 1, 0),
      count: (e, s, T) => e.type === 'dash' && e.who === 0 },
    { id: 'shot', cat: 'shot', icon: '🎯', name: '점프슛 초록 타이밍', goal: 3,
      how: '↑를 꾹 누르면 뛰어오르며 게이지가 차요. 막대가 초록 칸에 왔을 때 떼세요',
      tip: '초록(퍼펙트)이면 골밑 근처 96%, 미들 80~90%, 3점 라인 80% 정도 들어가요. 수비가 붙으면 떨어지고, 멀수록 초록 칸이 좁아져요.',
      bot: 'away', place: (s) => setPos(s, RIM_ME() - 2.8, 1, 0),
      count: (e, s, T) => e.type === 'shot' && e.who === 0 && e.grade === 'perfect' && !e.set,
      fail: (e) => e.type === 'shot' && e.who === 0 && (e.set || e.touch === 'floater') ? '달리지 말고 ↑로 쏴요' : e.type === 'shot' && e.who === 0 && e.grade !== 'perfect' ? '조금 ' + (e.grade === 'early' ? '빨랐어요' : '늦었어요') : null },
    { id: 'dunk', cat: 'basic', icon: '💥', name: '덩크', goal: 2,
      how: '골대 가까이(림에서 약 1.4m 안)까지 달려간 뒤, 꽂을 때까지 ↑를 꾹 누르기',
      tip: '덩크는 들어가기 쉽지만, 수비가 같이 뛰면 막힐 수 있어요.',
      bot: 'away', place: (s) => setPos(s, RIM_ME() - 4.0, 1, 0),
      count: (e) => e.type === 'score' && e.team === 0 && e.dunk,
      fail: (e, s, T) => e.type === 'shot' && e.who === 0 ? (T.wasDunk ? '↑를 일찍 뗐어요. 꽂을 때까지 꾹 누르기' : '조금 더 가까이 가서 ↑') : null },
    { id: 'oop', cat: 'move', icon: '🙌', name: '셀프 앨리웁', goal: 2,
      how: '공을 들고 골대 쪽으로 대시(→ → 또는 Shift+→)하다가, 림에서 1.4~4m 거리에서 ↑',
      tip: '공을 띄우는 동안 수비가 같이 뛰면 막혀요. 수비를 제친 뒤, 또는 수비가 멀리 있을 때 쓰세요.',
      bot: 'away', place: (s) => setPos(s, RIM_ME() - 6.0, 1, 0),
      count: (e) => e.type === 'score' && e.team === 0 && e.alley,
      fail: (e, s, T) => e.type === 'shot' && e.who === 0 ? (T.chDash && T.chD > C.oopMax ? '조금 더 가까이 가서 ↑' : '대시하는 중에 ↑를 눌러야 앨리웁이 돼요') : e.type === 'block' && e.who === 1 ? '막혔어요! 수비가 없는 곳에서' : null },
    { id: 'fake', cat: 'basic', icon: '🙃', name: '펌프 페이크', goal: 2,
      how: '↓로 슛하는 척 → 수비가 속아 뛰어오르면 그때 ↑로 진짜 슛',
      tip: '이 연습 상대는 슛 동작만 보이면 바로 뛰어요. 수비가 내려올 때 쏘면 막히지 않아요.',
      bot: 'biter', place: (s) => { setPos(s, RIM_ME() - 2.6, 1, 0); s.players[1].x = RIM_ME() - 1.85; s.players[1].facing = -1; },
      count: (e, s, T) => e.type === 'shot' && e.who === 0 && T.fakeAt >= 0 && s.tick - T.fakeAt < 100 && !s.players[1].onGround,
      fail: (e, s, T) => e.type === 'shot' && e.who === 0 ? (T.fakeAt >= 0 && s.tick - T.fakeAt < 100 ? '수비가 땅에 있을 때 쐈어요. 수비가 뜬 걸 보고 ↑' : '먼저 ↓로 페이크!') : null },
    { id: 'xover', cat: 'basic', icon: '🔀', name: '크로스오버 · 발목 브레이커', goal: 2,
      how: '수비를 달고 한쪽으로 달리다가, 수비가 따라올 때 반대 방향키를 누르세요',
      tip: '수비가 나와 같은 쪽으로 빠르게 뛰고 있을 때(1.3m 안) 반대로 꺾으면 50% 확률로 휘청해요. 한 번 시도하면 2.5초 쉬어요.',
      bot: 'shadow', place: (s) => { setPos(s, 5.0, 1, 0); s.players[1].x = 6.0; s.players[1].facing = -1; },
      count: (e) => e.type === 'broke' && e.who === 1 && !e.euro,
      fail: (e) => e.type === 'broke' && e.euro ? '대시 중 ↓는 유로 스텝이에요. 반대 방향키로 꺾기' : null },
    { id: 'evade', cat: 'basic', icon: '🕺', name: '스틸 피하기', goal: 2,
      how: '수비가 손을 뻗으려 할 때 대시하거나 크로스오버(반대 방향키)',
      tip: '대시·크로스오버 중에는 스틸이 안 되고, 손을 뻗은 수비가 휘청거려요.',
      bot: 'reacher', place: (s) => { setPos(s, 5.0, 1, 0); s.players[1].x = 6.1; s.players[1].facing = -1; },
      count: (e) => e.type === 'ankle' && e.by === 0,
      fail: (e) => e.type === 'steal' && e.who === 1 ? '뺏겼어요! 손이 오기 전에 움직여요' : null },
    { id: 'steal', cat: 'basic', icon: '🖐️', name: '스틸', goal: 2,
      how: '공을 든 상대 앞(공이 있는 쪽)에 붙어서 X',
      tip: '정면에서, 상대가 멈춰 있을 때 노려요. 헛손질하면 앞으로 쏠려 뚫리고, 연달아 노리면 상대가 읽어서 더 안 돼요.',
      bot: 'dribbler', place: (s) => { setPos(s, 4.6, 1, 1); s.players[1].x = 6.0; s.players[1].facing = -1; },
      count: (e) => e.type === 'steal' && e.who === 0,
      fail: (e) => e.type === 'reach' && e.who === 0 ? '헛손질! 공 쪽에서, 상대가 꺾지 않을 때' : null },
    { id: 'block', cat: 'basic', icon: '✋', name: '블록', goal: 2,
      how: '상대가 슛하려고 뛰는 순간 같이 ↑. 말풍선이 "지금 점프!"로 바뀌면 바로!',
      tip: '너무 일찍 뛰면 내려올 때 쏘고, 늦으면 공이 손 위로 지나가요. 상대 바로 앞에 붙어 있어야 해요.',
      bot: 'shooter', place: (s) => { setPos(s, 5.6, 1, 1); s.players[1].x = 6.2; s.players[1].facing = -1; },
      count: (e) => e.type === 'block' && e.who === 0,
      fail: (e) => e.type === 'shot' && e.who === 1 ? '놓쳤어요. 상대가 뛰는 순간 같이 뛰기' : null },
    // [사용자 요청 2026-12-22] 손 들기 레슨: 상대가 X슛 → ↑ 점프슛을 번갈아 노림
    { id: 'hands', cat: 'basic', icon: '🙌', name: '손 들기 (슛 방해)', goal: 3,
      how: '공을 든 상대 앞(1.5m 안)에 붙어서 ↓를 꾹 누르고 있기',
      tip: '손을 들면 앞의 상대는 X 제자리슛을 못 쏘고, 점프슛도 초록 칸이 40% 좁아져요. 뛰는 게 아니라서 페이크에 속지 않아요. 상대가 뛰면 ↓를 놓고 ↑로 블록!',
      bot: 'xshooter', place: (s) => { setPos(s, 4.0, 1, 1); s.players[1].x = 6.2; s.players[1].facing = -1; },
      count: (e) => (e.type === 'handsNoX' || e.type === 'handsShot') && e.who === 1,
      fail: (e, s, T) => T.resetAt >= 0 ? null : e.type === 'shot' && e.who === 1 ? (s.players[0].hands ? (s.players[0].x > s.players[1].x ? '상대 뒤에서는 소용없어요. 앞(왼쪽)으로' : s.players[1].x - s.players[0].x <= C.guardRange ? '조금 늦었어요. 상대가 쏘기 전에 손 들기' : '너무 멀어요! 상대 바로 앞까지 붙기') : '손을 안 들었어요. 붙어서 ↓를 꾹!') : e.type === 'jump' && e.who === 0 ? '↑는 블록 점프예요. ↓를 꾹 누르세요' : null },
    { id: 'item', cat: 'basic', icon: '🎒', name: '아이템', goal: 2,
      how: '이름표 옆 작은 원이 다 차서 초록으로 깜빡이면 C',
      tip: '아이템은 경기 중 한 번 쓰고 다시 충전하는 기술이에요. 빠른 경기에서 고른 아이템으로 연습해요(없으면 로켓 운동화).',
      bot: 'away', place: (s) => { setPos(s, 4.5, 1, 0); s.players[0].itemM = 1; },
      count: (e) => e.type === 'item' && e.who === 0 },
    { id: 'super', cat: 'basic', icon: '⭐', name: '특수기', goal: 1,
      how: '특수기 게이지(이름표 옆 원)가 가득 차면 Z',
      tip: '경기에서는 득점·블록·스틸로 게이지가 차요. 공이 있어야 쓰는 특수기와 없어도 쓰는 특수기가 있어요.',
      bot: 'away', place: (s) => { const sk = BB.SUPERS[s.players[0].superKind] || {}; setPos(s, 4.5, 1, sk.noBall ? 1 : 0); s.players[0].superM = 1; },
      count: (e) => e.type === 'super' && e.who === 0 },
    // ── 🎯 슛 교실 [사용자 요청 2026-12-21] "슛 같은 스킬 가르쳐 주는 거 따로" ──
    { id: 'set', cat: 'shot', icon: '🧍', name: '제자리 슛', goal: 2,
      how: 'X를 꾹 누르면 무릎을 굽히며 게이지가 차요. 초록에서 떼기',
      tip: '뛰지 않고 쏘는 슛이라 포물선이 높아요. 대신 쏘는 동안 움직일 수 없고 스틸에 약해요.',
      bot: 'away', place: (s) => setPos(s, RIM_ME() - 3.2, 1, 0),
      count: (e) => e.type === 'shot' && e.who === 0 && e.set && e.grade === 'perfect',
      fail: (e) => e.type === 'shot' && e.who === 0 ? (e.touch === 'floater' ? '달리지 말고, 멈춰 서서 X를 꾹 누르기' : !e.set ? '↑가 아니라 X로 쏴요' : '조금 ' + (e.grade === 'early' ? '빨랐어요' : '늦었어요')) : null },
    { id: 'three', cat: 'shot', icon: '🏹', name: '3점슛', goal: 2,
      how: '3점 라인(바닥의 선) 밖에서 ↑ 점프슛. 멀수록 초록 칸이 좁아요',
      tip: '3점 라인 바로 밖에서 초록이면 약 77%, 초록 바로 옆 노랑이면 약 48%예요. 더 멀어지면 확 떨어지니 라인 바로 밖에서 쏘세요.',
      bot: 'away', place: (s) => setPos(s, RIM_ME() - (C.threeDist + 0.3), 1, 0),
      count: (e) => e.type === 'score' && e.team === 0 && e.pts === 3,
      fail: (e) => e.type === 'shot' && e.who === 0 && e.touch === 'floater' ? '달리지 말고 ↑로 쏴요' : e.type === 'shot' && e.who === 0 && e.grade !== 'perfect' ? '조금 ' + (e.grade === 'early' ? '빨랐어요' : '늦었어요') : null },
    { id: 'bank', cat: 'shot', icon: '🪞', name: '뱅크슛', goal: 2,
      how: '↑로 점프슛 → 손을 떼는 순간 ↓를 누르고 있기 (림에서 1.2~4.6m)',
      tip: '백보드를 노리면 초록을 살짝 벗어나도 더 잘 들어가요. 들어가면 반드시 백보드를 맞고 들어가요.',
      bot: 'away', place: (s) => setPos(s, RIM_ME() - 2.8, 1, 0),
      count: (e, s, T) => e.type === 'score' && e.team === 0 && e.bank && T.bankAim, // ↓ 없이 우연히 백보드를 맞고 들어간 것은 안 셈
      fail: (e) => e.type === 'shot' && e.who === 0 ? (!e.bankAim ? '떼는 순간 ↓를 누르고 있어야 백보드를 노려요' : e.grade !== 'perfect' ? '조금 ' + (e.grade === 'early' ? '빨랐어요' : '늦었어요') : null) : null },
    { id: 'fade', cat: 'shot', icon: '↩️', name: '페이더웨이', goal: 2,
      how: '수비가 붙어 있을 때 골대 반대쪽 방향키(←)를 누른 채 ↑ → 뒤로 물러나며 쏘기',
      tip: '뒤로 몸을 빼면서 쏴서 수비 견제를 받지 않아요. 대신 초록 칸이 조금 좁아져요.',
      bot: 'wall', place: (s) => { setPos(s, RIM_ME() - 3.0, 1, 0); s.players[1].x = RIM_ME() - 2.3; s.players[1].facing = -1; },
      count: (e) => e.type === 'score' && e.team === 0 && e.touch === 'fade',
      fail: (e) => e.type === 'shot' && e.who === 0 ? (!e.fade ? '←를 누른 채 ↑를 눌러야 페이더웨이예요' : e.grade !== 'perfect' ? '조금 ' + (e.grade === 'early' ? '빨랐어요' : '늦었어요') : null) : null },
    { id: 'floater', cat: 'shot', icon: '🪶', name: '플로터', goal: 2,
      how: '골대 쪽으로 달리다가(→) 림에서 1.4~3.4m에서 X → 공을 높이 띄워 넘기기',
      tip: '골밑에 큰 수비가 버티고 있을 때 좋아요. 가까울수록 잘 들어가고(약 48~64%), 수비가 타이밍을 딱 맞춰 뛰면 막힐 수 있어요.',
      bot: 'rimguard', spot: () => RIM_ME() - 0.7, place: (s) => { setPos(s, RIM_ME() - 6.0, 1, 0); s.players[1].x = RIM_ME() - 0.7; s.players[1].facing = -1; },
      count: (e) => e.type === 'score' && e.team === 0 && e.touch === 'floater',
      fail: (e, s, T) => e.type === 'block' && e.who === 1 ? '막혔어요! 덩크 대신 조금 앞에서 X' : e.type === 'shot' && e.who === 0 && e.touch === 'floater' ? null : e.type === 'shot' && e.who === 0 ? (T.chRun && e.set && T.chD > C.floaterMax ? '조금 더 가까이 가서 X' : '달리면서 X를 눌러야 플로터예요') : null },
    // ── ✨ 마무리 기술 ──
    { id: 'clutch', cat: 'move', icon: '🔄', name: '더블 클러치', goal: 2,
      how: '골밑으로 달려가 ↑ 덩크 점프 → ↑를 누른 채 올라가는 중에 ↓ → 공을 내렸다가 반대 손 레이업',
      tip: '덩크를 막으려고 수비가 같이 뛰었을 때 공중에서 공 위치를 바꿔 피하는 기술이에요. 레이업은 약 68% 들어가요.',
      bot: 'rimguard', botDelay: 8, spot: () => RIM_ME() - 0.45, place: (s) => { setPos(s, RIM_ME() - 4.5, 1, 0); s.players[1].x = RIM_ME() - 0.45; s.players[1].facing = -1; },
      count: (e) => e.type === 'score' && e.team === 0 && e.touch === 'clutch',
      fail: (e, s, T) => e.type === 'block' && e.who === 1 ? '막혔어요! 뛰어오르자마자 ↓' : e.type === 'slam' && e.who === 0 ? '덩크 점프 중에 ↓를 눌러야 해요' : e.type === 'shot' && e.who === 0 && e.touch !== 'clutch' ? (T.wasDunk ? '↑를 놓으면 그냥 슛이 돼요. ↑를 누른 채 ↓' : '조금 더 가까이 가서 ↑') : null },
    { id: 'euro', cat: 'move', icon: '🐍', name: '유로 스텝', goal: 2,
      how: '골대 쪽으로 대시(→ → 또는 Shift+→)하다가 ↓ → 두 걸음으로 수비를 비켜 가서 마무리',
      tip: '앞을 막은 수비가 휘청할 수 있고, 0.9초 동안은 슛 견제도 받지 않아요. 유로 스텝 뒤 바로 덩크·슛·플로터로 마무리!',
      bot: 'rimguard', spot: () => RIM_ME() - 2.6, place: (s) => { setPos(s, RIM_ME() - 6.6, 1, 0); s.players[1].x = RIM_ME() - 2.6; s.players[1].facing = -1; },
      count: (e, s, T) => e.type === 'score' && e.team === 0 && T.euroAt >= 0 && s.tick - T.euroAt < 150,
      fail: (e, s, T) => e.type === 'block' && e.who === 1 ? (T.euroAt >= 0 ? '막혔어요! 수비가 휘청할 때 바로 마무리' : '먼저 대시 중 ↓로 유로 스텝!') : e.type === 'score' && e.team === 0 && !(T.euroAt >= 0 && s.tick - T.euroAt < 150) ? '골은 좋지만 유로 스텝(대시 중 ↓)을 먼저!' : null },
  ];
  // 목록 화면의 묶음: 기본기 / 슛 교실 / 마무리 기술
  const CATS = [
    { id: 'basic', icon: '🎓', name: '기본기', desc: '대시·덩크·페이크·드리블·스틸·블록·손 들기·아이템·특수기' },
    { id: 'shot', icon: '🎯', name: '슛 교실', desc: '초록 타이밍부터 제자리 슛·3점·뱅크슛·페이더웨이·플로터까지' },
    { id: 'move', icon: '✨', name: '마무리 기술', desc: '셀프 앨리웁·더블 클러치·유로 스텝' },
  ];

  function setPos(s, x, facing, holder) {
    const calm = { y: 0, vx: 0, vy: 0, onGround: true, act: 'idle', actT: 0, charging: 0, dunk: false, dashT: 0, evadeT: 0, xoverT: 0, xoverCD: 0, fakeBuff: 0, hands: false, handsCD: 0 };
    Object.assign(s.players[0], calm, { x, facing });
    Object.assign(s.players[1], calm, { x: 1.0, facing: 1 });
    const b = s.ball;
    Object.assign(b, { holder, state: 'held', shooter: -1, touched: false, superShot: false, rainbow: false, behind: false, noScore: false, magnet: -1, sure: false, dunk: false, vx: 0, vy: 0, lock: [0, 0],
      touchKind: '', alley: false, banked: false, bank: -1, oop: -1, floater: false, fgZone: -1 }); // 앞 슛의 표시가 남으면 그냥 덩크가 앨리웁이나 뱅크슛으로 세어졌다
    s.players[holder].xoverT = 0;
    b.x = s.players[holder].x; b.y = 0.6;
    s.phase = 'play'; s.phaseT = 0; s.freezeT = 0; s.traps = [];
  }

  // 완료 기록
  const count = BB.Store.is.map(BB.Store.is.num(undefined, 0, 1e9, true));
  // 저장에 실패해도 이 창에서는 완료로 남는다(box가 들고 있음). 전에는 매번 저장소에서 읽어서, 저장이 안 되면 첫 완료 코인을 되풀이해 줬다
  const done = BB.Store.box(KEY, '기술 배우기', (o, bad) => count(o || {}, bad)), load = () => done.d, all = () => done.all(), saveDone = () => done.save();

  function doPlace(T, s) { T.L.place(s); T.owner = s.ball.holder; T.botT = 0; T.botPhase = 0; T.placedAt = s.tick; }
  function begin(id, s, demo) {
    const L = LESSONS.find((l) => l.id === id) || LESSONS[0];
    const T = { L, demo: !!demo, n: 0, done: false, resetAt: -1, fakeAt: -1, euroAt: -1, msg: '', msgT: 0, okT: 0, botT: 0, botPhase: 0, prev: 0, finishedAt: -1 };
    s.clock = C.matchTime; doPlace(T, s);
    return T;
  }

  // 매 틱 시뮬레이션 다음에 호출: 성공 세기, 다시 세우기, 시계 멈춤
  function update(T, s) {
    const L = T.L;
    s.clock = C.matchTime; s.score[1] = 0; // 시계·상대 점수는 의미 없음
    if (T.msgT > 0) T.msgT--;
    if (T.okT > 0) T.okT--;
    if (L.id === 'steal' && s.players[0].stealCD === 0) s.players[0].readN = 0; // 연습에서는 읽힌 정도를 남기지 않는다
    { const me = s.players[0]; if (me.charging && !T.wasCh) { T.chD = RIM_ME() - me.x; T.chDash = T.pDash; T.chRun = T.pDash || T.pVx > C.runSpeed * 0.5; } // 슛을 시작한 순간의 거리와 움직임(안 된 까닭을 바르게 말하려고)
      T.wasCh = me.charging; T.pVx = me.vx; T.pDash = me.dashT > 0 || (me.dashEnd > 0 && s.tick - me.dashEnd < Math.round(C.oopGrace / C.dt)); }
    for (const e of s.events) {
      if (e.type === 'fake' && e.who === 0) T.fakeAt = s.tick;
      if (e.type === 'euro' && e.who === 0) T.euroAt = s.tick;
      if (e.type === 'shot' && e.who === 0) T.bankAim = !!e.bankAim;
      if (!T.done && L.count(e, s, T)) {
        T.n++; T.okT = 50; T.msg = T.n >= L.goal ? '완료!' : '좋아요!'; T.msgT = 70;
        if (T.n >= L.goal || T.demo) { T.done = true; T.finishedAt = s.tick; if (!T.demo) finish(T); }
        else if (needsReplace(L)) T.resetAt = s.tick + (e.type === 'shot' ? 110 : 55); // 쏜 것으로 세는 레슨은 공이 림에 닿는 것까지 보여 준다
      } else if (!T.done && L.fail) {
        const f = L.fail(e, s, T);
        if (f) { T.msg = f; T.msgT = 110; }
      }
      // 한 번이 끝나는 순간들: 다시 세우기 예약
      if (T.resetAt < 0 && (e.type === 'score' || e.type === 'block' || e.type === 'steal')) T.resetAt = s.tick + 60;
      if (T.resetAt < 0 && e.type === 'shot') T.resetAt = s.tick + 110;
      if (T.resetAt < 0 && e.type === 'super') T.resetAt = s.tick + 200;
    }
    T.wasDunk = s.players[0].dunk; // 방금까지 덩크 중이었나(다음 틱의 슛이 '덩크하다 ↑를 뗀 것'인지 가림)
    // 공을 잃었거나(상대가 잡음·바닥에 굴러감) 득점 연출이 끝나면 다시 세움
    const b = s.ball;
    const owner = T.owner; // 이 레슨에서 공을 들고 시작하는 쪽
    if (T.resetAt < 0 && b.state === 'loose' && b.y < 0.3 && Math.abs(b.vy) < 0.5) T.resetAt = s.tick + 40;
    if (T.resetAt < 0 && b.state === 'held' && b.holder !== owner) T.resetAt = s.tick + 45;
    if (s.phase === 'scored' && s.phaseT > 1.0 && T.resetAt < 0) T.resetAt = s.tick;
    if (T.resetAt >= 0 && s.tick >= T.resetAt) {
      T.resetAt = -1; T.fakeAt = -1; T.euroAt = -1;
      doPlace(T, s);
    }
    if (s.phase === 'scored' && s.phaseT > 1.2) doPlace(T, s); // 안전장치: 득점 후 자동 재개 대신 다시 세움
    // 상대는 공을 줍지 않음(연습 상대가 공을 가져가는 레슨 제외)
    if (L.bot === 'away' || L.bot === 'biter' || L.bot === 'shadow' || L.bot === 'reacher' || L.bot === 'wall' || L.bot === 'rimguard') b.lock[1] = Math.max(b.lock[1], 5);
  }
  function needsReplace(L) { return L.cat !== 'basic' || L.id === 'item' || L.id === 'shot' || L.id === 'dunk' || L.id === 'fake' || L.id === 'block' || L.id === 'hands' || L.id === 'steal' || L.id === 'xover' || L.id === 'evade'; }

  function finish(T) {
    const d = load(), first = !d[T.L.id];
    d[T.L.id] = (d[T.L.id] || 0) + 1; saveDone(d);
    T.reward = 0;
    if (first && BB.Career) { const c = BB.Career.load(); c.coins = (c.coins || 0) + REWARD; BB.Career.save(); T.reward = REWARD; }
  }

  // ── 연습 상대(봇) ──
  // 결정적일 필요는 없지만(연습 모드는 온라인·하이라이트 없음) 틱 기반으로 일정하게 움직인다
  function toward(p, x, dead) { const d = x - p.x; return Math.abs(d) < (dead || 0.08) ? 0 : d > 0 ? B.R : B.L; }
  function bot(T, s) {
    const me = s.players[0], p = s.players[1], b = s.ball, L = T.L;
    T.botT++;
    let btn = 0;
    if (s.phase !== 'play') return 0;
    const dirMe = 1; // 내가 공격하는 방향(오른쪽)
    switch (L.bot) {
      case 'away': { btn = toward(p, 0.9, 0.2); break; }
      case 'wall': { // 내 바로 앞(골대 쪽 0.7m)에 붙어 견제만 함(뛰지 않음)
        btn = toward(p, Math.min(C.courtW - 0.6, me.x + dirMe * 0.7), 0.06); break;
      }
      case 'rimguard': { // 정해진 자리(골밑·길목)를 지키다가 내가 덩크·점프슛하러 뜨면 같이 뜀(블록)
        const spot = L.spot ? L.spot() : me.x + 1;
        if (p.onGround && p.act !== 'trip' && p.act !== 'stun') {
          btn = toward(p, spot, 0.08);
          const goingUp = (me.dunk || (me.charging === 1) || me.act === 'clutch') && !me.onGround;
          if (goingUp && Math.abs(me.x - p.x) < 1.7) { T.botPhase++; if (T.botPhase >= (L.botDelay || 2)) btn = B.UP; } else T.botPhase = 0;
        }
        break;
      }
      case 'shadow': case 'reacher': {
        // 나와 내 골대 사이에 1m 간격으로 붙어 따라 움직임(같은 쪽으로 뛰게 되어 크로스오버에 속음)
        const tx = Math.min(C.courtW - 0.6, Math.max(0.6, me.x + dirMe * (L.bot === 'reacher' ? 0.68 : 0.95) + me.vx * 0.12)); // 스틸 피하기: 손이 닿는 거리까지 붙어야 정말로 손을 뻗는다
        btn = toward(p, tx, 0.06);
        if (L.bot === 'reacher' && b.holder === 0 && Math.abs(me.x - p.x) < C.stealRange - 0.05 && p.stealCD === 0 && T.botT % 50 === 0) btn |= B.ACT;
        break;
      }
      case 'biter': {
        // 내 앞을 지키다가 슛 동작(페이크·슛)이 보이면 0.1초 뒤 뛰어오름
        const tx = me.x + dirMe * 0.75;
        if (p.onGround) btn = toward(p, tx, 0.1);
        if ((me.act === 'fake' || me.charging) && p.onGround) { T.botPhase++; if (T.botPhase === 6) btn = B.UP; } else T.botPhase = 0;
        break;
      }
      case 'dribbler': {
        // 제자리 근처에서 천천히 좌우로 드리블: 1.2초 서 있기 → 0.6초 이동, 가끔 방향 바꾸기
        if (b.holder !== 1) break;
        const cyc = T.botT % 108, home = 6.0;
        if (cyc > 72) btn = toward(p, home + (((T.botT / 108) | 0) % 2 ? 0.5 : -0.5), 0.05);
        break;
      }
      case 'xshooter': {
        // 공을 들고 기다렸다가 슛: 홀수 번째는 X 제자리슛, 짝수 번째는 ↑ 점프슛
        if (b.holder !== 1) break;
        if (T.botPhase === 0) { if (T.botT > 130) { T.botPhase = 1; T.botT = 0; T.botKey = T.n % 2 ? B.UP : B.ACT; } }
        else if (T.botPhase === 1) { btn = T.botKey; if (T.botT > 26) { T.botPhase = 0; T.botT = 60; btn = 0; } }
        break;
      }
      case 'shooter': {
        // 공을 들고 1.4~2.2초 기다렸다가 점프슛(↑를 0.45초 누름). 너무 멀면 조금 다가옴
        if (b.holder !== 1) break;
        const wait = 84 + ((T.botT * 7 + s.tick) % 3) * 24;
        if (T.botPhase === 0) { if (T.botT > wait) { T.botPhase = 1; T.botT = 0; } }
        else if (T.botPhase === 1) { btn = B.UP; if (T.botT > 26) T.botPhase = 2; }
        break;
      }
    }
    // 같은 버튼을 누르고 있으면 다시 눌러야 하는 동작(↑·X)은 한 번 떼기
    const edge = B.UP | B.ACT;
    if ((btn & edge) && (T.prev & edge & btn) && L.bot !== 'shooter' && L.bot !== 'xshooter') btn &= ~edge;
    T.prev = btn;
    return btn;
  }

  // ── 시범(레슨 시작 전 영상) ──
  // 레슨 장면을 그대로 두고 '모범 조작'으로 성공할 때까지 미리 계산해 둔 뒤, 그 입력을 다시 재생한다.
  // 1번째는 보통 속도, 2번째는 핵심 순간마다 슬로모션 + 멈춤 설명. 자막은 이벤트가 나올 때마다 바뀐다
  // 단계: [이벤트(또는 상태 조건 함수), 누구(-1=아무나), 자막, { k: 누르는 키, act: 어떻게, why: 자세한 설명, post: 동작이 일어난 '뒤'에 멈춤 }]
  //  'start'는 장면 시작(언제 쓰는 기술인지). [사용자 요청 2026-12-22] "스킬 설명을 더 잘, 슬로모션으로"
  //  → 2번째 재생에서는 단계마다 화면을 멈추고 '무슨 키를·언제·왜'를 카드로 보여 준다(prepareDemo의 stops)
  const pct = (v) => Math.round(v * 100) + '%';
  const rimD = (s) => BB.Sim.rimX(1) - s.players[0].x;
  const GREEN = { act: '초록에서 떼기', why: '막대가 초록 칸에 들어온 바로 지금 손을 떼요. 살짝 빠르거나 늦으면 노랑, 많이 벗어나면 빨강이라 잘 안 들어가요.' };
  const STEPS = {
    dash: [['start', -1, '빨리 달려 수비를 제치고 싶을 때', { why: '한순간 쭉 미끄러지듯 달리는 기술이에요. 대시하는 동안에는 공을 뺏기지 않아요.' }],
      ['dash', 0, '→ → 빠르게 두 번!', { k: ['→', '→'], act: '빠르게 두 번', why: '첫 번째를 누르고 바로 떼었다가 한 번 더! 방향키를 누른 채 Shift를 눌러도 똑같아요.' }],
      ['dash', 0, '쭉 미끄러져요', { post: 9, why: '한 번 쓰면 ' + C.dashCooldown + '초 뒤에 다시 쓸 수 있어요.' }]],
    shot: [['start', -1, '모든 슛의 기본, 초록 타이밍', { why: '슛은 ↑를 누르고 있다가 떼는 순간이 전부예요. 머리 옆 게이지를 보세요.' }],
      ['jump', 0, '↑를 꾹 누르기', { k: ['↑'], act: '꾹 누르고 있기', why: '누르는 동안 뛰어오르면서 게이지의 막대가 움직여요. 아직 떼면 안 돼요!' }],
      ['shot', 0, '초록 칸에서 손 떼기!', Object.assign({ k: ['↑'] }, GREEN)],
      ['score', -1, '퍼펙트! 쏙', { post: 3, why: '골대에서 멀수록 초록 칸이 좁아지고, 수비가 붙으면 덜 들어가요.' }]],
    dunk: [['start', -1, '골밑이 비었을 때', { why: '가장 확실한 득점이에요. 골대 바로 앞까지 달려가는 게 먼저예요.' }],
      ['jump', 0, '골대 앞에서 ↑', { k: ['↑'], act: '누르고 있기', why: '림에서 ' + C.dunkRange + 'm 안이면 ↑가 점프슛 대신 덩크가 돼요. 더 멀면 그냥 점프슛이 나가요.' }],
      ['slam', 0, '쾅! 덩크', { post: 2, why: '게이지는 신경 쓰지 않아도 돼요. 대신 수비가 같이 뛰면 막힐 수 있어요.' }]],
    fake: [['start', -1, '수비가 앞에서 블록을 노릴 때', { why: '슛하는 척만 해서 수비를 먼저 뛰게 만드는 기술이에요.' }],
      ['fake', 0, '↓ 슛하는 척', { k: ['↓'], act: '짧게 한 번', why: '제자리에서 ↓를 톡! 공을 들어 올리는 시늉만 하고 실제로는 뛰지 않아요.' }],
      ['jump', 1, '수비가 속아서 떴어요!', { post: 6, why: '공중에 뜬 수비는 내려올 때까지 아무것도 못 해요. 수비가 안 뛰면 쏘지 말고 다시 페이크!' }],
      ['jump', 0, '이때 ↑ 진짜 슛', { k: ['↑'], act: '꾹 누르기', why: '수비가 내려오는 중이라 손이 안 닿아요. 이제 평소처럼 초록에서 떼면 돼요.' }]],
    xover: [['start', -1, '수비가 끈질기게 따라올 때', { why: '수비를 한쪽으로 뛰게 만든 다음, 반대로 꺾어서 떼어 내는 드리블이에요.' }],
      ['crossover', 0, '반대 방향키로 확 꺾기!', { k: ['→'], act: '달리던 반대쪽', why: '수비가 나와 같은 쪽으로 뛰고 있는 지금! 수비가 멈춰 있을 때 꺾으면 안 속아요.' }],
      ['broke', 1, '수비가 휘청!', { post: 5, why: pct(C.ankleBreakChance) + ' 확률로 수비가 주저앉을 뻔해요. 이 틈에 골대로 달리거나 슛하세요.' }]],
    evade: [['start', -1, '수비가 공을 뺏으려고 붙었을 때', { why: '가만히 있으면 뺏겨요. 손이 오는 순간 몸을 움직여 피하는 연습이에요.' }],
      ['crossover', 0, '손이 오기 직전에 꺾기', { k: ['←'], act: '반대 방향키', why: '꺾는 짧은 순간에는 공을 뺏을 수 없어요. 대시로 빠져나가도 똑같이 피해져요.' }],
      ['ankle', -1, '헛손질한 수비가 휘청!', { post: 5, why: '손을 헛뻗은 수비는 잠깐 못 움직여요. 바로 공격하세요!' }]],
    steal: [['start', -1, '상대가 공을 들고 서 있을 때', { why: '상대 앞에 바짝 붙어서 공을 쳐내는 수비예요.' }],
      ['steal', 0, '공 있는 쪽 정면에서 X', { k: ['X'], act: '짧게 한 번', why: '상대가 멈춰 있는 지금! 상대가 대시하거나 방향을 꺾는 순간에 누르면 헛손질하고 내가 휘청해요.' }],
      ['steal', 0, '스틸 성공!', { post: 5, why: '실패하면 앞으로 쏠려 뚫려요. 연달아 노리면 읽혀서 성공률이 뚝 떨어지니, 한 번 노렸으면 ' + C.stealReadTime + '초쯤 자리를 지키세요.' }]],
    block: [['start', -1, '상대가 눈앞에서 슛하려 할 때', { why: '상대와 거의 같은 때에 뛰어서 공을 쳐내는 수비예요. 바로 앞에 붙어 있어야 해요.' }],
      ['jump', 1, '상대가 뛰는 순간을 보기', { post: 0, why: '상대 발이 땅에서 떨어지는 게 신호예요. 그 전에 뛰면 페이크에 속아요.' }],
      ['jump', 0, '바로 따라서 ↑', { k: ['↑'], act: '바로 한 번', why: '지금 뛰어야 공이 손을 떠날 때 내 손도 가장 높이 있어요.' }],
      ['block', 0, '블록!', { post: 2, why: '플로터와 더블 클러치도 같은 방법으로 막을 수 있지만, 타이밍이 더 빠듯해요.' }]],
    hands: [['start', -1, '상대가 앞에서 슛을 노릴 때', { why: '뛰지 않고 손만 들어서 슛을 어렵게 만드는 수비예요. 페이크에 속을 걱정이 없어요.' }],
      [(s) => s.players[0].vx > 0.3, 0, '상대 앞으로 다가가기', { k: ['→'], act: '걸어가기', why: '상대와 내 골대 사이에 서서 ' + C.guardRange + 'm 안까지 붙어요. 멀면 손을 들어도 소용없어요.' }],
      [(s) => !!s.players[0].hands, 0, '↓ 꾹 눌러 손 들기', { k: ['↓'], act: '꾹 누르고 있기', why: '누르고 있는 동안만 손을 들어요. 손 든 채로 ←→로 따라갈 수 있지만 조금 느려져요.' }],
      ['handsNoX', 1, 'X슛이 막혔어요!', { post: 3, why: '상대는 X 제자리슛을 아예 못 쏴요. ↑ 점프슛은 쏠 수 있지만 초록 칸이 ' + pct(1 - C.guardGreenMul) + ' 좁아져요.' }]],
    item: [['start', -1, '이름표 옆 작은 원이 다 찼을 때', { why: '아이템은 시간이 지나면 충전돼요. 지고 있으면 더 빨리 차요.' }],
      ['item', 0, '초록으로 깜빡이면 C', { k: ['C'], act: '한 번', why: '효과는 아이템마다 달라요. 지금 든 아이템 설명은 연습 화면 위쪽에 나와요.' }]],
    super: [['start', -1, '특수기 게이지가 가득 찼을 때', { why: '득점·블록·스틸을 할 때마다 게이지가 차요.' }],
      ['super', 0, '가득 차면 Z!', { k: ['Z'], act: '한 번', why: '공중에서도 쓸 수 있어요. 공을 들고 쓰는 특수기와 공이 없을 때 쓰는 특수기가 있어요.' }]],
    set: [['start', -1, '수비가 멀리 있을 때', { why: '뛰지 않고 제자리에서 쏘는 슛이에요. 손 든 수비 앞에서는 쏠 수 없어요.' }],
      [(s) => s.players[0].charging === 2, 0, 'X를 꾹 누르기', { k: ['X'], act: '꾹 누르고 있기', why: '무릎을 굽히며 게이지가 차요. 쏘는 동안에는 움직일 수 없어서 스틸에 약해요.' }],
      ['shot', 0, '초록에서 손 떼기!', Object.assign({ k: ['X'] }, GREEN)]],
    three: [['start', -1, '3점 라인 밖에서 비었을 때', { why: '바닥에 그어진 선 밖에서 뛰어야 3점이에요. 선을 밟을 만큼 가까우면 2점이에요.' }],
      ['jump', 0, '선 밖에서 ↑ 꾹', { k: ['↑'], act: '꾹 누르고 있기', why: '멀어서 초록 칸이 더 좁아요. 막대가 오는 걸 미리 보고 준비하세요.' }],
      ['shot', 0, '초록에서 떼면 3점!', Object.assign({ k: ['↑'] }, GREEN)]],
    bank: [['start', -1, '타이밍에 자신이 없을 때', { why: '백보드를 맞혀 넣는 슛이에요. 초록을 살짝 벗어나도 더 잘 들어가요(+' + pct(C.bankAimBonus) + '). 림에서 ' + C.bankMin + '~' + C.bankMax + 'm에서만 돼요.' }],
      ['jump', 0, '↑ 꾹 눌러 점프슛', { k: ['↑'], act: '꾹 누르고 있기', why: '여기까지는 보통 점프슛과 똑같아요.' }],
      ['shot', 0, '↓를 누른 채 ↑ 떼기', { k: ['↓'], act: '누른 채 ↑ 떼기', why: '↑를 떼기 조금 전에 ↓를 미리 눌러 두세요. 떼는 순간 ↓가 눌려 있으면 백보드를 노려요.' }],
      ['bank', -1, '백보드 맞고 쏙!', { post: 2, why: '백보드에 맞은 공이 림으로 꺾여 들어가요.' }]],
    fade: [['start', -1, '수비가 바짝 붙었을 때', { why: '뒤로 물러나며 쏴서 수비 손을 피하는 슛이에요. 수비 견제를 받지 않아요.' }],
      ['fadeaway', 0, '← 누른 채 ↑', { k: ['←', '↑'], act: '←를 먼저', why: '골대 반대쪽 방향키를 먼저 누르고, 그대로 둔 채 ↑를 꾹 눌러요. 순서가 중요해요.' }],
      ['shot', 0, '초록에서 떼기', { k: ['↑'], act: '초록에서 떼기', why: '몸이 뒤로 빠지는 중이라 초록 칸이 조금 좁아요. 막대가 초록에 온 지금 떼요.' }]],
    floater: [['start', -1, '골밑에 수비가 버티고 있을 때', { why: '덩크하러 들어가면 막힐 것 같을 때, 그 앞에서 공을 높이 띄워 수비 위로 넘겨요.' }],
      ['shot', 0, '달리면서 X!', { k: ['→', 'X'], act: '→ 누른 채 X', why: '달리는 중이어야 하고, 림에서 ' + C.dunkRange + '~' + C.floaterMax + 'm 사이여야 해요. 멈춰서 누르면 제자리 슛이 돼요. 게이지는 없어요.' }],
      ['shot', 0, '공이 수비 손 위로', { post: 16, why: '가까울수록 잘 들어가요(' + pct(C.floaterProbFar) + '~' + pct(C.floaterProbNear) + '). 수비가 타이밍을 딱 맞춰 뛰면 막힐 수 있어요.' }]],
    clutch: [['start', -1, '덩크를 막으려고 수비가 뛸 때', { why: '공중에서 공을 내렸다가 반대 손으로 올려놓아, 뛰어오른 수비를 피하는 기술이에요.' }],
      ['jump', 0, '↑ 덩크하러 점프', { k: ['↑'], act: '누르고 있기', why: '먼저 진짜 덩크처럼 골밑에서 뛰어요. 그래야 수비가 막으러 따라 뛰어요.' }],
      ['clutch', 0, '올라가자마자 ↓', { k: ['↓'], act: '바로 한 번', why: '발이 뜨고 나서 바로! 늦으면 덩크하다가 막혀요. 공을 허리까지 끌어내려요.' }],
      ['shot', 0, '반대 손 레이업!', { post: 3, why: '여기서부터는 자동이에요. 약 ' + pct(C.clutchProb) + ' 들어가요.' }]],
    euro: [['start', -1, '골대로 가는 길을 수비가 막을 때', { why: '대시하다가 옆으로 두 걸음 디뎌 앞의 수비를 비켜 가는 기술이에요.' }],
      ['dash', 0, '골대 쪽으로 대시', { k: ['→', '→'], act: '빠르게 두 번', why: '유로 스텝은 대시 중에만 나와요. 먼저 골대 쪽으로 대시하세요.' }],
      ['euro', 0, '대시 중에 ↓', { k: ['↓'], act: '바로 한 번', why: '수비 바로 앞에 왔을 때 눌러요. 수비가 휘청할 수 있고, ' + C.euroBuff + '초 동안 슛 견제도 받지 않아요.' }],
      ['jump', 0, '바로 마무리', { k: ['↑'], act: '골밑에서', why: '수비를 지나쳤으면 망설이지 말고 덩크! 조금 멀면 슛이나 플로터도 좋아요.' }]],
    oop: [['start', -1, '골대로 가는 길이 비었을 때', { why: '내가 띄운 공을 내가 공중에서 잡아 꽂는 화려한 덩크예요.' }],
      ['dash', 0, '골대 쪽으로 대시', { k: ['→', '→'], act: '빠르게 두 번', why: '공을 든 채 골대 쪽으로 대시해요.' }],
      ['oopToss', 0, '대시 중에 ↑', { k: ['↑'], act: '한 번', why: '림에서 ' + C.dunkRange + '~' + C.oopMax + 'm일 때 눌러요. 공이 림 위로 뜨고 나도 뛰어올라요.' }],
      ['alley', 0, '공중에서 잡아 앨리웁!', { post: 2, why: '잡는 건 자동이에요. 공이 떠 있는 동안 수비가 같이 뛰면 막히니 비었을 때 쓰세요.' }]],
  };
  function demoInput(D, s, T) {
    const me = s.players[0], bot = s.players[1], hasBall = s.ball.holder === 0, k = ++D.k;
    const rim = BB.Sim.rimX(1), since = s.tick - (T.placedAt || 0);
    if (s.phase !== 'play') return 0;
    switch (T.L.id) {
      case 'dash': return since === 25 || since === 31 ? B.R : 0;
      case 'shot': case 'fake': {
        if (!hasBall) return 0;
        if (me.charging) return Math.abs(me.marker - C.greenCenter) < me.greenHalf * 0.5 ? 0 : B.UP;
        if (T.L.id === 'shot') return since > 30 ? B.UP : 0;
        if (me.act === 'fake') return 0;
        if (!bot.onGround && bot.vy < 1.5) return B.UP;
        return bot.onGround && since % 70 === 30 ? B.DOWN : 0;
      }
      case 'set': case 'three': case 'bank': case 'fade': {
        if (!hasBall) return 0;
        const key = T.L.id === 'set' ? B.ACT : B.UP;
        if (me.charging) { const green = Math.abs(me.marker - C.greenCenter) < me.greenHalf * 0.45; return green ? (T.L.id === 'bank' ? B.DOWN : 0) : key | (T.L.id === 'bank' && me.marker > C.greenCenter - 0.12 ? B.DOWN : 0); }
        if (since < 30) return 0;
        return T.L.id === 'fade' ? B.UP | B.L : key;
      }
      case 'floater': { if (!hasBall || since < 20) return 0; const d0 = rim - me.x; if (d0 <= 2.6 && d0 > 1.5 && me.vx > 2) return B.R | B.ACT; return B.R; }
      case 'clutch': { if (!hasBall || since < 20) return 0; if (me.dunk) return !me.onGround && me.vy < C.jumpV * C.dunkJumpMul - 0.5 ? B.UP | B.DOWN : B.UP; if (rim - me.x > C.dunkRange - 0.1) return B.R; return B.UP; }
      case 'euro': {
        if (!hasBall || since < 20) return 0;
        const d0 = rim - me.x;
        if (me.act === 'euro' || T.euroAt >= 0) return d0 <= C.dunkRange - 0.1 ? B.UP : B.R;
        if (me.dashT > 0) return d0 < 4.2 ? B.DOWN | B.R : B.R;
        if (me.dashCD === 0 && d0 > 4.0 && d0 < 5.4) return B.DASH | B.R;
        return B.R;
      }
      case 'oop': { if (!hasBall || since < 20) return 0; const d0 = rim - me.x; if (me.dashT === 0 && me.dashCD === 0 && d0 > 3.0 && d0 < 5.2) return B.DASH | B.R; if (me.dashT > 0 && d0 < 3.6) return B.UP | B.R; return B.R; }
      case 'dunk': { if (!hasBall || since < 20) return 0; if (me.dunk) return B.UP; if (rim - me.x > 1.15) return B.R; return B.UP; }
      case 'xover': { if (since < 15) return 0; const c = (since - 15) % 80; return c < 40 ? B.L : B.R; } // 골대 반대쪽으로 끌고 가다가 골대 쪽으로 꺾기
      case 'evade': { if (since < 15) return 0; const c = T.botT % 50; return c >= 44 && c < 50 ? B.L : B.R; }
      case 'steal': { const tx = bot.x - 0.62; if (Math.abs(me.x - tx) > 0.12) return me.x < tx ? B.R : B.L; return bot.onGround && Math.abs(bot.vx) < 0.2 && !bot.xoverT && me.stealCD === 0 && k % 6 === 0 ? B.ACT : 0; }
      case 'block': { const tx = bot.x - 0.62; if (bot.onGround && Math.abs(me.x - tx) > 0.1) return me.x < tx ? B.R : B.L; return !bot.onGround && bot.vy > 5.0 && me.onGround ? B.UP : 0; }
      case 'hands': { if (since < 30) return 0; return bot.x - me.x > 0.95 ? B.R : B.DOWN; }
      case 'super': return since > 35 ? B.SUP : 0;
      case 'item': return since > 35 && since < 40 ? B.ITEM : 0;
    }
    return 0;
  }
  // init: 레슨을 세우기 전 상태(JSON). 성공 장면이 들어 있는 구간(최대 5초)만 잘라 재생
  function prepareDemo(id, init) {
    const s = JSON.parse(init), T = begin(id, s, true), D = { k: 0 }, inputs = [], marks = [];
    const steps = STEPS[T.L.id] || [];
    let key = -1, seg = 0, lastPlaced = T.placedAt; const on = steps.map(() => false);
    for (let f = 0; f < 60 * 40 && (key < 0 || f < key + 75); f++) {
      const ins = [demoInput(D, s, T), bot(T, s)];
      inputs.push(ins);
      BB.Sim.step(s, ins);
      for (const e of s.events) {
        steps.forEach((st, i) => { if (e.type === st[0] && (st[1] < 0 || (e.who != null ? e.who : e.by) === st[1])) marks.push({ f, text: st[2], i }); });
      }
      steps.forEach((st, i) => { if (typeof st[0] !== 'function') return; const v = !!st[0](s); if (v && !on[i]) marks.push({ f, text: st[2], i }); on[i] = v; });
      const was = T.done;
      update(T, s);
      if (!was && T.done) key = f;
      if (T.placedAt !== lastPlaced) { lastPlaced = T.placedAt; if (key < 0) seg = f + 1; }
    }
    if (key < 0) return null;
    const start = Math.max(seg, key - 180), end = Math.min(inputs.length, key + 75);
    const ms = [];
    for (const m of marks) { if (m.f < start || m.f > end) continue; if (steps[m.i][3].post > 2) continue; const same = ms.find((q) => q.f === m.f); if (same) { if (same.text.indexOf(m.text) < 0) same.text += ' → ' + m.text; } else ms.push({ f: m.f, text: m.text }); } // 같은 순간의 자막은 이어 붙임
    // 슬로모션은 성공 직전의 마지막 동작들만(헛시도까지 모두 느리게 하지 않음)
    const slow = [], stops = [];
    steps.forEach((st, i) => {
      const o = st[3];
      if (st[0] === 'start') { stops.push({ f: start, i, text: st[2], who: 0, k: [], why: o.why }); return; }
      const mine = marks.filter((m) => m.i === i && m.f >= start), last = mine.filter((m) => m.f <= key).pop() || mine.find((m) => m.f < end);
      if (!last) return;
      slow.push(last.f);
      // 동작 직전에 멈춤(post: 결과가 보이도록 몇 틱 뒤에 멈춤)
      stops.push({ f: Math.min(end - 1, last.f + ('post' in o ? 1 + o.post : 0)), i, text: st[2], who: st[1], k: o.k || [], act: o.act || '', why: o.why, post: 'post' in o });
    });
    stops.sort((p, q) => p.f - q.f || p.i - q.i);
    return { id: T.L.id, init, inputs, key, start, end, marks: ms, slow, stops };
  }
  // 재생용: 시작 구간까지 빨리 돌린 상태와 진행기
  function demoState(P) {
    const s = JSON.parse(P.init), T = begin(P.id, s, true);
    for (let f = 0; f < P.start; f++) { BB.Sim.step(s, P.inputs[f]); update(T, s); }
    return { s, T };
  }

  // [사용자 피드백] "키 표시가 혼란스럽고 어떻게 하는지 모르겠다" → 상황에 맞춰 '지금 누를 키' 하나만 알려 줌
  //  k: 키 이름들, t: 짧은 설명, now: 지금이 바로 누를 때(반짝임)
  function coach(T, s) {
    if (!T || T.done || s.phase !== 'play') return null;
    const me = s.players[0], bot = s.players[1], b = s.ball, has = b.holder === 0, rim = BB.Sim.rimX(1);
    const near = Math.abs(bot.x - me.x);
    const shotTip = () => {
      // 보고 손을 떼기까지 걸리는 시간(약 0.12초)만큼 미리 '지금!'을 띄움
      const pred = me.marker + 0.12 / C.gaugeFill;
      return pred > C.greenCenter - (me.greenHalf || C.perfectHalf) ? /* 초록에 들어온 뒤에도, 지나간 뒤에도 떼는 것이 맞다 */ { k: ['↑'], t: '지금 손 떼기!', now: true, up: true } : { k: ['↑'], t: '누른 채로… 게이지가 초록에 닿으면 떼기', hold: true };
    };
    switch (T.L.id) {
      case 'dash': return me.dashCD > 0 ? { k: [], t: '대시 충전 중… 잠깐만' } : { k: ['→', '→'], t: '같은 방향키를 빠르게 두 번', now: true };
      case 'shot': if (!has) return { k: [], t: '공이 다시 올 때까지 기다리기' }; return me.charging ? shotTip() : { k: ['↑'], t: '꾹 누르기 (뛰어오르며 게이지가 차요)', now: true };
      case 'dunk': if (!has) return { k: [], t: '잠깐 기다리기' }; return rim - me.x > C.dunkRange - 0.1 ? { k: ['→'], t: '골대 쪽으로 달리기' } : me.dunk ? { k: ['↑'], t: '꽂을 때까지 꾹!', now: true } : { k: ['↑'], t: '지금 꾹 눌러 덩크!', now: true };
      case 'oop': {
        if (me.oop) return { k: [], t: '공중에서 잡아 내리꽂아요!' };
        if (!has) return { k: [], t: '잠깐 기다리기' };
        const d0 = rim - me.x;
        if (me.dashT > 0) return me.facing > 0 && d0 > C.dunkRange && d0 <= C.oopMax ? { k: ['↑'], t: '지금 ↑!', now: true } : { k: ['→'], t: '골대 쪽으로' };
        if (d0 < 2.6) return { k: ['←'], t: '조금 물러나서 대시할 거리 만들기' };
        if (d0 > C.oopMax + 1) return { k: ['→'], t: '골대 쪽으로 달리기' };
        return me.dashCD > 0 ? { k: [], t: '대시 충전 중…' } : { k: ['→', '→'], t: '대시하고 바로 ↑', now: true };
      }
      case 'fake':
        if (!has) return { k: [], t: '잠깐 기다리기' };
        if (me.charging) return shotTip();
        if (T.fakeAt >= 0 && s.tick - T.fakeAt < 100 && !bot.onGround) return { k: ['↑'], t: '수비가 떴다! 지금 슛', now: true };
        if (me.act === 'fake' || (T.fakeAt >= 0 && s.tick - T.fakeAt < 40)) return { k: [], t: '수비가 뛰는지 보기…' };
        return { k: ['↓'], t: '슛하는 척(페이크)', now: true };
      case 'xover': {
        if (!has) return { k: [], t: '잠깐 기다리기' };
        if (me.xoverCD > 0) return { k: ['←', '→'], t: '다시 한쪽으로 달리기' };
        const run = Math.sign(me.vx), follow = Math.sign(bot.vx) === run && Math.abs(bot.vx) > C.runSpeed * 0.55 && near < C.ankleBreakRange;
        if (Math.abs(me.vx) < 1) return { k: ['←'], t: '한쪽으로 쭉 달리기 (수비가 따라와요)' };
        if (follow) return { k: [run > 0 ? '←' : '→'], t: '지금 반대로 꺾기!', now: true };
        return { k: [run > 0 ? '→' : '←'], t: '계속 달려서 수비가 따라오게' };
      }
      case 'evade': {
        if (!has) return { k: [], t: '잠깐 기다리기' };
        const soon = bot.stealCD === 0 && near < C.stealRange && T.botT % 50 >= 36;
        return soon ? { k: [me.facing > 0 ? '←' : '→'], t: '손이 온다! 지금 꺾기', now: true } : { k: ['←', '→'], t: '공 들고 움직이며 수비 손 보기' };
      }
      case 'steal': {
        if (b.holder !== 1) return { k: [], t: '잠깐 기다리기' };
        const spot = bot.x + (bot.facing || 1) * 0.6; // 공은 상대가 보는 쪽에 있다
        if (Math.abs(me.x - spot) > 0.3) return { k: [me.x < spot ? '→' : '←'], t: '상대 바로 앞까지 가기' };
        if (me.stealCD > 0) return { k: [], t: '손 다시 뻗을 준비 중…' };
        if (bot.xoverT > 0 || Math.abs(bot.vx) > 0.5) return { k: [], t: '상대가 움직이는 중… 멈추면 X' };
        return { k: ['X'], t: '지금 스틸!', now: true };
      }
      case 'block': {
        if (b.holder !== 1) return { k: [], t: '잠깐 기다리기' };
        if (!bot.onGround && bot.vy > 2 && me.onGround) return { k: ['↑'], t: '지금 점프!', now: true };
        if (near > 0.75 && bot.onGround) return { k: [me.x < bot.x ? '→' : '←'], t: '상대 바로 앞에 붙기' };
        return { k: ['↑'], t: '상대가 뛰는 순간 같이 ↑ (기다리기)' };
      }
      case 'hands': {
        if (b.holder !== 1) return { k: [], t: '잠깐 기다리기' };
        if (me.x > bot.x) return { k: ['←'], t: '상대 앞(왼쪽)으로 돌아가기' };
        if (bot.x - me.x > C.guardRange - 0.2) return { k: ['→'], t: '상대 바로 앞까지 붙기' };
        return me.hands ? { k: ['↓'], t: '좋아요! 그대로 꾹 누르고 있기', hold: true } : { k: ['↓'], t: '꾹 눌러서 손 들기!', now: true };
      }
      case 'set': if (!has) return { k: [], t: '공이 다시 올 때까지 기다리기' }; return me.charging ? Object.assign(shotTip(), { k: ['X'] }) : { k: ['X'], t: '꾹 누르기 (제자리에서 게이지가 차요)', now: true };
      case 'three': if (!has) return { k: [], t: '공이 다시 올 때까지 기다리기' }; return me.charging ? shotTip() : { k: ['↑'], t: '3점 라인 밖에서 꾹', now: true };
      case 'bank': {
        if (!has) return { k: [], t: '공이 다시 올 때까지 기다리기' };
        if (!me.charging) return { k: ['↑'], t: '꾹 눌러 점프슛', now: true };
        const tip = shotTip();
        return tip.now ? { k: ['↓'], t: '↓ 누르면서 ↑ 떼기!', now: true } : { k: ['↑', '↓'], t: '↑ 누른 채, 뗄 때 ↓도 누르고 있기', hold: true };
      }
      case 'fade': if (!has) return { k: [], t: '공이 다시 올 때까지 기다리기' }; return me.charging ? shotTip() : { k: ['←', '↑'], t: '← 누른 채 ↑ (뒤로 물러나며 슛)', now: true };
      case 'floater': {
        if (!has) return { k: [], t: '잠깐 기다리기' };
        const d0 = rim - me.x;
        if (d0 > C.floaterMax) return { k: ['→'], t: '골대 쪽으로 달리기' };
        if (d0 > C.dunkRange) return Math.abs(me.vx) > C.runSpeed * 0.5 ? { k: ['X'], t: '달리면서 지금 X!', now: true } : { k: ['→'], t: '→로 달리면서 X를 눌러야 해요' };
        return { k: ['←'], t: '너무 가까워요. 조금 물러나서 다시' };
      }
      case 'clutch': {
        if (!has) return { k: [], t: '잠깐 기다리기' };
        if (me.dunk && !me.onGround) return { k: ['↑', '↓'], t: '↑ 누른 채 지금 ↓!', now: true };
        if (me.act === 'clutch') return { k: [], t: '반대 손으로…' };
        return rim - me.x > C.dunkRange - 0.1 ? { k: ['→'], t: '골밑까지 달리기' } : { k: ['↑'], t: '꾹 눌러 덩크 점프!', now: true };
      }
      case 'euro': {
        if (!has) return { k: [], t: '잠깐 기다리기' };
        const d0 = rim - me.x;
        if (me.act === 'euro' || T.euroAt >= 0) return d0 <= C.dunkRange ? { k: ['↑'], t: '지금 마무리!', now: true } : { k: ['→'], t: '비켜 갔어요! 골대로' };
        if (me.dashT > 0) return me.facing > 0 ? { k: ['↓'], t: '지금 ↓ 유로 스텝!', now: true } : { k: ['→'], t: '골대 쪽으로' };
        if (d0 < 3.2) return { k: ['←'], t: '조금 물러나서 대시할 거리 만들기' };
        return me.dashCD > 0 ? { k: [], t: '대시 충전 중…' } : { k: ['→', '→'], t: '골대 쪽으로 대시', now: d0 < 5.6 };
      }
      case 'item': return me.itemM >= 1 ? { k: ['C'], t: '아이템 쓰기!', now: true } : { k: [], t: '아이템 충전 중…' };
      case 'super': return me.superM >= 1 ? { k: ['Z'], t: '특수기 쓰기!', now: true } : { k: [], t: '게이지 충전 중…' };
    }
    return null;
  }
  BB.Train = { LESSONS, CATS, begin, update, bot, load, all, REWARD, prepareDemo, demoState, coach };
})();

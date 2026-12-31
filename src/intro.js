// 바로 한 판: 처음 온 사람이 30초 안에 이동 → 슛 → 스틸을 한 번씩 해 보고, 이어서 진짜 경기(입문)로 들어간다
// [사용자 요청 2026-12-23] "처음 온 사람에게는 소식 대신 '바로 한 판'을 가장 크게, 30초 안에 이동·슛·스틸을 해 보게"
//  - 단계마다 최대 10초. 못 해도 다음으로 넘어간다(막히는 사람이 없게)
//  - 연습이라 슛·스틸이 잘 되게 해 둔다(stats). 진짜 경기에는 영향 없음
window.BB = window.BB || {};
(function () {
  const C = BB.CONFIG, B = BB.BTN, LIMIT = 10;
  const STEPS = [
    { name: '이동', how: '골대 쪽으로 달려 보세요' },
    { name: '슛', how: '꾹 누르고 있다가 초록 칸에서 손을 떼세요' },
    { name: '스틸', how: '상대 앞에 붙어서 공을 쳐내세요' },
  ];
  const STATS = [{ shot: 1.7, steal: 2 }, {}];
  function place(T, s) {
    const me = s.players[0], op = s.players[1], b = s.ball, k = T.step;
    for (const p of s.players) Object.assign(p, { y: 0, vx: 0, vy: 0, onGround: true, act: 'idle', actT: 0, charging: 0, dunk: false, oop: false, dashT: 0, stealCD: 0, readN: 0, superM: 0 });
    me.facing = 1; op.facing = -1;
    if (k === 0) { me.x = 2.6; op.x = C.courtW - 0.7; }
    if (k === 1) { me.x = Math.max(6.2, Math.min(7.6, me.x)); op.x = 1.2; }
    if (k === 2) { me.x = 4.4; op.x = 6.6; }
    const h = k === 2 ? 1 : 0;
    Object.assign(b, { holder: h, state: 'held', x: s.players[h].x, y: 0.6, vx: 0, vy: 0, shooter: -1, noScore: false, sure: false, dunk: false, lock: [0, 0] });
    s.phase = 'play'; s.phaseT = 0; s.clock = C.matchTime; s.freezeT = 0; T.wait = -1;
  }
  function begin(s) { const T = { step: 0, at: 0, wait: -1, ok: [], msg: '', end: false }; place(T, s); return T; }
  function next(T, s, ok) { T.ok.push(ok); T.step++; T.at = 0; T.msg = ''; if (T.step >= STEPS.length) { T.end = true; T.at = 0; } else place(T, s); }
  function update(T, s) {
    s.clock = C.matchTime; T.at += C.dt;
    if (T.end) return;
    const me = s.players[0];
    if (T.wait > 0 && --T.wait === 0) { if (T.good) next(T, s, true); else place(T, s); return; }
    if (T.at > LIMIT && !(T.wait > 0 && T.good)) { next(T, s, false); return; }
    if (T.step === 0 && me.x > 6.2 && T.wait < 0) { T.msg = '좋아요!'; T.good = true; T.wait = 24; }
    for (const e of s.events) {
      if (T.step === 1 && e.type === 'score' && e.team === 0) { T.msg = '골인!'; T.good = true; T.wait = 55; }
      if (T.step === 1 && e.type === 'shot' && e.who === 0) { T.msg = e.touch === 'floater' ? '달리지 말고, 멈춰서 꾹 눌러요' : e.grade === 'perfect' ? '딱 맞았어요!' : e.grade === 'early' ? '조금 빨랐어요. 초록까지 기다려요' : '조금 늦었어요. 초록에서 떼요'; if (T.wait < 0) { T.good = false; T.wait = 125; } }
      if (T.step === 2 && e.type === 'steal' && e.who === 0) { T.msg = '스틸 성공!'; T.good = true; T.wait = 45; }
      if (T.step === 2 && e.type === 'reach' && e.who === 0) T.msg = e.beat ? '다시 한 번! 공이 있는 앞쪽에서' : '조금 더 가까이!';
    }
  }
  function bot(T, s) { // 상대는 거의 가만히. 스틸 단계에서는 천천히 걸어온다
    if (T.step !== 2 || s.ball.holder !== 1) return 0;
    return s.players[1].x > 6.0 ? B.L : 0;
  }
  function coach(T, s) {
    const me = s.players[0], op = s.players[1];
    if (T.end) return null;
    if (T.wait > 0 && T.good) return { k: [], t: T.msg, now: true };
    if (T.step === 0) return { k: ['→'], t: '오른쪽 골대로!', now: true };
    if (T.step === 1) {
      if (me.charging) { const go = me.marker >= C.greenCenter - 0.12 / C.gaugeFill; return { k: ['↑'], t: go ? '지금 손 떼기!' : '계속 누르고 있기', now: go }; }
      return s.ball.holder === 0 ? { k: ['↑'], t: '꾹 눌러요', now: true } : { k: [], t: T.msg || '…' };
    }
    const near = Math.abs(op.x - me.x) < C.stealRange - 0.05;
    return near ? { k: ['X'], t: '지금!', now: true } : { k: [op.x < me.x ? '←' : '→'], t: '상대 앞으로' };
  }
  BB.Intro = { STEPS, STATS, begin, update, bot, coach };
})();

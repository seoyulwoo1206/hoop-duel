// 게임 흐름: 메뉴 → 경기 → 결과. 60Hz 고정 스텝 루프.
// 경기 한 판은 "두 선수의 입력을 어디서 가져오는가"만 다르다:
//   솔로 = [키보드, AI], 로컬 2인 = [키보드1, 키보드2], (다음 단계) 온라인 = [내 키보드, 네트워크]
window.BB = window.BB || {};
(function () {
  const C = BB.CONFIG;
  const canvas = document.getElementById('game');
  const R = BB.Render.makeRenderer(canvas);
  const $ = (id) => document.getElementById(id);

  const app = {
    screen: 'menu', mode: null, style: 'slasher', state: null, ai: null,
    debug: false, paused: false, acc: 0, last: 0, view: null,
  };

  // ── 경기 시작 ──
  function startMatch(mode, style) {
    app.mode = mode; app.style = style || app.style;
    const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    const mine = app.superKind || 'meteor';
    const other = mode === 'solo' ? BB.AI_STYLES[app.style].superKind : (mine === 'thunder' ? 'meteor' : 'thunder');
    app.state = BB.Sim.createMatch({ seed, supers: [mine, other] });
    app.ai = mode === 'solo' ? BB.AI.createAI(1, app.style, seed + 99, app.level) : null;
    const st = BB.AI_STYLES[app.style];
    const lvName = (BB.AI_LEVELS[app.level] || BB.AI_LEVELS.easy).name;
    app.view = {
      debug: app.debug,
      names: mode === 'solo' ? ['나', `${st.name} · ${lvName}`] : ['1P', '2P'],
      superKeys: mode === 'solo' ? ['Z', ''] : ['V', 'K'],
      looks: (() => {
        const mine = app.char || 'jun';
        let other = mode === 'solo' ? R.LOOKS[app.style] : 'dre';
        if (other === mine) other = R.ROSTER[(R.ROSTER.indexOf(mine) + 3) % R.ROSTER.length]; // 같은 얼굴끼리 붙지 않게
        return [mine, other];
      })(),
      ring: mode === 'solo' ? ['#7dff8a', null] : [R.TEAMS[0].glow, R.TEAMS[1].glow],
      keys: mode === 'solo' ? [[['↑', '슛'], ['X', '스틸'], ['Z', '특수기']], [['←→', '이동'], ['←←', '대시'], ['↓', '페이크']]] : null,
      paused: false,
    };
    R.reset(); BB.Input.clear();
    app.screen = 'match'; app.paused = false;
    showOnly(null);
    $('hint').textContent = mode === 'solo'
      ? '↓ 펌프 페이크 / 블록 점프 · Esc 일시정지 · F2 판정 표시 · F3 조작감 조절 · M 소리'
      : '1P: WASD · B 슛/스틸 · V 슈퍼 · 왼Shift 대시    2P: 방향키 · L 슛/스틸 · K 슈퍼 · 오른Shift 대시    Esc 일시정지';
    BB.Audio.ensure();
  }

  function inputs() {
    const s = app.state;
    if (app.mode === 'solo') return [BB.Input.solo(), BB.AI.think(app.ai, s)];
    return [BB.Input.p1(), BB.Input.p2()];
  }

  // ── 루프 ──
  function frame(now) {
    requestAnimationFrame(frame);
    const dtReal = Math.min(0.1, (now - (app.last || now)) / 1000);
    app.last = now;
    if (app.screen === 'match' && !app.paused) {
      app.acc += dtReal;
      let n = 0;
      while (app.acc >= C.dt && n < 5) {
        BB.Sim.step(app.state, inputs());
        R.onEvents(app.state, app.state.events);
        BB.Audio.onEvents(app.state.events);
        app.acc -= C.dt; n++;
      }
      if (n === 5) app.acc = 0;
      if (app.state.phase === 'over' && app.state.phaseT > 1.6) showResult();
    }
    if (app.state) { app.view.debug = app.debug; app.view.paused = app.paused; R.draw(app.state, app.view); }
    else R.drawIdle();
  }

  // ── 화면 전환 ──
  function showOnly(id) {
    for (const el of document.querySelectorAll('.overlay')) el.classList.toggle('hidden', el.id !== id);
  }
  function showResult() {
    if (app.screen === 'result') return;
    app.screen = 'result';
    const s = app.state;
    const win = s.winner;
    const title = app.mode === 'solo' ? (win === 0 ? '승리!' : '패배') : `${win === 0 ? '1P' : '2P'} 승리!`;
    $('resultTitle').textContent = title;
    $('resultScore').textContent = `${s.score[0]} : ${s.score[1]}`;
    showOnly('result');
  }
  function togglePause() {
    if (app.screen !== 'match') return;
    app.paused = !app.paused;
    showOnly(app.paused ? 'pause' : null);
    BB.Input.clear();
  }
  function toMenu() { app.screen = 'menu'; app.state = null; showOnly('menu'); }

  // ── 버튼 ──
  document.querySelectorAll('[data-style]').forEach((b) => b.addEventListener('click', () => startMatch('solo', b.dataset.style)));
  $('btnLocal2').addEventListener('click', () => startMatch('local2'));
  $('btnResume').addEventListener('click', togglePause);
  $('btnRestart').addEventListener('click', () => startMatch(app.mode, app.style));
  $('btnMenu').addEventListener('click', toMenu);
  $('btnAgain').addEventListener('click', () => startMatch(app.mode, app.style));
  $('btnMenu2').addEventListener('click', toMenu);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || e.code === 'KeyP') { if (app.screen === 'match') togglePause(); else if (app.screen === 'result') toMenu(); }
    if (e.code === 'F2') { e.preventDefault(); app.debug = !app.debug; }
    if (e.code === 'F3') { e.preventDefault(); $('tuning').classList.toggle('hidden'); }
    if (e.code === 'KeyM') BB.Audio.toggle();
    if ((e.code === 'Enter' || e.code === 'KeyR') && app.screen === 'result') startMatch(app.mode, app.style);
    if (e.code === 'Enter' && app.screen === 'menu') startMatch('solo', app.style);
  });

  // ── 튜닝 패널 (F3) : 조작감 피드백을 바로 시험해 보기 위한 개발용 ──
  const TUNE = [
    ['runSpeed', '달리기 속도', 1.5, 7, 0.1],
    ['jumpV', '점프 초속', 4, 10, 0.1],
    ['gravity', '중력', 6, 30, 0.2],
    ['gaugeFill', '게이지 차는 시간(초)', 0.25, 1.5, 0.05],
    ['greenCenter', '초록 띠 위치', 0.3, 0.95, 0.01],
    ['perfectHalf', '초록 띠 반폭', 0.02, 0.2, 0.005],
    ['goodProbNear', '초록 옆 성공률(가까이)', 0, 1, 0.05],
    ['goodProbFar', '초록 옆 성공률(멀리)', 0, 1, 0.05],
    ['okProbNear', '노랑 성공률(가까이)', 0, 1, 0.05],
    ['threeDist', '3점 거리(m)', 1.5, 5, 0.05],
    ['dunkRange', '덩크 거리(m)', 0.6, 3, 0.05],
    ['dashSpeed', '대시 속도', 3, 14, 0.25],
    ['stealRange', '스틸 거리(m)', 0.4, 1.6, 0.05],
    ['stealFront', '스틸 성공률(정면)', 0.1, 1, 0.05],
    ['stunTime', '스틸 당한 경직(초)', 0, 1.5, 0.05],
  ];
  const DEFAULTS = Object.assign({}, C);
  const box = $('tuneRows');
  for (const [key, label, min, max, stepv] of TUNE) {
    const row = document.createElement('label');
    row.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" step="${stepv}" value="${C[key]}"><b>${C[key]}</b>`;
    const inp = row.querySelector('input'), out = row.querySelector('b');
    inp.addEventListener('input', () => { C[key] = parseFloat(inp.value); out.textContent = inp.value; if (key === 'threeDist') R.rebuild(); });
    box.appendChild(row);
  }
  $('tuneReset').addEventListener('click', () => { Object.assign(C, DEFAULTS); location.reload(); });
  $('tuneCopy').addEventListener('click', () => {
    const o = {}; for (const [k] of TUNE) o[k] = C[k];
    const text = JSON.stringify(o, null, 1);
    navigator.clipboard && navigator.clipboard.writeText(text);
    $('tuneOut').textContent = text;
  });

  // 화면 위 버튼(일시정지·소리)
  $('btnPause').addEventListener('click', (e) => { e.currentTarget.blur(); togglePause(); });
  $('btnSound').addEventListener('click', (e) => { e.currentTarget.blur(); BB.Audio.toggle(); e.currentTarget.classList.toggle('off', BB.Audio.muted); });
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyM') $('btnSound').classList.toggle('off', BB.Audio.muted); });

  // 내 특수기 선택 (이 브라우저에만 기억)
  try { app.superKind = localStorage.getItem('hd_super') || 'meteor'; } catch (e) { app.superKind = 'meteor'; }
  const markSuper = () => document.querySelectorAll('[data-super]').forEach((b) => b.classList.toggle('on', b.dataset.super === app.superKind));
  document.querySelectorAll('[data-super]').forEach((b) => b.addEventListener('click', () => {
    app.superKind = b.dataset.super; markSuper();
    try { localStorage.setItem('hd_super', app.superKind); } catch (e) { /* 저장 못 해도 진행 */ }
  }));
  markSuper();
  // 내 선수 선택
  const charRow = $('charRow');
  for (const key of R.ROSTER) {
    const b = document.createElement('button'); b.className = 'ch'; b.dataset.char = key; b.title = R.CHARS[key].name;
    b.innerHTML = `<canvas width="220" height="106" data-look="${key}" data-team="0"></canvas><span>${R.CHARS[key].name}</span>`;
    charRow.appendChild(b);
  }
  try { app.char = localStorage.getItem('hd_char') || 'jun'; } catch (e) { app.char = 'jun'; }
  if (!R.CHARS[app.char]) app.char = 'jun';
  const markChar = () => document.querySelectorAll('[data-char]').forEach((b) => b.classList.toggle('on', b.dataset.char === app.char));
  document.querySelectorAll('[data-char]').forEach((b) => b.addEventListener('click', () => {
    app.char = b.dataset.char; markChar();
    try { localStorage.setItem('hd_char', app.char); } catch (e) { /* 저장 못 해도 진행 */ }
  }));
  markChar();
  // AI 난이도 (기본: 쉬움)
  try { app.level = localStorage.getItem('hd_level') || 'easy'; } catch (e) { app.level = 'easy'; }
  const markLevel = () => document.querySelectorAll('[data-level]').forEach((b) => b.classList.toggle('on', b.dataset.level === app.level));
  document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => {
    app.level = b.dataset.level; markLevel();
    try { localStorage.setItem('hd_level', app.level); } catch (e) { /* 저장 못 해도 진행 */ }
  }));
  markLevel();

  // 웹 글꼴이 늦게 오면 배경(글자 포함)을 다시 그림
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => R.rebuild());

  // 메뉴 카드 초상화
  document.querySelectorAll('canvas[data-look]').forEach((cv) => R.drawPortrait(cv, cv.dataset.look, +cv.dataset.team));

  // 개발용: ?demo=스타일&ff=초 → AI끼리 경기를 시작해 그 시점까지 빨리 감기 (화면 확인용)
  const qs = new URLSearchParams(location.search);
  if (qs.has('demo')) {
    window.addEventListener('error', (e) => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;bottom:0;background:#c00;color:#fff;font:14px monospace;z-index:99;padding:4px'; d.textContent = 'ERROR: ' + e.message + ' @' + e.lineno; document.body.appendChild(d); });
    app.superKind = qs.get('super') || BB.AI_STYLES[qs.get('p1') || 'slasher'].superKind;
    if (qs.get('char')) app.char = qs.get('char');
    startMatch('solo', qs.get('demo') || 'slasher');
    if (qs.get('charge')) app.state.players.forEach((p) => { p.superM = 1; });
    const ai0 = BB.AI.createAI(0, qs.get('p1') || 'slasher', 4242);
    const ff = parseFloat(qs.get('ff') || '0');
    BB.Input.solo = () => BB.AI.think(ai0, app.state);
    for (let t = 0; t < ff; t += C.dt) { BB.Sim.step(app.state, inputs()); R.onEvents(app.state, app.state.events); if (app.state.phase === 'over') break; }
    // 동작 확인용 장면
    const scene = qs.get('scene');
    if (scene) {
      const s = app.state, [a, b] = s.players, ball = s.ball;
      s.phase = 'play'; s.phaseT = 0;
      const hold = (i) => { ball.holder = i; ball.state = 'held'; };
      if (scene === 'shoot') { Object.assign(a, { x: 6.6, y: 0.9, vy: 1.5, onGround: false, act: 'jump', charging: 1, marker: 0.55, facing: 1 }); hold(0); Object.assign(b, { x: 8.0, facing: -1 }); }
      if (scene === 'set') { Object.assign(a, { x: 6.6, act: 'charge', charging: 2, marker: 0.7, facing: 1 }); hold(0); Object.assign(b, { x: 7.6, facing: -1 }); }
      if (scene === 'dribble') { Object.assign(a, { x: 5.2, vx: 3.2, act: 'run', facing: 1 }); hold(0); Object.assign(b, { x: 7.2, facing: -1, vx: -1 }); }
      if (scene === 'hang') { Object.assign(a, { x: C.courtW - C.rimInset - 0.3, y: C.rimY + 0.1 - C.playerH, act: 'hang', actT: 10, onGround: false, facing: 1 }); Object.assign(ball, { holder: -1, state: 'flight', x: C.courtW - C.rimInset, y: C.rimY - 0.3, vx: 0, vy: -3 }); Object.assign(b, { x: 8.0, facing: 1 }); }
      if (scene === 'stun') { Object.assign(a, { x: 6.0, act: 'whiff', actT: 20, facing: 1 }); Object.assign(b, { x: 6.6, act: 'stun', actT: 30, facing: -1 }); Object.assign(ball, { holder: -1, state: 'loose', x: 7.5, y: 1.0, vx: 3, vy: 2 }); }
      if (scene === 'block') { Object.assign(a, { x: 6.6, y: 1.0, vy: 0.5, onGround: false, act: 'jump', charging: 1, marker: 0.4, facing: 1 }); hold(0); Object.assign(b, { x: 7.1, y: 1.1, vy: 0.5, onGround: false, act: 'jump', facing: -1 }); }
      if (scene === 'super') { Object.assign(a, { x: 7.5, y: 1.4, vy: 2, onGround: false, act: 'super', facing: 1 }); hold(0); Object.assign(b, { x: 6.0, facing: 1 }); }
      // 첫 프레임 위치 맞추기(시뮬레이션 진행 없이 공 위치만)
      if (ball.state === 'held') { const p = s.players[ball.holder]; const H = C.playerH; if (p.charging || p.act === 'super') { ball.x = p.x + p.facing * 0.18; ball.y = p.y + H + 0.12; } else { ball.x = p.x + p.facing * 0.34; ball.y = 0.6; } }
      R.reset();
      if (qs.get('anim')) { const f = R._fx; f.anim[0].phase = 1.2; f.anim[0].superT = 0.35; }
      // 특수기 컷인 확인: 공을 든 1P가 특수기를 쓰고 cf프레임 진행
      if (scene === 'cutin') {
        Object.assign(a, { x: 5.0, facing: 1 }); Object.assign(b, { x: 6.8, facing: -1 }); hold(0); a.superM = 1; a.prevBtn = 0;
        BB.Sim.step(s, [BB.BTN.SUP, 0]); R.onEvents(s, s.events);
        for (let k = 0; k < +(qs.get('cf') || 20); k++) { BB.Sim.step(s, [0, 0]); R.onEvents(s, s.events); }
      }
    }
    if (qs.has('freeze')) app.paused = true;
    if (qs.has('dump')) setTimeout(() => { const pre = document.createElement('pre'); pre.id = 'dump'; pre.style.cssText = 'position:fixed;left:0;top:0;width:100%;white-space:pre-wrap;word-break:break-all;font:11px monospace;background:#fff;color:#000;z-index:99;margin:0'; pre.textContent = JSON.stringify({ players: app.state.players, ball: app.state.ball, phase: app.state.phase, anim: R._fx && R._fx.anim }); document.body.appendChild(pre); }, 300);
  } else showOnly('menu');
  requestAnimationFrame(frame);
  BB.App = app; // 디버그용
})();

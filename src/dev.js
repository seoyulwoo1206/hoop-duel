// 개발용 화면 확인 도구: ?demo=상대스타일&p1=내AI스타일&ff=초&scene=장면&freeze
//  AI끼리 경기를 그 시점까지 빨리 감거나, 특정 동작 장면을 세워 놓고 화면을 캡처할 때 쓴다(일반 플레이에는 영향 없음).
window.BB = window.BB || {};
(function () {
  function run(qs, ctx) {
    const { app, R, startMatch, inputs } = ctx;
    const C = BB.CONFIG;
    window.addEventListener('error', (e) => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;bottom:0;background:#c00;color:#fff;font:14px monospace;z-index:99;padding:4px'; d.textContent = 'ERROR: ' + e.message + ' @' + e.lineno; document.body.appendChild(d); });
    const style = qs.get('demo') || 'slasher', p1 = qs.get('p1') || 'slasher';
    const mySuper = qs.get('super') || BB.AI_STYLES[p1].superKind;
    startMatch({ mode: 'solo', style, level: qs.get('level') || 'hard', seed: +(qs.get('seed') || 777),
      supers: [mySuper, BB.AI_STYLES[style].superKind], looks: [qs.get('char') || 'jun', R.LOOKS[style]],
      names: ['나', BB.AI_STYLES[style].name] });
    if (qs.get('charge')) app.state.players.forEach((p) => { p.superM = 1; });
    const ai0 = BB.AI.createAI(0, p1, 4242, 'hard');
    BB.Input.solo = () => BB.AI.think(ai0, app.state);
    const ff = parseFloat(qs.get('ff') || '0');
    for (let t = 0; t < ff; t += C.dt) { BB.Sim.step(app.state, inputs()); R.onEvents(app.state, app.state.events); if (app.state.phase === 'over') break; }
    const scene = qs.get('scene');
    if (scene) {
      const s = app.state, [a, b] = s.players, ball = s.ball;
      s.phase = 'play'; s.phaseT = 0;
      const hold = (i) => { ball.holder = i; ball.state = 'held'; };
      if (scene === 'shoot') { Object.assign(a, { x: 6.6, y: 0.9, vy: 1.5, onGround: false, act: 'jump', charging: 1, marker: 0.55, facing: 1 }); hold(0); Object.assign(b, { x: 8.0, facing: -1 }); }
      if (scene === 'dribble') { Object.assign(a, { x: 5.2, vx: 3.2, act: 'run', facing: 1 }); hold(0); Object.assign(b, { x: 7.2, facing: -1, vx: -1 }); }
      if (scene === 'stun') { Object.assign(a, { x: 6.0, act: 'whiff', actT: 20, facing: 1 }); Object.assign(b, { x: 6.6, act: 'stun', actT: 30, facing: -1 }); Object.assign(ball, { holder: -1, state: 'loose', x: 7.5, y: 1.0, vx: 3, vy: 2 }); }
      if (ball.state === 'held') { const p = s.players[ball.holder]; if (p.charging) { ball.x = p.x + p.facing * 0.18; ball.y = p.y + C.playerH + 0.12; } else { ball.x = p.x + p.facing * 0.34; ball.y = 0.6; } }
      R.reset();
      if (qs.get('anim')) { R._fx.anim[0].phase = 1.2; }
      if (scene === 'cutin') {
        Object.assign(a, { x: 5.0, facing: 1 }); Object.assign(b, { x: 6.8, facing: -1 }); hold(0); a.superM = 1; a.prevBtn = 0;
        BB.Sim.step(s, [BB.BTN.SUP, 0]); R.onEvents(s, s.events);
        for (let k = 0; k < +(qs.get('cf') || 20); k++) { BB.Sim.step(s, [0, 0]); R.onEvents(s, s.events); }
      }
    }
    if (qs.has('freeze')) app.paused = true;
  }
  BB.Dev = { run };
})();

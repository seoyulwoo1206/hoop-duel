// 키보드 → 버튼 비트. 시뮬레이션은 이 비트만 받는다(온라인 대전에서는 이 비트를 주고받는다).
window.BB = window.BB || {};
(function () {
  const B = BB.BTN;
  const down = new Set();

  // 1인 경기: 방향키·WASD 둘 다 사용, X/J = 슛·스틸, Z/K = 슈퍼, Shift = 대시
  const SOLO = {
    ArrowLeft: B.L, KeyA: B.L, ArrowRight: B.R, KeyD: B.R,
    ArrowUp: B.UP, KeyW: B.UP, ArrowDown: B.DOWN, KeyS: B.DOWN,
    KeyX: B.ACT, KeyJ: B.ACT, KeyZ: B.SUP, KeyK: B.SUP,
    ShiftLeft: B.DASH, ShiftRight: B.DASH, KeyC: B.ITEM,
  };
  // 2인(한 키보드): 원본 2P 배치와 같게
  const P1 = { KeyA: B.L, KeyD: B.R, KeyW: B.UP, KeyS: B.DOWN, KeyB: B.ACT, KeyV: B.SUP, ShiftLeft: B.DASH, KeyC: B.ITEM };
  const P2 = { ArrowLeft: B.L, ArrowRight: B.R, ArrowUp: B.UP, ArrowDown: B.DOWN, KeyL: B.ACT, KeyK: B.SUP, ShiftRight: B.DASH, KeyJ: B.ITEM };

  const GAME_KEYS = new Set([...Object.keys(SOLO), ...Object.keys(P1), ...Object.keys(P2), 'Space']);

  window.addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.code) && !(e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range')) e.preventDefault();
    down.add(e.code);
  });
  window.addEventListener('keyup', (e) => { down.delete(e.code); });
  window.addEventListener('blur', () => down.clear());

  function read(map) { let v = 0; for (const code of down) if (map[code]) v |= map[code]; return v; }

  BB.Input = {
    solo: () => read(SOLO) | (BB.Touch ? BB.Touch.bits() : 0), // 화면 단추(touch.js)도 같은 비트로 들어온다
    p1: () => read(P1),
    p2: () => read(P2),
    isDown: (code) => down.has(code),
    clear: () => { down.clear(); if (BB.Touch) BB.Touch.clear(); },
  };
})();

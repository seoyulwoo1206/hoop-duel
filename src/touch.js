// 터치 조작: 화면 단추를 키보드와 똑같은 버튼 비트(BB.BTN)로 바꾼다 → 시뮬레이션·온라인·하이라이트는 키보드와 구별하지 못한다.
// [사용자 요청 2026-12-23] "왼쪽은 이동(두 번 밀면 대시), 오른쪽은 슛·액션·특수기·아이템. 점프슛은 누르고 있다가 놓는 방식 그대로"
//  - 왼쪽 패드: 엄지를 댄 곳이 가운데가 된다. 옆으로 밀면 이동, 아래로 당기면 ↓(페이크·손 들기·유로 스텝·더블 클러치), 비스듬히 당기면 둘 다
//  - 위로 밀면 ↑(슛·점프): 오른쪽 슛 단추와 똑같이 밀고 있다가 놓으면 슛. [사용자 요청 2026-12-24] "위로 방향키도 있어야 할 거 같기도"
//    옆으로만 밀 때 실수로 슛이 나가지 않게 켜질 때는 32px, 꺼질 때는 18px(경계에서 떨려 슛이 일찍 나가는 것도 막음)
//  - 두 번 밀기: 손을 떼거나 가운데로 돌아왔다가 같은 쪽으로 다시 밀면 대시(키보드보다 조금 넉넉하게 0.35초)
//  - 단추는 경기장 양옆 빈자리에 놓아 선수·점수판을 가리지 않는다(index.html의 body.touch 규칙)
window.BB = window.BB || {};
(function () {
  const B = BB.BTN, q = new URLSearchParams(location.search);
  const coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  BB.touch = q.has('touch') ? q.get('touch') !== '0' : coarse;
  // 휴대폰(작은 터치 화면)은 3D 화질과 받는 양을 줄인다. ?lite=1/0 으로 바꿔 볼 수 있음
  BB.lite = q.has('lite') ? q.get('lite') !== '0' : BB.touch && Math.min(screen.width, screen.height) < 600;
  // 화면에 적는 키 이름: 터치일 때는 단추 이름으로
  const NAME = { '↑': '슛', X: '제자리·스틸', Z: '특수', C: '템', '←': '◀', '→': '▶', '↓': '▼' };
  // 설명 글 안의 키도 단추 이름으로: ↑ → [슛], X → [제자리] 또는 [스틸](공이 있으면 제자리, 없으면 스틸. 둘째 값으로 고름) …
  //  '하고 나서'라는 뜻의 화살표(낱말 → 낱말)는 단추가 아니므로 그대로 둔다. 바뀐 이름에 맞게 을/를 같은 조사도 고친다
  const THEN = '\u0001', JOSA = { 를: '을', 가: '이', 로: '으로', 는: '은', 와: '과' };
  BB.keyText = (t, act) => (!BB.touch || !t ? t : String(t).replace(act === '스틸' ? /↑/g : /↑(?=(로|는) 블록)/g, '[점프]') /* 상대가 공을 들고 있으면 슛 단추에 '점프'라고 적힌다 */.replace(/,? 또는 Shift ?\+ ?(→|방향키)/g, '').replace(/([^→←( ]) → (?=[가-힣])|([가-힣]) → (?=[↑↓XZC])/g, (m, a, b) => (a || b) + ' ' + THEN + ' ').replace(/→ →/g, '▶▶').replace(/← ←/g, '◀◀').replace(/[←→↑↓]/g, (k) => ({ '↑': '[슛]', '↓': '[▼]', '←': '◀', '→': '▶' })[k]).replace(/(^|[^A-Za-z])([XZC])(?![A-Za-z])/g, (_, a, k) => a + '[' + ({ X: act || '제자리', C: '아이템' }[k] || NAME[k]) + ']').replace(/\[제자리\] 제자리슛/g, '제자리슛').replace(/Shift를 누른 채 방향키를 눌러도 똑같아요\.?/, '').replace(/방향키/g, '방향')
    .replace(/(\[슛\]|\[아이템\]|\[스틸\]|방향)((?:\([^)]*\))?)(를|가|로|는|와)(?![가-힣])/g, (m, w, p, j) => w + p + (w === '[스틸]' && j === '로' ? j : JOSA[j])).split(THEN).join('→'));
  BB.keyName = (k, act) => (BB.touch && (k === 'X' && act || k === '↑' && act === '스틸' && '점프' || NAME[k])) || k;

  let pad = 0, latch = 0, dashT = 0, padId = null, ox = 0, oy = 0, oy0 = 0, side = 0, last = { d: 0, t: -9999 };
  const held = new Map(); // 손가락 → 비트
  const DEAD = 14, DASH_MS = 350, root = document.getElementById('touch'), zone = document.getElementById('tPad'), knob = document.getElementById('tKnob');
  const now = () => performance.now();

  function setPad(dx, dy) {
    let v = 0; const down = dy > 24 && dy > Math.abs(dx) * 0.45, up = pad & B.UP ? dy < -18 : dy < -32 && -dy > Math.abs(dx) * 0.7, sd = Math.abs(dx) > DEAD && !((down || up) && Math.abs(dx) < Math.abs(dy) * 0.45) ? Math.sign(dx) : 0;
    if (sd) v |= sd > 0 ? B.R : B.L;
    if (down) v |= B.DOWN;
    if (up) v |= B.UP;
    if (sd && sd !== side) { // 새로 민 순간
      const t = now(); if (last.d === sd && t - last.t < DASH_MS) { dashT = 4; last.t = -9999; } else last = { d: sd, t };
    }
    side = sd; latch |= v & ~pad; pad = v;
    const m = 34, l = Math.hypot(dx, dy) || 1, k = Math.min(1, m / l); knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    zone.classList.toggle('dn', down); zone.classList.toggle('up', up);
  }
  // 조이스틱 그림을 엄지를 댄 곳으로 옮긴다(화면 밖으로 나가지 않게)
  function placePad() {
    zone.style.transform = ''; const r = zone.getBoundingClientRect(), h = r.width / 2;
    const cx = Math.max(h + 4, Math.min(innerWidth / 2, ox)), cy = Math.max(h + 4, Math.min(innerHeight - h - 4, oy));
    zone.style.transform = `translate(${cx - r.left - h}px, ${cy - r.top - h}px)`;
  }
  function endPad() { padId = null; pad = 0; side = 0; knob.style.transform = ''; zone.style.transform = ''; zone.classList.remove('dn', 'up', 'on'); }
  const area = document.getElementById('tArea');
  area.addEventListener('pointerdown', (e) => { if (padId !== null) return; e.preventDefault(); padId = e.pointerId; ox = e.clientX; oy = oy0 = e.clientY; try { area.setPointerCapture(e.pointerId); } catch (x) { /* 없어도 됨 */ } zone.classList.add('on'); placePad(); setPad(0, 0); });
  area.addEventListener('pointermove', (e) => {
    if (e.pointerId !== padId) return; e.preventDefault();
    const dx = e.clientX - ox; // 멀리 밀었으면 가운데가 따라온다 → 반대로 꺾을 때 바로 반응
    if (Math.abs(dx) > 44) ox = e.clientX - Math.sign(dx) * 44;
    // 위로 멀리 밀었을 때도 가운데가 따라와서 조금만 내려도 바로 슛이 나간다. 내려올 때는 처음 자리까지만 되돌아와 ↓로 잘못 읽히지 않는다
    if (e.clientY - oy < -44) oy = e.clientY + 44; else if (oy < oy0 && e.clientY > oy) oy = Math.min(oy0, e.clientY);
    setPad(e.clientX - ox, e.clientY - oy);
  });
  for (const t of ['pointerup', 'pointercancel']) area.addEventListener(t, (e) => { if (e.pointerId === padId) endPad(); });

  for (const el of root.querySelectorAll('[data-btn]')) {
    const bit = B[el.dataset.btn];
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) { /* 없어도 됨 */ } held.set(e.pointerId, bit); latch |= bit; el.classList.add('on'); });
    const up = (e) => { if (!held.has(e.pointerId)) return; held.delete(e.pointerId); if (![...held.values()].includes(bit)) el.classList.remove('on'); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  for (const el of [root, document.getElementById('game')]) el.addEventListener('contextmenu', (e) => { if (BB.touch) e.preventDefault(); });

  // 한 틱에 한 번 읽는다. latch: 틱 사이에 톡 눌렀다 뗀 것도 한 번은 전달
  function bits() {
    let v = pad | latch; latch = 0;
    for (const b of held.values()) v |= b;
    if (dashT > 0) { dashT--; if (side && dashT < 3) v |= B.DASH; }
    if ((v & B.L) && (v & B.R)) v &= ~(side > 0 ? B.L : B.R);
    return v;
  }
  function clear() { endPad(); held.clear(); latch = 0; dashT = 0; root.querySelectorAll('.on').forEach((e) => e.classList.remove('on')); }
  // 단추 모습: 특수기·아이템이 준비됐는지, 공이 있는지에 따라 이름을 바꾼다
  let shown = '';
  function show(on, s, me) {
    const p = on && s ? s.players[me] : null, ball = !!p && s.ball.holder === me;
    const pc = (v) => Math.floor( /* 반올림하면 97.5%가 이미 100이라, 정말 다 찼을 때 금색 테두리로 안 바뀐다 */ Math.max(0, Math.min(1, v)) * 20) * 5;
    const key = !on ? '' : [ball, pc(p ? p.superM : 0), p ? p.item : '', pc(p ? p.itemM : 0), p && p.stealCD > 0 && !ball].join();
    if (key === shown) return; shown = key;
    document.body.classList.toggle('playing', !!on);
    if (!on || !p) return;
    const T = (n) => root.querySelector(`[data-btn="${n}"]`);
    T('UP').firstElementChild.textContent = ball ? '슛' : '점프'; T('ACT').firstElementChild.textContent = ball ? '제자리' : '스틸'; T('ACT').classList.toggle('cd', p.stealCD > 0 && !ball);
    for (const [n, v] of [['SUP', p.superM], ['ITEM', p.itemM]]) { T(n).style.setProperty('--p', pc(v) + '%'); T(n).classList.toggle('ready', v >= 1); }
    T('ITEM').style.visibility = p.item ? '' : 'hidden'; if (p.item) T('ITEM').firstElementChild.textContent = BB.ITEMS[p.item].icon;
  }
  function apply() { document.body.classList.toggle('touch', BB.touch); document.body.classList.toggle('lite', BB.lite); }
  apply();
  // 화면 글에 남은 키보드 말도 터치에 맞게: 단추의 "(Enter)" 빼기, 제목의 Z·C → 단추 이름
  function words(root) {
    if (!BB.touch || !root) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) {
      const e = n.parentElement, t = n.data; if (!e || !/[A-Za-z↑↓←→]/.test(t)) continue;
      let v = t;
      if (e.closest('button')) v = t.replace(/ \((Enter|Esc|H|F)\)/g, '');
      else if (e.closest('.st-foot')) v = t.replace('클릭 · Enter ▶', '눌러서 다음 ▶');
      else if (e.tagName === 'KBD') v = NAME[t] || t;
      else if (e.closest('h3')) v = BB.keyText(t.replace(/C 키/, 'C'));
      if (v !== t) n.data = v;
    }
  }
  words(document.body);
  new MutationObserver((ms) => { if (BB.touch) for (const m of ms) words(m.target.nodeType === 3 ? m.target.parentElement : m.target); }).observe(document.body, { childList: true, characterData: true, subtree: true });
  // 마우스가 기본인 노트북이라도 화면을 손으로 만지면 그때부터 단추를 보여 준다
  window.addEventListener('touchstart', () => { if (!BB.touch && !q.has('touch')) { BB.touch = true; document.body.classList.add('kbd'); /* 키보드도 있는 노트북: 2인용은 남겨 둔다 */ apply(); words(document.body); shown = '?'; window.dispatchEvent(new Event('resize')); } }, { passive: true, once: true });
  BB.Touch = { bits, clear, show, get portrait() { return BB.touch && innerHeight > innerWidth && Math.min(innerWidth, innerHeight) < 600; } };
})();

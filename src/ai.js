// 상대 AI: 사람과 같은 입력(버튼 비트)만 만들어 낸다. 시뮬레이션 규칙을 따로 건드리지 않는다.
// 스타일마다 능력치가 아니라 '판단'이 다르다 → 공략법이 달라지도록.
window.BB = window.BB || {};
(function () {
  const C = BB.CONFIG, BTN = BB.BTN;

  BB.AI_STYLES = {
    shooter: {
      name: '슈터', desc: '원 밖에서 점프 슛을 노린다. 가까이 붙으면 약하다.',
      superKind: 'rainbow', gaugeSigma: 0.035, preferDist: [C.threeDist + 0.4, C.threeDist + 3.2], shootOpen: 1.1,
      driveBias: 0.15, dashUse: 0.15, fakeUse: 0.35,
      guardDist: 1.25, stealRate: 0.12, blockRate: 0.35, reaction: 0.26, bite: 0.5,
    },
    slasher: {
      name: '돌파', desc: '대시로 파고들어 덩크한다. 길을 막고 블록을 노려라.',
      superKind: 'thunder', gaugeSigma: 0.12, preferDist: [0, C.dunkRange], shootOpen: 1.8,
      driveBias: 0.85, dashUse: 0.6, fakeUse: 0.2,
      guardDist: 0.95, stealRate: 0.22, blockRate: 0.45, reaction: 0.22, bite: 0.6,
    },
    lockdown: {
      name: '수비', desc: '바짝 붙어 스틸과 블록을 노린다. 펌프 페이크와 대시로 떼어 내라.',
      superKind: 'freeze', gaugeSigma: 0.1, preferDist: [C.dunkRange, C.threeDist + 1.5], shootOpen: 1.3,
      driveBias: 0.45, dashUse: 0.3, fakeUse: 0.3,
      guardDist: 0.6, stealRate: 0.4, blockRate: 0.75, reaction: 0.16, bite: 0.25,
    },
    big: {
      name: '빅맨', desc: '블록 반응이 빠르고 리바운드에 강한 골밑 장인. 페이크로 먼저 띄우고, 밖에서 쏴라.',
      superKind: 'tornado', gaugeSigma: 0.09, preferDist: [0, C.dunkRange + 0.5], shootOpen: 1.0,
      driveBias: 0.9, dashUse: 0.45, fakeUse: 0.35,
      guardDist: 0.9, stealRate: 0.2, blockRate: 0.95, reaction: 0.14, bite: 0.5, crash: true,
    },
    trickster: {
      name: '트릭스터', desc: '크로스오버·페이크로 흔들고 스텝백 슛. 손을 아끼고 자리를 지켜라.',
      superKind: 'magnet', gaugeSigma: 0.07, preferDist: [C.threeDist - 0.6, C.threeDist + 1.6], shootOpen: 1.0,
      driveBias: 0.4, dashUse: 0.45, fakeUse: 0.6, wiggle: 0.5,
      guardDist: 0.85, stealRate: 0.3, blockRate: 0.5, reaction: 0.2, bite: 0.4,
    },
  };

  // 난이도 6단계: 판단 방식(스타일)은 그대로 두고 정확도·반응·수비 빈도·판단 속도를 바꾼다.
  //  프로·전설은 '똑똑한 판단'(smart)도 켜진다: 대시·크로스오버 중인 상대에게는 스틸을 참고,
  //  바짝 붙은 수비를 대시·크로스오버로 떼어 내며, 펌프 페이크에 덜 속는다.
  //  (능력치를 올리지 않음 — 사람과 같은 규칙·같은 버튼으로만 강해진다)
  BB.AI_LEVELS = {
    rookie: { name: '입문',   sigmaMul: 3.6, reactAdd: 0.4, stealMul: 0.08, blockMul: 0.1, superUse: 0.15, think: 0.3,   miss: 0.4 },
    easy:   { name: '쉬움',   sigmaMul: 2.2, reactAdd: 0.22, stealMul: 0.35, blockMul: 0.35, superUse: 0.3,  think: 0.18,  miss: 0.25 },
    normal: { name: '보통',   sigmaMul: 1.6, reactAdd: 0.12, stealMul: 0.6,  blockMul: 0.6,  superUse: 0.6,  think: 0.08,  miss: 0.1 },
    hard:   { name: '어려움', sigmaMul: 1.0, reactAdd: 0,    stealMul: 1,    blockMul: 1,    superUse: 1,    think: 0,     miss: 0 },
    pro:    { name: '프로',   sigmaMul: 0.65, reactAdd: -0.05, stealMul: 1.3, blockMul: 1.3, superUse: 1.4, think: -0.06, miss: -0.15, smart: true, dashMul: 1.3 },
    legend: { name: '전설',   sigmaMul: 0.28, reactAdd: -0.11, stealMul: 1.8, blockMul: 1.8, superUse: 1.8, think: -0.1,  miss: -0.3,  smart: true, dashMul: 1.6 },
  };
  BB.AI_LEVEL_ORDER = ['rookie', 'easy', 'normal', 'hard', 'pro', 'legend'];

  function createAI(team, styleKey, seed, levelKey) {
    const base = BB.AI_STYLES[styleKey] || BB.AI_STYLES.slasher;
    const L = BB.AI_LEVELS[levelKey] || BB.AI_LEVELS.hard;
    const st = Object.assign({}, base, {
      gaugeSigma: base.gaugeSigma * L.sigmaMul, reaction: Math.max(0.07, base.reaction + L.reactAdd),
      stealRate: base.stealRate * L.stealMul, blockRate: Math.min(1, base.blockRate * L.blockMul), bite: Math.max(0.03, Math.min(1, base.bite + L.miss)),
      superUse: L.superUse, thinkAdd: L.think, smart: !!L.smart, dashUse: Math.min(0.9, base.dashUse * (L.dashMul || 1)),
    });
    return { team, st, seed: seed | 0 || 777, mem: { plan: null, planT: 0, releaseAt: 0, react: -1, lastTick: 0, hold: 0, last: 0 } };
  }

  function rnd(ai) {
    let t = (ai.seed = (ai.seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function gauss(ai) { return (rnd(ai) + rnd(ai) + rnd(ai) - 1.5) / 0.5; }

  // 누르는 순간에만 반응하는 버튼(↑·X·↓·Z·대시)을 계속 누르고 있으면 두 번째부터는 아무 일도 안 일어난다.
  // [버그 수정] 골밑 뒤에서 ↑를 계속 누른 채 멈춰 연장전이 끝나지 않던 문제 → 같은 버튼을 연달아 누르면 한 번 뗀다
  //   (슛 게이지를 모으거나 덩크 중일 때는 계속 눌러야 하므로 그대로 둔다)
  const EDGE = BTN.UP | BTN.ACT | BTN.DOWN | BTN.SUP | BTN.DASH | BTN.ITEM;
  // 아이템을 쓸 만한 상황인지(아이템마다 노리는 순간이 다르다)
  function wantItem(ai, s) {
    const i = ai.team, me = s.players[i], op = s.players[1 - i], b = s.ball;
    if (!me.item || me.itemM < 1 || s.phase !== 'play') return false;
    if (rnd(ai) > 0.04 * (ai.st.superUse || 1)) return false; // 바로 쓰지 않고 조금 기다렸다가
    const rx = BB.Sim.rimX(BB.Sim.targetHoop(me.team)), dist = Math.abs(rx - me.x), gap = Math.abs(op.x - me.x);
    const mine = b.holder === i, theirs = b.holder === 1 - i;
    switch (me.item) {
      case 'shoes': return (mine && dist > 3) || (b.holder < 0 && Math.abs(b.x - me.x) > 2.5);
      case 'scope': return mine && dist > 2.4 && dist < 7 && !me.charging;
      case 'glove': return theirs && gap < 1.3;
      case 'pad': return op.superM >= 1 || (mine && gap < 1.2);
      case 'spring': return (mine && dist < C.dunkRange + 0.6) || (theirs && op.charging && gap < 1.5);
      case 'battery': return me.superM < 0.6;
      case 'wax': return theirs && gap > 0.9 && gap < 2.2 && Math.sign(me.x - op.x) === Math.sign(op.vx || 0);
      case 'megaphone': return s.score[me.team] < s.score[op.team] && mine;
    }
    return false;
  }
  function think(ai, s) {
    const me = s.players[ai.team];
    let out = thinkRaw(ai, s);
    if (wantItem(ai, s)) out |= BTN.ITEM;
    if (!me.charging && !me.dunk) out &= ~(out & ai.mem.last & EDGE);
    ai.mem.last = out;
    return out;
  }
  function thinkRaw(ai, s) {
    const i = ai.team, me = s.players[i], op = s.players[1 - i], b = s.ball, st = ai.st, m = ai.mem;
    if (s.phase !== 'play') { m.plan = null; return 0; }
    const dt = C.dt;
    const myHoop = BB.Sim.targetHoop(me.team), defHoop = 1 - myHoop;
    const rx = BB.Sim.rimX(myHoop), dx = rx - me.x, dist = Math.abs(dx), toRim = Math.sign(dx) || 1;
    let btn = 0;
    const dz = 0.12 + Math.max(0, st.thinkAdd || 0) * 2.2; // 쉬울수록 위치를 덜 정확히 맞춤(수비가 느슨)
    const move = (d) => { if (d < -dz) btn |= BTN.L; else if (d > dz) btn |= BTN.R; };
    m.planT -= dt;

    // ── 공격 ──
    if (b.holder === i) {
      if (me.charging) {
        // 게이지가 목표 지점에 오면 놓는다
        if (me.dunk) return BTN.UP;
        return me.marker >= m.releaseAt ? 0 : (me.charging === 2 ? BTN.ACT : BTN.UP);
      }
      if (me.act === 'fake') { return 0; }
      const opBetween = Math.sign(op.x - me.x) === toRim && Math.abs(op.x - me.x) < Math.max(dist, 0.1) + 0.3;
      const gap = Math.abs(op.x - me.x);
      const open = !opBetween || gap > st.shootOpen;
      const startShot = (kind) => {
        m.releaseAt = Math.max(0.05, Math.min(1.05, C.greenCenter + gauss(ai) * st.gaugeSigma));
        return kind === 2 ? BTN.ACT : BTN.UP;
      };
      // 특수기
      if (me.superM >= 1 && me.onGround && !BB.SUPERS[me.superKind].noBall) {
        const k = me.superKind;
        const want = k === 'rainbow' ? dist > C.threeDist + 0.5 : k === 'thunder' ? dist > 3 && opBetween
          : k === 'tornado' ? opBetween && gap < 2.2 && dist > 1.6 : k === 'fire' ? dist > C.dunkRange + 0.5 : k === 'freeze' ? opBetween && gap < C.freezeRange * 0.7 : dist > 2;
        if (want && rnd(ai) < 0.05 * st.superUse) return BTN.SUP;
      }
      if (dist <= C.dunkRange * 0.95 && me.onGround) return BTN.UP; // 덩크
      // 똑똑한 공격(프로·전설): 수비가 바짝 붙고 스틸할 수 있는 상태면 대시로 빠져나감(대시 중엔 스틸 불가)
      if (st.smart && opBetween && gap < 0.95 && op.stealCD === 0 && me.dashCD === 0 && me.onGround && rnd(ai) < 0.08) return BTN.DASH | (toRim > 0 ? BTN.R : BTN.L);
      if (m.planT <= 0) {
        m.planT = Math.max(0.12, 0.22 + rnd(ai) * 0.2 + st.thinkAdd);
        m.plan = 'drive';
        const inPref = dist >= st.preferDist[0] && dist <= st.preferDist[1];
        if (inPref && open && rnd(ai) < 0.75) m.plan = 'shoot';
        else if (opBetween && gap < 0.9) {
          const r = rnd(ai);
          if (st.wiggle && r < st.wiggle) { m.plan = 'wiggle'; m.hold = 0; }
          else if (r < st.dashUse && me.dashCD === 0) m.plan = 'dash';
          else if (r < st.dashUse + st.fakeUse * 0.5) m.plan = 'fake';
          else if (r < st.dashUse + st.fakeUse * 0.5 + (1 - st.driveBias) * 0.5) m.plan = 'stepback';
          else m.plan = 'drive';
        } else if (open && dist < st.preferDist[1] + 0.5 && rnd(ai) < 0.25) m.plan = 'shoot';
        else if (s.clock < 4 && !s.overtime) m.plan = 'shoot';
      }
      switch (m.plan) {
        case 'shoot': m.plan = null; return startShot(rnd(ai) < 0.25 ? 2 : 1);
        case 'fake': m.plan = 'drive'; m.planT = 0.35; return BTN.DOWN;
        case 'dash': m.plan = 'drive'; return BTN.DASH | (toRim > 0 ? BTN.R : BTN.L);
        case 'stepback': move(-toRim); return btn;
        case 'wiggle': { // 크로스오버로 좌우를 흔든다
          m.hold = (m.hold || 0) + 1;
          if (m.hold > 34) { m.plan = rnd(ai) < 0.5 ? 'shoot' : 'drive'; return btn; }
          move(Math.floor(m.hold / 9) % 2 ? -toRim : toRim); return btn;
        }
        default: move(dx); return btn;
      }
    }

    // ── 수비: 상대가 공을 가짐 ──
    if (b.holder === 1 - i) {
      const drx = BB.Sim.rimX(defHoop);
      const toDef = Math.sign(drx - op.x) || 1;
      // 상대가 멀리 있으면 원 근처에서 기다리다 다가감(원본 AI처럼)
      const opDist = Math.abs(drx - op.x);
      let gx = op.x + toDef * st.guardDist;
      if (opDist > C.courtW * 0.55) gx = drx - toDef * (C.threeDist + 1.6);
      // 빅맨: 원 밖 멀리 있는 상대는 끝까지 따라 나가지 않고 원 안쪽에서 기다린다(멀리서 쏘는 슛에 약함)
      if (st.rimProtect && opDist > C.threeDist + 0.8) gx = drx - toDef * (C.threeDist - 0.4);
      move(gx - me.x);
      // 공이 없을 때 쓰는 특수기: 자석 손은 상대가 골밑에 오거나 슛을 준비할 때, 불꽃 손은 미리
      if (me.superM >= 1 && me.onGround && me.superKind === 'magnet' && (op.charging || opDist < 3) && rnd(ai) < 0.2 * st.superUse) return BTN.SUP;
      if (me.superM >= 1 && me.onGround && me.superKind === 'fire' && rnd(ai) < 0.02 * st.superUse) return BTN.SUP;
      // 얼음 땡: 상대가 골밑에 오거나 슛을 준비할 때
      if (me.superKind === 'freeze' && me.superM >= 1 && me.onGround && Math.abs(op.x - me.x) < C.freezeRange * 0.8 &&
          (op.charging || Math.abs(drx - op.x) < 3.5) && rnd(ai) < 0.25 * st.superUse) return BTN.SUP;
      // 상대 점프슛·덩크 → 반응 후 블록 점프
      if ((op.charging || op.dunk) && !op.onGround) {
        if (m.react < 0) m.react = s.tick + Math.round((st.reaction + rnd(ai) * 0.1) / dt);
        if (s.tick >= m.react && me.onGround && Math.abs(op.x - me.x) < 1.5 && rnd(ai) < st.blockRate) { m.react = 1e9; return BTN.UP; }
      } else if (op.act === 'fake') {
        if (m.react < 0) { m.react = s.tick; if (rnd(ai) < st.bite && me.onGround && Math.abs(op.x - me.x) < 1.4) return BTN.UP; }
      } else m.react = -1;
      // 스틸
      if (Math.abs(op.x - me.x) < C.stealRange && me.stealCD === 0 && me.onGround && !(st.smart && (op.dashT > 0 || op.xoverT > 0)) && rnd(ai) < st.stealRate * 0.12) btn |= BTN.ACT;
      return btn;
    }

    // ── 루즈볼 / 슛 비행 중 ──
    m.react = -1;
    if (b.state === 'flight' && b.shooter === 1 - i) {
      // 리바운드 자리로
      const drx = BB.Sim.rimX(defHoop);
      move(drx + (drx < C.courtW / 2 ? 1 : -1) * 0.9 - me.x);
      return btn;
    }
    const lead = b.x + b.vx * 0.25;
    // [버그 수정] 루즈볼은 정확히 따라간다(쉬운 난이도의 넓은 '느슨함'이 줍는 거리 0.42m보다 커서 공 옆에 서 있기만 하던 문제)
    { const d = lead - me.x; if (d < -0.1) btn |= BTN.L; else if (d > 0.1) btn |= BTN.R; }
    // 자석 손: 상대 쪽에 더 가까운 루즈볼을 끌어옴
    if (me.superM >= 1 && me.onGround && me.superKind === 'magnet' && b.state === 'loose' && Math.abs(op.x - b.x) + 0.5 < Math.abs(me.x - b.x) && rnd(ai) < 0.1 * st.superUse) return BTN.SUP;
    // 림 위에 있는 공(바스켓 인터페어런스로 못 잡음)에는 점프하지 않고, 떨어져 나오기를 기다린다
    const onRim = b.y > C.rimY - 0.3 && [0, 1].some((h) => Math.abs(b.x - BB.Sim.rimX(h)) < C.rimR + 0.35);
    if (me.onGround && !onRim && Math.abs(b.x - me.x) < (st.crash ? 1.1 : 0.8) && b.y > C.playerH + 0.3 && b.y < C.playerH + 2.2 && b.vy < 1) btn |= BTN.UP;
    return btn;
  }

  BB.AI = { createAI, think };
})();

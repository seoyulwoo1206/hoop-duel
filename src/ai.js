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
    return { team, st, seed: seed | 0 || 777, mem: { plan: null, planT: 0, releaseAt: 0, react: -1, lastTick: 0, hold: 0 } };
  }

  function rnd(ai) {
    let t = (ai.seed = (ai.seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function gauss(ai) { return (rnd(ai) + rnd(ai) + rnd(ai) - 1.5) / 0.5; }

  function think(ai, s) {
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
      if (me.superM >= 1 && me.onGround && BB.SUPERS[me.superKind].needBall) {
        const k = me.superKind;
        const want = k === 'rainbow' ? dist > C.threeDist + 0.5 : k === 'thunder' ? dist > 3 && opBetween : dist > 2;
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
          if (r < st.dashUse && me.dashCD === 0) m.plan = 'dash';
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
      move(gx - me.x);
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
    move(lead - me.x);
    // 림 위에 있는 공(바스켓 인터페어런스로 못 잡음)에는 점프하지 않고, 떨어져 나오기를 기다린다
    const onRim = b.y > C.rimY - 0.3 && [0, 1].some((h) => Math.abs(b.x - BB.Sim.rimX(h)) < C.rimR + 0.35);
    if (me.onGround && !onRim && Math.abs(b.x - me.x) < 0.8 && b.y > C.playerH + 0.3 && b.y < C.playerH + 2.2 && b.vy < 1) btn |= BTN.UP;
    return btn;
  }

  BB.AI = { createAI, think };
})();

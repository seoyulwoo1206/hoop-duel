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
    rookie: { name: '입문',   sigmaMul: 3.6, reactAdd: 0.4, stealMul: 0.08, blockMul: 0.1, superUse: 0.15, think: 0.3,   miss: 0.4, rim: 0 },
    easy:   { name: '쉬움',   sigmaMul: 2.2, reactAdd: 0.22, stealMul: 0.35, blockMul: 0.35, superUse: 0.3,  think: 0.18,  miss: 0.25, rim: 0.12 },
    normal: { name: '보통',   sigmaMul: 1.6, reactAdd: 0.12, stealMul: 0.6,  blockMul: 0.6,  superUse: 0.6,  think: 0.08,  miss: 0.1, rim: 0.32 },
    hard:   { name: '어려움', sigmaMul: 1.0, reactAdd: 0,    stealMul: 1,    blockMul: 1,    superUse: 1,    think: 0,     miss: 0, rim: 0.6, counter: true },
    pro:    { name: '프로',   sigmaMul: 0.65, reactAdd: -0.05, stealMul: 1.3, blockMul: 1.3, superUse: 1.4, think: -0.06, miss: -0.15, smart: true, dashMul: 1.3, rim: 0.65, counter: true },
    legend: { name: '전설',   sigmaMul: 0.28, reactAdd: -0.11, stealMul: 1.8, blockMul: 1.8, superUse: 1.8, think: -0.1,  miss: -0.3,  smart: true, dashMul: 1.6, rim: 0.7, counter: true },
    // 학습형(최고 난이도): 전설 수준의 정확도에, 상대(사람)의 습관을 경기 중에 세고 다음 경기에도 기억해서 전술을 바꾼다
    genius: { name: '학습형', sigmaMul: 0.28, reactAdd: -0.11, stealMul: 1.6, blockMul: 1.8, superUse: 1.8, think: -0.1,  miss: -0.3,  smart: true, dashMul: 1.6, rim: 0.7, counter: true, learn: true },
  };
  //  rim: 골밑으로 돌진하는 상대의 덩크를 미리 읽고 뛸 확률(스타일의 블록 성향이 곱해짐). 읽고 뛰었는데 페이크·더블 클러치면 속는다
  //  counter: 상대가 같은 공격을 되풀이하면 막는 방법을 바꾼다(어려움부터)
  BB.AI_LEVEL_ORDER = ['rookie', 'easy', 'normal', 'hard', 'pro', 'legend', 'genius'];

  // ── 학습형 AI: 상대 패턴 기록 ─────────────────────────
  //  경기 중에 상대가 어디서 슛을 쏘는지, 페이크·대시·스틸을 얼마나 쓰는지, AI의 페이크·슛에 점프로 반응하는지,
  //  수비할 때 얼마나 떨어져 서는지를 세어 둔다. 기록은 이 브라우저에 남아 다음 경기에서도 이어지고,
  //  오래된 기록은 경기마다 조금씩 옅어져(×0.7) 습관이 바뀌면 AI도 따라 바뀐다.
  const LEARN_KEY = 'hd_learn_v1';
  // 전술 후보: 공격 4 · 수비 4. 공격권마다 하나를 골라 쓰고, 그 공격권에서 낸 점수(수비는 내준 점수)로 성적을 매긴다.
  //  성적이 좋은 전술을 점점 더 자주 고르되(UCB), 가끔은 다른 전술도 시험해 본다 → 상대에게 통하는 전술을 스스로 찾는다
  //  'base'는 이 선수 원래 스타일. 처음엔 원래 스타일을 믿고(기대값 가산), 다른 전술이 확실히 더 잘 통할 때만 바꾼다
  const OFF_ARMS = { base: null, drive: 'slasher', shoot: 'shooter', trick: 'trickster', post: 'big' };
  const DEF_ARMS = { base: null, tight: 'lockdown', sag: 'big', mid: 'slasher', gamble: 'trickster' };
  const ARM_NAME = { base: '원래 스타일', drive: '대시 돌파', shoot: '외곽 슛', trick: '크로스오버·스텝백', post: '골밑 공략', tight: '바짝 붙는 수비', sag: '물러서서 블록', mid: '기본 수비', gamble: '스틸 노리기' };
  function freshArms(keys) { const o = {}; for (const k of keys) o[k] = [0, 0]; return o; } // [횟수, 점수 합]
  function freshProf() { return { games: 0, shots: [0, 0, 0], fakes: 0, poss: 0, dashes: 0, stealTries: 0, closeT: 0, aiFakes: 0, bites: 0, aiShots: 0, blockJumps: 0, gapSum: 0, gapN: 0, off: freshArms(Object.keys(OFF_ARMS)), def: freshArms(Object.keys(DEF_ARMS)) }; }
  let memProf = null; // 저장 도구(store.js)가 없는 검사에서만. 게임에서는 box가 저장에 실패한 기록도 이 창에서 들고 있는다
  function learnShape(o, bad) { const I = BB.Store.is, n = I.num(0, 0, 1e9), pair = (v, b) => { const L = I.list(I.num(0, -1e9, 1e9), 2)(v, b); if (L.length === 2) return L; b(); return undefined; }, S = {}; for (const k of Object.keys(freshProf())) S[k] = k === 'off' || k === 'def' ? I.map(pair) : k === 'shots' ? I.list(n, 3, () => [0, 0, 0]) : n; return I.obj(S)(o, bad); }
  let learnBox = null; const kept = () => (BB.Store ? (learnBox = learnBox || BB.Store.box(LEARN_KEY, '학습형 AI', (o, bad) => learnShape(o || {}, bad))) : null);
  function loadLearn() {
    const p = kept() ? kept().all() : memProf;
    const f = freshProf();
    if (!p || typeof p !== 'object') return f;
    for (const k of Object.keys(f)) {
      if (k === 'shots') f.shots = Array.isArray(p.shots) ? [0, 1, 2].map((i) => +p.shots[i] || 0) : f.shots;
      else if (k === 'off' || k === 'def') { for (const a of Object.keys(f[k])) { const v = p[k] && p[k][a]; if (Array.isArray(v)) f[k][a] = [Math.max(0, +v[0] || 0), +v[1] || 0]; } }
      else f[k] = Number.isFinite(+p[k]) ? +p[k] : 0;
    }
    return f;
  }
  function saveLearn(ai, s) {
    if (!ai || !ai.prof) return;
    if (s) closePoss(ai, s);
    const p = ai.prof, now = loadLearn(), was = ai.prof0;
    if (was && now.games !== was.games) { // 경기하는 동안 다른 창이 기록을 바꿨다(더 했거나 지웠다) → 지금 기록에 이번 경기에서 는 만큼만 더한다
      const plus = (n, a, b) => Math.max(0, n + a - b);
      for (const k of Object.keys(p)) if (k === 'games') p.games = now.games; else if (k === 'shots') p.shots = p.shots.map((v, i) => plus(now.shots[i], v, was.shots[i])); else if (k === 'off' || k === 'def') { for (const a of Object.keys(p[k])) p[k][a] = [plus(now[k][a][0], p[k][a][0], was[k][a][0]), now[k][a][1] + p[k][a][1] - was[k][a][1]]; } else p[k] = plus(now[k], p[k], was[k]);
    }
    p.games++; ai.prof0 = null;
    keepLearn(p);
  }
  function keepLearn(p) { p = JSON.parse(JSON.stringify(p)); if (!kept()) { memProf = p; return; } Object.assign(kept().d, p); kept().save(); } // 저장 못 해도 이번 경기 학습은 유지
  function resetLearn() { keepLearn(freshProf()); }
  // 기록 → 비율(표본이 적을 때는 보통 값으로 끌어당김)
  function rates(p) {
    const n = p.shots[0] + p.shots[1] + p.shots[2];
    return {
      shotsN: n, pClose: (p.shots[0] + 1) / (n + 3), pThree: (p.shots[2] + 1) / (n + 3),
      fakeRate: (p.fakes + 0.5) / (p.poss + 3), dashRate: (p.dashes + 0.5) / (p.poss + 3),
      bite: (p.bites + 0.5) / (p.aiFakes + 3), blockJ: (p.blockJumps + 0.5) / (p.aiShots + 3),
      stealAgg: (p.stealTries + 0.5) / (p.closeT + 4), gap: p.gapN > 30 ? p.gapSum / p.gapN : 1.1,
    };
  }
  // 학습한 내용을 사람이 읽을 수 있는 문장으로(빠른 경기 화면·결과 화면에 보여 줌)
  function learnInsights(p) {
    p = p || loadLearn();
    const r = rates(p), out = [];
    const pc = (v) => Math.round(v * 100) + '%';
    if (r.shotsN >= 6 && r.pThree > 0.42) out.push(`원 밖 3점을 자주 쏨(${pc(r.pThree)}) → 3점이 이어지면 뜨자마자 따라 떠서 막음`);
    if (r.shotsN >= 6 && r.pClose > 0.5) out.push(`골밑 덩크·돌파가 많음(${pc(r.pClose)}) → 한 발 물러나 골밑 블록을 노림`);
    if (p.poss >= 6 && r.fakeRate > 0.3) out.push('펌프 페이크를 자주 씀 → 페이크에 잘 안 속음');
    if (p.aiFakes >= 4 && r.bite > 0.4) out.push(`AI 페이크에 잘 뜀(${pc(r.bite)}) → 페이크를 많이 쓰고 뜬 사이에 슛·돌파`);
    if (p.aiShots >= 5 && r.blockJ > 0.45) out.push(`AI 슛마다 블록 점프(${pc(r.blockJ)}) → 페이크 뒤에 쏨`);
    if (p.closeT >= 10 && r.stealAgg > 0.3) out.push('스틸을 자주 노림 → 대시·크로스오버로 손을 피함');
    if (p.gapN > 60 && r.gap > 1.4) out.push('수비할 때 멀리 떨어짐 → 빈틈이 보이면 바로 슛을 노림');
    if (p.gapN > 60 && r.gap < 0.85) out.push('수비할 때 바짝 붙음 → 대시로 제치고 골밑으로');
    if (p.poss >= 6 && r.dashRate > 0.5) out.push('대시 돌파가 잦음 → 대시 중엔 손을 안 뻗고 길목에서 기다림');
    const best = (arms, sign) => { let bk = null, bv = -1e9; for (const [k, [n, sum]] of Object.entries(arms)) if (n >= 3 && sign * sum / n > bv) { bv = sign * sum / n; bk = k; } return bk ? [bk, sign * bv, arms[bk][0]] : null; };
    const bo = best(p.off, 1), bd = best(p.def, 1); // 수비 점수는 내준 점수를 빼서 쌓으므로 클수록 잘 막은 것
    if (bo) out.push(`당신에게 가장 잘 통한 공격: ${ARM_NAME[bo[0]]} (공격당 ${bo[1].toFixed(2)}점)`);
    if (bd) out.push(`당신을 가장 잘 막은 수비: ${ARM_NAME[bd[0]]} (공격당 ${(-bd[1]).toFixed(2)}점 내줌)`);
    return out;
  }
  // 관찰: 매 틱 이전 상태와 비교해 '시작된 순간'을 센다
  function observe(ai, s) {
    const i = ai.team, me = s.players[i], op = s.players[1 - i], b = s.ball, p = ai.prof, o = ai.obs, dt = C.dt;
    // 공격권 단위 전술 고르기와 성적 매기기
    const sc = s.score;
    if (b.holder === i && o.holder !== i && o.mode !== 'off') { closePoss(ai, s); ai.cur = { side: 'off', arm: pickArm(ai, 'off'), my: sc[me.team], op: sc[op.team] }; applyArm(ai); o.mode = 'off'; }
    else if (b.holder === 1 - i && o.holder !== 1 - i && o.mode !== 'def') { closePoss(ai, s); ai.cur = { side: 'def', arm: pickArm(ai, 'def'), my: sc[me.team], op: sc[op.team] }; applyArm(ai); o.mode = 'def'; }
    if (s.phase === 'scored' || s.phase === 'over') { closePoss(ai, s); o.mode = null; }
    if (s.phase === 'play') {
      const opHas = b.holder === 1 - i, meHas = b.holder === i;
      if (opHas && o.holder !== 1 - i) p.poss++;
      const opRim = BB.Sim.rimX(BB.Sim.targetHoop(op.team)), opDist = Math.abs(opRim - op.x);
      if (opHas && (op.charging && !o.opCharging)) p.shots[op.dunk || opDist <= C.dunkRange + 0.3 ? 0 : opDist > C.threeDist ? 2 : 1]++;
      if (op.oop && !o.opOop) p.shots[0]++; else if (op.act === 'float' && o.opAct !== 'float') p.shots[1]++; // 앨리웁과 플로터는 게이지 없이 나간다
      if (op.act === 'fake' && o.opAct !== 'fake') p.fakes++;
      if (opHas && op.dashT > 0 && !o.opDash) p.dashes++;
      const gap = Math.abs(op.x - me.x);
      if ((meHas || o.holder === i) && op.stealCD > 0 && !o.opSteal) p.stealTries++; // 성공하면 공이 이미 내 손에 없으므로 직전에 들고 있었는지를 본다
      if (meHas) {
        if (gap < 1.0) p.closeT += dt;
        const myRim = BB.Sim.rimX(BB.Sim.targetHoop(me.team));
        if (Math.abs(myRim - me.x) > 2 && Math.abs(myRim - me.x) < 6.5) { p.gapSum += Math.min(3, gap); p.gapN++; }
      }
      // AI 페이크·슛 직후 상대가 뛰었는지
      if (me.act === 'fake' && o.meAct !== 'fake') { p.aiFakes++; o.fakeWatch = 0.45; o.bitDone = false; }
      if (me.charging && !me.dunk && !o.meCharging) { p.aiShots++; o.shotWatch = 0.5; o.jumpDone = false; }
      const jumped = !op.onGround && o.opGround;
      if (o.fakeWatch > 0) { o.fakeWatch -= dt; if (jumped && !o.bitDone) { p.bites++; o.bitDone = true; } }
      if (o.shotWatch > 0) { o.shotWatch -= dt; if (jumped && !o.jumpDone) { p.blockJumps++; o.jumpDone = true; } }
    }
    o.holder = b.holder; o.opCharging = !!op.charging; o.opAct = op.act; o.opDash = op.dashT > 0; o.opSteal = op.stealCD > 0;
    o.opOop = op.oop; o.meAct = me.act; o.meCharging = !!me.charging; o.opGround = op.onGround;
  }
  // 공격권이 끝나면 그 전술의 성적을 기록(공격: 낸 점수, 수비: 내준 점수의 음수)
  function closePoss(ai, s) {
    const c = ai.cur; if (!c) return;
    const me = s.players[ai.team], op = s.players[1 - ai.team];
    const r = c.side === 'off' ? s.score[me.team] - c.my : -(s.score[op.team] - c.op);
    const a = ai.prof[c.side][c.arm]; a[0] += 1; a[1] += r;
    ai.cur = null;
  }
  // UCB: 평균 점수 + 덜 시험해 본 전술에 주는 가산점(처음엔 골고루, 점점 잘 통하는 쪽으로)
  function pickArm(ai, side) {
    if (ai.force && ai.force[side]) return ai.force[side]; // (검사용: 전술 고정)
    const arms = ai.prof[side], keys = Object.keys(arms);
    const total = keys.reduce((t, k) => t + arms[k][0], 0) + 1;
    let best = keys[0], bv = -1e9;
    for (const k of keys) {
      const [n, sum] = arms[k];
      const home = k === 'base', w = home ? 10 : 3;                   // 원래 스타일은 더 믿고 시작
      const prior = (side === 'off' ? 1.4 : -1.4) + (home ? 0.25 : 0); // 처음 기대값(공격권당 점수)
      const mean = (sum + prior * w) / (n + w);
      const v = mean + 0.3 * Math.sqrt(Math.log(total + 1) / (n + 1)) + rnd(ai) * 0.03;
      if (v > bv) { bv = v; best = k; }
    }
    return best;
  }
  // 고른 전술의 판단 값을 적용(정확도·반응 같은 실력 값은 난이도 그대로)
  function applyArm(ai) {
    const c = ai.cur, st = ai.st, L = BB.AI_LEVELS.genius;
    if (!c) return;
    const S = BB.AI_STYLES[(c.side === 'off' ? OFF_ARMS : DEF_ARMS)[c.arm] || ai.style] || BB.AI_STYLES.slasher;
    if (c.side === 'off') Object.assign(st, { preferDist: S.preferDist, shootOpen: S.shootOpen, driveBias: S.driveBias, dashUse: Math.min(0.9, S.dashUse * L.dashMul), fakeUse: S.fakeUse, wiggle: S.wiggle || 0, gaugeSigma: Math.min(S.gaugeSigma, 0.1) * L.sigmaMul });
    else Object.assign(st, { guardDist: S.guardDist, stealRate: S.stealRate * L.stealMul, blockRate: Math.min(1, S.blockRate * L.blockMul), reaction: Math.max(0.07, S.reaction + L.reactAdd), bite: Math.max(0.03, Math.min(1, S.bite + L.miss)), crash: !!S.crash });
    adapt(ai);
  }
  // 관찰한 습관으로 세부 판단 다듬기(전술 위에 덧붙임)
  function adapt(ai) {
    const r = rates(ai.prof), st = ai.st, p = ai.prof;
    if (p.poss >= 4 && r.fakeRate > 0.3) st.bite = 0.03;                                   // 페이크가 잦은 상대: 안 속음
    if ((p.aiFakes >= 3 && r.bite > 0.4) || (p.aiShots >= 4 && r.blockJ > 0.45)) st.fakeUse = Math.max(st.fakeUse || 0, 0.7); // 잘 뜨는 상대: 페이크
    if (p.closeT >= 6 && r.stealAgg > 0.3) st.dashUse = Math.max(st.dashUse || 0, 0.8);     // 손이 바쁜 상대: 대시로 피함
    st.anticipate = r.shotsN >= 4 && r.pClose > 0.5; // 골밑 공격을 미리 읽고 블록 반응을 앞당김
    st.patient = p.poss >= 4 && r.dashRate > 0.5;   // 대시 중엔 손을 안 뻗음
  }

  function createAI(team, styleKey, seed, levelKey) {
    const base = BB.AI_STYLES[styleKey] || BB.AI_STYLES.slasher;
    const L = BB.AI_LEVELS[levelKey] || BB.AI_LEVELS.hard;
    const st = Object.assign({}, base, {
      gaugeSigma: base.gaugeSigma * L.sigmaMul, reaction: Math.max(0.07, base.reaction + L.reactAdd),
      stealRate: base.stealRate * L.stealMul, blockRate: Math.min(1, base.blockRate * L.blockMul), bite: Math.max(0.03, Math.min(1, base.bite + L.miss)),
      superUse: L.superUse, thinkAdd: L.think, smart: !!L.smart, rim: Math.min(0.9, (L.rim || 0) * (0.55 + base.blockRate * 0.75)), counter: !!L.counter, dashUse: Math.min(0.9, base.dashUse * (L.dashMul || 1)),
    });
    const ai = { team, st, seed: seed | 0 || 777, mem: { plan: null, planT: 0, releaseAt: 0, react: -1, lastTick: 0, hold: 0, last: 0 } };
    if (L.learn) {
      // 지난 기록은 옅게(×0.7) 이어받아 이번 경기에 쌓는다
      const p = loadLearn();
      for (const k of Object.keys(p)) if (k === 'shots') p.shots = p.shots.map((v) => v * 0.7); else if (k !== 'games' && k !== 'off' && k !== 'def') p[k] *= 0.7;
      for (const side of ['off', 'def']) for (const k of Object.keys(p[side])) p[side][k] = p[side][k].map((v) => v * 0.9);
      ai.prof = p; ai.prof0 = JSON.parse(JSON.stringify(p)); ai.obs = { fakeWatch: 0, shotWatch: 0, mode: null }; ai.cur = null; ai.style = BB.AI_STYLES[styleKey] ? styleKey : 'slasher'; st.learn = true;
      adapt(ai);
    }
    return ai;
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
  // ── 되풀이 읽기(어려움부터) [사용자 요청 2026-12-23] "같은 공격이 3번쯤 반복되면 막는 방법을 바꾸게" ──
  //  상대의 최근 공격 5번 중 같은 것이 3번이면 그 공격을 읽은 것(m.read). 다른 공격을 섞으면 풀린다
  function watch(ai, s) {
    const m = ai.mem, o = 1 - ai.team, h = m.hist || (m.hist = []);
    for (const e of s.events) {
      if (e.who !== o) continue;
      if (e.type === 'jump' && e.dunk) h.push('dunk');
      else if (e.type === 'oopToss') h[h.length - 1] = 'oop';
      else if (e.type === 'shot') { const k = e.touch || (e.fade ? 'fade' : e.value === 3 ? 'three' : 'mid'); if (k === 'clutch' && h[h.length - 1] === 'dunk') h[h.length - 1] = k; else h.push(k); }
      else if (e.type === 'reach' || e.type === 'steal' || e.type === 'ankle') (m.reach || (m.reach = [])).push(s.tick);
      else continue;
      while (h.length > 5) h.shift();
      m.read = ''; for (const k of h) if (h.filter((q) => q === k).length >= 3) m.read = k;
    }
    if (m.reach) { while (m.reach.length && s.tick - m.reach[0] > 15 / C.dt) m.reach.shift(); m.handy = m.reach.length >= 3; } // 15초 안에 3번 넘게 손을 뻗는 상대
  }
  function think(ai, s) {
    const me = s.players[ai.team];
    if (ai.st.counter) watch(ai, s);
    if (ai.prof) observe(ai, s);
    let out = thinkRaw(ai, s);
    if (wantItem(ai, s)) out |= BTN.ITEM;
    // 수비 손 들기(↓)는 계속 누르고 있어야 하므로 상대가 공을 가졌을 때는 떼지 않는다
    const edge = s.ball.holder === 1 - ai.team ? EDGE & ~BTN.DOWN : EDGE;
    if (!me.charging && !me.dunk) out &= ~(out & ai.mem.last & edge);
    // [버그 수정 2027-01-01] 자리를 맞추다 같은 방향을 짧게 두 번 누르면 규칙이 대시로 봐서, 수비하다 뜻 없이 튀어 나갔다 → 그 짧은 동안은 다시 누르지 않는다
    if (s.ball.holder === 1 - ai.team && !(out & BTN.DASH) && me.onGround && me.dashCD <= 1 && s.tick - me.tapT <= C.doubleTapWindow / C.dt + 1) out &= ~(me.tapDir > 0 ? BTN.R : me.tapDir < 0 ? BTN.L : 0) | me.prevBtn;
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
        // 덩크 중 수비가 같이 떠서 막으려 하면 가끔 더블 클러치(↓)
        if (me.dunk) { if (!op.onGround && Math.abs(op.x - me.x) < 1.3 && op.vy > -1 && rnd(ai) < 0.035 * (st.superUse || 1)) return BTN.UP | BTN.DOWN; return BTN.UP; }
        const aimB = m.bankAim ? BTN.DOWN : 0;
        return me.marker >= m.releaseAt ? aimB : (me.charging === 2 ? BTN.ACT : BTN.UP | aimB);
      }
      if (me.act === 'fake') { return 0; }
      const opBetween = Math.sign(op.x - me.x) === toRim && Math.abs(op.x - me.x) < Math.max(dist, 0.1) + 0.3;
      const gap = Math.abs(op.x - me.x);
      const open = !opBetween || gap > st.shootOpen;
      const startShot = (kind) => {
        m.releaseAt = Math.max(0.05, Math.min(1.05, C.greenCenter + gauss(ai) * st.gaugeSigma));
        m.bankAim = kind === 1 && dist >= C.bankMin + 0.3 && dist <= C.bankMax && rnd(ai) < 0.3;
        // 수비가 바짝 붙어 있으면 가끔 페이더웨이(골대 반대 방향키 + ↑)
        if (kind === 1 && gap < 1.0 && dist > C.dunkRange + 0.8 && dist < C.threeDist + 0.5 && rnd(ai) < 0.45) return BTN.UP | (toRim > 0 ? BTN.L : BTN.R);
        // 손 든 수비가 앞에 있으면 X슛을 못 쏘므로 점프슛으로
        return kind === 2 && !(op.hands && gap < C.guardRange) ? BTN.ACT : BTN.UP;
      };
      // 특수기
      if (me.superM >= 1 && me.onGround && !BB.SUPERS[me.superKind].noBall) {
        const k = me.superKind;
        const want = k === 'rainbow' ? dist > C.threeDist + 0.5 : k === 'thunder' ? dist > 3 && opBetween
          : k === 'tornado' ? opBetween && gap < 2.2 && dist > 1.6 : k === 'fire' ? dist > C.dunkRange + 0.5 : k === 'freeze' ? opBetween && gap < C.freezeRange * 0.7 : dist > 2;
        if (want && rnd(ai) < 0.05 * st.superUse) return BTN.SUP;
      }
      if (dist <= C.dunkRange * 0.95 && me.onGround) return BTN.UP; // 덩크
      // 헛손질한 상대는 바로 뚫는다. 손이 잦은 상대(어려움부터 알아챔)는 닿기 전에 대시로 피한다
      const D = toRim > 0 ? BTN.R : BTN.L;
      if (op.act === 'whiff' && me.onGround && st.rim > 0.2) { m.plan = 'drive'; m.planT = 0.3; return me.dashCD === 0 && dist > 2 ? BTN.DASH | D : D; }
      if (m.handy && opBetween && gap < 1.25 && op.stealCD === 0 && me.dashCD === 0 && me.onGround && rnd(ai) < 0.3) return BTN.DASH | D;
      // 유로 스텝: 골대 쪽으로 대시하는데 앞을 수비가 막고 있으면 ↓ (한 대시에 한 번만 정함)
      if (me.dashT > 0 && me.onGround && me.facing === toRim && opBetween && gap < C.euroRange && op.onGround) {
        const id = s.tick - (Math.round(C.dashTime / C.dt) - me.dashT);
        if (m.euroDash !== id) { m.euroDash = id; m.euroGo = rnd(ai) < 0.4; }
        if (m.euroGo) return BTN.DOWN | (toRim > 0 ? BTN.R : BTN.L);
      }
      // 플로터: 골대로 달리는데 수비가 앞(골밑)에 있으면 X로 띄워 넘김
      if (me.onGround && me.facing === toRim && Math.abs(me.vx) > C.runSpeed * 0.55 && dist > C.dunkRange && dist < C.floaterMax - 0.2 && opBetween && gap < 1.6 && rnd(ai) < 0.06) return BTN.ACT | (toRim > 0 ? BTN.R : BTN.L);
      // 셀프 앨리웁: 골대 쪽으로 대시하는 중, 앞이 비었으면 가끔(같은 대시에서 한 번만 정함)
      if (me.dashT > 0 && me.onGround && me.facing === toRim && dist > C.dunkRange + 0.2 && dist < C.oopMax - 0.4 && (!opBetween || gap > 1.6)) {
        if (m.oopDash !== s.tick - (Math.round(C.dashTime / C.dt) - me.dashT)) { m.oopDash = s.tick - (Math.round(C.dashTime / C.dt) - me.dashT); m.oopGo = m.oopPlan || rnd(ai) < 0.35; m.oopPlan = false; }
        if (m.oopGo) return BTN.UP | (toRim > 0 ? BTN.R : BTN.L);
      }
      // 앞이 비었고 앨리웁 거리 조금 밖이면, 가끔 골대 쪽으로 대시해서 앨리웁을 노림
      if (me.onGround && me.dashCD === 0 && me.act !== 'fake' && (!opBetween || gap > 2.0) && dist > C.oopMax - 0.9 && dist < C.oopMax + 1.4 && rnd(ai) < 0.008) { m.oopDash = -1; m.oopPlan = true; return BTN.DASH | (toRim > 0 ? BTN.R : BTN.L); }
      // 학습형: 상대가 페이크에 속아 떠 있으면 그 틈에 쏘거나 제친다
      if (st.learn && !op.onGround && me.onGround && gap < 1.6 && me.act !== 'fake') { if (dist < C.threeDist + 1.5) return startShot(1); if (me.dashCD === 0) return BTN.DASH | (toRim > 0 ? BTN.R : BTN.L); }
      // 똑똑한 공격(프로·전설): 수비가 바짝 붙고 스틸할 수 있는 상태면 대시로 빠져나감(대시 중엔 스틸 불가)
      if (st.smart && opBetween && gap < 0.95 && op.stealCD === 0 && me.dashCD === 0 && me.onGround && rnd(ai) < 0.08) return BTN.DASH | (toRim > 0 ? BTN.R : BTN.L);
      if (m.planT <= 0) {
        m.planT = Math.max(0.12, 0.22 + rnd(ai) * 0.2 + st.thinkAdd);
        m.plan = 'drive';
        const inPref = dist >= st.preferDist[0] && dist <= st.preferDist[1];
        if (inPref && open && rnd(ai) < 0.75) m.plan = 'shoot';
        else if (opBetween && gap < 0.9) {
          const r = rnd(ai), du = me.dashCD === 0 ? st.dashUse : 0; // 대시를 못 쓸 때는 그 몫을 페이크가 아니라 나머지 모두가 나눠 갖는다
          if (st.wiggle && r < st.wiggle) { m.plan = 'wiggle'; m.hold = 0; }
          else if (r < du) m.plan = 'dash';
          else if (r < du + st.fakeUse * 0.5) m.plan = 'fake';
          else if (r < du + st.fakeUse * 0.5 + (1 - st.driveBias) * 0.5) m.plan = 'stepback';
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

    if (b.holder !== 1 - i) m.holdBy = -1;
    // ── 수비: 상대가 공을 가짐 ──
    if (b.holder === 1 - i) {
      const drx = BB.Sim.rimX(defHoop);
      const toDef = Math.sign(drx - op.x) || 1;
      // 상대가 멀리 있으면 원 근처에서 기다리다 다가감(원본 AI처럼)
      const opDist = Math.abs(drx - op.x);
      let gx = op.x + toDef * st.guardDist;
      // [밸런스 패치 2026-12-21] "AI가 맨 끝에 가면 압박을 안 한다" → 멀리서 기다리는 건 잠깐(0.8초)만.
      //  상대가 끝에서 버티면 따라 나가 붙는다(이기고 있는 상대가 시간을 끌 때·남은 시간 20초 안이면 바로)
      const far = opDist > C.courtW * 0.55;
      m.farT = far ? (m.farT || 0) + dt : 0;
      const stall = s.score[op.team] > s.score[me.team] || s.clock < 20 || s.overtime;
      const press = !far || m.farT > 0.8 || stall;
      if (!press) gx = drx - toDef * (C.threeDist + 1.6);
      // 빅맨: 원 밖 멀리 있는 상대는 원 안쪽에서 기다린다(멀리서 쏘는 슛에 약함). 그래도 끝에서 버티면 나감
      else if (st.rimProtect && opDist > C.threeDist + 0.8 && opDist <= C.courtW * 0.55) gx = drx - toDef * (C.threeDist - 0.4);
      // 되풀이하는 공격에 맞춰 자리를 바꾼다: 돌진은 골밑에서 기다리고, 외곽·플로터는 바짝 붙는다
      const rd = m.read || '';
      if ((rd === 'dunk' || rd === 'oop') && opDist < C.oopMax + 1) gx = drx - toDef * 0.55;
      else if (rd === 'three' || rd === 'mid' || rd === 'fade') gx = op.x + toDef * 0.5;
      else if (rd === 'floater' && opDist < C.floaterMax + 1.5) gx = op.x + toDef * 0.45;
      // 공을 들고 5초 넘게 버티면 다가가서 압박한다(멀찍이 서서 연장전이 안 끝나던 문제)
      if (m.holdBy !== 1 - i) { m.holdBy = 1 - i; m.holdT = 0; }
      m.holdT += dt; if (m.holdT > 5) gx = op.x + toDef * 0.4;
      move(gx - me.x);
      // 골밑 돌진 읽기: 한 번 파고들 때마다 한 번만 정한다. 늦게 뛰면 못 막으므로 상대가 뜨는 순간에 맞춰 같이 뛴다
      const driveIn = op.onGround && opDist < 2.6 && op.vx * toDef > C.runSpeed * 0.4;
      if (!driveIn && op.onGround) m.rimSet = false;
      else if (driveIn && !m.rimSet) { m.rimSet = true; m.rimGo = rnd(ai) < (rd === 'dunk' || rd === 'oop' ? Math.max(0.9, st.rim) : rd ? st.rim * 0.5 : st.rim); }
      if (m.rimGo && m.rimSet && me.onGround && opDist < C.dunkRange + 0.12 && Math.abs(op.x - me.x) < 1.4) { m.rimGo = false; m.react = 1e9; return BTN.UP; }
      // 공이 없을 때 쓰는 특수기: 자석 손은 상대가 골밑에 오거나 슛을 준비할 때, 불꽃 손은 미리
      //  (메테오·번개·회오리 중이거나 림에 매달린 공은 못 끌어오므로 그때는 아낀다)
      if (me.superM >= 1 && me.onGround && me.superKind === 'magnet' && !['super', 'thunder', 'spin', 'hang'].includes(op.act) && Math.abs(b.x - me.x) < C.magnetRange - 0.3 && (op.charging || opDist < 3) && rnd(ai) < 0.2 * st.superUse) return BTN.SUP;
      if (me.superM >= 1 && me.onGround && me.superKind === 'fire' && rnd(ai) < 0.02 * st.superUse) return BTN.SUP;
      // 얼음 땡: 상대가 골밑에 오거나 슛을 준비할 때
      if (me.superKind === 'freeze' && me.superM >= 1 && me.onGround && Math.abs(op.x - me.x) < C.freezeRange * 0.8 &&
          (op.charging || Math.abs(drx - op.x) < 3.5) && rnd(ai) < 0.25 * st.superUse) return BTN.SUP;
      // 상대 점프슛·덩크 → 반응 후 블록 점프 (학습형은 상대가 자주 하는 공격이면 더 빨리 반응)
      if ((op.charging || op.dunk) && !op.onGround) {
        m.fakeSeen = false; const outer = rd === 'three' || rd === 'mid' || rd === 'fade'; // 읽은 외곽 슛은 뜨자마자 따라 뛴다
        if (m.react < 0) m.react = s.tick + Math.round(((st.anticipate && op.dunk ? 0.05 : outer ? 0.04 : st.reaction) + rnd(ai) * 0.1) / dt);
        if (s.tick >= m.react && me.onGround && Math.abs(op.x - me.x) < 1.5 && rnd(ai) < (outer ? 0.95 : st.blockRate)) { m.react = 1e9; return BTN.UP; }
      } else if (op.act === 'fake') {
        m.react = -1; // [버그 수정 2027-01-01] 페이크를 본 때를 슛을 본 때로 적어 둬서, 페이크 바로 뒤의 슛은 반응 시간 없이 막았다
        if (!m.fakeSeen) { m.fakeSeen = true; if (rnd(ai) < st.bite && me.onGround && Math.abs(op.x - me.x) < 1.4) return BTN.UP; }
      } else { m.react = -1; m.fakeSeen = false; }
      // [사용자 요청 2026-12-21] 손 들기(↓): 슛 거리 안의 상대 앞에 붙으면 손을 들어 슛을 방해(난이도가 높을수록 자주)
      if (b.holder === 1 - i && me.onGround) {
        const ahead = (me.x - op.x) * toDef;
        if (s.tick % 30 === 0) m.handsGo = rnd(ai) < 0.25 + st.blockRate * 0.6;
        if ((m.handsGo || rd === 'three' || rd === 'mid') && ahead > 0 && ahead < C.guardRange - 0.1 && opDist < C.threeDist + 1.8) btn |= BTN.DOWN;
      }
      // 스틸
      //  읽힌 뒤에는 공이 드러날 때만 노린다(헛손질하면 크게 뚫리므로)
      const bare = op.act === 'fake' || op.charging === 2 || op.stillT > 30;
      const wise = bare || !me.readN || rnd(ai) < Math.max(0, st.thinkAdd || 0) * 2; // 낮은 난이도는 가끔 무리한다
      if (wise && Math.abs(op.x - me.x) < C.stealRange && me.stealCD === 0 && me.onGround && op.onGround && !(st.smart && (op.dashT > 0 || op.xoverT > 0)) && !(st.patient && op.dashCD > 0 && op.dashT > 0) && rnd(ai) < st.stealRate * 0.12) btn |= BTN.ACT;
      return btn;
    }

    // ── 루즈볼 / 슛 비행 중 ──
    m.react = -1;
    if (b.state === 'flight' && b.shooter === 1 - i) {
      // 플로터·더블 클러치(레이업 계열): 올라가는 공이 가까우면 타이밍 맞춰 블록 점프
      if (b.floater && b.vy > 0 && me.onGround && Math.abs(b.x - me.x) < 1.0 && b.y > C.playerH && rnd(ai) < (m.read === 'floater' ? 0.8 : st.blockRate * 0.35)) return BTN.UP;
      // 리바운드 자리로
      const drx = BB.Sim.rimX(defHoop);
      move(drx + (drx < C.courtW / 2 ? 1 : -1) * 0.9 - me.x);
      return btn;
    }
    const lead = b.x + b.vx * 0.25;
    // [버그 수정] 루즈볼은 정확히 따라간다(쉬운 난이도의 넓은 '느슨함'이 줍는 거리 0.42m보다 커서 공 옆에 서 있기만 하던 문제)
    { const d = lead - me.x; if (d < -0.1) btn |= BTN.L; else if (d > 0.1) btn |= BTN.R; }
    // 자석 손: 상대 쪽에 더 가까운 루즈볼을 끌어옴
    if (me.superM >= 1 && me.onGround && me.superKind === 'magnet' && b.state === 'loose' && !b.superShot && !b.dunk && Math.abs(b.x - me.x) < C.magnetRange - 0.3 && Math.abs(op.x - b.x) + 0.5 < Math.abs(me.x - b.x) && rnd(ai) < 0.1 * st.superUse) return BTN.SUP;
    // 림 위에 있는 공(바스켓 인터페어런스로 못 잡음)에는 점프하지 않고, 떨어져 나오기를 기다린다
    const onRim = b.y > C.rimY - 0.3 && [0, 1].some((h) => Math.abs(b.x - BB.Sim.rimX(h)) < C.rimR + 0.35);
    if (me.onGround && !onRim && Math.abs(b.x - me.x) < (st.crash ? 1.1 : 0.8) && b.y > C.playerH + 0.3 && b.y < C.playerH + 2.2 && b.vy < 1) btn |= BTN.UP;
    return btn;
  }

  BB.AI = { createAI, think, saveLearn, resetLearn, loadLearn, learnInsights };
})();

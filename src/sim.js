// 경기 시뮬레이션 (화면과 분리된 순수 로직)
// - step(state, [입력0, 입력1])만으로 진행 → 같은 입력이면 같은 결과(결정적)
// - state는 JSON으로 그대로 저장/복사 가능 → 나중에 온라인 대전(입력 동기화·롤백)에 사용
// - 선수 능력치(stats)는 배율로만 반영 → 성장 시스템을 붙이고, 공정 대전에서는 전부 1로 고정
window.BB = window.BB || {};
(function () {
  const C = BB.CONFIG;
  const BTN = (BB.BTN = { L: 1, R: 2, UP: 4, DOWN: 8, ACT: 16, SUP: 32, DASH: 64, ITEM: 128 });

  function rand(s) {
    // mulberry32 (state.seed에 상태 저장)
    let t = (s.seed = (s.seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  // 능력 카드(퍼크): 수치로 타이밍·조작감을 바꾸지 않고, 선택지를 바꾸는 효과만 둔다
  const has = (p, k) => !!(p.perks && p.perks.indexOf(k) >= 0);
  const gainSuper = (p, amt) => { p.superM = Math.min(1, p.superM + amt * (has(p, 'battery') ? 1.35 : 1) * (p.superKind === 'magnet' ? C.magnetGainMul : 1)); };
  const rimX = (hoop) => (hoop === 0 ? C.rimInset : C.courtW - C.rimInset);
  const targetHoop = (team) => (team === 0 ? 1 : 0); // 0팀은 오른쪽 골대 공격
  const towardTarget = (team) => (team === 0 ? 1 : -1);

  const DEFAULT_STATS = { speed: 1, jump: 1, shot: 1, steal: 1, block: 1 };
  // 드리블 높이 표(브라우저마다 Math.cos의 마지막 자리가 달라 온라인에서 어긋나지 않도록 미리 반올림해 둠)
  const DRIB = []; for (let k = 0; k < 27; k++) DRIB.push(Math.round(Math.abs(Math.cos(k / 27 * Math.PI)) * 1e4) / 1e4);

  // 특수기(슈퍼) 종류: 게이지를 다 모으면 Z
  //  meteor  메테오 덩크  — 어디서든 림으로 날아가 내리꽂기(막을 수 없음, 2점)
  //  rainbow 무지개 슛    — 어디서든 높은 무지개 궤적, 반드시 들어가는 3점(막을 수 없음)
  //  thunder 번개 돌파    — 번개처럼 질주, 지나친 수비수는 감전되어 멈춤, 골밑에서 자동 덩크
  //  freeze  얼음 땡      — 공이 없어도 사용. 가까운 상대를 얼리고, 상대가 공을 가졌으면 떨어뜨림
  //  tornado 회오리 스핀  — 공을 든 채 회오리처럼 돌며 돌진, 부딪힌 수비수를 날려 보냄(공은 그대로)
  //  magnet  자석 손      — 공이 없을 때만. 4.5m 안에 있는 공(상대 손·공중·바닥)을 내 손으로 끌어옴
  //  fire    불꽃 손      — 6초 동안 내 슛의 초록 띠가 넓어지고, 거리·수비 견제와 상관없이 초록이면 성공
  const SUPERS = (BB.SUPERS = {
    meteor: { name: '메테오 덩크', needBall: true },
    rainbow: { name: '무지개 슛', needBall: true },
    thunder: { name: '번개 돌파', needBall: true },
    freeze: { name: '얼음 땡', needBall: false },
    tornado: { name: '회오리 스핀', needBall: true },
    magnet: { name: '자석 손', needBall: false, noBall: true },
    fire: { name: '불꽃 손', needBall: false },
  });
  // 오뚝이(능력 카드): 멈춤·어지러움·얼음 시간이 반으로
  const stunFrames = (o, sec) => Math.round(sec * (has(o, 'tough') ? 0.5 : 1) / C.dt);

  // 아이템(액티브 스킬): C 키. 경기 중 게이지가 차면 한 번 쓰고 다시 충전. 지고 있으면 더 빨리 참(언더독 충전).
  //  각 아이템은 플레이 스타일이 다르고, 효과는 짧고 한 번뿐이라 아이템만으로는 이길 수 없게 했다.
  //  rc = 레벨 1·2·3의 충전 시간(초). 레벨은 충전 시간만 줄어든다(효과 크기는 같음).
  const ITEMS = (BB.ITEMS = {
    shoes: { name: '로켓 운동화', icon: '🚀', type: '스피드', desc: '3.5초 동안 달리기·대시가 20% 빨라짐', rc: [22, 19, 16] },
    scope: { name: '조준경', icon: '🎯', type: '슈터', desc: '8초 안의 다음 슛 1번: 초록 띠 1.7배, 먼 거리도 초록이면 성공(페이더웨이는 92%)', rc: [26, 22, 19] },
    glove: { name: '끈끈이 장갑', icon: '🧤', type: '수비', desc: '6초 안의 다음 스틸 1번: 성공률 +30%, 손 닿는 거리 +0.25m', rc: [20, 17, 14] },
    pad: { name: '보호대', icon: '🛡️', type: '버티기', desc: '5초 동안 어지러움·감전·얼음·날아감에 걸리지 않음', rc: [24, 20, 17] },
    spring: { name: '스프링', icon: '🦘', type: '공중', desc: '6초 안의 다음 점프 1번: 약 45% 더 높이, 덩크 거리 +0.6m', rc: [22, 19, 16] },
    battery: { name: '보조 배터리', icon: '🔋', type: '특수기', desc: '특수기 게이지 +35% 바로 충전', rc: [30, 26, 22] },
    wax: { name: '미끄럼 왁스', icon: '🧽', type: '함정', desc: '내 앞 바닥에 왁스(6초). 밟은 상대는 0.7초 미끄러져 멈춤', rc: [24, 20, 17] },
    megaphone: { name: '응원 메가폰', icon: '📣', type: '언더독', desc: '지고 있을 때만: 6초 동안 초록 밖 슛 +15%, 수비 견제 무시', rc: [18, 15, 12] },
  });
  const itemRc = (p) => (ITEMS[p.item] ? ITEMS[p.item].rc[Math.max(0, Math.min(2, (p.itemLv || 1) - 1))] : 999);
  // 멈춤 효과를 거는 곳은 모두 여기로: 보호대 중이면 막힘
  function stunPlayer(s, o, idx, act, sec) {
    if (o.guardT > 0) { emit(s, 'guard', { who: idx }); return false; }
    o.act = act; o.actT = Math.max(1, stunFrames(o, sec)); o.charging = 0; o.dunk = false; o.dashT = 0; o.oop = false; // 언 채로 앨리웁을 잡아 꽂던 것
    return true;
  }

  function makePlayer(team, stats, superKind, perks, item) {
    const it = item && ITEMS[item.k] ? item : null;
    return {
      item: it ? it.k : '', itemLv: it ? Math.max(1, Math.min(3, it.lv | 0 || 1)) : 1, itemM: it ? 0.35 : 0,
      spdT: 0, scopeT: 0, scopeOn: false, gloveT: 0, guardT: 0, springT: 0, hopeT: 0,
      perks: (perks || []).slice(0, 3), fakeBuff: 0,
      superKind: SUPERS[superKind] ? superKind : 'meteor', xoverT: 0, xoverFrom: 1, xoverCD: 0,
      team, x: 0, y: 0, vx: 0, vy: 0, facing: team === 0 ? 1 : -1, onGround: true,
      act: 'idle', actT: 0,          // idle/run/charge/dunk/fake/stun/whiff/dash/super/hang
      charging: 0,                   // 0 없음, 1 점프슛, 2 제자리슛
      chargeT: 0, marker: 0, chargeFrom3: false,
      dunk: false, dunkT: 0,
      dashT: 0, dashCD: 0, stealCD: 0, readN: 0, readT: 0, stillT: 0, lungeV: 0, // read: 스틸이 읽힌 정도
      prevBtn: 0, tapDir: 0, tapT: -999,
      superM: 0, superTick: -99999, oop: false, dashEnd: -999, fade: false, bankAim: false, clutchT: 0, fireT: 0, spinHit: false,
      stats: Object.assign({}, DEFAULT_STATS, stats || {}),
    };
  }

  function createMatch(opts) {
    opts = opts || {};
    const s = {
      tick: 0, freezeT: 0, freezeBy: -1, freezeKind: '',
      seed: (opts.seed >>> 0) || 12345,
      phase: 'countdown', phaseT: 0,
      clock: opts.matchTime || C.matchTime,
      score: [0, 0],
      overtime: false,
      winner: -1,
      players: [0, 1].map((t) => makePlayer(t, opts.stats && opts.stats[t], opts.supers && opts.supers[t], opts.perks && opts.perks[t], opts.items && opts.items[t])),
      traps: [],
      ball: { x: C.courtW / 2, y: 1.2, vx: 0, vy: 0, holder: -1, state: 'dead', shooter: -1, value: 2,
              flightT: 0, touched: false, lock: [0, 0], superShot: false, lastShot: null, magnet: -1, sure: false, behind: false, noScore: false, rainbow: false },
      events: [],
      fg: [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]],
      tl: [0, 1].map(() => ({ dunk: 0, three: 0, blk: 0, stl: 0, ank: 0, down: 0 })), lead: null, // down: 가장 크게 뒤진 점수, lead: 마지막으로 앞서 나간 골
      lastShotInfo: null,
    };
    placeTipoff(s);
    for (let t = 0; t < 2; t++) if (opts.superStart && opts.superStart[t] > 0) s.players[t].superM = Math.min(0.5, +opts.superStart[t] || 0); // (커리어 소모품: 특수기 게이지를 조금 채우고 시작)
    for (let t = 0; t < 2; t++) if (opts.head && opts.head[t] > 0) s.score[t] = Math.min(9, Math.floor(opts.head[t])); // (커리어 하드 모드: 상대가 몇 점 앞선 채로 시작)
    return s;
  }

  function placeTipoff(s) {
    const mid = C.courtW / 2;
    const [a, b] = s.players;
    Object.assign(a, { x: mid - 0.7, y: 0, vx: 0, vy: 0, facing: 1, onGround: true, act: 'idle', charging: 0, dunk: false });
    Object.assign(b, { x: mid + 0.7, y: 0, vx: 0, vy: 0, facing: -1, onGround: true, act: 'idle', charging: 0, dunk: false });
    Object.assign(s.ball, { x: mid, y: 1.0, vx: 0, vy: 0, holder: -1, state: 'dead', shooter: -1, touched: false, superShot: false });
  }

  function emit(s, type, data) {
    s.events.push(Object.assign({ type, tick: s.tick }, data || {}));
    const L = s.tl; if (!L) return; // 경기 기록(세리머니 장면 고르기용). 상태 안에 있어서 온라인 롤백 때도 같이 되돌아감
    if (type === 'block') L[data.who].blk++; else if (type === 'steal') L[data.who].stl++; else if (type === 'ankle' || type === 'broke') L[data.by].ank++;
  }

  // ── 공 위치(들고 있을 때) ───────────────────────────
  function heldBallPos(s, p) {
    const H = C.playerH;
    if (p.charging || p.dunk || p.act === 'super' || p.act === 'fake') {
      return { x: p.x + p.facing * 0.18, y: p.y + H + 0.12 };
    }
    if (p.act === 'thunder') return { x: p.x + p.facing * 0.25, y: p.y + 0.75 };
    // 더블 클러치: 덩크하려던 공을 허리 아래로 끌어내려 반대 손으로(수비 손이 닿지 않는 곳)
    if (p.act === 'clutch') { const t = 1 - p.clutchT / Math.max(1, Math.round(C.clutchTime / C.dt)); return { x: p.x + p.facing * (0.2 - 0.38 * t), y: p.y + 1.25 - 0.55 * Math.sin(Math.min(1, t * 1.3) * Math.PI / 2) }; }
    // 유로 스텝: 드리블을 멈추고 공을 가슴에 끼고 두 걸음
    if (p.act === 'euro') return { x: p.x - p.facing * 0.05, y: p.y + 1.0 };
    if (p.act === 'spin') return { x: p.x + p.facing * 0.3, y: p.y + 0.8 }; // 화면에서는 몸과 함께 돌아 보임
    // 크로스오버: 방향을 바꾸면 공이 낮게 몸 앞을 지나 반대쪽 손으로
    if (p.xoverT > 0) {
      const t = 1 - p.xoverT / C.crossoverTime;
      return { x: p.x + p.xoverFrom * 0.34 * (1 - 2 * t), y: p.y + 0.16 + 0.3 * Math.abs(1 - 2 * t) };
    }
    // 드리블: 0.45초 주기로 바닥에 튀김
    const h = 0.18 + 0.55 * DRIB[s.tick % 27];
    return { x: clamp(p.x + p.facing * 0.34, C.ballR, C.courtW - C.ballR), y: p.y + h }; // 벽에 붙어도 공이 코트 밖으로 안 나가게
  }

  function giveBall(s, i) {
    const b = s.ball, p = s.players[i];
    b.holder = i; b.state = 'held'; b.touchKind = ''; b.fgZone = -1; b.shooter = -1; b.touched = false; b.superShot = false; b.rainbow = false; b.behind = false; b.noScore = false; b.magnet = -1; b.sure = false; b.bank = -1; b.banked = false; b.oop = -1; b.alley = false; b.floater = false;
    p.xoverT = 0;
    const hp = heldBallPos(s, p); b.x = hp.x; b.y = hp.y; b.vx = 0; b.vy = 0;
  }

  function looseBall(s, vx, vy, lockIdx) {
    const b = s.ball;
    b.holder = -1; b.state = 'loose'; b.touchKind = ''; b.rimLive = false; b.fgZone = -1; b.vx = vx; b.vy = vy; b.value = 2; b.dunk = false; b.behind = false; b.noScore = false; b.rainbow = false; b.superShot = false; b.magnet = -1; b.sure = false; b.bank = -1; b.banked = false; b.oop = -1; b.alley = false; b.floater = false;
    if (lockIdx >= 0) b.lock[lockIdx] = Math.round(C.pickupLock / C.dt);
  }

  // 거리별 성공률 표 보간
  function fgAt(tab, dist) {
    const D = C.fgDist;
    if (dist <= D[0]) return tab[0];
    for (let k = 1; k < D.length; k++) if (dist <= D[k]) { const u = (dist - D[k - 1]) / (D[k] - D[k - 1]); return tab[k - 1] + (tab[k] - tab[k - 1]) * u; }
    return tab[tab.length - 1];
  }
  // 야투 기록(결과 화면): 팀마다 [골밑 시도, 성공, 미들 시도, 성공, 3점 시도, 성공]
  //  (덩크하러 뛴 순간 시도로 세서 블록당한 덩크도 실패로 남김. 같은 공으로 동작을 바꾸면(덩크→슛, 덩크→더블 클러치) 시도를 옮김)
  function fgAtt(s, i, zone) { if (!s.fg) s.fg = [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]]; const b = s.ball; if (b.fgZone >= 0 && b.fgBy === i) s.fg[i][b.fgZone * 2]--; s.fg[i][zone * 2]++; b.fgZone = zone; b.fgBy = i; }
  // [사용자 요청 2026-12-21] 수비 손 들기(↓): 손 든 수비가 내 앞(골대 쪽) C.guardRange 안에 있으면 X슛 불가·점프슛 초록 좁아짐
  function handsOn(s, i) {
    const p = s.players[i], o = s.players[1 - i];
    if (!o.hands || !o.onGround) return false;
    const toRim = Math.sign(rimX(targetHoop(p.team)) - p.x) || towardTarget(p.team);
    const ahead = (o.x - p.x) * toRim;
    return ahead > -0.3 && ahead < C.guardRange;
  }
  // [버그 수정 2026-12-21] "골대에서 슛하는데 들어간다": 림 바로 밑(위로 똑바로 던지는 슛)·백보드 뒤에서 던진 슛은 거의/전혀 안 들어감
  function underRimCap(p, prob) {
    const rx = rimX(targetHoop(p.team)), inward = targetHoop(p.team) === 0 ? 1 : -1;
    const side = (p.x - rx) * inward; // +: 코트 쪽, -: 백보드 쪽
    if (side < -(C.boardOffset - 0.05)) return 0;            // 백보드 뒤
    if (Math.abs(side) < C.underRimDist) return Math.min(prob, C.underRimProb); // 림 바로 밑
    return prob;
  }
  const zoneOf = (dist, three) => (three ? 2 : dist <= C.paintDist ? 0 : 1);
  // ── 슛 발사 ────────────────────────────────────────
  function releaseShot(s, i, kind) {
    const p = s.players[i], b = s.ball, opp = s.players[1 - i];
    const hoop = targetHoop(p.team), rx = rimX(hoop);
    const hp = heldBallPos(s, p);
    const dist = Math.abs(rx - p.x);
    const m = p.marker;
    const d = m - C.greenCenter;
    // 성공 여부는 게이지 타이밍으로 먼저 정하고, 공 궤적은 그 결과에 맞게 보낸다.
    // (물리만으로 정하면 림 뒤쪽에 떨어진 공이 굴러 들어가는 등 타이밍과 결과가 어긋남)
    const perfect = (p.greenHalf || C.perfectHalf) * (0.85 + 0.15 * p.stats.shot);
    const ad = Math.abs(d);
    let grade, prob;
    // [사용자 요청 2026-12-21] "농구 실제 비율(야투율) 고려, 게임이니까 실제보다 조금 더 잘 들어가게"
    //  → 위치(거리)별 성공률 표(C.fgDist·fgPerfect…)를 타이밍 등급마다 따로 두고 거리로 보간. 수비 거리에 따라 견제
    //  불꽃 손·조준경·클러치(능력)는 예전처럼 '초록이면 무조건 성공'(페이더웨이만 92%)
    const onFire = p.fireT > 0, scoped = p.scopeOn;
    p.scopeOn = false;
    const sureGreen = onFire || scoped || (has(p, 'clutch') && s.clock <= 15 && !s.overtime);
    if (ad <= perfect) { grade = 'perfect'; prob = sureGreen ? 1 : fgAt(C.fgPerfect, dist); }
    else if (ad <= perfect * C.goodBandMul) { grade = d < 0 ? 'early' : 'late'; prob = fgAt(C.fgGood, dist); }
    else if (ad <= perfect * C.okBandMul) { grade = d < 0 ? 'early' : 'late'; prob = fgAt(C.fgOk, dist); }
    else { grade = d < 0 ? 'early' : 'late'; prob = fgAt(C.fgBad, dist); }
    if (p.fade) prob *= C.fadeProbMul; // 페이더웨이: 몸이 뒤로 빠져 조금 덜 들어감(대신 견제 무시)
    if (grade !== 'perfect' && p.hopeT > 0) prob = Math.min(1, prob + 0.15); // 응원 메가폰
    // 뱅크슛 조준(↓를 누른 채 슛): 백보드를 쓰면 초록 밖이어도 조금 더 잘 들어간다
    const bankOK = p.bankAim && dist >= C.bankMin && dist <= C.bankMax;
    if (bankOK && grade !== 'perfect') prob = Math.min(1, prob + C.bankAimBonus);
    // 수비 견제: 실제 기록처럼 수비가 가까울수록 떨어짐(공중에 뜬 수비·블록 시도는 따로)
    const gapO = Math.abs(opp.x - p.x);
    const contested = gapO < C.contestNear && !(p.fakeBuff > 0) && !onFire && !(p.hopeT > 0) && !p.fade; // 페이더웨이: 뒤로 물러나며 쏴서 견제를 받지 않음
    if (contested && !(sureGreen && grade === 'perfect')) prob *= gapO < C.contestTight ? C.contestTightMul : C.contestNearMul;
    prob = underRimCap(p, Math.min(1, prob * p.stats.shot));
    const make = rand(s) < prob;
    let offset;
    if (make) offset = (rand(s) - 0.5) * 0.1;                       // 클린 또는 림 살짝
    else if (d < 0) offset = -(C.rimR + 0.1 + rand(s) * 0.25);      // 짧게: 앞 림
    else offset = C.rimR + 0.2 + rand(s) * 0.6;                      // 길게: 뒤 림·백보드
    // 목표점: 림 중심 + 오차(+는 슈터에게서 먼 쪽 = 길다)
    const dir = Math.sign(rx - p.x) || towardTarget(p.team);
    const tx = rx + dir * offset;
    const T = C.shotTimeBase + C.shotTimePerM * dist + (kind === 2 ? C.setShotExtraTime : 0);
    b.holder = -1; b.state = 'flight'; b.shooter = i; b.flightT = 0; b.touched = false; b.behind = false;
    b.dunk = false; b.superShot = false; b.noScore = !make; b.rimHits = 0; b.bank = -1; b.banked = false; b.oop = -1; b.alley = false; b.floater = false; b.touchKind = p.fade ? 'fade' : '';
    // [사용자 요청 2026-12-21] 뱅크슛: 들어가기로 정해진 중거리 슛 일부는 백보드(림 위)를 맞히고 튕겨 들어간다
    const bankCh = dist > C.threeDist ? C.bankChance3 : C.bankChance;
    const bank = make && (bankOK || (dist >= C.bankMin && (dist <= C.bankMax || dist > C.threeDist) && rand(s) < bankCh));
    // [버그 수정] 들어가기로 정해진 슛은 날아가는 동안 림·백보드에 걸리지 않게(골밑 아주 가까이서 던진 슛이 림 아래에 맞고 안 들어가던 문제)
    b.sure = make;
    b.x = hp.x; b.y = hp.y;
    if (bank) { // 백보드의 림 위 지점을 겨냥(닿는 순간 아래 물리에서 림 가운데로 꺾임)
      const bxHit = rx + dir * (C.boardOffset - C.ballR), yHit = C.rimY + C.bankHitY, Tb = T * 0.92;
      b.bank = hoop;
      b.vx = (bxHit - b.x) / Tb;
      b.vy = (yHit - b.y) / Tb + 0.5 * C.ballGravity * Tb;
    } else {
      b.vx = (tx - b.x) / T;
      b.vy = (C.rimY - b.y) / T + 0.5 * C.ballGravity * T;
    }
    b.value = p.chargeFrom3 ? 3 : 2;
    fgAtt(s, i, zoneOf(dist, b.value === 3));
    b.lock[i] = Math.round(0.25 / C.dt);
    p.charging = 0; p.act = p.onGround ? 'idle' : p.act;
    s.lastShotInfo = { team: p.team, marker: m, grade, offset, dist, value: b.value, prob, make, kind: (kind === 2 ? '제자리' : p.fade ? '페이더웨이' : '점프') + (bank ? '·뱅크' : '') };
    emit(s, 'shot', { who: i, grade, value: b.value, fire: onFire, fade: !!p.fade, bankAim: !!bankOK, set: kind === 2 });
    p.bankAim = false;
    if (grade === 'perfect') gainSuper(p, 0.05);
  }

  // 레이업 계열(더블 클러치·플로터): 게이지 없이 정해진 확률로, 정해진 비행시간의 포물선
  function releaseTouch(s, i, kind, prob, T) {
    const p = s.players[i], b = s.ball, hoop = targetHoop(p.team), rx = rimX(hoop);
    const hp = heldBallPos(s, p), dist = Math.abs(rx - p.x);
    const dir = Math.sign(rx - p.x) || towardTarget(p.team);
    // [버그 수정 2026-12-22] 골대 밑 슛 제한(underRimCap)은 위로 똑바로 던지는 슛에만: 골밑으로 파고드는 레이업까지 15%로 막혀 있었음
    const make = rand(s) < Math.min(1, prob * p.stats.shot);
    const offset = make ? (rand(s) - 0.5) * 0.08 : (rand(s) < 0.5 ? -(C.rimR + 0.08 + rand(s) * 0.15) : C.rimR + 0.15 + rand(s) * 0.3);
    const tx = rx + dir * offset;
    b.holder = -1; b.state = 'flight'; b.shooter = i; b.flightT = 0; b.touched = false; b.behind = false;
    b.dunk = false; b.superShot = false; b.noScore = !make; b.sure = make; b.rimHits = 0; b.bank = -1; b.banked = false; b.oop = -1; b.alley = false; b.floater = false;
    // [버그 수정 2026-12-31] 뛰자마자 ↓를 누르면 낮은 데서 던져 공이 림 높이까지 못 올라가고, 들어간 슛인데 0점이었다 → 림을 넘을 만큼 띄운다
    if (kind === 'clutch' && hp.y < C.rimY) T = Math.max(T, (0.7 + Math.sqrt(0.49 + 2 * C.ballGravity * (C.rimY - hp.y))) / C.ballGravity);
    b.x = hp.x; b.y = hp.y; b.vx = (tx - b.x) / T; b.vy = (C.rimY - b.y) / T + 0.5 * C.ballGravity * T;
    b.value = 2; b.lock[i] = Math.round(0.25 / C.dt); b.touchKind = kind; b.relAt = s.tick;
    fgAtt(s, i, zoneOf(dist, false));
    p.charging = 0; p.dunk = false;
    s.lastShotInfo = { team: p.team, marker: 0, grade: kind, offset, dist, value: 2, prob, make, kind: kind === 'clutch' ? '더블 클러치' : '플로터' };
    b.floater = true; // 레이업 계열은 블록 손 위·옆으로 피해 가므로 날아가는 동안 블록되지 않음
    emit(s, 'shot', { who: i, grade: kind, value: 2, touch: kind });
  }

  // 대시를 여기서 끝낸다(남은 대시가 다음 동작의 몸을 밀지 않게). 빠르기도 달리기까지만 남긴다
  function endDash(p) { if (p.dashT > 0) { const v = C.runSpeed * p.stats.speed; p.dashT = 0; p.vx = clamp(p.vx, -v, v); } }
  // 스프링: 다음 점프 1번만 높게
  function springK(p) { if (p.springT > 0) { p.springT = 0; return 1.2; } return 1; }
  function startCharge(s, i, kind) {
    const p = s.players[i];
    const dist = Math.abs(rimX(targetHoop(p.team)) - p.x);
    p.charging = kind; p.chargeT = 0; p.marker = 0; p.fade = false; p.bankAim = false;
    p.chargeFrom3 = dist > C.threeDist;
    // 멀수록 초록 띠가 좁아진다(게이지에 그대로 보임)
    const t = clamp((dist - 1.5) / (C.perfectFarDist - 1.5), 0, 1);
    p.greenHalf = (C.perfectHalf + (C.perfectHalfFar - C.perfectHalf) * t) * (p.fireT > 0 ? C.fireGreenMul : 1);
    if (p.scopeT > 0) { p.greenHalf *= 1.7; p.scopeT = 0; p.scopeOn = true; }
    if (kind === 1 && handsOn(s, i)) { p.greenHalf *= C.guardGreenMul; emit(s, 'handsShot', { who: i }); }
    // [버그 수정 2027-01-01] 뒤로 대시하다 쏘면 몸이 골대 쪽으로 돌면서 남은 대시가 앞으로 2m 밀었다. X 세트슛도 대시가 남아 미끄러졌다
    const face = Math.sign(rimX(targetHoop(p.team)) - p.x) || p.facing; if (kind === 2 || face !== p.facing) endDash(p);
    p.facing = face;
    if (kind === 1) { p.vy = C.jumpV * p.stats.jump * springK(p); p.onGround = false; p.jumpAt = s.tick; p.act = 'jump'; emit(s, 'jump', { who: i }); }
    else { p.act = 'charge'; p.vx = 0; }
  }

  function startDunk(s, i) {
    const p = s.players[i];
    const rx = rimX(targetHoop(p.team));
    const dir = Math.sign(rx - p.x) || towardTarget(p.team);
    const vy = C.jumpV * C.dunkJumpMul * p.stats.jump * springK(p);
    const tApex = vy / C.gravity;
    p.facing = dir; p.dashT = 0; // [버그 수정 2027-01-01] 대시가 남아 골대를 지나쳤다가 꽂는 순간 1m 되돌아왔다
    p.vy = vy; p.onGround = false;
    p.vx = (rx - dir * 0.3 - p.x) / tApex;
    p.dunk = true; p.dunkT = 0; p.act = 'dunk'; fgAtt(s, i, 0);
    p.charging = 1; p.chargeT = 0; p.marker = 0; p.chargeFrom3 = false; p.greenHalf = C.perfectHalf;
    emit(s, 'jump', { who: i, dunk: true });
  }

  // 셀프 앨리웁: 공을 림 앞 위(정점에서 손이 닿는 곳)로 띄우고, 같은 시간에 정점에 닿도록 뛰어오른다
  function startOop(s, i) {
    const p = s.players[i], b = s.ball;
    const rx = rimX(targetHoop(p.team)), dir = Math.sign(rx - p.x) || towardTarget(p.team);
    const vy = C.jumpV * C.dunkJumpMul * p.stats.jump * springK(p), tA = vy / C.gravity;
    const px = rx - dir * 0.3;
    const hp = heldBallPos(s, p);
    p.facing = dir; p.vy = vy; p.onGround = false; p.act = 'dunk'; p.oop = true; p.dunk = false; p.charging = 0; p.dashT = 0;
    p.vx = (px - p.x) / tA;
    const cx = px + dir * 0.15, cy = vy * vy / (2 * C.gravity) + C.playerH + C.handReach * 0.7;
    b.holder = -1; b.state = 'flight'; b.shooter = i; b.flightT = 0; b.touched = false; b.behind = false; b.dunk = false; b.superShot = false;
    b.noScore = true; b.sure = false; b.rimHits = 0; b.bank = -1; b.banked = false; b.value = 2; b.oop = i; b.alley = false; b.rainbow = false; b.magnet = -1;
    b.x = hp.x; b.y = hp.y;
    b.vx = (cx - b.x) / tA; b.vy = (cy - b.y) / tA + 0.5 * C.ballGravity * tA;
    b.fgZone = -1; fgAtt(s, i, 0);
    b.lock[i] = Math.round((tA + 0.4) / C.dt); // 일반 줍기는 막고, 잡기는 아래 앨리웁 판정으로
    s.lastShotInfo = { team: p.team, marker: 0, grade: 'oop', offset: 0, dist: Math.abs(rx - p.x), value: 2, prob: 1, make: true, kind: '앨리웁' };
    emit(s, 'jump', { who: i, dunk: true }); emit(s, 'oopToss', { who: i });
  }

  // 메테오(그리고 번개 돌파의 마무리): 림으로 날아가 내리꽂기
  function superFlight(s, i, T) {
    const p = s.players[i];
    const rx = rimX(targetHoop(p.team));
    const dir = Math.sign(rx - p.x) || towardTarget(p.team);
    const targetY = C.rimY + 0.25 - C.playerH; // 손이 림 위에 오는 높이
    p.facing = dir; p.onGround = false; p.act = 'super'; p.actT = 0; p.dunkT = 0; p.superFlight = T;
    p.vx = (rx - dir * 0.3 - p.x) / T;
    p.vy = (targetY - p.y) / T + 0.5 * C.gravity * T;
    p.charging = 0;
    if (s.ball.holder === i) fgAtt(s, i, 0);
  }

  function startSuper(s, i) {
    const p = s.players[i], b = s.ball, o = s.players[1 - i];
    const kind = p.superKind;
    p.superM = 0; p.charging = 0; p.superTick = s.tick; endDash(p); // [버그 수정 2026-12-31] 대시하다 쓰면 골대를 지나쳤다가 꽂는 순간 되돌아왔다
    // 원본처럼 특수기를 쓰는 순간 잠깐 시간이 멈춘다(연출). 그동안 아무도 움직이지 않고 시계도 멈춤
    s.freezeT = Math.round(C.superFreeze / C.dt); s.freezeBy = i; s.freezeKind = kind;
    emit(s, 'super', { who: i, kind });
    if (kind === 'rainbow') {
      // 제자리에서 뛰어오르며 높은 무지개 궤적으로 던짐 — 반드시 들어가는 3점
      const rx = rimX(targetHoop(p.team));
      p.facing = Math.sign(rx - p.x) || p.facing;
      const T = C.rainbowTime;
      b.holder = -1; b.state = 'flight'; b.shooter = i; b.flightT = 0; b.touched = false; b.behind = false;
      b.dunk = false; b.superShot = true; b.rainbow = true; b.noScore = false; b.sure = true;
      b.x = p.x + p.facing * 0.18; b.y = p.y + C.playerH + 0.12;
      b.vx = (rx - b.x) / T; b.vy = (C.rimY - b.y) / T + 0.5 * C.ballGravity * T;
      b.value = 3; b.lock[i] = Math.round(0.4 / C.dt); fgAtt(s, i, 2);
      if (p.onGround) { p.vy = C.jumpV * p.stats.jump; p.onGround = false; }
      p.act = 'jump';
      s.lastShotInfo = { team: p.team, marker: 1, grade: 'perfect', offset: 0, dist: Math.abs(rx - p.x), value: 3, prob: 1, make: true, kind: '무지개' };
    } else if (kind === 'thunder') {
      const rx = rimX(targetHoop(p.team));
      p.facing = Math.sign(rx - p.x) || p.facing;
      p.act = 'thunder'; p.actT = 0; p.thT = 0; p.vy = 0; p.zapped = false;
      p.zapSide = Math.sign(o.x - p.x) || p.facing;
    } else if (kind === 'freeze') {
      p.act = 'cast'; p.actT = Math.round(0.35 / C.dt); p.vx = 0;
      if (Math.abs(o.x - p.x) <= C.freezeRange && o.act !== 'hang') {
        if (stunPlayer(s, o, 1 - i, 'frozen', C.freezeTime)) {
          o.vx = 0;
          if (b.holder === 1 - i) looseBall(s, Math.sign(p.x - o.x) * 2.2, 3.2, 1 - i);
          emit(s, 'frozen', { who: 1 - i, by: i });
        }
      } else emit(s, 'freezeMiss', { who: i });
    } else if (kind === 'tornado') {
      const rx = rimX(targetHoop(p.team));
      p.facing = Math.sign(rx - p.x) || p.facing;
      p.act = 'spin'; p.actT = Math.round(C.spinTime / C.dt); p.spinHit = false; p.xoverT = 0;
      p.evadeT = p.actT + Math.round(0.15 / C.dt); // 도는 동안은 스틸 불가(손을 뻗으면 휘청)
    } else if (kind === 'magnet') {
      p.act = 'cast'; p.actT = Math.round(0.35 / C.dt); p.vx = 0;
      const busy = b.holder >= 0 && (o.act === 'hang' || o.act === 'super' || o.act === 'thunder' || o.act === 'spin');
      if (b.state !== 'dead' && b.holder !== i && !b.superShot && !b.dunk && !busy) {
        const from = b.holder;
        if (from === 1 - i) { o.charging = 0; o.dunk = false; if (o.act === 'dunk') o.act = 'jump'; }
        p.facing = Math.sign(b.x - p.x) || p.facing;
        const T = C.magnetTime, tx = p.x + p.facing * 0.3, ty = p.y + 1.0;
        looseBall(s, 0, 0, -1);
        b.vx = (tx - b.x) / T; b.vy = (ty - b.y) / T + 0.5 * C.ballGravity * T;
        b.lock[1 - i] = Math.round(C.magnetLock / C.dt); b.lock[i] = 0; b.magnet = i;
        emit(s, 'magnet', { who: i, from });
      } else emit(s, 'magnetMiss', { who: i });
    } else if (kind === 'fire') {
      p.fireT = Math.round(C.fireTime / C.dt);
      p.act = 'cast'; p.actT = Math.round(0.3 / C.dt); p.vx = 0;
    } else {
      superFlight(s, i, C.superFlightTime);
    }
  }

  function slamDunk(s, i, isSuper) {
    const p = s.players[i], b = s.ball;
    const rx = rimX(targetHoop(p.team));
    b.holder = -1; b.state = 'flight'; b.shooter = i; b.flightT = 1; b.touched = true; b.behind = false; b.noScore = false; b.sure = true;
    b.x = rx; b.y = C.rimY + 0.25; b.vx = 0; b.vy = -3.5; b.value = 2; b.superShot = !!isSuper;
    b.dunk = true;
    p.dunk = false; p.charging = 0; p.act = 'hang'; p.actT = 0; p.vx = 0; p.vy = 0;
    p.y = Math.max(p.y, C.rimY + 0.1 - C.playerH); // 더 높이 떠 있었으면(스프링) 매달리며 빠르게 내려온다
    p.x = rx - p.facing * 0.3;
    emit(s, 'slam', { who: i, super: !!isSuper });
  }

  // ── 블록·스틸 판정 ───────────────────────────────
  function handBox(p) {
    return { x0: p.x - 0.38, x1: p.x + 0.38, y0: p.y + C.playerH * 0.55, y1: p.y + C.playerH + C.handReach };
  }
  function ballInBox(b, bx) {
    const cx = clamp(b.x, bx.x0, bx.x1), cy = clamp(b.y, bx.y0, bx.y1);
    const dx = b.x - cx, dy = b.y - cy;
    return dx * dx + dy * dy <= C.ballR * C.ballR;
  }

  function doBlock(s, d, fromHeld) {
    const p = s.players[d], b = s.ball, shooterIdx = fromHeld ? b.holder : b.shooter;
    const sh = s.players[shooterIdx];
    if (fromHeld && sh && b.fgZone < 0) fgAtt(s, shooterIdx, zoneOf(Math.abs(rimX(targetHoop(sh.team)) - sh.x), sh.chargeFrom3)); // 손에 든 채 블록당한 점프슛도 시도로 센다(덩크는 뛸 때 이미 셈)
    if (sh) { sh.charging = 0; sh.dunk = false; if (sh.act === 'dunk') sh.act = 'jump'; }
    const away = Math.sign(b.x - p.x) || p.facing;
    if (has(p, 'wall')) looseBall(s, -away * 1.6, 1.5, shooterIdx); // 철벽: 공이 블록한 사람 앞으로 떨어짐
    else looseBall(s, away * 3.5 + (rand(s) - 0.5), -0.5 + rand(s) * 1.5, shooterIdx);
    gainSuper(p, C.superPerBlock);
    emit(s, 'block', { who: d });
  }

  function tryStea(s, i) {
    const p = s.players[i], o = s.players[1 - i], b = s.ball;
    p.stealCD = Math.round(C.stealCooldown * (has(p, 'pickpocket') ? 0.6 : 1) / C.dt);
    const dx = o.x - p.x;
    const glove = p.gloveT > 0; p.gloveT = 0;
    const ok = b.holder === 1 - i && o.onGround && o.act !== 'stun' &&
      Math.abs(dx) <= C.stealRange + (glove ? 0.25 : 0) && Math.abs(o.y - p.y) < 0.5;
    if (!ok) { p.act = 'whiff'; p.actT = Math.round(C.stealWhiff / C.dt); emit(s, 'reach', { who: i }); return; }
    // [사용자 피드백] "대시가 X에 다 걸린다" → 대시·크로스오버 중인 선수는 스틸 불가, 손을 뻗은 쪽이 휘청(발목 빼앗김)
    if (o.evadeT > 0) {
      endDash(p); p.act = 'whiff'; p.actT = Math.round(C.ankleTime * (has(o, 'ankle') ? 1.7 : 1) / C.dt); p.vx = 0;
      emit(s, 'ankle', { who: i, by: 1 - i }); return;
    }
    // 공은 상대가 바라보는 쪽에 있음 → 그쪽에서 손을 뻗으면 정면
    const front = Math.sign(-dx) === o.facing || Math.abs(dx) < 0.2;
    let chance = front ? C.stealFront : C.stealBack;
    if (o.act === 'fake' || o.charging === 2) chance += C.stealFakeBonus;
    if (has(p, 'pickpocket')) chance += 0.1;
    if (glove) chance += 0.3;
    const read = p.readN | 0; // 같은 상대에게 연달아 노리면 읽힌다
    for (let k = 0; k < read; k++) chance *= C.stealReadMul;
    p.readN = Math.min(3, read + 1); p.readT = Math.round(C.stealReadTime / C.dt);
    chance *= p.stats.steal;
    if (rand(s) < chance) {
      const dir = p.facing || (dx > 0 ? 1 : -1);
      looseBall(s, dir * C.stealKnockV * (0.8 + rand(s) * 0.4), 2.5 + rand(s), 1 - i);
      s.ball.lock[i] = Math.round(0.12 / C.dt);
      if (stunPlayer(s, o, 1 - i, 'stun', C.stunTime)) o.vx = 0;
      gainSuper(p, C.superPerSteal);
      emit(s, 'steal', { who: i });
    } else {
      // 실패: 몸이 앞으로 쏠려 뚫린다. 공을 가진 쪽은 잠깐 견제를 안 받고 다시 스틸당하지도 않는다
      p.act = 'whiff'; p.actT = Math.round((C.stealBeat + read * C.stealBeatRead) / C.dt); p.lungeV = (Math.sign(dx) || p.facing) * C.stealLunge;
      o.evadeT = Math.max(o.evadeT | 0, p.actT); o.fakeBuff = Math.max(o.fakeBuff | 0, p.actT);
      emit(s, 'reach', { who: i, beat: true, read });
    }
  }

  function useItem(s, i) {
    const p = s.players[i], k = p.item, sec = (x) => Math.round(x / C.dt);
    if (k === 'megaphone' && !(s.score[p.team] < s.score[1 - p.team])) { emit(s, 'itemNo', { who: i, kind: k }); return; } // 지고 있을 때만
    p.itemM = 0;
    if (k === 'shoes') p.spdT = sec(3.5);
    else if (k === 'scope') p.scopeT = sec(8);
    else if (k === 'glove') p.gloveT = sec(6);
    else if (k === 'pad') p.guardT = sec(5);
    else if (k === 'spring') p.springT = sec(6);
    else if (k === 'battery') p.superM = Math.min(1, p.superM + 0.35);
    else if (k === 'megaphone') p.hopeT = sec(6);
    else if (k === 'wax') {
      const x = clamp(p.x + (p.facing || 1) * 0.8, 0.4, C.courtW - 0.4);
      s.traps = (s.traps || []).filter((t) => t.owner !== i); // 한 사람당 하나
      s.traps.push({ x, owner: i, t: sec(6) });
    }
    emit(s, 'item', { who: i, kind: k });
  }
  // 왁스 함정: 상대가 바닥에서 밟으면 미끄러져 잠깐 멈춤
  function stepTraps(s) {
    if (!s.traps || !s.traps.length) return;
    for (const t of s.traps) {
      t.t--;
      const o = s.players[1 - t.owner];
      if (t.t > 0 && o.onGround && Math.abs(o.x - t.x) < 0.35 && o.act !== 'hang' && o.act !== 'stun' && o.act !== 'frozen') {
        t.t = 0;
        if (stunPlayer(s, o, 1 - t.owner, 'stun', 0.7)) { o.vx = (o.vx >= 0 ? 1 : -1) * 2.4; emit(s, 'slip', { who: 1 - t.owner, by: t.owner }); }
      }
    }
    s.traps = s.traps.filter((t) => t.t > 0);
  }

  // ── 선수 1명 갱신 ────────────────────────────────
  function stepPlayer(s, i, btn) {
    const p = s.players[i], b = s.ball, dt = C.dt;
    const pressed = btn & ~p.prevBtn;
    const released = p.prevBtn & ~btn;
    p.prevBtn = btn;
    const hasBall = b.holder === i;
    if (p.dashCD > 0) p.dashCD--;
    if (p.evadeT > 0) p.evadeT--;
    if (p.fakeBuff > 0) p.fakeBuff--;
    if (p.stealCD > 0) p.stealCD--;
    if (p.readT > 0 && --p.readT === 0 && p.readN > 0 && --p.readN > 0) p.readT = Math.round(C.stealReadTime / dt); // 한동안 안 노리면 다시 통한다
    p.stillT = hasBall && p.onGround && Math.abs(p.vx) < 0.6 && s.phase === 'play' ? (p.stillT | 0) + 1 : 0;
    if (p.xoverT > 0) p.xoverT = Math.max(0, p.xoverT - dt);
    if (p.xoverCD > 0) p.xoverCD--;
    if (p.handsCD > 0) p.handsCD--;
    if (p.fireT > 0) p.fireT--;
    for (const k of ['spdT', 'scopeT', 'gloveT', 'guardT', 'springT', 'hopeT']) if (p[k] > 0) p[k]--;
    // 아이템 충전: 지고 있으면 빨리(3점 차 이상 ×1.4, 6점 차 이상 ×1.8)
    if (p.item && p.itemM < 1 && s.phase === 'play') {
      const behind = s.score[1 - p.team] - s.score[p.team];
      p.itemM = Math.min(1, p.itemM + dt / itemRc(p) * (behind >= 6 ? 1.8 : behind >= 3 ? 1.4 : 1));
    }
    if (p.act === 'charge' && !(p.charging && hasBall)) { p.charging = 0; p.act = 'idle'; } // [버그 수정 2026-12-31] X슛을 모으다 공을 뺏기면 자세가 남아 손을 들 수 없었다
    if (!p.charging) p.scopeOn = false; // 조준경은 그 슛 한 번만(끊긴 슛의 효과가 한참 뒤까지 남았다)
    if (p.actT > 0) { p.actT--; if (p.actT === 0 && (p.act === 'stun' || p.act === 'whiff' || p.act === 'fake' || p.act === 'frozen' || p.act === 'cast' || p.act === 'spin' || p.act === 'trip' || p.act === 'euro')) p.act = 'idle'; }

    if ((pressed & BTN.ITEM) && p.item && p.itemM >= 1 && p.act !== 'stun' && p.act !== 'frozen' && p.act !== 'hang' && p.act !== 'super') useItem(s, i);
    const locked = p.act === 'stun' || p.act === 'whiff' || p.act === 'hang' || p.act === 'super' || p.act === 'frozen' || p.act === 'thunder' || p.act === 'cast' || p.act === 'spin' || p.act === 'trip';
    let dir = 0;
    if (btn & BTN.L) dir -= 1;
    if (btn & BTN.R) dir += 1;

    // 대시: 같은 방향 두 번 또는 Shift+방향
    let dashDir = 0;
    for (const [bit, d] of [[BTN.L, -1], [BTN.R, 1]]) {
      if (pressed & bit) {
        if (p.tapDir === d && s.tick - p.tapT <= C.doubleTapWindow / dt) dashDir = d;
        p.tapDir = d; p.tapT = s.tick;
      }
    }
    if ((pressed & BTN.DASH) && dir) dashDir = dir;

    // 특수기: [사용자 요청 2026-12-21] "공중에서도 스킬 써지게" → 땅·공중 모두, 점프슛 게이지를 모으는 중이어도 쓸 수 있다(덩크 중 제외)
    if (!locked && !p.dunk && (pressed & BTN.SUP) && p.superM >= 1) {
      const SK = SUPERS[p.superKind];
      // [밸런스 패치] 자석 손은 사거리 안의 공만: 멀면 발동하지 않고 게이지를 그대로 둔다
      if (p.superKind === 'magnet' && !hasBall && Math.abs(b.x - p.x) > C.magnetRange) emit(s, 'magnetFar', { who: i });
      else if (hasBall ? !SK.noBall : !SK.needBall) { p.charging = 0; startSuper(s, i); return; }
    }
    p.hands = !hasBall && !locked && p.onGround && !p.charging && !!(btn & BTN.DOWN) && (p.act === 'idle' || p.act === 'run') && s.phase === 'play';
    if (!locked && p.onGround && !p.charging) {
      // 점프 / 점프슛 / 덩크 / 블록 점프 (↓도 수비 중에는 블록 점프)
      const upPress = pressed & BTN.UP;
      const downPress = pressed & BTN.DOWN;
      if (hasBall && upPress) {
        const dist = Math.abs(rimX(targetHoop(p.team)) - p.x);
        const toward = (Math.sign(rimX(targetHoop(p.team)) - p.x) || p.facing) === p.facing;
        const dashing = p.dashT > 0 || s.tick - (p.dashEnd | 0) <= Math.round(C.oopGrace / dt);
        if (dist <= C.dunkRange + (has(p, 'dunker') ? 0.45 : 0) + (p.springT > 0 ? 0.6 : 0)) startDunk(s, i);
        else if (dashing && toward && dist <= C.oopMax && p.act !== 'euro') startOop(s, i);
        else {
          startCharge(s, i, 1);
          // 페이더웨이: 골대 반대쪽 방향키를 누른 채 ↑ → 뒤로 물러나며 쏨(견제 무시, 대신 초록이 좁아짐)
          const toRim = Math.sign(rimX(targetHoop(p.team)) - p.x) || towardTarget(p.team);
          if (dir === -toRim) { p.fade = true; p.vx = -toRim * C.fadeVx; p.greenHalf *= C.fadeGreenMul; emit(s, 'fadeaway', { who: i }); }
        }
        return;
      }
      // 플로터: 골대 쪽으로 달리면서(또는 대시·유로 스텝 중) X, 림에서 덩크 거리 ~ floaterMax → 높이 띄워 블록 위로
      if (hasBall && (pressed & BTN.ACT)) {
        const rx0 = rimX(targetHoop(p.team)), dist = Math.abs(rx0 - p.x), toRim = Math.sign(rx0 - p.x) || towardTarget(p.team);
        const driving = (p.vx * toRim > C.runSpeed * 0.5 || p.dashT > 0 || p.act === 'euro') && p.facing === toRim;
        if (driving && dist > C.dunkRange * 0.8 && dist <= C.floaterMax) {
          const k = clamp((dist - C.dunkRange) / (C.floaterMax - C.dunkRange), 0, 1);
          p.dashT = 0; p.act = 'float'; p.vy = C.jumpV * 0.55; p.onGround = false; p.vx *= 0.35;
          releaseTouch(s, i, 'floater', C.floaterProbNear + (C.floaterProbFar - C.floaterProbNear) * k, C.floaterTime);
          s.ball.floater = true;
          return;
        }
        if (handsOn(s, i)) { if (!p.handsCD) { emit(s, 'handsNoX', { who: i }); p.handsCD = 30; } return; } // 손 든 수비 앞에서는 X슛 불가
        startCharge(s, i, 2); return;
      }
      // 유로 스텝: 골대 쪽으로 대시하다가 ↓ → 한 번 멈칫했다 옆으로 두 걸음(앞 수비가 휘청할 수 있음, 다음 슛 견제 무시)
      if (hasBall && downPress && (p.dashT > 0 || s.tick - (p.dashEnd | 0) <= Math.round(C.oopGrace / dt)) && p.act !== 'euro') {
        const rx0 = rimX(targetHoop(p.team)), toRim = Math.sign(rx0 - p.x) || towardTarget(p.team);
        if (p.facing === toRim) {
          p.dashT = 0; p.act = 'euro'; p.actT = Math.round(C.euroTime / dt);
          p.evadeT = Math.max(p.evadeT, Math.round((C.euroTime + 0.15) / dt)); p.fakeBuff = Math.round(C.euroBuff / dt);
          const o = s.players[1 - i], ahead = (o.x - p.x) * toRim;
          emit(s, 'euro', { who: i });
          if (o.onGround && ahead > -0.2 && ahead < C.euroRange && (o.act === 'idle' || o.act === 'run') && rand(s) < C.euroChance) {
            if (stunPlayer(s, o, 1 - i, 'trip', C.euroTrip)) { o.vx *= 0.2; emit(s, 'broke', { who: 1 - i, by: i, euro: true }); }
          }
          return;
        }
      }
      if (hasBall && downPress && p.act !== 'fake' && p.act !== 'euro') {
        endDash(p); p.act = 'fake'; p.actT = Math.round(C.fakeTime / dt); p.vx = 0; if (has(p, 'fake')) p.fakeBuff = Math.round(1.0 / dt); emit(s, 'fake', { who: i }); return;
      }
      if (!hasBall && upPress) {
        p.vy = C.jumpV * p.stats.jump * springK(p); p.onGround = false; p.jumpAt = s.tick; p.act = 'jump'; emit(s, 'jump', { who: i }); return;
      }
      if (!hasBall && (pressed & BTN.ACT) && p.stealCD === 0) { tryStea(s, i); }
      if (dashDir && p.dashCD === 0 && p.act !== 'fake') {
        p.dashT = Math.round(C.dashTime / dt); p.dashCD = Math.round(C.dashCooldown * (has(p, 'quickstep') ? 0.45 : 1) / dt);
        p.evadeT = Math.round((C.dashTime + C.evadeAfter) / dt);
        p.facing = dashDir; emit(s, 'dash', { who: i });
        // 스텝백(능력 카드): 공을 든 채 골대 반대쪽으로 대시하면 1초 동안 슛이 수비 견제를 받지 않음
        if (hasBall && has(p, 'stepback') && dashDir === -(Math.sign(rimX(targetHoop(p.team)) - p.x) || towardTarget(p.team))) {
          p.fakeBuff = Math.round(1.0 / dt); emit(s, 'stepback', { who: i });
        }
      }
    }
    // 페이크 중 ↑ → 바로 점프슛
    if (p.act === 'fake' && hasBall && (pressed & BTN.UP)) { p.act = 'idle'; p.actT = 0; startCharge(s, i, 1); return; }

    // 게이지 충전
    if (p.charging) {
      p.chargeT += dt;
      p.marker = Math.min(1, p.chargeT / C.gaugeFill);
      const key = p.charging === 2 && !p.dunk ? BTN.ACT : BTN.UP;
      const over = p.chargeT >= C.gaugeFill + C.gaugeOverHold;
      if (p.dunk) {
        p.dunkT += dt;
        if ((released & key) && hasBall) { p.dunk = false; p.act = 'jump'; releaseShot(s, i, 1); }
      } else if (hasBall && ((released & key) || !(btn & key) || over)) {
        if (p.charging === 1) p.bankAim = !!(btn & BTN.DOWN);
        releaseShot(s, i, p.charging);
      } else if (!hasBall) { p.charging = 0; }
      // 점프슛 중 착지하면 자동 릴리스
    }

    // 이동
    const isDashing = p.dashT > 0;
    if (p.act === 'thunder') {
      // 번개 돌파: 림까지 질주, 지나친 수비수 감전
      const o = s.players[1 - i], rx = rimX(targetHoop(p.team));
      p.vx = p.facing * C.thunderSpeed; p.thT = (p.thT || 0) + 1;
      if (!p.zapped && Math.sign(o.x - p.x) !== p.zapSide && Math.abs(o.y - p.y) < 1.2 && o.act !== 'hang') {
        p.zapped = true;
        if (stunPlayer(s, o, 1 - i, 'stun', C.zapStun)) { o.vx = 0; emit(s, 'zap', { who: 1 - i, by: i }); }
      }
      if (!hasBall) { p.act = 'idle'; }
      else if (Math.abs(rx - p.x) <= C.dunkRange || p.thT > 1.4 / dt) { superFlight(s, i, C.thunderFinish); }
    } else if (p.act === 'spin') {
      // 회오리 스핀: 돌면서 앞으로 돌진, 처음 부딪힌 수비수를 날려 보냄
      const o = s.players[1 - i];
      p.vx = p.facing * C.spinSpeed;
      if (!p.spinHit && Math.abs(o.x - p.x) < 0.75 && Math.abs(o.y - p.y) < 1.0 && o.act !== 'hang' && o.act !== 'super' && o.act !== 'thunder' && o.act !== 'spin') {
        p.spinHit = true;
        if (stunPlayer(s, o, 1 - i, 'stun', C.blowStun)) {
          o.vx = p.facing * 5.5; o.vy = 3.4; o.onGround = false;
          emit(s, 'blown', { who: 1 - i, by: i });
        }
      }
      if (!hasBall) { p.act = 'idle'; p.actT = 0; }
    } else if (p.act === 'euro' && p.onGround) {
      p.vx = p.facing * C.runSpeed * C.euroSpeed * p.stats.speed;
    } else if (isDashing) {
      p.dashT--; if (p.dashT === 0) p.dashEnd = s.tick;
      p.vx = p.facing * C.dashSpeed * p.stats.speed * (p.spdT > 0 ? 1.2 : 1) * (hasBall ? C.dashBallMul : 1);
      if (p.dashT === 0) p.vx = p.facing * Math.min(Math.abs(p.vx), C.runSpeed * p.stats.speed); // 대시 끝: 관성으로 더 미끄러지지 않게
    } else if (p.onGround) {
      const canMove = !locked && p.act !== 'fake' && p.charging !== 2;
      const target = canMove ? dir * C.runSpeed * p.stats.speed * (hasBall ? C.ballSpeedMul : 1) * (p.spdT > 0 ? 1.2 : 1) * (p.hands ? C.guardSpeedMul : 1) : 0;
      if (p.lungeV) { if (p.act === 'whiff') p.vx = p.lungeV; p.lungeV = 0; } // 스틸 실패: 앞으로 쏠림
      const a = (Math.abs(target) > Math.abs(p.vx) && Math.sign(target) === Math.sign(p.vx || target)) ? C.groundAccel : C.groundDecel;
      if (p.vx < target) p.vx = Math.min(target, p.vx + a * dt);
      else if (p.vx > target) p.vx = Math.max(target, p.vx - a * dt);
      if (canMove && dir && dir !== p.facing && b.holder === i) { /* 방금 쏜 공으로는 크로스오버를 못 한다 */ p.xoverT = C.crossoverTime; p.xoverFrom = p.facing; p.evadeT = Math.max(p.evadeT || 0, Math.round((has(p, 'ankle') ? 0.4 : C.crossoverTime) / dt)); emit(s, 'crossover', { who: i });
        // [사용자 요청] 크로스오버: 따라 뛰던 수비수를 반대로 제치면 발목 브레이커(휘청)
        const o = s.players[1 - i];
        if (!p.xoverCD && o.onGround && (o.act === 'idle' || o.act === 'run') && Math.abs(o.x - p.x) < C.ankleBreakRange && o.vx * p.facing > C.runSpeed * 0.55) {
          p.xoverCD = Math.round(C.ankleBreakCD / dt);
          if (rand(s) < C.ankleBreakChance + (has(p, 'ankle') ? 0.2 : 0) && stunPlayer(s, o, 1 - i, 'trip', C.ankleBreakTime)) { o.vx *= 0.3; emit(s, 'broke', { who: 1 - i, by: i }); }
        }
      }
      if (canMove && dir) p.facing = dir;
      p.act = p.act === 'idle' || p.act === 'run' ? (Math.abs(p.vx) > 0.2 ? 'run' : 'idle') : p.act;
    } else if (!p.dunk && !p.oop && p.act !== 'super' && p.act !== 'hang' && !locked) { // 앨리웁은 공을 만나게 정해진 속도로 난다
      const target = dir * C.runSpeed * p.stats.speed;
      if (dir) p.vx += clamp(target - p.vx, -C.airAccel * dt, C.airAccel * dt);
    }

    // 중력
    if (p.act === 'hang') {
      if (p.actT === 0 && p.y > 0) { p.act = 'jump'; p.vy = 0; }
      if (p.act === 'hang') { p.vx = 0; p.vy = 0; const y0 = C.rimY + 0.1 - C.playerH; if (p.y > y0) p.y = Math.max(y0, p.y - 8 * dt); }
    }
    if (p.act !== 'hang') {
      if (!p.onGround) p.vy -= C.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }

    // 더블 클러치: 덩크하러 올라가는 중 ↓ → 공을 끌어내렸다가 내려오면서 반대 손 레이업(덩크를 막으려고 뛴 수비를 피함)
    if (p.dunk && hasBall && !p.onGround && (pressed & BTN.DOWN)) {
      p.dunk = false; p.charging = 0; p.act = 'clutch'; p.clutchT = Math.round(C.clutchTime / dt); p.vx *= 0.6;
      emit(s, 'clutch', { who: i });
    }
    if (p.act === 'clutch') {
      if (!hasBall) p.act = 'jump';
      else if (--p.clutchT <= 0) { releaseTouch(s, i, 'clutch', C.clutchProb, C.clutchFlight); p.act = 'jump'; }
    }
    // 셀프 앨리웁: 정점 근처에서 손에 공이 닿으면 잡아서 바로 내리꽂기. 공이 막히거나 다른 데로 가면 끝
    if (p.oop) {
      if (b.oop === i && b.holder < 0 && b.state === 'flight' && !p.onGround) {
        const hx = p.x + p.facing * 0.15, hy = p.y + C.playerH + C.handReach * 0.7;
        if (p.vy <= 2.2 && Math.hypot(b.x - hx, b.y - hy) < C.oopCatchR) {
          p.oop = false; b.oop = -1;
          giveBall(s, i); b.alley = true; b.fgZone = 0; b.fgBy = i; // (시도는 공을 띄울 때 이미 셈)
          slamDunk(s, i, false);
          emit(s, 'alley', { who: i });
        }
      } else p.oop = false;
    }
    // 덩크: 정점에서 꽂기
    if (p.dunk && hasBall && p.vy <= 0) slamDunk(s, i, false);
    if (p.act === 'super' && hasBall) {
      p.dunkT += dt;
      if (p.dunkT >= (p.superFlight || C.superFlightTime)) { slamDunk(s, i, true); p.actT = Math.round(C.hangTime / dt); }
    } else if (p.act === 'super' && !hasBall) { p.act = 'jump'; }
    if (p.act === 'hang' && p.actT === 0) p.actT = Math.round(C.hangTime / dt);

    if (p.y <= 0 && !p.onGround) {
      p.y = 0; p.vy = 0; p.onGround = true;
      if (p.charging && hasBall && !p.dunk) { p.bankAim = !!(btn & BTN.DOWN); releaseShot(s, i, 1); }
      if (p.act === 'clutch' && hasBall) releaseTouch(s, i, 'clutch', C.clutchProb, C.clutchFlight);
      p.dunk = false; p.charging = 0; p.oop = false; p.fade = false;
      if (p.act === 'jump' || p.act === 'dunk' || p.act === 'super' || p.act === 'hang' || p.act === 'clutch' || p.act === 'float') p.act = 'idle';
      p.vx *= 0.4;
      emit(s, 'land', { who: i });
    }
    // 벽
    const m = C.playerW / 2 + 0.05;
    if (p.x < m) { p.x = m; p.vx = Math.max(0, p.vx); }
    if (p.x > C.courtW - m) { p.x = C.courtW - m; p.vx = Math.min(0, p.vx); }
    p.facing = p.facing || 1;
  }

  // ── 공 물리 ─────────────────────────────────────
  function collideCircle(b, cx, cy, r, e) {
    const dx = b.x - cx, dy = b.y - cy;
    const rr = r + C.ballR, d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr || d2 === 0) return false;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
    b.x = cx + nx * rr; b.y = cy + ny * rr;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; return true; }
    return false; // 이미 떨어지고 있는 공(림을 스치며 빠져나가는 중)은 위치만 바로잡고 '맞음'으로 세지 않음
  }

  function stepBall(s) {
    const b = s.ball, dt = C.dt;
    for (let k = 0; k < 2; k++) if (b.lock[k] > 0) b.lock[k]--;
    if (b.state === 'held') {
      const hp = heldBallPos(s, s.players[b.holder]);
      b.vx = (hp.x - b.x) / dt; b.vy = (hp.y - b.y) / dt; b.x = hp.x; b.y = hp.y;
      return;
    }
    if (b.state === 'dead') return;
    b.flightT += dt;
    const sub = 4, h = dt / sub;
    for (let n = 0; n < sub; n++) {
      const prevY = b.y;
      b.vy -= C.ballGravity * h;
      b.x += b.vx * h; b.y += b.vy * h;
      for (let hoop = 0; hoop < 2; hoop++) {
        const rx = rimX(hoop), inward = hoop === 0 ? 1 : -1;
        // 득점 판정: 림 안쪽을 위에서 아래로 통과
        // 백보드 뒤로 넘어간 공은 아웃(뒤에서 떨어져 들어가도 무효)
        const bxl = rx - inward * C.boardOffset;
        const ghost = b.state === 'flight' && b.sure; // 들어가기로 정해진 슛: 림·백보드를 통과
        if (!ghost && (bxl - b.x) * inward > 0 && b.y > C.boardBottom - 0.3) b.behind = true;
        if (prevY > C.rimY && b.y <= C.rimY && Math.abs(b.x - rx) < C.rimR - C.ballR * 0.25 && b.vy < 0) {
          if (s.phase === 'play' && !b.behind && !b.noScore) scoreBasket(s, hoop);
          else if (s.phase === 'play') {
            // 빗나가기로 정해진 공(또는 백보드 뒤에서 넘어온 공)이 림 안으로 떨어지려 하면
            // 화면에서 들어간 것처럼 보이지 않도록 림에 맞고 튀어나가게 한다.
            // [버그 수정] 앞쪽 림 바깥에 놓고 충분히 띄워서, 다시 림 안으로 떨어져 림 위에 갇히지 않게
            b.x = rx + inward * (C.rimR + C.ballR + 0.06); b.y = C.rimY + 0.05; b.vy = 2.0 + rand(s) * 0.6;
            b.vx = inward * (1.8 + rand(s) * 0.8); // 코트 쪽으로 튕겨 나감
            b.state = 'loose'; b.touched = true; b.noScore = true; b.behind = false; b.rimLive = true;
            emit(s, 'rim', { out: true });
          }
        }
        // 림 앞/뒤
        const front = rx + inward * C.rimR, back = rx - inward * C.rimR;
        let hit = ghost ? false : collideCircle(b, front, C.rimY, 0.03, C.rimBounce) | collideCircle(b, back, C.rimY, 0.03, C.rimBounce);
        // 백보드
        const bx = rx - inward * C.boardOffset;
        if (b.bank === hoop && b.state === 'flight' && (b.x - (bx + inward * C.ballR)) * inward <= 0) {
          // 뱅크슛: 백보드에 닿는 순간 반사된 공이 림 한가운데로 떨어지게 속도를 다시 맞춘다
          b.x = bx + inward * C.ballR;
          const t2 = clamp((C.boardOffset - C.ballR) / Math.max(0.3, Math.abs(b.vx) * C.boardBounce), 0.16, 0.32);
          b.vx = (rx - b.x) / t2;
          b.vy = Math.min((C.rimY - 0.02 - b.y) / t2 + 0.5 * C.ballGravity * t2, -0.5);
          b.bank = -1; b.banked = true;
          emit(s, 'rim', { board: true }); emit(s, 'bank', { who: b.shooter });
        }
        if (!ghost && b.y > C.boardBottom && b.y < C.boardTop && Math.abs(b.x - bx) < C.ballR) {
          b.x = bx + inward * C.ballR; b.vx = -b.vx * C.boardBounce; hit = true;
        }
        if (hit) {
          if (b.state === 'flight') { b.touched = true; b.state = 'loose'; b.rimLive = true; }
          // [사용자 피드백] "공이 계속 링에서 튕긴다" → 빗나가기로 정해진 공은 처음 맞는 순간
          // 코트 쪽으로 떨어져 나오게 해서 림 위에서 여러 번 튀지 않게 한다(높이도 낮게)
          b.rimHits = (b.rimHits || 0) + 1;
          // (림 아래에서 맞은 공은 위로 차올리면 림 밑면에 계속 부딪히므로 그대로 떨어지게 둔다)
          if (b.noScore && b.y >= C.rimY - 0.05) {
            b.vx = inward * Math.max(Math.abs(b.vx) * 0.5, C.rimKickOut + rand(s) * 1.0);
            b.vy = Math.min(Math.max(b.vy, 0.6), 2.0);
          }
          if (Math.abs(b.vx) + Math.abs(b.vy) > 1.5) emit(s, 'rim', {});
        }
        // 그물 안에서는 감속
        if (b.vy < 0 && b.y < C.rimY && b.y > C.rimY - 0.5 && Math.abs(b.x - rx) < C.rimR) { b.vx *= 0.9; }
      }
      // 바닥
      if (b.y < C.ballR) {
        b.y = C.ballR;
        if (b.vy < 0) {
          if (b.vy < -1.2) emit(s, 'bounce', { v: -b.vy });
          b.vy = -b.vy * 0.72; b.vx *= 0.88;
          if (b.vy < 0.6) b.vy = 0;
        }
        if (b.state === 'flight') b.state = 'loose';
        b.behind = false; b.sure = false; b.rimLive = false;
        if (b.vy === 0) b.vx *= 0.985;
      }
      // 벽
      if (b.x < C.ballR) { b.x = C.ballR; b.vx = Math.abs(b.vx) * 0.6; }
      if (b.x > C.courtW - C.ballR) { b.x = C.courtW - C.ballR; b.vx = -Math.abs(b.vx) * 0.6; }
    }
    // 비행 중 블록: 공이 올라가는 동안만. 내려오기 시작한 공은 골텐딩이라 막을 수 없음(농구 규칙)
    if (b.state === 'flight' && !b.superShot && !b.dunk && b.flightT < (b.floater ? C.touchBlockWindow : C.blockWindow) && b.vy > 0 && s.phase === 'play') {
      const d = 1 - b.shooter, p = s.players[d];
      // 플로터·더블 클러치는 수비가 점프 꼭대기 근처(타이밍 좋게 뛴 경우)일 때만 막힌다
      // [버그 수정 2026-12-22] 더블 클러치는 덩크에 속아 먼저 뛴 수비에게도 늘 막혔다 → 공을 놓는 순간에 맞춰 뛴 수비만 막을 수 있음
      const timed = !b.floater || (b.touchKind === 'clutch' ? (p.jumpAt | 0) >= (b.relAt | 0) - C.clutchBlockLead : Math.abs(p.vy) < C.touchBlockVy);
      if (!p.onGround && timed && ballInBox(b, handBox(p))) doBlock(s, d, false);
    }
  }

  function scoreBasket(s, hoop) {
    const b = s.ball;
    const team = hoop === 1 ? 0 : 1; // 오른쪽(1) 골대에 넣으면 0팀 득점
    const pts = b.dunk ? 2 : b.value;
    s.score[team] += pts;
    if (s.tl) {
      const a = s.score[team], o = s.score[1 - team], L = s.tl[team]; if (b.dunk) L.dunk++; else if (pts === 3) L.three++;
      s.tl[1 - team].down = Math.max(s.tl[1 - team].down, a - o); if (a > o && a - pts <= o) s.lead = { team, pts, dunk: !!b.dunk, clock: s.clock, ot: !!s.overtime };
    }
    if (!(b.fgZone >= 0 && b.fgBy === team)) fgAtt(s, team, b.value === 3 ? 2 : 0); // 튕긴 공이 들어간 경우(팁인) 등: 골밑 시도·성공으로
    s.fg[team][b.fgZone * 2 + 1]++;
    const scorer = s.players[team];
    gainSuper(scorer, b.dunk ? C.superPerDunk : C.superPerScore);
    // [사용자 피드백 2026-12-21] 자석 손·얼음 땡·불꽃 손·회오리는 특수기 자체로 득점하지 않아 '특수기로 득점' 목표를 못 했다
    //  → 특수기를 쓰고 C.superScoreWindow초 안에 넣은 골도 특수기 득점으로 센다(superAfter)
    const afterSup = !b.superShot && (scorer.superTick | 0) > -99999 && s.tick - scorer.superTick <= Math.round(C.superScoreWindow / C.dt);
    emit(s, 'score', { team, pts, dunk: !!b.dunk, super: !!b.superShot, superAfter: afterSup, bank: !!b.banked, alley: !!b.alley, touch: b.touchKind || '' });
    s.phase = 'scored'; s.phaseT = 0; s.scoredHoop = hoop; s.scoredTeam = team;
    b.dunk = false;
  }

  function pickups(s) {
    const b = s.ball;
    if (b.state !== 'loose' || s.phase !== 'play') return;
    // 바스켓 인터페어런스(농구 규칙): 공이 림 위 원기둥 안(림 위·림에 맞고 튀는 중)에 있으면 아무도 건드릴 수 없음.
    // 림을 벗어난 뒤에야 리바운드로 잡을 수 있다. [사용자 피드백] "림에서 튕기는 공(들어가기 직전)을 자꾸 낚아챈다"
    if (b.y > C.rimY - 0.25 && b.y < C.rimY + 2.0 && [0, 1].some((h) => Math.abs(b.x - rimX(h)) < C.rimR + 0.3)) return;
    let best = -1, bestD = 9;
    for (let i = 0; i < 2; i++) {
      const p = s.players[i];
      if (b.lock[i] > 0 || p.act === 'stun' || p.act === 'trip' || p.act === 'hang' || p.act === 'super' || p.act === 'frozen') continue;
      const dx = Math.abs(b.x - p.x);
      const top = p.y + C.playerH + (p.onGround ? 0.1 : C.handReach);
      if (dx < (has(p, 'rebound') && !p.onGround ? 0.65 : 0.42) && b.y > p.y - 0.05 && b.y < top + C.ballR) {
        if (dx < bestD) { bestD = dx; best = i; }
      }
    }
    if (best >= 0) {
      const p = s.players[best];
      giveBall(s, best);
      emit(s, 'pickup', { who: best });
      // 공중에서 잡으면 착지 후 다시 뛰어야 함(원본과 같게 단순화). 풋백(능력 카드)은 림 근처에서 잡으면 바로 덩크
      if (!p.onGround) {
        p.charging = 0;
        const rx = rimX(targetHoop(p.team));
        if (has(p, 'putback') && Math.abs(rx - p.x) <= C.dunkRange && p.y > 0.25) {
          p.facing = Math.sign(rx - p.x) || towardTarget(p.team);
          p.dunk = true; p.dunkT = 0; p.charging = 1; p.chargeT = 0; p.marker = 0; p.chargeFrom3 = false; p.greenHalf = C.perfectHalf;
          p.act = 'dunk'; p.vx = (rx - p.facing * 0.3 - p.x) / 0.2; p.vy = Math.max(p.vy, 1.6);
          fgAtt(s, best, 0);
          emit(s, 'putback', { who: best });
        }
      }
    }
  }

  // 공을 든 채 공중에 뜬 상대를 막는 블록(덩크·점프슛 준비 중)
  function heldBlock(s) {
    const b = s.ball;
    if (b.state !== 'held') return;
    const h = s.players[b.holder], d = 1 - b.holder, p = s.players[d];
    // [버그 수정] 슛·덩크를 하려는 중일 때만 블록(공중에서 리바운드를 잡은 것까지 블록으로 세던 문제)
    if (h.onGround || h.act === 'super' || h.act === 'hang' || p.onGround || !(h.charging || h.dunk)) return;
    if (ballInBox(b, handBox(p))) doBlock(s, d, true);
  }

  // ── 단계 진행 ──────────────────────────────────
  function step(s, inputs) {
    s.events.length = 0;
    s.tick++;
    const dt = C.dt;
    s.phaseT += dt;
    if (s.phase === 'countdown') {
      for (let i = 0; i < 2; i++) s.players[i].prevBtn = inputs[i] | 0;
      if (s.phaseT >= C.countdown) {
        s.phase = 'play'; s.phaseT = 0;
        Object.assign(s.ball, { state: 'loose', y: 1.6, vy: 6.2, vx: (rand(s) - 0.5) * 0.4 });
        emit(s, 'tipoff', {});
      }
      return s;
    }
    if (s.phase === 'over') return s;
    if (s.freezeT > 0) { // 특수기 시간 멈춤
      s.freezeT--;
      for (let i = 0; i < 2; i++) s.players[i].prevBtn = inputs[i] | 0;
      return s;
    }

    const live = s.phase === 'play';
    for (let i = 0; i < 2; i++) { stepPlayer(s, i, live ? inputs[i] | 0 : 0); if (!live) s.players[i].prevBtn = inputs[i] | 0; } // 득점 뒤 재개: 계속 누르고 있던 키를 새로 누른 것으로 치지 않는다
    stepBall(s);
    if (live) { stepTraps(s); heldBlock(s); pickups(s); }

    // 특수기가 진행되는 동안에는 시계가 멈춘다
    const superOn = s.players.some((q) => q.act === 'super' || q.act === 'thunder' || q.act === 'spin') || (s.ball.rainbow && s.ball.state === 'flight');
    if (s.phase === 'play' && !s.overtime && !superOn) {
      s.clock = Math.max(0, s.clock - dt);
      // [버그 수정 2026-12-21] 버저비터가 백보드·림에 맞는 순간 경기가 끝나던 문제 → 종료 전에 던진 공은 바닥에 닿거나 누가 잡을 때까지 기다림
      const shotAlive = s.ball.state === 'flight' || (s.ball.state === 'loose' && s.ball.rimLive && s.ball.flightT < 5);
      if (s.clock === 0 && !shotAlive) endRegulation(s);
    } else if (s.phase === 'scored') {
      if (s.phaseT >= C.scoreDelay) restartAfterScore(s);
    }
    return s;
  }

  function endRegulation(s) {
    if (s.score[0] === s.score[1]) {
      if (!s.overtime) { s.overtime = true; emit(s, 'overtime', {}); }
      return;
    }
    s.phase = 'over'; s.phaseT = 0;
    s.winner = s.score[0] > s.score[1] ? 0 : 1;
    emit(s, 'final', { winner: s.winner });
  }

  function restartAfterScore(s) {
    if (s.clock <= 0 || s.overtime) { // 시간 종료 후 득점 또는 연장전 골든 골
      s.phase = 'play'; endRegulation(s);
      if (s.phase === 'over') return;
    }
    const hoop = s.scoredHoop, conceding = 1 - s.scoredTeam;
    const inward = hoop === 0 ? 1 : -1;
    const cp = s.players[conceding], sp = s.players[s.scoredTeam];
    const calm = { dashT: 0, actT: 0, evadeT: 0, xoverT: 0, spinHit: false };
    Object.assign(cp, calm, { x: rimX(hoop) - inward * 0.45 + inward * 0.0, y: 0, vx: 0, vy: 0, onGround: true, act: 'idle', charging: 0, dunk: false, facing: inward });
    cp.x = hoop === 0 ? 0.55 : C.courtW - 0.55;
    Object.assign(sp, calm, { x: C.courtW / 2 - inward * 0.6, y: 0, vx: 0, vy: 0, onGround: true, act: 'idle', charging: 0, dunk: false, facing: -inward });
    s.ball.lock = [0, 0]; s.ball.dunk = false; s.traps = [];
    giveBall(s, conceding);
    s.phase = 'play'; s.phaseT = 0;
    emit(s, 'inbound', { who: conceding });
  }

  // 동기화 확인용 해시 (온라인 대전에서 양쪽 상태 비교)
  function hash(s) {
    const r = (v) => Math.round(v * 1000);
    const parts = [s.tick, s.score[0], s.score[1], r(s.clock), r(s.ball.x), r(s.ball.y)];
    for (const p of s.players) parts.push(r(p.x), r(p.y), p.act.length);
    let h = 2166136261;
    for (const v of parts) { h ^= v & 0xffff; h = Math.imul(h, 16777619); h ^= v >>> 16; h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  BB.PERKS = {
    dunker: { name: '덩크 장인', desc: '덩크가 나오는 거리 +0.45m' },
    battery: { name: '에너지 충전', desc: '특수기 게이지가 35% 빨리 참' },
    quickstep: { name: '퀵스텝', desc: '대시를 두 배 자주 쓸 수 있음' },
    ankle: { name: '발목 브레이커', desc: '크로스오버 회피가 길고 상대를 휘청이게 할 확률 +20%, 스틸하다 걸린 상대가 더 오래 휘청' },
    wall: { name: '철벽', desc: '블록한 공이 내 앞으로 떨어짐' },
    pickpocket: { name: '소매치기', desc: '스틸을 더 자주, 조금 더 잘 성공' },
    clutch: { name: '클러치', desc: '남은 15초부터 초록 슛은 거리와 상관없이 성공(페이더웨이는 92%)' },
    fake: { name: '페이크 장인', desc: '펌프 페이크 뒤 1초 동안 슛이 수비 견제를 받지 않음' },
    rebound: { name: '리바운더', desc: '공중에서 공을 잡는 범위가 넓음' },
    putback: { name: '풋백', desc: '골밑에서 공중으로 뛰어 리바운드를 잡으면 그대로 덩크' },
    stepback: { name: '스텝백', desc: '공을 든 채 골대 반대쪽으로 대시하면 1초 동안 슛 견제를 안 받음' },
    tough: { name: '오뚝이', desc: '스틸·감전·얼음·날아감으로 멈추는 시간이 반으로' },
  };
  BB.Sim = { createMatch, step, hash, rimX, targetHoop, clone: (s) => JSON.parse(JSON.stringify(s)) };
})();

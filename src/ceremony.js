// 승리 세리머니: 선수마다 다른 덩크·개인기(3D). 여기는 동작(키프레임)만 두고, 그리기는 render.js(drawCeremony)와 player3d.js(hero)가 맡는다
// [사용자 요청 2026-12-22] "이겼을 때 더 간지나게 입체적으로, 선수마다 다르게 덩크하거나 개인기하는 모션을 탁 하고 보여주면"
// [사용자 요청 2026-12-22] "저게 아니라, 덩크하면서 승리 모션을 딱 취하고 상대는 좌절" → 12명 모두 상대 위로 덩크 → 포즈, 진 선수(foe)는 옆에서 좌절
//  - 자세 좌표는 2D 관절과 같은 로컬 좌표(앞 +x, 위 -y, 서 있을 때 손 [10,-60], 머리 위로 쭉 [16,-182]).
//  - 키에 안 적은 값은 앞 키의 값을 이어 받는다. e: 이 키로 갈 때의 빠르기(io 기본, in 점점 빠르게, out 점점 느리게, li 일정)
//  - b(공): ['N'|'F'|'NF' 손에 쥠] · ['S' 손가락 위] · ['P', x, y, z] 자리(3D, 위 +y) · ['W', 각도(바퀴)] 허리 둘레
//  - oU·oF: 위팔·아래팔을 몸 옆으로 벌리는 정도(정면에서 팔을 활짝 펼 때)
//  - cam: [도는 각도, 올려다보는 각도, 거리, 보는 곳 x, 보는 곳 y]. 선수는 +x를 보고 있어서 각도가 클수록 정면
window.BB = window.BB || {};
(function () {
  const RIM = 317, HX = 60; // 림 높이·자리(px, 1m = 104)
  const STAND = { x: 0, y: 0, hip: 2, lean: 0, tilt: 0, fN: [12, -2], fF: [-11, -2], hN: [12, -60], hF: [-8, -61], toe: 0, spin: 0, flip: 0, run: 0, oU: 0, oF: 0, b: ['P', 60, 16, 20], cam: [0.75, 0.04, 560, 0, 105] };
  // 공이 림을 지나 떨어져 튕기는 공통 부분
  const drop = (t) => [{ t: t + 0.12, b: ['P', HX, RIM - 60, 0], e: 'li' }, { t: t + 0.5, b: ['P', HX + 6, 16, 6], e: 'in' }, { t: t + 0.72, b: ['P', HX + 26, 70, 16], e: 'out' }, { t: t + 0.95, b: ['P', HX + 44, 16, 24], e: 'in' }, { t: t + 1.3, b: ['P', HX + 62, 16, 34], e: 'out' }];
  // 덩크 틀: 달려와서(run) 도약 → mid(공중 기술) → 꽂기(ti) → 착지 → 마지막 포즈
  function dunk(o) {
    const ti = o.ti || 1.55, two = o.two, hs = o.hs || 1.12, up = RIM - 172 * hs + (two ? 14 : 8); // hs: 키 배율(큰 선수는 덜 뛰어도 닿음)
    const K = [
      { t: 0, x: -300, run: 1, hip: 6, lean: 0.2, hN: [24, -80], hF: [18, -86], b: ['NF'], cam: [0.15, 0.1, 700, -190, 110] },
      { t: 0.5, x: -120, run: 1, hip: 8, lean: 0.24, e: 'li', cam: [0.3, 0.02, 620, -60, 120] },
      { t: 0.64, x: -84, run: 0, hip: 17, lean: 0.22, fN: [18, -2], fF: [-16, -4], hN: [18, -62], hF: [12, -66], e: 'li' },
    ].concat(o.mid || [
      { t: 1.05, x: -30, y: up * 0.86, hip: 0, lean: -0.05, fN: [10, -26], fF: [-14, -8], toe: 0.8, hN: [6, -150], hF: [two ? 0 : 24, two ? -150 : -110], e: 'out', cam: [0.62, -0.3, 600, 10, 235] },
      { t: ti - 0.14, x: 8, y: up * 1.06, lean: -0.2, hN: [-16, -170], hF: [two ? -20 : 30, two ? -168 : -104], fN: [14, -30], fF: [-20, -18], e: 'out' },
    ]);
    K.push({ t: ti, x: HX - 44, y: up, lean: 0.14, spin: o.turns || 0, hN: [33, -158], hF: two ? [27, -158] : [-24, -96], fN: [16, -12], fF: [-12, -4], b: two ? ['NF'] : ['N'], e: 'in', cam: o.camHit || [0.95, -0.34, 480, 26, 262] });
    const land = o.hang ? ti + 0.95 : ti + 0.62;
    if (o.hang) K.push({ t: ti + 0.3, x: HX - 44, y: up + 2, fN: [30, -26], fF: [4, -14], lean: -0.12, b: ['P', HX, RIM - 60, 0], e: 'out' }, { t: ti + 0.6, fN: [2, -6], fF: [-22, -12], lean: 0.06 });
    else K.push({ t: ti + 0.16, y: up * 0.86, lean: 0.1, b: ['P', HX, RIM - 60, 0], e: 'out' });
    K.push({ t: land, x: HX - 70, y: 0, hip: 24, lean: 0.3, toe: 0, fN: [20, -2], fF: [-18, -2], hN: [28, -70], hF: [-26, -70], b: ['P', HX + 6, 16, 6], e: 'in', cam: [0.8, 0.02, 560, 0, 120] });
    K.push(Object.assign({ t: land + 0.42, x: HX - 70, hip: 2, lean: 0, spin: o.turns || 0, b: ['P', HX + 56, 16, 34], cam: [0.72, -0.05, 470, HX - 60, 112], e: 'out' }, o.end));
    return { name: o.name, hoop: 1, ti, keys: K, loop: o.loop };
  }
  const MOVES = {
    jun: dunk({ name: '토마호크 덩크', hs: 1.12, end: { hN: [10, -182], hF: [-20, -72], fN: [16, -2], fF: [-14, -2], tilt: -0.12 } }), // 하늘을 가리킴
    dre: dunk({ name: '파워 투핸드 슬램', hs: 1.2, two: 1, hang: 1, end: { oU: 2.4, oF: 0.1, hN: [16, -140], hF: [-10, -140], fN: [20, -2], fF: [-20, -2], hip: 7, lean: 0.05, tilt: -0.1 }, loop: 'flex' }),
    kofi: dunk({ name: '윈드밀 덩크', hs: 1.12, ti: 1.7, mid: [
      { t: 0.98, x: -40, y: 88, hip: 0, lean: 0.05, fN: [16, -30], fF: [-16, -10], toe: 0.8, hN: [20, -52], hF: [30, -112], b: ['N'], e: 'out', cam: [0.55, -0.26, 600, 0, 230] },
      { t: 1.18, x: -18, y: 122, hN: [-30, -70], hF: [32, -104], e: 'li' },
      { t: 1.36, x: 0, y: 134, hN: [-34, -138], lean: -0.14, e: 'li' },
      { t: 1.54, x: 12, y: 130, hN: [-6, -184], e: 'li' }], end: { oU: 2.6, oF: 2.2, hN: [18, -118], hF: [-14, -118], fN: [18, -2], fF: [-16, -2], tilt: -0.08, lean: -0.08 } }), // 두 팔 활짝
    ray: dunk({ name: '레그 스루 덩크', hs: 1.19, ti: 1.75, mid: [
      { t: 1.0, x: -36, y: 92, hip: 2, lean: 0.12, fN: [28, -52], fF: [-12, -4], toe: 0.8, hN: [20, -56], hF: [26, -74], b: ['N'], e: 'out', cam: [0.7, -0.2, 560, 0, 215] },
      { t: 1.22, x: -14, y: 118, lean: 0.26, fN: [32, -62], hN: [12, -36], hF: [16, -34], b: ['NF'], e: 'li' },
      { t: 1.36, x: -4, y: 122, lean: 0.16, hN: [26, -84], hF: [-10, -52], b: ['F'], e: 'li' },
      { t: 1.56, x: 8, y: 122, fN: [14, -24], lean: -0.1, hN: [6, -170], hF: [-8, -168], b: ['NF'], e: 'out' }], end: { hN: [16, -98], hF: [6, -96], fN: [14, -2], fF: [-14, -2], tilt: 0.1, lean: -0.06 } }), // 팔짱
    zion: dunk({ name: '360 덩크', hs: 1.25, ti: 1.7, turns: 1, mid: [
      { t: 1.02, x: -34, y: 74, spin: 0.22, hip: 0, lean: 0, fN: [8, -22], fF: [-10, -14], toe: 0.8, hN: [14, -110], hF: [8, -108], b: ['NF'], e: 'out', cam: [0.6, -0.3, 620, 6, 240] },
      { t: 1.36, x: -2, y: 104, spin: 0.72, hN: [4, -168], hF: [0, -160], b: ['NF'], e: 'li' }], end: { hN: [36, -106], hF: [-10, -60], fN: [13, -2], fF: [-12, -2], tilt: -0.05, lean: -0.05 } }), // 카메라를 가리킴
    tae: dunk({ name: '불도저 덩크', hs: 1.06, two: 1, end: { hN: [16, -92], hF: [12, -92], fN: [22, -2], fF: [-22, -2], hip: 9, lean: 0.06, tilt: -0.08 }, loop: 'pound' }),
    sol: dunk({ name: '툭 얹는 거인 덩크', hs: 1.23, ti: 1.45, mid: [
      { t: 1.0, x: -20, y: 58, hip: 0, lean: 0, fN: [8, -10], fF: [-8, -6], toe: 0.6, hN: [14, -176], hF: [-14, -80], b: ['N'], e: 'out', cam: [0.8, -0.3, 560, 10, 235] }], end: { hN: [13, -124], hF: [-24, -72], fN: [13, -2], fF: [-12, -2], tilt: 0.07 } }), // 안경 고쳐 쓰기
    max: dunk({ name: '스카이 원핸드', hs: 1.15, mid: [
      { t: 1.0, x: -34, y: 84, hip: 0, lean: 0, fN: [18, -30], fF: [-22, -20], toe: 0.8, hN: [30, -120], hF: [-20, -110], b: ['N'], oU: 1.2, e: 'out', cam: [0.6, -0.28, 600, 0, 232] },
      { t: 1.38, x: 2, y: 128, hN: [-22, -166], hF: [26, -110], oU: 0.2, e: 'out' }], end: { hN: [30, -146], hF: [-14, -66], fN: [14, -2], fF: [-13, -2], tilt: -0.08 } }), // 손을 번쩍 들어 인사
    leo: dunk({ name: '비하인드 백 덩크', hs: 1.17, ti: 1.75, mid: [
      { t: 0.96, x: -40, y: 84, hip: 0, lean: 0.04, fN: [16, -28], fF: [-16, -10], toe: 0.8, hN: [26, -76], hF: [-10, -70], b: ['W', 0], e: 'out', cam: [0.6, -0.22, 580, 0, 215] },
      { t: 1.26, x: -14, y: 122, hN: [-14, -62], hF: [-18, -66], b: ['W', 0.5], e: 'li' },
      { t: 1.44, x: 0, y: 128, hN: [20, -80], hF: [-16, -72], b: ['W', 0.96], e: 'li' },
      { t: 1.6, x: 10, y: 124, hN: [8, -172], hF: [-24, -90], b: ['N'], lean: -0.1, e: 'out' }], end: { oU: 1.1, oF: 1.5, hN: [16, -84], hF: [-8, -84], fN: [13, -2], fF: [-12, -2], tilt: 0.12, lean: -0.06 } }), // 어깨 으쓱
    yuna: dunk({ name: '투핸드 플라잉 덩크', hs: 1.07, two: 1, ti: 1.62, mid: [
      { t: 1.0, x: -36, y: 100, hip: 0, lean: 0, fN: [2, -44], fF: [-18, -40], toe: 0.9, hN: [14, -120], hF: [8, -118], b: ['NF'], e: 'out', cam: [0.6, -0.28, 600, 0, 236] },
      { t: 1.44, x: 6, y: 146, lean: -0.24, fN: [-4, -34], fF: [-24, -36], hN: [-12, -176], hF: [-18, -172], e: 'out' }], end: { hN: [24, -134], hF: [-16, -74], fN: [13, -2], fF: [-8, -2], tilt: -0.12, lean: -0.03 } }), // 브이
    mina: dunk({ name: '공중제비 덩크', hs: 1.03, two: 1, ti: 1.8, mid: [
      { t: 0.9, x: -56, y: 92, flip: 0.12, hip: 2, lean: 0.1, fN: [14, -34], fF: [4, -32], toe: 0.8, hN: [20, -76], hF: [14, -74], b: ['NF'], e: 'out', cam: [0.45, -0.18, 640, -10, 225] },
      { t: 1.32, x: -20, y: 168, flip: 0.72, fN: [16, -40], fF: [6, -38], hN: [18, -66], hF: [12, -64], e: 'li' },
      { t: 1.54, x: 0, y: 166, flip: 1, fN: [10, -20], fF: [-12, -14], lean: -0.14, hN: [-4, -172], hF: [-10, -170], e: 'li' }], end: { flip: 1, hN: [22, -168], hF: [-20, -160], fN: [10, -2], fF: [-14, -14], toe: 0.5, tilt: -0.1 }, loop: 'cheer' }),
    kai: dunk({ name: '서핑 덩크', hs: 1.14, ti: 1.7, mid: [
      { t: 0.98, x: -40, y: 92, hip: 14, lean: 0.12, fN: [26, -14], fF: [-26, -14], toe: 0.1, hN: [40, -108], hF: [-42, -104], b: ['N'], e: 'out', cam: [0.35, -0.2, 600, -10, 215] },
      { t: 1.36, x: -4, y: 130, hip: 12, lean: 0.02, hN: [38, -124], hF: [-42, -96], e: 'li' },
      { t: 1.56, x: 10, y: 132, hip: 2, lean: -0.12, fN: [18, -20], fF: [-22, -16], hN: [0, -178], hF: [-30, -110], e: 'out', cam: [0.7, -0.3, 540, 10, 250] }], end: { hip: 16, lean: 0.06, oU: 0.9, oF: 0.9, hN: [30, -100], hF: [-30, -100], fN: [22, -2], fF: [-22, -2] }, loop: 'surf' }),
  };
  const NUM = ['x', 'y', 'hip', 'lean', 'tilt', 'toe', 'spin', 'flip', 'run', 'oU', 'oF'], VEC = ['fN', 'fF', 'hN', 'hF', 'cam'];
  for (const k in MOVES) { // 빠진 값 채우기
    let prev = Object.assign({}, STAND, { b: ['N'] });
    const M = MOVES[k]; M.keys.sort((a, b) => a.t - b.t);
    // 덩크: 공이 림에서 떨어지는 부분은 몸 동작과 따로 흐름(ball)
    M.keys = M.keys.map((q) => (prev = Object.assign({}, prev, { e: 'io' }, q)));
    M.ball = M.hoop && !M.hx ? drop(M.ti) : null;
    const Z = M.keys[M.keys.length - 1]; M.end = Z.t;
    Z.cam = [0.72, -0.02, 590, -48, 92]; // 마지막 포즈: 발끝까지, 왼쪽의 좌절한 상대도 함께 보이게
  }
  const EASE = { li: (u) => u, in: (u) => u * u, out: (u) => 1 - (1 - u) * (1 - u), io: (u) => u * u * (3 - 2 * u) };
  const mix = (a, b, u) => a + (b - a) * u;
  // 시각 t의 자세. 결과: 숫자 값들 + ball { a, b, u }(두 상태 사이 섞기)
  function at(look, t) {
    const M = MOVES[look] || MOVES.jun, K = M.keys, out = { M };
    let i = 0; while (i < K.length - 1 && K[i + 1].t <= t) i++;
    const A = K[i], Bk = K[Math.min(K.length - 1, i + 1)], u = Bk === A ? 1 : EASE[Bk.e](Math.min(1, Math.max(0, (t - A.t) / (Bk.t - A.t))));
    for (const n of NUM) out[n] = mix(A[n], Bk[n], u);
    for (const n of VEC) out[n] = A[n].map((v, q) => mix(v, Bk[n][q], u));
    out.ball = { a: A.b, b: Bk.b, u };
    if (M.ball && t >= M.ti) { // 림을 지난 공
      let p = { t: M.ti, b: ['P', HX, RIM, 0] }, q = M.ball[0]; for (const z of M.ball) { q = z; if (z.t >= t) break; p = z; }
      const v = p === q ? 1 : EASE[q.e](Math.min(1, (t - p.t) / (q.t - p.t))); out.ball = { a: p.b, b: q.b, u: v };
    }
    if (out.run > 0) { // 달리는 다리
      const ph = t * 17, st = 20, li = 18, r = out.run;
      const n = [Math.sin(ph) * st, -2 - Math.max(0, Math.cos(ph)) * li], f = [-Math.sin(ph) * st, -2 - Math.max(0, -Math.cos(ph)) * li];
      out.fN = out.fN.map((v, k) => mix(v, n[k], r)); out.fF = out.fF.map((v, k) => mix(v, f[k], r));
    }
    // 끝난 뒤 계속되는 작은 움직임
    const L = t - M.end; out.hipB = 0;
    if (L > 0) {
      const w = Math.min(1, L * 2), b = Math.sin(L * 2.6);
      out.hip += (b + 1) * 1.1 * w; out.hN = [out.hN[0], out.hN[1] + b * 1.2 * w]; out.hF = [out.hF[0], out.hF[1] - b * 1.0 * w];
      out.cam = [out.cam[0] + Math.sin(L * 0.5) * 0.22 * w, out.cam[1], out.cam[2], out.cam[3], out.cam[4]];
      if (M.loop === 'pound') { const h = Math.max(0, Math.sin(L * 9)), g = Math.max(0, -Math.sin(L * 9)); out.hN = [16 + h * 16 * w, -92 - h * 6]; out.hF = [12 + g * 16 * w, -92 - g * 6]; }
      if (M.loop === 'flex') { const h = Math.abs(Math.sin(L * 3)); out.oF -= h * 0.5 * w; out.hip += h * 3 * w; }
      if (M.loop === 'surf') { const h = Math.sin(L * 3.4); out.x += h * 7 * w; out.lean += h * 0.09 * w; out.hN = [out.hN[0], out.hN[1] + h * 12 * w]; out.hF = [out.hF[0], out.hF[1] - h * 12 * w]; }
      if (M.loop === 'cheer') { const h = Math.abs(Math.sin(L * 5)); out.y += h * 9 * w; }
    }
    out.ballAng = t * (M.loop === 'fingerspin' && t > M.ti ? 22 : 7);
    return out;
  }
  // 진 선수: 막으려고 뛰었다가 → 덩크를 맞고 휘청 → 무릎 꿇고 좌절. 시간은 꽂는 순간(ti) 기준. z는 이긴 선수와 겹치지 않는 깊이
  //  a: 고개를 푹 떨굼 / b: 바닥을 치며 분해함 (선수마다 정해져 있음)
  const FOE = [
    { t: -9, x: -62, y: 0, z: -58, hip: 10, lean: 0.14, tilt: 0, toe: 0, bend: 0, spin: 0.5, oU: 0, oF: 0, fN: [17, -2], fF: [-15, -2], hN: [28, -140], hF: [-16, -86] },
    { t: -0.86, hip: 17, lean: 0.16 },
    { t: -0.5, y: 52, hip: 0, lean: -0.02, fN: [8, -9], fF: [-6, -5], toe: 0.7, hN: [20, -182], hF: [6, -178], e: 'out' },
    { t: -0.16, y: 26, lean: -0.16, spin: 0.42, hN: [10, -178], hF: [-6, -168] },
    { t: 0.06, x: -78, y: 0, hip: 16, lean: -0.3, spin: 0.3, toe: 0, fN: [22, -2], fF: [-14, -2], hN: [30, -126], hF: [-24, -112], e: 'in' },
    { t: 0.42, x: -116, z: -30, hip: 14, lean: -0.1, spin: 0.08, fN: [12, -2], fF: [-12, -2], hN: [14, -84], hF: [-8, -80], e: 'out' },
    { t: 0.62, x: -124, z: -14, hip: 12, lean: 0.08, spin: 0, tilt: 0.1 },
    { t: 0.9, z: -6, hip: 35, lean: 0.12, toe: 1.2, fN: [-22, -5], fF: [-30, -5], hN: [18, -62], hF: [6, -60], e: 'in' },
  ];
  const FOE_END = {
    a: [{ t: 1.25, hip: 37, lean: 0.42, tilt: 0.75, bend: 1, oU: 0.25, hN: [22, -30], hF: [8, -28], e: 'out' }],
    b: [{ t: 1.25, hip: 36, lean: 0.95, tilt: 0.5, bend: 1, hN: [46, -8], hF: [38, -8], e: 'out' }],
  };
  function foeAt(look, t) {
    let q = 0; for (const c of String(look)) q = (q * 31 + c.charCodeAt(0)) >>> 0; const kind = q % 2 ? 'a' : 'b', K = [];
    for (const k of FOE.concat(FOE_END[kind])) K.push(Object.assign({}, K[K.length - 1] || {}, { e: 'io' }, k));
    let i = 0; while (i < K.length - 1 && K[i + 1].t <= t) i++;
    const A = K[i], B2 = K[Math.min(K.length - 1, i + 1)], u = A === B2 ? 1 : EASE[B2.e](Math.min(1, Math.max(0, (t - A.t) / (B2.t - A.t)))), out = {};
    for (const n of ['x', 'y', 'z', 'hip', 'lean', 'tilt', 'toe', 'bend', 'spin', 'oU', 'oF']) out[n] = mix(A[n], B2[n], u);
    for (const n of ['fN', 'fF', 'hN', 'hF']) out[n] = A[n].map((v, k) => mix(v, B2[n][k], u));
    const L = t - 1.25;
    if (L > 0) {
      const w = Math.min(1, L * 3);
      if (kind === 'a') { out.tilt += Math.sin(L * 2.2) * 0.08 * w; out.lean += Math.sin(L * 2.2) * 0.06 * w; } // 한숨 쉬듯 어깨가 오르내림
      else { const h = Math.max(0, Math.sin(L * 6)); out.hN = [46 - h * 8 * w, -8 - h * 44 * w]; out.lean += Math.sin(L * 6 + 1) * 0.03 * w; } // 주먹으로 바닥을 침
    }
    return out;
  }
  BB.Ceremony = { MOVES, at, foeAt, HX, RIM, hold: 0.42, has: (look) => !!MOVES[look] };
})();

// 승리 세리머니: 선수마다 다른 덩크·개인기(3D). 여기는 동작(키프레임)만 두고, 그리기는 render.js(drawCeremony)와 player3d.js(hero)가 맡는다
// [사용자 요청 2026-12-22] "이겼을 때 더 간지나게 입체적으로, 선수마다 다르게 덩크하거나 개인기하는 모션을 탁 하고 보여주면"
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
    max: { name: '핑거 스핀', ti: 1.45, loop: 'fingerspin', keys: [
      { t: 0, hN: [26, -60], hF: [-14, -70], hip: 10, lean: 0.12, b: ['P', 34, 60, 34], cam: [0.3, 0.1, 620, 0, 100] },
      { t: 0.16, hN: [26, -44], b: ['P', 34, 16, 34], e: 'in' }, { t: 0.32, hN: [26, -66], b: ['P', 30, 66, 30], e: 'out' },
      { t: 0.48, hN: [14, -34], hF: [-14, -44], fN: [24, -2], fF: [-22, -2], hip: 15, b: ['P', 0, 16, 8], e: 'in' }, { t: 0.64, hF: [-18, -50], hN: [20, -60], b: ['F'], e: 'out' },
      { t: 0.86, hN: [16, -92], hF: [10, -92], hip: 12, fN: [14, -2], fF: [-12, -2], b: ['NF'], cam: [0.6, -0.05, 540, 0, 130] },
      { t: 1.0, hN: [18, -150], hF: [8, -146], hip: 0, lean: -0.04, b: ['P', 24, 220, 26], e: 'out' }, { t: 1.2, hN: [24, -150], hF: [-10, -80], b: ['P', 28, 330, 26], e: 'out' },
      { t: 1.45, hN: [26, -152], hF: [-24, -74], hip: 3, tilt: -0.06, b: ['S'], e: 'in', cam: [0.95, -0.08, 560, 6, 116] },
      { t: 2.1, hN: [28, -148], hF: [-22, -72], b: ['S'], cam: [0.75, -0.03, 460, 4, 124] }] },
    leo: { name: '비하인드 백 매직', ti: 1.6, loop: 'hipball', keys: [
      { t: 0, hN: [26, -72], hF: [10, -74], hip: 8, lean: 0.1, fN: [20, -2], fF: [-18, -2], b: ['W', 0], cam: [0.2, 0.12, 600, 0, 100] },
      { t: 0.35, hN: [-10, -70], hF: [18, -76], b: ['W', 0.5], e: 'li' }, { t: 0.62, hN: [24, -74], hF: [-14, -68], b: ['W', 1], e: 'li' }, { t: 0.88, hN: [-12, -70], hF: [20, -76], b: ['W', 1.5], e: 'li', cam: [0.6, 0, 520, 0, 105] },
      { t: 1.1, hN: [26, -76], hF: [-10, -72], b: ['W', 2], e: 'li' }, { t: 1.34, hN: [-14, -66], hF: [22, -96], hip: 10, b: ['W', 2.5], spin: 0.5, e: 'li' },
      { t: 1.6, hN: [24, -70], hF: [-14, -92], oU: 0.5, oF: 0.7, hip: 3, spin: 1, lean: -0.08, tilt: -0.1, b: ['N'], e: 'out', cam: [0.9, -0.05, 540, 0, 96] },
      { t: 2.1, hN: [20, -66], hF: [-14, -92], spin: 1, cam: [0.7, 0, 460, 0, 112] }] },
    yuna: { name: '딥 스리', hoop: 1, hx: 420, ti: 1.75, loop: 'shot', keys: [
      { t: 0, x: 0, hN: [20, -76], hF: [14, -80], hip: 14, lean: 0.12, b: ['NF'], cam: [0.5, 0.04, 560, 0, 110] },
      { t: 0.32, hip: 17, hN: [18, -84], hF: [14, -86], e: 'io' },
      { t: 0.62, y: 44, hip: 0, lean: -0.03, fN: [6, -5], fF: [-6, -4], toe: 0.8, hN: [22, -152], hF: [12, -140], b: ['N'], e: 'out', cam: [0.35, -0.1, 540, 20, 170] },
      { t: 0.72, y: 48, hN: [30, -172], hF: [10, -130], b: ['P', 60, 262, 10], e: 'li' },
      { t: 1.15, y: 0, toe: 0, hip: 8, fN: [12, -2], fF: [-11, -2], hN: [30, -170], b: ['P', 240, 460, 4], e: 'li', cam: [0.12, -0.12, 780, 210, 250] },
      { t: 1.75, hip: 2, b: ['P', 420, 317, 0], e: 'in', cam: [0.25, -0.2, 560, 360, 300] },
      { t: 1.95, b: ['P', 420, 230, 0], e: 'li' }, { t: 2.05, hN: [30, -168], cam: [0.7, -0.02, 470, 20, 118], e: 'out' },
      { t: 2.45, hN: [27, -134], hF: [-22, -72], tilt: -0.12, lean: -0.03, fN: [13, -2], fF: [-8, -2], b: ['P', 420, 16, 0], cam: [0.8, -0.04, 440, 0, 115] }] }, // 브이 포즈
    mina: { name: '백플립 캐치', ti: 1.5, loop: 'cheer', keys: [
      { t: 0, x: 40, hN: [20, -70], hF: [14, -74], hip: 10, lean: 0.14, b: ['NF'], cam: [0.25, 0.06, 620, 20, 120] },
      { t: 0.3, hip: 18, hN: [18, -52], hF: [12, -54], lean: 0.2 }, { t: 0.5, x: 36, y: 20, hip: 0, lean: -0.1, hN: [16, -170], hF: [4, -168], fN: [8, -4], fF: [-6, -3], toe: 0.7, b: ['P', 40, 270, 10], e: 'out' },
      { t: 0.95, x: 0, y: 118, flip: 0.5, hip: 4, fN: [16, -34], fF: [4, -32], hN: [22, -60], hF: [16, -58], b: ['P', 14, 400, 10], e: 'li', cam: [0.4, -0.16, 640, 10, 200] },
      { t: 1.32, x: -30, y: 14, flip: 1, hip: 6, fN: [12, -4], fF: [-10, -4], toe: 0, hN: [26, -110], hF: [18, -110], b: ['P', 0, 200, 12], e: 'li' },
      { t: 1.5, x: -30, y: 0, flip: 1, hip: 20, lean: 0.08, hN: [26, -112], hF: [20, -112], b: ['NF'], e: 'in', cam: [0.95, -0.02, 540, -24, 92] },
      { t: 2.0, hip: 0, lean: -0.05, tilt: -0.1, flip: 1, hN: [22, -168], hF: [-26, -92], fN: [10, -2], fF: [-14, -14], toe: 0.5, b: ['N'], cam: [0.75, -0.04, 450, -24, 112], e: 'out' }] },
    kai: { name: '볼 서핑', ti: 1.25, loop: 'surf', keys: [
      { t: 0, x: -150, run: 1, hip: 6, lean: 0.18, hN: [22, -72], hF: [-10, -64], b: ['P', -60, 16, 0], cam: [0.15, 0.06, 640, -60, 100] },
      { t: 0.45, x: -60, run: 1, b: ['P', 0, 16, 0], e: 'li' }, { t: 0.62, x: -36, run: 0, hip: 18, fN: [18, -2], fF: [-16, -2], hN: [-14, -56], hF: [-18, -56], b: ['P', 0, 16, 0], e: 'li' },
      { t: 0.95, x: -6, y: 88, hip: 4, lean: 0, fN: [12, -22], fF: [-12, -22], toe: 0.2, hN: [30, -130], hF: [-30, -128], e: 'out', cam: [0.6, -0.12, 560, 0, 150] },
      { t: 1.25, x: 0, y: 30, hip: 20, lean: 0.1, fN: [10, -1], fF: [-10, -1], toe: 0, hN: [40, -98], hF: [-40, -104], e: 'in', cam: [0.5, -0.06, 560, 0, 112] },
      { t: 1.8, y: 30, hip: 14, lean: 0.04, hN: [42, -106], hF: [-42, -98], cam: [0.7, 0, 470, 0, 120], e: 'out' }] },
  };
  const NUM = ['x', 'y', 'hip', 'lean', 'tilt', 'toe', 'spin', 'flip', 'run', 'oU', 'oF'], VEC = ['fN', 'fF', 'hN', 'hF', 'cam'];
  for (const k in MOVES) { // 빠진 값 채우기
    let prev = Object.assign({}, STAND, { b: ['N'] });
    const M = MOVES[k]; M.keys.sort((a, b) => a.t - b.t);
    // 덩크: 공이 림에서 떨어지는 부분은 몸 동작과 따로 흐름(ball)
    M.keys = M.keys.map((q) => (prev = Object.assign({}, prev, { e: 'io' }, q)));
    M.ball = M.hoop && !M.hx ? drop(M.ti) : null;
    const Z = M.keys[M.keys.length - 1]; M.end = Z.t;
    Z.cam = [k === 'kai' ? 0.12 : Z.cam[0], Z.cam[1], 580, Z.cam[3], 92 + Z.y * 0.6]; // 마지막 포즈: 발끝까지 보이게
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
      if (M.loop === 'surf') { const h = Math.sin(L * 3.4); out.x += h * 7 * w; out.lean += h * 0.09 * w; out.hN = [out.hN[0], out.hN[1] + h * 12 * w]; out.hF = [out.hF[0], out.hF[1] - h * 12 * w]; out.ball = { a: ['P', h * 7 * w, 16, 0], b: ['P', h * 7 * w, 16, 0], u: 1 }; }
      if (M.loop === 'cheer') { const h = Math.abs(Math.sin(L * 5)); out.y += h * 9 * w; }
    }
    out.ballAng = t * (M.loop === 'fingerspin' && t > M.ti ? 22 : 7);
    return out;
  }
  BB.Ceremony = { MOVES, at, HX, RIM, hold: 0.42, has: (look) => !!MOVES[look] };
})();

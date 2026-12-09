// 화면 그리기 (시뮬레이션 상태를 읽기만 한다)
// 그림은 전부 코드로 그린 독자 디자인. 원본 이미지·캐릭터·로고는 쓰지 않는다.
// 구성: 경기장 배경(캐시) → 관중(움직임) → 골대 → 선수(관절 애니메이션) → 공·그물 → 이펙트 → HUD
window.BB = window.BB || {};
(function () {
  const C = BB.CONFIG;
  const W = 1280, H = 720, FLOOR = 640;
  const PX = 104;
  const OX = (W - C.courtW * PX) / 2;
  const sx = (x) => OX + x * PX;
  const sy = (y) => FLOOR - y * PX;
  const FAR = 586, NEAR = 698;                       // 바닥 코트의 먼 쪽 / 가까운 쪽 라인
  const DEP0 = (FLOOR - FAR) / (NEAR - FAR);         // 선수가 서는 줄의 깊이
  const fpx = (x, d) => W / 2 + (sx(x) - W / 2) * (1 + (d - DEP0) * 0.1);
  const fpy = (d) => FAR + (NEAR - FAR) * d;
  const P3 = (xm, ym, z) => ({ x: W / 2 + (sx(xm) - W / 2) * (1 + z * 0.035), y: sy(ym) + z * 16 }); // 골대용 입체 투영
  const OUT = '#1c1230';
  const PS = 1.18; // 선수 그림 배율(모션이 잘 보이도록 키움)
  const SUPER_FX = {
    meteor: { name: '메테오 덩크', c1: '#fff1a8', c2: '#ff6a00', flash: '#ffd0a0' },
    rainbow: { name: '무지개 슛', c1: '#ffffff', c2: '#ff5df2', flash: '#ffe0ff' },
    thunder: { name: '번개 돌파', c1: '#ffffff', c2: '#2fa8ff', flash: '#d0ecff' },
    freeze: { name: '얼음 땡', c1: '#ffffff', c2: '#38d6ff', flash: '#e0fbff' },
  };
  const RAINBOW = ['#ff4b4b', '#ff9a2e', '#ffe14a', '#5be36a', '#3bb3ff', '#7b6cff', '#d65dff'];
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const elastic = (t) => { t = clamp(t, 0, 1); return t === 1 ? 1 : 1 - Math.pow(2, -10 * t) * Math.cos(t * 10.5); };
  const FONT = '"Black Han Sans","Malgun Gothic","Segoe UI",sans-serif';
  const FONT_UI = '"Segoe UI","Malgun Gothic",sans-serif';

  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  const TEAMS = [
    { main: '#ff7a1a', dark: '#c24d06', light: '#ffb46e', trim: '#fff3df', shoe: '#ff7a1a', sole: '#ffffff', tag: 'BLAZE', glow: '#ffb020' },
    { main: '#17b3a3', dark: '#0a7469', light: '#73e6d8', trim: '#eafffb', shoe: '#17b3a3', sole: '#ffffff', tag: 'TIDE', glow: '#5ff0e0' },
  ];
  // 캐릭터: 모두 이 게임만의 가상 인물
  const CHARS = {
    band:    { skin: '#f3c497', shade: '#d89a68', hair: '#3a2213', style: 'short', band: '#ffffff', brow: '#2c170b' },
    mohawk:  { skin: '#8b5a3a', shade: '#6a3f25', hair: '#17110f', style: 'mohawk', beard: '#17110f', brow: '#17110f' },
    goggles: { skin: '#eab88c', shade: '#cf9465', hair: '#f0c64b', style: 'spiky', goggles: true, brow: '#a67a1d' },
    band2:   { skin: '#5d3b27', shade: '#452a1a', hair: '#0f0b0a', style: 'afro', band: '#ffd23f', brow: '#0f0b0a' },
  };
  const LOOKS = { shooter: 'goggles', slasher: 'mohawk', lockdown: 'band2' };

  // 7세그먼트 숫자
  const SEG = { '0': 0x3f, '1': 0x06, '2': 0x5b, '3': 0x4f, '4': 0x66, '5': 0x6d, '6': 0x7d, '7': 0x07, '8': 0x7f, '9': 0x6f, '-': 0x40, ' ': 0 };

  function makeRenderer(canvas) {
    let g = canvas.getContext('2d');
    let K = 1, bg = null, lastNow = 0, time = 0;
    const fx = {
      banners: [], pops: [], parts: [], rings: [], shake: 0, flash: 0, flashColor: '#fff',
      frozen: [null, null], cheer: 0, fadeIn: 0, led: null, perfectBall: false, superBall: false,
      net: [{ swish: 0, sway: 0, swayV: 0, shake: 0 }, { swish: 0, sway: 0, swayV: 0, shake: 0 }],
      trail: [], anim: [newAnim(), newAnim()], ballAng: 0, camFlash: [], bolts: [], rainbowBall: false,
    };
    function newAnim() { return { phase: 0, blink: 2, sq: 1, sqV: 0, relT: 9, lean: 0, lastY: 0, held: false, wasHang: false, landT: 9, stealT: 9, zapT: 9, hist: [] }; }

    // 관중 배치 (고정 시드)
    const crowd = [];
    (function () {
      const r = rng(7331);
      const skins = ['#f3c497', '#e0a877', '#c68a5c', '#8b5a3a', '#5d3b27', '#f7d7b5'];
      const hairs = ['#17110f', '#3a2213', '#6b3e1f', '#c9a04a', '#b33a2c', '#2a2a40', '#e7e1d6'];
      const shirts = ['#ff7a1a', '#17b3a3', '#ffd23f', '#e8eaf6', '#ef476f', '#7b6cff', '#ff9f43', '#2ec4b6', '#f1f1f1', '#ff5d8f'];
      for (let row = 0; row < 4; row++) {
        const y = 344 + row * 40, sc = 0.82 + row * 0.07, gap = 30 * sc;
        for (let x = 12 + (row % 2) * gap / 2; x < W; x += gap) {
          if (r() < 0.1) continue;
          crowd.push({ x: x + (r() - 0.5) * 6, y, sc, row, skin: skins[(r() * skins.length) | 0], hair: hairs[(r() * hairs.length) | 0],
            shirt: shirts[(r() * shirts.length) | 0], ph: r() * TAU, arms: r() < 0.75, hairT: (r() * 4) | 0, sp: 7 + r() * 4 });
        }
      }
    })();

    // ── 화면 크기 (고해상도 대응) ─────────────────────────
    function fit() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.max(640, Math.round((canvas.clientWidth || W) * dpr));
      if (canvas.width !== cw) { canvas.width = cw; canvas.height = Math.round(cw * H / W); bg = null; }
      K = canvas.width / W;
      g.setTransform(K, 0, 0, K, 0, 0);
    }

    // ── 공용 도형 ────────────────────────────────────────
    function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    function circle(x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
    function starPath(x, y, r, n, inner) { g.beginPath(); for (let k = 0; k < n * 2; k++) { const a = -Math.PI / 2 + k * Math.PI / n, q = k % 2 ? r * inner : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
    function limb(points, wOut, wIn, col) {
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(points[0], points[1]); for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
      g.strokeStyle = OUT; g.lineWidth = wOut; g.stroke();
      g.strokeStyle = col; g.lineWidth = wIn; g.stroke();
    }
    function ik(ax, ay, tx, ty, l1, l2, bend, stretch) {
      let dx = tx - ax, dy = ty - ay, d = Math.hypot(dx, dy);
      if (stretch && d > l1 + l2) { const k = Math.min(stretch, d / (l1 + l2)); l1 *= k; l2 *= k; } // 만화식으로 팔이 늘어남
      const mx = l1 + l2 - 0.5;
      if (d > mx) { dx *= mx / d; dy *= mx / d; d = mx; }
      if (d < 1) d = 1;
      const a = Math.atan2(dy, dx);
      const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
      const ang = a + bend * A;
      return [ax, ay, ax + Math.cos(ang) * l1, ay + Math.sin(ang) * l1, ax + dx, ay + dy];
    }

    // ── 경기장 배경 (한 번 그려 캐시) ─────────────────────
    function buildBackground() {
      bg = document.createElement('canvas'); bg.width = Math.round(W * K); bg.height = Math.round(H * K);
      const prev = g; g = bg.getContext('2d'); g.scale(K, K);
      const b = g;
      // 뒷벽: 해 질 녘 도시가 보이는 큰 유리창이 있는 실내 경기장
      let gr = b.createLinearGradient(0, 0, 0, 330);
      gr.addColorStop(0, '#1d2146'); gr.addColorStop(1, '#3a3f6e');
      b.fillStyle = gr; b.fillRect(0, 0, W, 340);
      // 창
      const winTop = 70, winBot = 268;
      for (let i = 0; i < 4; i++) {
        const x0 = 170 + i * 240, x1 = x0 + 220;
        const sky = b.createLinearGradient(0, winTop, 0, winBot);
        sky.addColorStop(0, '#5b4b9a'); sky.addColorStop(0.55, '#d9718a'); sky.addColorStop(1, '#ffb36b');
        b.fillStyle = sky; b.fillRect(x0, winTop, x1 - x0, winBot - winTop);
        // 도시 실루엣
        const r = rng(91 + i);
        b.fillStyle = 'rgba(40,30,80,0.85)';
        for (let x = x0; x < x1; x += 14 + r() * 16) {
          const bw = 12 + r() * 20, bh = 30 + r() * 90;
          b.fillRect(x, winBot - bh, bw, bh);
          b.fillStyle = 'rgba(255,214,140,0.55)';
          for (let wy = winBot - bh + 6; wy < winBot - 6; wy += 9) for (let wx = x + 3; wx < x + bw - 3; wx += 6) if (r() < 0.35) b.fillRect(wx, wy, 2, 3);
          b.fillStyle = 'rgba(40,30,80,0.85)';
        }
        b.fillStyle = 'rgba(30,24,60,0.95)';
        for (let x = x0; x < x1; x += 10 + r() * 12) { const bh = 10 + r() * 35; b.fillRect(x, winBot - bh, 9 + r() * 12, bh); }
        // 창틀
        b.strokeStyle = '#151833'; b.lineWidth = 8; b.strokeRect(x0, winTop, x1 - x0, winBot - winTop);
        b.lineWidth = 4; for (let k = 1; k < 3; k++) { b.beginPath(); b.moveTo(x0 + (x1 - x0) * k / 3, winTop); b.lineTo(x0 + (x1 - x0) * k / 3, winBot); b.stroke(); }
        b.beginPath(); b.moveTo(x0, (winTop + winBot) / 2); b.lineTo(x1, (winTop + winBot) / 2); b.stroke();
        // 유리 반사
        b.fillStyle = 'rgba(255,255,255,0.07)';
        b.beginPath(); b.moveTo(x0 + 20, winTop); b.lineTo(x0 + 70, winTop); b.lineTo(x0 + 10, winBot); b.lineTo(x0 - 40 < x0 ? x0 : x0, winBot); b.fill();
      }
      // 지붕 트러스
      b.strokeStyle = '#121531'; b.lineWidth = 6;
      b.beginPath(); b.moveTo(0, 46); b.lineTo(W, 46); b.moveTo(0, 18); b.lineTo(W, 18); b.stroke();
      b.lineWidth = 3;
      for (let x = 0; x < W; x += 40) { b.beginPath(); b.moveTo(x, 18); b.lineTo(x + 20, 46); b.lineTo(x + 40, 18); b.stroke(); }
      // 조명 빛줄기
      for (let i = 0; i < 5; i++) {
        const x = 128 + i * 256;
        const lg = b.createLinearGradient(x, 46, x, 520);
        lg.addColorStop(0, 'rgba(255,244,214,0.22)'); lg.addColorStop(1, 'rgba(255,244,214,0)');
        b.fillStyle = lg; b.beginPath(); b.moveTo(x - 14, 46); b.lineTo(x + 14, 46); b.lineTo(x + 120, 520); b.lineTo(x - 120, 520); b.fill();
        b.fillStyle = '#fff6dc'; rrOn(b, x - 16, 44, 32, 8, 3); b.fill();
      }
      // 걸개(챔피언 배너) — 팀 색, 창 사이 기둥에
      for (const [x, t] of [[400, 0], [880, 1]]) {
        b.fillStyle = TEAMS[t].dark; b.beginPath(); b.moveTo(x - 18, 112); b.lineTo(x + 18, 112); b.lineTo(x + 18, 186); b.lineTo(x, 198); b.lineTo(x - 18, 186); b.closePath(); b.fill();
        b.strokeStyle = TEAMS[t].light; b.lineWidth = 2; b.stroke();
        b.fillStyle = '#ffe58a'; starPath(x, 138, 10, 5, 0.45); b.fill();
        b.fillStyle = '#fff'; b.font = `10px ${FONT}`; b.textAlign = 'center'; b.fillText(TEAMS[t].tag, x, 170);
      }
      // 관중석 벽 + 좌석 줄
      gr = b.createLinearGradient(0, 300, 0, 500);
      gr.addColorStop(0, '#1b1f3f'); gr.addColorStop(1, '#262c55');
      b.fillStyle = gr; b.fillRect(0, 300, W, 200);
      b.fillStyle = 'rgba(255,255,255,0.05)'; b.fillRect(0, 300, W, 3);
      for (let row = 0; row < 4; row++) {
        const y = 344 + row * 40, sc = 0.82 + row * 0.07;
        b.fillStyle = '#151936'; b.fillRect(0, y + 8 * sc, W, 30 * sc);
        b.fillStyle = row % 2 ? '#2f4b9a' : '#35529f';
        for (let x = 4 + (row % 2) * 15 * sc; x < W; x += 30 * sc) { rrOn(b, x - 11 * sc, y + 2 * sc, 22 * sc, 14 * sc, 4); b.fill(); }
      }
      // 광고 펜스(패딩 벽) — 전광판 띠는 매 프레임 그림
      gr = b.createLinearGradient(0, 488, 0, 566);
      gr.addColorStop(0, '#20306b'); gr.addColorStop(1, '#141f4a');
      b.fillStyle = gr; b.fillRect(0, 488, W, 78);
      b.fillStyle = 'rgba(255,255,255,0.12)'; b.fillRect(0, 488, W, 3);
      for (let x = 0; x < W; x += 160) { b.fillStyle = 'rgba(0,0,0,0.25)'; b.fillRect(x, 488, 3, 78); }
      b.fillStyle = '#0b1230'; b.fillRect(0, 498, W, 44);
      // 바닥(나무)
      gr = b.createLinearGradient(0, 566, 0, H);
      gr.addColorStop(0, '#b97b42'); gr.addColorStop(0.5, '#d9a15f'); gr.addColorStop(1, '#ebbb7c');
      b.fillStyle = gr; b.fillRect(0, 566, W, H - 566);
      // 판자 결
      const r2 = rng(5);
      for (let y = 568, k = 0; y < H; k++) {
        const step = 5 + (y - 566) / 22;
        b.strokeStyle = 'rgba(110,60,20,0.22)'; b.lineWidth = 1;
        b.beginPath(); b.moveTo(0, y); b.lineTo(W, y); b.stroke();
        b.strokeStyle = 'rgba(110,60,20,0.16)';
        for (let x = r2() * 120; x < W; x += 90 + r2() * 120) { b.beginPath(); b.moveTo(x, y); b.lineTo(x, y + step); b.stroke(); }
        b.fillStyle = `rgba(${k % 2 ? '255,230,190' : '120,70,30'},0.05)`; b.fillRect(0, y, W, step);
        y += step;
      }
      // 조명 반사
      for (let i = 0; i < 5; i++) {
        const x = 128 + i * 256;
        const rg = b.createRadialGradient(x, 640, 4, x, 640, 150);
        rg.addColorStop(0, 'rgba(255,248,226,0.28)'); rg.addColorStop(1, 'rgba(255,248,226,0)');
        b.fillStyle = rg; b.save(); b.translate(x, 640); b.scale(1, 0.28); b.translate(-x, -640); b.beginPath(); b.arc(x, 640, 150, 0, TAU); b.fill(); b.restore();
      }
      // 코트 라인
      const xL = 0.22, xR = C.courtW - 0.22;
      const quad = (x0, x1, d0, d1) => { b.beginPath(); b.moveTo(fpx(x0, d0), fpy(d0)); b.lineTo(fpx(x1, d0), fpy(d0)); b.lineTo(fpx(x1, d1), fpy(d1)); b.lineTo(fpx(x0, d1), fpy(d1)); b.closePath(); };
      // 페인트존 + 3점 원
      for (let hoop = 0; hoop < 2; hoop++) {
        const rx = hoop === 0 ? C.rimInset : C.courtW - C.rimInset, inward = hoop === 0 ? 1 : -1;
        const base = hoop === 0 ? xL : xR;
        // 이 게임만의 라인: 짧은 페인트존 + 큰 반원(D자). 반원 바깥 끝 = 3점 기준(threeDist)
        const rc = 1.4, laneEnd = rx + inward * (C.threeDist - rc);
        const T = TEAMS[hoop === 0 ? 1 : 0]; // 그 골대를 지키는 팀 색
        const cx = fpx(laneEnd, 0.53), cy = fpy(0.53), ry = (fpy(0.94) - fpy(0.12)) / 2;
        // 반원 안(2점 구역) 채우기
        b.beginPath(); b.ellipse(cx, cy, rc * PX, ry, 0, -Math.PI / 2, Math.PI / 2, inward < 0);
        b.fillStyle = hexA(T.main, 0.2); b.fill();
        quad(base, laneEnd, 0.12, 0.94); b.fillStyle = hexA(T.main, 0.2); b.fill();
        quad(base, laneEnd - inward * 0.6, 0.3, 0.76);
        b.fillStyle = hexA(T.main, 0.5); b.fill();
        b.strokeStyle = 'rgba(255,255,255,0.92)'; b.lineWidth = 3; b.stroke();
        // 3점 라인(굵게, 바깥에 노란 테)
        b.beginPath(); b.moveTo(fpx(base, 0.12), fpy(0.12)); b.lineTo(fpx(laneEnd, 0.12), fpy(0.12));
        b.ellipse(cx, cy, rc * PX, ry, 0, -Math.PI / 2, Math.PI / 2, inward < 0);
        b.lineTo(fpx(base, 0.94), fpy(0.94));
        b.strokeStyle = 'rgba(255,210,63,0.85)'; b.lineWidth = 7; b.stroke();
        b.strokeStyle = '#ffffff'; b.lineWidth = 3.5; b.stroke();
        // 바닥 글씨 "3"
        b.save(); b.translate(fpx(rx + inward * (C.threeDist + 0.55), 0.53), cy); b.scale(1, 0.45);
        b.font = `44px ${FONT}`; b.textAlign = 'center'; b.textBaseline = 'middle';
        b.fillStyle = 'rgba(255,210,63,0.5)'; b.fillText('3', 0, 0); b.restore();
      }
      b.strokeStyle = 'rgba(255,255,255,0.95)'; b.lineWidth = 3.5;
      quad(xL, xR, 0, 1); b.stroke();
      b.beginPath(); b.moveTo(fpx(C.courtW / 2, 0), fpy(0)); b.lineTo(fpx(C.courtW / 2, 1), fpy(1)); b.stroke();
      // 센터 서클 + 로고
      const ccx = W / 2, ccy = fpy(0.5);
      b.beginPath(); b.ellipse(ccx, ccy, 1.0 * PX, 44, 0, 0, TAU); b.fillStyle = 'rgba(32,48,107,0.55)'; b.fill(); b.stroke();
      b.save(); b.translate(ccx, ccy); b.scale(1, 0.42);
      // 센터 엠블럼: 공 모양 + 이름
      b.fillStyle = '#ff7a1a'; b.beginPath(); b.arc(0, 0, 62, 0, TAU); b.fill();
      b.strokeStyle = 'rgba(28,18,48,0.85)'; b.lineWidth = 5; b.stroke();
      b.lineWidth = 3.5; b.beginPath(); b.moveTo(-62, 0); b.lineTo(62, 0); b.moveTo(0, -62); b.lineTo(0, 62); b.stroke();
      b.beginPath(); b.arc(-80, 0, 58, -0.8, 0.8); b.stroke(); b.beginPath(); b.arc(80, 0, 58, Math.PI - 0.8, Math.PI + 0.8); b.stroke();
      b.fillStyle = '#fff3df'; b.font = `30px ${FONT}`; b.textAlign = 'center'; b.textBaseline = 'middle';
      b.lineWidth = 7; b.strokeStyle = 'rgba(28,18,48,0.9)'; b.strokeText('HOOP DUEL', 0, 4); b.fillText('HOOP DUEL', 0, 4);
      b.restore();
      // 앞쪽 바깥 띠
      gr = b.createLinearGradient(0, 704, 0, H); gr.addColorStop(0, '#20306b'); gr.addColorStop(1, '#101a42');
      b.fillStyle = gr; b.fillRect(0, 704, W, H - 704);
      b.fillStyle = '#ff7a1a'; b.fillRect(0, 704, W, 3);
      g = prev;
    }
    function rrOn(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
    function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }

    // ── 관중 ────────────────────────────────────────────
    function drawCrowd() {
      const ch = Math.min(1, fx.cheer);
      for (const f of crowd) {
        const s = f.sc;
        const hop = ch > 0.05 ? Math.max(0, Math.sin(time * f.sp + f.ph)) * 7 * ch * s : Math.sin(time * 1.6 + f.ph) * 0.8;
        const x = f.x, y = f.y - hop;
        // 몸
        g.fillStyle = f.shirt; rr(x - 9 * s, y - 2 * s, 18 * s, 16 * s, 6 * s); g.fill();
        g.strokeStyle = 'rgba(15,10,30,0.6)'; g.lineWidth = 1.5; g.stroke();
        // 팔(환호)
        if (ch > 0.25 && f.arms) {
          const wave = Math.sin(time * 12 + f.ph) * 4 * s;
          g.strokeStyle = f.skin; g.lineWidth = 3.2 * s; g.lineCap = 'round';
          g.beginPath(); g.moveTo(x - 7 * s, y + 1 * s); g.lineTo(x - 12 * s + wave, y - 16 * s); g.moveTo(x + 7 * s, y + 1 * s); g.lineTo(x + 12 * s - wave, y - 16 * s); g.stroke();
        }
        // 머리
        g.fillStyle = f.skin; circle(x, y - 10 * s, 8 * s); g.fill();
        g.strokeStyle = 'rgba(15,10,30,0.6)'; g.lineWidth = 1.2; g.stroke();
        g.fillStyle = f.hair;
        if (f.hairT === 0) { g.beginPath(); g.arc(x, y - 11 * s, 8.4 * s, Math.PI, TAU); g.fill(); }
        else if (f.hairT === 1) { circle(x, y - 14 * s, 7 * s); g.fill(); }
        else if (f.hairT === 2) { g.beginPath(); g.arc(x, y - 10 * s, 8.6 * s, Math.PI * 0.9, Math.PI * 2.1); g.lineTo(x + 9 * s, y - 4 * s); g.lineTo(x - 9 * s, y - 4 * s); g.fill(); }
        else { g.beginPath(); g.arc(x, y - 12 * s, 7 * s, Math.PI, TAU); g.fill(); }
        g.fillStyle = '#1b1020';
        g.fillRect(x - 3.5 * s, y - 10 * s, 1.8 * s, 2.2 * s); g.fillRect(x + 2 * s, y - 10 * s, 1.8 * s, 2.2 * s);
        if (ch > 0.25) { g.beginPath(); g.arc(x, y - 6 * s, 2.2 * s, 0, Math.PI); g.fill(); }
      }
      // 카메라 플래시
      for (const c of fx.camFlash) {
        const a = 1 - c.t / 0.25;
        if (a <= 0) continue;
        g.fillStyle = `rgba(255,255,255,${a})`; starPath(c.x, c.y, 9 * a + 3, 4, 0.25); g.fill();
        const rg = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, 22); rg.addColorStop(0, `rgba(255,255,255,${a * 0.6})`); rg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = rg; circle(c.x, c.y, 22); g.fill();
      }
      // 경기장 공기(헤이즈): 관중과 창을 뒤로 물러나 보이게 해 선수·공이 눈에 띄게
      const hz = g.createLinearGradient(0, 40, 0, 492);
      hz.addColorStop(0, 'rgba(40,44,90,0.45)'); hz.addColorStop(0.55, 'rgba(60,62,110,0.38)'); hz.addColorStop(1, 'rgba(30,32,70,0.25)');
      g.fillStyle = hz; g.fillRect(0, 40, W, 452);
      // 관중석 앞쪽 그림자 (깊이감)
      const sg = g.createLinearGradient(0, 470, 0, 492); sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = sg; g.fillRect(0, 470, W, 22);
    }

    // 전광판 띠
    function drawLED() {
      g.save(); rr(6, 500, W - 12, 40, 6); g.clip();
      g.fillStyle = '#081026'; g.fillRect(0, 500, W, 40);
      let text = '★ HOOP DUEL ★  후프 듀얼  ', col = '#ffb020', speed = 60;
      if (fx.led && fx.led.t < 2.4) { text = fx.led.text; col = fx.led.color; speed = 220; }
      g.font = `26px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left';
      const tw = g.measureText(text).width + 40;
      const off = -((time * speed) % tw);
      g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 10;
      for (let x = off; x < W; x += tw) g.fillText(text, x, 521);
      g.shadowBlur = 0;
      // LED 도트 질감
      g.fillStyle = 'rgba(0,0,0,0.35)';
      for (let x = 6; x < W; x += 4) g.fillRect(x, 500, 1, 40);
      for (let y = 500; y < 540; y += 4) g.fillRect(0, y, W, 1);
      g.restore();
      g.strokeStyle = '#2d3f80'; g.lineWidth = 2; rr(6, 500, W - 12, 40, 6); g.stroke();
    }

    // ── 골대 ────────────────────────────────────────────
    const rimXOf = (h) => (h === 0 ? C.rimInset : C.courtW - C.rimInset);
    function rimShakeY(h) { const n = fx.net[h]; return Math.sin(time * 60) * n.shake * 3; }
    function drawHoopBack(h) {
      const rx = rimXOf(h), inward = h === 0 ? 1 : -1;
      const bxm = rx - inward * C.boardOffset;
      const dy = rimShakeY(h) * 0.4;
      // 지지대: 화면 가장자리 기둥 + 팔
      const postX = h === 0 ? 14 : W - 14;
      g.fillStyle = '#2a3366'; g.fillRect(postX - 10, sy(C.boardTop + 0.3), 20, 492 - sy(C.boardTop + 0.3));
      g.fillStyle = TEAMS[h === 0 ? 1 : 0].main; rr(postX - 13, 380, 26, 110, 6); g.fill();
      g.strokeStyle = OUT; g.lineWidth = 2; g.stroke();
      const armY = sy((C.boardBottom + C.boardTop) / 2);
      g.strokeStyle = '#8f9bc4'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(postX, armY - 24); g.lineTo(sx(bxm) - inward * 4, armY - 10 + dy); g.moveTo(postX, armY + 22); g.lineTo(sx(bxm) - inward * 4, armY + 8 + dy); g.stroke();
      g.strokeStyle = '#5d6894'; g.lineWidth = 3;
      for (let k = 0; k < 4; k++) { const t0 = k / 4, t1 = (k + 1) / 4; const xa = lerp(postX, sx(bxm), t0), xb = lerp(postX, sx(bxm), t1); g.beginPath(); g.moveTo(xa, armY - 22 + 14 * t0); g.lineTo(xb, armY + 20 - 12 * t1); g.stroke(); }
      // 백보드 (유리, 입체)
      const zA = -0.95, zB = 0.95;
      const p1 = P3(bxm, C.boardTop, zA), p2 = P3(bxm, C.boardTop, zB), p3 = P3(bxm, C.boardBottom - 0.05, zB), p4 = P3(bxm, C.boardBottom - 0.05, zA);
      const skew = inward * 22; // 보드 면이 코트 쪽을 향하게 기울임
      const q = [[p1.x - skew * 0.5, p1.y + dy], [p2.x + skew * 0.5, p2.y + dy], [p3.x + skew * 0.5, p3.y + dy], [p4.x - skew * 0.5, p4.y + dy]];
      g.beginPath(); g.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) g.lineTo(q[i][0], q[i][1]); g.closePath();
      const glass = g.createLinearGradient(q[0][0], q[0][1], q[2][0], q[2][1]);
      glass.addColorStop(0, 'rgba(200,235,255,0.55)'); glass.addColorStop(0.5, 'rgba(150,200,240,0.28)'); glass.addColorStop(1, 'rgba(200,235,255,0.5)');
      g.fillStyle = glass; g.fill();
      g.strokeStyle = OUT; g.lineWidth = 7; g.stroke();
      g.strokeStyle = '#e9f4ff'; g.lineWidth = 4; g.stroke();
      // 반사광 줄
      g.save(); g.clip();
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 6;
      g.beginPath(); g.moveTo(lerp(q[0][0], q[1][0], 0.2), q[0][1] - 10); g.lineTo(lerp(q[3][0], q[2][0], 0.05), q[3][1] + 10); g.stroke();
      g.lineWidth = 2; g.beginPath(); g.moveTo(lerp(q[0][0], q[1][0], 0.35), q[0][1] - 10); g.lineTo(lerp(q[3][0], q[2][0], 0.2), q[3][1] + 10); g.stroke();
      g.restore();
      // 슛 목표 사각형
      const t1 = P3(bxm, C.rimY + 0.48, -0.3), t2 = P3(bxm, C.rimY + 0.48, 0.3), t3 = P3(bxm, C.rimY + 0.05, 0.3), t4 = P3(bxm, C.rimY + 0.05, -0.3);
      g.strokeStyle = '#ff4b2b'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(t1.x - skew * 0.15, t1.y + dy); g.lineTo(t2.x + skew * 0.15, t2.y + dy); g.lineTo(t3.x + skew * 0.15, t3.y + dy); g.lineTo(t4.x - skew * 0.15, t4.y + dy); g.closePath(); g.stroke();
      // 림 연결부
      const rc = P3(rx, C.rimY, 0);
      g.strokeStyle = '#d23a12'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(P3(bxm, C.rimY + 0.02, 0).x, rc.y - 2 + dy); g.lineTo(rc.x - inward * C.rimR * PX * 1.15, rc.y + rimShakeY(h)); g.stroke();
      // 림 뒤쪽 반
      const rxp = C.rimR * PX * 1.18, ry = 8;
      g.lineWidth = 7; g.strokeStyle = OUT;
      g.beginPath(); g.ellipse(rc.x, rc.y + rimShakeY(h), rxp, ry, 0, Math.PI, TAU); g.stroke();
      g.lineWidth = 4; g.strokeStyle = '#d93c10';
      g.beginPath(); g.ellipse(rc.x, rc.y + rimShakeY(h), rxp, ry, 0, Math.PI, TAU); g.stroke();
    }
    function drawHoopFront(h) {
      const rx = rimXOf(h), n = fx.net[h];
      const rc = P3(rx, C.rimY, 0);
      const cy = rc.y + rimShakeY(h);
      const rxp = C.rimR * PX * 1.18, ry = 8;
      // 그물
      const len = 46 * (1 + n.swish * 0.28), narrow = 0.55 - n.swish * 0.12;
      const levels = 4, cols = 9;
      const pt = (i, lv) => {
        const t = lv / levels;
        const a = Math.PI * (i / (cols - 1));                  // 앞쪽 반원 0..π
        const rad = rxp * lerp(1, narrow, t);
        const sway = n.sway * t * 9;
        return [rc.x + Math.cos(a + Math.PI) * -rad + sway * Math.cos(time * 9), cy + Math.sin(a) * ry * lerp(1, 0.6, t) + len * t + Math.abs(n.sway) * t * 3];
      };
      g.strokeStyle = 'rgba(30,20,50,0.35)'; g.lineWidth = 3.2; drawNetLines(pt, levels, cols);
      g.strokeStyle = '#ffffff'; g.lineWidth = 1.8; drawNetLines(pt, levels, cols);
      // 림 앞쪽 반
      g.lineWidth = 7; g.strokeStyle = OUT;
      g.beginPath(); g.ellipse(rc.x, cy, rxp, ry, 0, 0, Math.PI); g.stroke();
      g.lineWidth = 4.5; g.strokeStyle = '#ff5a1f';
      g.beginPath(); g.ellipse(rc.x, cy, rxp, ry, 0, 0, Math.PI); g.stroke();
      g.lineWidth = 1.5; g.strokeStyle = '#ffb08a';
      g.beginPath(); g.ellipse(rc.x, cy - 1.5, rxp - 2, ry - 1, 0, 0.3, Math.PI - 0.3); g.stroke();
    }
    function drawNetLines(pt, levels, cols) {
      g.beginPath();
      for (let i = 0; i < cols; i++) {
        for (let lv = 0; lv < levels; lv++) {
          const a = pt(i, lv), b1 = pt(Math.min(cols - 1, i + 1), lv + 1), b2 = pt(Math.max(0, i - 1), lv + 1);
          g.moveTo(a[0], a[1]); g.lineTo(b1[0], b1[1]); g.moveTo(a[0], a[1]); g.lineTo(b2[0], b2[1]);
        }
      }
      const e0 = pt(0, levels), e1 = pt(cols - 1, levels);
      g.moveTo(e0[0], e0[1]); g.quadraticCurveTo((e0[0] + e1[0]) / 2, e0[1] + 6, e1[0], e1[1]);
      g.stroke();
    }

    // ── 공 ──────────────────────────────────────────────
    const BALL_R = 15.5;
    function drawBallAt(x, y, ang, glow) {
      const r = BALL_R;
      if (glow) {
        const rg = g.createRadialGradient(x, y, r * 0.5, x, y, r * 2.6);
        rg.addColorStop(0, hexA(glow, 0.7)); rg.addColorStop(1, hexA(glow, 0));
        g.fillStyle = rg; circle(x, y, r * 2.6); g.fill();
      }
      g.fillStyle = OUT; circle(x, y, r + 2.2); g.fill();
      const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
      gr.addColorStop(0, '#ffc07a'); gr.addColorStop(0.55, '#f27a24'); gr.addColorStop(1, '#b84a0c');
      g.fillStyle = gr; circle(x, y, r); g.fill();
      g.save(); g.translate(x, y); g.rotate(ang);
      g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip();
      g.strokeStyle = '#3c1704'; g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.moveTo(0, -r); g.lineTo(0, r); g.stroke();
      g.beginPath(); g.arc(-r * 1.3, 0, r * 0.95, -1.0, 1.0); g.stroke();
      g.beginPath(); g.arc(r * 1.3, 0, r * 0.95, Math.PI - 1.0, Math.PI + 1.0); g.stroke();
      g.restore();
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(x - r * 0.38, y - r * 0.45, r * 0.35, r * 0.2, -0.6, 0, TAU); g.fill();
    }
    function ballScreen(b) { return { x: sx(b.x), y: sy(b.y) }; }
    function drawBallShadow(b) {
      const x = sx(b.x), h = Math.max(0, b.y);
      const k = 1 - Math.min(0.7, h / 6);
      g.fillStyle = `rgba(30,15,5,${0.3 * k})`; g.beginPath(); g.ellipse(x, FLOOR + 4, BALL_R * k * 1.1, 4.5 * k, 0, 0, TAU); g.fill();
    }
    function drawLooseBall(s) {
      const b = s.ball, p = ballScreen(b);
      if (p.y < -BALL_R) { // 화면 위로 나감
        g.fillStyle = '#ff8a2a'; g.strokeStyle = OUT; g.lineWidth = 2;
        g.beginPath(); g.moveTo(p.x, 4); g.lineTo(p.x - 10, 22); g.lineTo(p.x + 10, 22); g.closePath(); g.fill(); g.stroke();
        return;
      }
      const glow = fx.superBall ? '#ff6a00' : fx.perfectBall ? '#7dffa0' : null;
      drawBallAt(p.x, p.y, fx.ballAng, glow);
    }
    function drawTrail() {
      const t = fx.trail;
      if (t.length < 2) return;
      if (fx.rainbowBall) { // 무지개 띠
        for (let c = 0; c < 7; c++) {
          g.strokeStyle = RAINBOW[c]; g.lineWidth = 6; g.lineCap = 'round'; g.globalAlpha = 0.85;
          g.beginPath();
          for (let i = 0; i < t.length; i++) { const w = (i / t.length); g[i ? 'lineTo' : 'moveTo'](t[i].x, t[i].y + (c - 3) * 5.5 * w); }
          g.stroke();
        }
        g.globalAlpha = 1; return;
      }
      const col = fx.superBall ? [255, 120, 20] : fx.perfectBall ? [140, 255, 170] : [255, 220, 170];
      for (let i = 1; i < t.length; i++) {
        const a = i / t.length;
        g.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${a * 0.45})`;
        g.lineWidth = BALL_R * 1.6 * a; g.lineCap = 'round';
        g.beginPath(); g.moveTo(t[i - 1].x, t[i - 1].y); g.lineTo(t[i].x, t[i].y); g.stroke();
      }
    }

    // ── 선수 ────────────────────────────────────────────
    // 로컬 좌표: 발 가운데가 원점, 오른쪽을 본다(왼쪽을 보면 좌우 반전), 위쪽이 음수.
    const HIP = -36, SHO = -68, HEADY = -101, HEADR = 29;
    const L1 = 19, L2 = 19, A1 = 15, A2 = 15;

    function poseOf(p, idx, s) {
      const A = fx.anim[idx], b = s.ball, hasBall = b.holder === idx, f = p.facing || 1;
      const opp = s.players[1 - idx];
      const o = {
        hip: 0, lean: 0, sq: A.sq, spin: 0, footN: [7, -2], footF: [-7, -2], handN: [12, -44], handF: [-8, -44],
        face: 'normal', tilt: 0, kneeBend: 1, holdBall: hasBall, stars: p.act === 'stun', bigArmsUp: false,
        turnX: 1, ballAt: null,
      };
      // 스핀 무브: 공을 든 채 대시하면 몸을 한 바퀴 돌린다(좌우 폭이 1 → -1 → 1)
      if (hasBall && p.dashT > 0) {
        const k = 1 - p.dashT / Math.max(1, Math.round(C.dashTime / C.dt));
        o.turnX = Math.cos(k * TAU); if (Math.abs(o.turnX) < 0.18) o.turnX = 0.18 * Math.sign(o.turnX || 1);
      }
      // 월드 → 로컬
      const [ox, oy] = playerOrigin(p);
      const toL = (wx, wy) => [(wx - ox) * f / (PS * o.turnX), (wy - oy) / PS];
      let ballL = hasBall ? toL(sx(b.x), sy(b.y)) : null;
      if (hasBall && o.turnX !== 1) { // 공도 몸과 함께 돈다
        o.ballAt = [ox + (sx(b.x) - ox) * o.turnX, sy(b.y)];
        ballL = [(sx(b.x) - ox) * f / PS, (sy(b.y) - oy) / PS];
      }
      const running = p.onGround && Math.abs(p.vx) > 0.25;
      const ph = A.phase;
      if (p.onGround) {
        if (running) {
          const sp = clamp(Math.abs(p.vx) / C.runSpeed, 0.4, 1.6);
          o.footN = [Math.sin(ph) * 15 * sp, -2 - Math.max(0, Math.cos(ph)) * 11 * sp];
          o.footF = [Math.sin(ph + Math.PI) * 15 * sp, -2 - Math.max(0, Math.cos(ph + Math.PI)) * 11 * sp];
          o.hip = -Math.abs(Math.sin(ph)) * 3.5 + 2;
          o.lean = 0.12 * sp;
          o.handN = [4 - Math.sin(ph) * 16, -42]; o.handF = [-2 + Math.sin(ph) * 16, -44];
        } else {
          o.hip = 1.5 + Math.sin(time * 3 + idx) * 1.2;
          o.handN = [10, -42]; o.handF = [-6, -42];
        }
        // 수비 자세
        if (!hasBall && b.holder === 1 - idx && Math.abs(opp.x - p.x) < 3) {
          o.hip += 6; o.footN[0] += 4; o.footF[0] -= 4;
          o.handN = [24, -54 + Math.sin(time * 6) * 3]; o.handF = [-12, -58 + Math.cos(time * 6) * 3];
          o.face = 'focus';
        }
      } else {
        const rising = p.vy > 0;
        o.footN = rising ? [9, -12] : [5, -3];
        o.footF = rising ? [-5, -16] : [-3, -6];
        o.handN = [12, -70]; o.handF = [-6, -66];
        if (!hasBall) { o.handN = [10, -138]; o.handF = [-2, -134]; o.bigArmsUp = true; o.face = 'effort'; }
      }
      if (p.dashT > 0) { o.lean = 0.32; o.face = 'effort'; o.hip += 3; }
      // 드리블: 공 쪽 손이 공 위를 누른다(크로스오버로 공이 몸 뒤쪽이면 뒷손)
      if (hasBall && ballL && !p.charging && !p.dunk && p.act !== 'fake' && p.act !== 'super' && p.act !== 'thunder') {
        const hb = [ballL[0] - 2, Math.min(ballL[1] - BALL_R / PS + 2, -30)];
        if (ballL[0] < 0) { o.handF = hb; o.handN = [14, -50]; } else { o.handN = hb; if (!running) o.handF = [-10, -48]; }
        if (p.xoverT > 0) { o.hip += 5; o.lean = 0.18; o.face = 'smirk'; }
      }
      // 번개 돌파: 공을 끼고 몸을 숙여 질주
      if (p.act === 'thunder') {
        o.lean = 0.45; o.hip += 4; o.face = 'roar';
        if (ballL) { o.handN = [ballL[0], ballL[1] + 4]; o.handF = [ballL[0] - 8, ballL[1] + 2]; }
      }
      // 얼음 땡 시전: 두 손을 앞으로
      if (p.act === 'cast') { o.handN = [34, -72]; o.handF = [30, -66]; o.face = 'roar'; o.lean = -0.05; }
      // 공을 머리 위로(슛 준비·페이크·덩크)
      if (hasBall && ballL && (p.charging || p.dunk || p.act === 'fake' || p.act === 'super')) {
        o.handN = [ballL[0] + 6, ballL[1] + 4]; o.handF = [ballL[0] - 9, ballL[1] + 2];
        o.face = 'effort';
        if (p.charging === 2) o.hip += 4 + p.marker * 9; // 제자리 슛: 무릎을 굽혔다 편다
      }
      if (p.act === 'fake') { o.face = 'smirk'; o.hip += 3; }
      // 슛 뒤 팔로스루
      if (!hasBall && A.relT < 0.5) {
        const k = 1 - A.relT / 0.5;
        o.handN = [lerp(o.handN[0], 18, k), lerp(o.handN[1], -128, k)];
        o.handF = [lerp(o.handF[0], 10, k), lerp(o.handF[1], -124, k)];
        o.face = 'hope';
      }
      // 덩크 비행: 공 든 팔을 쭉 뻗는다
      if (p.dunk) { o.lean = -0.08; o.footN = [-2, -6]; o.footF = [-12, -14]; }
      if (p.act === 'super') { o.spin = (A.superT || 0) * TAU * 1.1; o.face = 'roar'; }
      // 림에 매달리기
      if (p.act === 'hang') {
        const h = BB.Sim.targetHoop(p.team), rc = P3(rimXOf(h), C.rimY, 0);
        const rl = toL(rc.x - f * C.rimR * PX * 0.9, rc.y);
        o.handN = [rl[0], rl[1] + 2]; o.handF = [rl[0] - 6, rl[1]];
        o.footN = [Math.sin(time * 7) * 5, -4]; o.footF = [-4 + Math.sin(time * 7 + 1) * 5, -8];
        o.face = 'roar'; o.lean = -0.06;
      }
      // 스틸 시도 / 헛손질
      if (p.act === 'whiff' || A.stealT < 0.25) {
        o.lean = 0.28; o.handN = [40, -44]; o.handF = [-10, -52]; o.face = 'effort';
        o.footN = [14, -2]; o.footF = [-10, -2];
      }
      // 어지러움
      if (p.act === 'stun') { o.face = 'dizzy'; o.tilt = Math.sin(time * 9) * 0.18; o.handN = [8, -36]; o.handF = [-6, -36]; o.hip += 2; }
      // 얼음: 깜짝 놀란 채 굳음
      if (p.act === 'frozen') { o.face = 'hope'; o.tilt = 0; o.lean = 0; o.handN = [20, -80]; o.handF = [-14, -76]; o.stars = false; }
      // 득점 후 세리머니 / 실점
      if (s.phase === 'scored' || s.phase === 'over') {
        const win = s.phase === 'over' ? s.winner === p.team : s.scoredTeam === p.team;
        if (p.act !== 'hang') {
          if (win) { o.face = 'happy'; o.handN = [8, -132 + Math.sin(time * 14) * 6]; if (p.onGround) o.hip -= Math.max(0, Math.sin(time * 9)) * 3; }
          else { o.face = 'sad'; o.handN = [6, -36]; o.handF = [-4, -36]; o.tilt = 0.12; }
        }
      }
      // 착지 충격
      o.hip += (1 - A.sq) * 36;
      return o;
    }

    function drawShadowOf(p, idx, view) {
      const x = sx(p.x), h = Math.max(0, p.y), k = 1 - Math.min(0.6, h / 3.5);
      g.fillStyle = `rgba(30,15,5,${0.32 * k})`; g.beginPath(); g.ellipse(x, FLOOR + 6, 36 * k, 8 * k, 0, 0, TAU); g.fill();
      // 조작 선수 표시 링
      const ring = view.ring && view.ring[idx];
      if (ring) {
        const pulse = 0.65 + Math.sin(time * 5) * 0.2;
        g.strokeStyle = hexA(ring, pulse); g.lineWidth = 3.5;
        g.beginPath(); g.ellipse(x, FLOOR + 6, 42, 10, 0, 0, TAU); g.stroke();
        g.strokeStyle = hexA(ring, 0.25); g.lineWidth = 8;
        g.beginPath(); g.ellipse(x, FLOOR + 6, 42, 10, 0, 0, TAU); g.stroke();
      }
    }

    // 화면에서 선수를 그리는 기준점(림에 매달릴 때는 림 앞쪽으로 살짝 옮김)
    function playerOrigin(p) {
      let x = sx(p.x), y = sy(p.y);
      if (p.act === 'hang') { x -= (p.facing || 1) * 16; y -= 14; }
      return [x, y];
    }
    // pass 0: 몸(앞팔 제외), pass 1: 앞팔·손
    function drawPlayer(p, idx, s, look, pass, o) {
      const T = TEAMS[p.team], ch = CHARS[look] || CHARS.band, f = p.facing || 1;
      const [x, feet] = playerOrigin(p);
      g.save(); g.translate(x, feet);
      g.scale(f * PS * o.turnX, PS);
      // 슈퍼: 몸통 중심 기준 회전
      if (o.spin) { g.translate(0, -60); g.rotate(o.spin); g.translate(0, 60); }
      // 찌그러짐(착지/도약)
      g.scale(1 + (1 - o.sq) * 0.5, o.sq);
      const hipY = HIP + o.hip;
      // 몸 기울기: 엉덩이를 축으로
      const rot = (vx, vy) => { const c = Math.cos(o.lean + o.tilt * 0.3), sn = Math.sin(o.lean + o.tilt * 0.3); return [vx * c - vy * sn, vx * sn + vy * c]; };
      const up = (lx, ly) => { const r = rot(lx, ly - hipY); return [r[0], r[1] + hipY]; };
      const shN = up(5, SHO + o.hip * 0.9), shF = up(-5, SHO + o.hip * 0.9);
      const armCol = ch.skin, armFar = ch.shade;
      // 손이 머리보다 높으면 팔은 머리 뒤로 올라가고 손만 앞에 보인다
      const nearHigh = o.handN[1] < -92, farHigh = o.handF[1] < -92;
      const an = ik(shN[0], shN[1], o.handN[0], o.handN[1], A1, A2, 1, nearHigh ? 1.9 : 1.25);
      const af = ik(shF[0], shF[1], o.handF[0], o.handF[1], A1, A2, 1, farHigh ? 1.9 : 1.25);
      const hand = (a, col, r) => { g.fillStyle = col; circle(a[4], a[5], r); g.fill(); g.strokeStyle = OUT; g.lineWidth = 2; g.stroke(); };
      const nearArm = () => {
        limb(an, 10.5, 7, armCol);
        g.strokeStyle = T.main; g.lineWidth = 6; g.lineCap = 'butt';
        g.beginPath(); g.moveTo(lerp(an[2], an[4], 0.72), lerp(an[3], an[5], 0.72)); g.lineTo(lerp(an[2], an[4], 0.84), lerp(an[3], an[5], 0.84)); g.stroke();
      };
      if (pass === 0) {
        // 뒤팔
        limb(af, 10, 6.5, armFar);
        if (!farHigh) hand(af, armFar, 5);
        // 뒷다리
        drawLeg(-4, hipY, o.footF, T, ch, true);
        // 몸통
        g.save(); g.translate(0, hipY); g.rotate(o.lean + o.tilt * 0.3); g.translate(0, -hipY);
        const top = SHO + o.hip * 0.9 - 4;
        // 반바지
        g.fillStyle = T.dark; rr(-15, hipY - 10, 30, 20, 6); g.fill(); g.strokeStyle = OUT; g.lineWidth = 2.5; g.stroke();
        g.fillStyle = T.trim; g.fillRect(9, hipY - 8, 3, 16);
        // 유니폼
        g.beginPath();
        g.moveTo(-13, top); g.quadraticCurveTo(0, top - 3, 13, top);
        g.lineTo(12, hipY - 4); g.quadraticCurveTo(0, hipY, -12, hipY - 4); g.closePath();
        const jg = g.createLinearGradient(-13, 0, 13, 0); jg.addColorStop(0, T.dark); jg.addColorStop(0.35, T.main); jg.addColorStop(1, T.light);
        g.fillStyle = jg; g.fill(); g.strokeStyle = OUT; g.lineWidth = 2.5; g.stroke();
        // 목선·소매 트림
        g.strokeStyle = T.trim; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(-2, top - 1); g.lineTo(5, top + 7); g.lineTo(11, top - 0.5); g.stroke();
        // 등번호: 좌우 반전된 상태에서도 글자는 바로 보이게
        g.save(); g.translate(3, (top + hipY) / 2 + 3); g.scale(f, 1);
        g.fillStyle = T.trim; g.font = `13px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(idx === 0 ? '7' : '23', 0, 0);
        g.restore();
        g.restore();
        // 앞다리
        drawLeg(4, hipY, o.footN, T, ch, false);
        if (nearHigh) nearArm();
        // 머리
        const neck = up(2, SHO + o.hip * 0.9 - 4);
        g.save(); g.translate(neck[0], neck[1]);
        g.rotate(o.lean * 0.5 + o.tilt);
        drawHead(0, HEADY - SHO + 4, ch, o, p, s, idx);
        g.restore();
      } else {
        if (!nearHigh) nearArm();
        if (farHigh) hand(af, armFar, 5);
        hand(an, armCol, 5.5);
      }
      g.restore();
      if (pass === 0 && o.stars) {
        g.fillStyle = '#ffe04a'; g.strokeStyle = OUT; g.lineWidth = 1.5;
        for (let k = 0; k < 3; k++) { const a = time * 6 + k * 2.1; starPath(x + Math.cos(a) * 30, feet - 172 + Math.sin(a) * 7, 9, 5, 0.45); g.fill(); g.stroke(); }
        // 감전이면 몸 둘레에 전기
        if (fx.anim[idx].zapT < 1.2) electric(x, feet - 70, 46, 86, '#8fd8ff');
      }
      // 얼음 덩어리
      if (pass === 1 && p.act === 'frozen') {
        const w = 88, h = 178, x0 = x - w / 2, y0 = feet - h + 6;
        g.fillStyle = 'rgba(150,230,255,0.38)'; rr(x0, y0, w, h, 14); g.fill();
        g.strokeStyle = 'rgba(230,252,255,0.95)'; g.lineWidth = 3; g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 5;
        g.beginPath(); g.moveTo(x0 + 14, y0 + 20); g.lineTo(x0 + 14, y0 + 70); g.moveTo(x0 + 24, y0 + 14); g.lineTo(x0 + 24, y0 + 34); g.stroke();
        g.fillStyle = '#ffffff';
        for (let k = 0; k < 5; k++) { const a = time * 2 + k * 1.3; starPath(x + Math.cos(a) * 40, y0 + 20 + ((k * 37) % h), 4, 6, 0.4); g.fill(); }
      }
    }
    // 지그재그 전기 테두리
    function electric(cx, cy, rx, ry, col) {
      g.strokeStyle = col; g.lineWidth = 2.5; g.shadowColor = col; g.shadowBlur = 12;
      g.beginPath();
      for (let k = 0; k <= 24; k++) { const a = (k / 24) * TAU, j = (Math.random() - 0.5) * 14; g.lineTo(cx + Math.cos(a) * (rx + j), cy + Math.sin(a) * (ry + j)); }
      g.stroke(); g.shadowBlur = 0;
    }
    function bolt(x0, y0, x1, y1, col, w) {
      const n = 9;
      g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'miter'; g.shadowColor = col; g.shadowBlur = 18;
      g.beginPath(); g.moveTo(x0, y0);
      for (let k = 1; k < n; k++) { const t = k / n; g.lineTo(lerp(x0, x1, t) + (Math.random() - 0.5) * 40, lerp(y0, y1, t) + (Math.random() - 0.5) * 12); }
      g.lineTo(x1, y1); g.stroke();
      g.strokeStyle = '#ffffff'; g.lineWidth = w * 0.4; g.stroke(); g.shadowBlur = 0;
    }
    function drawLeg(hx, hipY, foot, T, ch, far) {
      const leg = ik(hx, hipY + 4, foot[0], foot[1] - 6, L1, L2, -1);
      limb(leg, 11, 7.5, far ? ch.shade : ch.skin);
      // 양말
      g.strokeStyle = OUT; g.lineWidth = 10; g.lineCap = 'round';
      const sxp = lerp(leg[2], leg[4], 0.55), syp = lerp(leg[3], leg[5], 0.55);
      g.beginPath(); g.moveTo(sxp, syp); g.lineTo(leg[4], leg[5]); g.stroke();
      g.strokeStyle = far ? '#d9dbe6' : '#ffffff'; g.lineWidth = 6.5; g.stroke();
      // 신발
      const fx0 = leg[4], fy0 = leg[5] + 3;
      g.beginPath(); g.moveTo(fx0 - 7, fy0 - 5); g.quadraticCurveTo(fx0 + 2, fy0 - 9, fx0 + 13, fy0 - 1); g.lineTo(fx0 + 13, fy0 + 3); g.lineTo(fx0 - 8, fy0 + 3); g.closePath();
      g.fillStyle = far ? shadeHex(T.shoe, 0.75) : T.shoe; g.fill(); g.strokeStyle = OUT; g.lineWidth = 2.2; g.stroke();
      g.fillStyle = T.sole; g.fillRect(fx0 - 8, fy0 + 0.5, 21, 2.5);
    }
    function shadeHex(hex, k) { const n = parseInt(hex.slice(1), 16); return `rgb(${((n >> 16) * k) | 0},${(((n >> 8) & 255) * k) | 0},${((n & 255) * k) | 0})`; }

    function drawHead(cx, cy, ch, o, p, s, idx) {
      const r = HEADR;
      // 뒷머리(아프로)
      if (ch.style === 'afro') {
        g.fillStyle = ch.hair; g.strokeStyle = OUT; g.lineWidth = 3;
        g.beginPath();
        for (let k = 0; k <= 16; k++) { const a = Math.PI * 0.85 + (k / 16) * Math.PI * 1.3, rr2 = r + 11 + (k % 2) * 3; g.lineTo(cx - 3 + Math.cos(a) * rr2, cy - 5 + Math.sin(a) * rr2); }
        g.closePath(); g.fill(); g.stroke();
      }
      // 귀
      g.fillStyle = ch.skin; g.strokeStyle = OUT; g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(cx - 7, cy + 3, 6, 8, 0, 0, TAU); g.fill(); g.stroke();
      // 얼굴
      g.beginPath(); g.ellipse(cx + 2, cy, r - 1, r + 1, 0, 0, TAU);
      const fg = g.createRadialGradient(cx + 9, cy - 8, 4, cx + 2, cy, r + 2);
      fg.addColorStop(0, ch.skin); fg.addColorStop(0.75, ch.skin); fg.addColorStop(1, ch.shade);
      g.fillStyle = fg; g.fill(); g.strokeStyle = OUT; g.lineWidth = 3; g.stroke();
      g.fillStyle = ch.shade; g.beginPath(); g.ellipse(cx - 7, cy + 3, 2.5, 4, 0, 0, TAU); g.fill();
      // 수염
      if (ch.beard) {
        g.fillStyle = ch.beard;
        g.beginPath(); g.moveTo(cx - 12, cy + 4); g.quadraticCurveTo(cx - 6, cy + r + 4, cx + 12, cy + r - 1); g.quadraticCurveTo(cx + 26, cy + 20, cx + 29, cy + 9);
        g.quadraticCurveTo(cx + 20, cy + 16, cx + 12, cy + 14); g.quadraticCurveTo(cx - 2, cy + 18, cx - 12, cy + 4); g.fill();
      }
      // 앞머리
      g.fillStyle = ch.hair; g.strokeStyle = OUT; g.lineWidth = 2.5;
      if (ch.style === 'short') {
        g.beginPath(); g.ellipse(cx + 1, cy - 4, r + 1, r - 1, 0, Math.PI * 1.02, Math.PI * 1.98); g.quadraticCurveTo(cx + 16, cy - 20, cx + 2, cy - 17); g.quadraticCurveTo(cx - 14, cy - 15, cx - 27, cy - 3); g.closePath(); g.fill(); g.stroke();
      } else if (ch.style === 'mohawk') {
        g.beginPath(); g.moveTo(cx - 18, cy - 20);
        for (let k = 0; k < 5; k++) { const t = k / 4; g.lineTo(cx - 16 + t * 30, cy - r - 12 - Math.sin(t * Math.PI) * 6); g.lineTo(cx - 12 + t * 30, cy - r + 2); }
        g.lineTo(cx + 18, cy - 20); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = hexA('#17110f', 0.35); g.beginPath(); g.ellipse(cx + 1, cy - 6, r - 2, r - 6, 0, Math.PI * 1.05, Math.PI * 1.95); g.fill();
      } else if (ch.style === 'spiky') {
        g.beginPath(); g.moveTo(cx - 27, cy - 2);
        for (let k = 0; k < 7; k++) { const a = Math.PI * 1.02 + (k / 6) * Math.PI * 0.96; g.lineTo(cx + 1 + Math.cos(a) * (r + 13), cy - 4 + Math.sin(a) * (r + 13)); g.lineTo(cx + 1 + Math.cos(a + 0.22) * (r - 1), cy - 4 + Math.sin(a + 0.22) * (r - 1)); }
        g.lineTo(cx + 28, cy - 6); g.quadraticCurveTo(cx + 6, cy - 14, cx - 27, cy - 2); g.closePath(); g.fill(); g.stroke();
      } else if (ch.style === 'afro') {
        g.beginPath(); g.ellipse(cx + 1, cy - 6, r + 1, r - 6, 0, Math.PI * 1.0, Math.PI * 2.0); g.quadraticCurveTo(cx + 10, cy - 18, cx - 28, cy - 4); g.closePath(); g.fill();
      }
      // 머리띠
      if (ch.band) {
        g.fillStyle = ch.band; g.strokeStyle = OUT; g.lineWidth = 2;
        g.beginPath(); g.moveTo(cx - 27, cy - 9); g.quadraticCurveTo(cx + 2, cy - 21, cx + 30, cy - 11); g.lineTo(cx + 30, cy - 4); g.quadraticCurveTo(cx + 2, cy - 14, cx - 27, cy - 2); g.closePath(); g.fill(); g.stroke();
      }
      // 눈 (공을 바라본다)
      const A = fx.anim[idx];
      const bx = sx(s.ball.x) - sx(p.x), by = sy(s.ball.y) - (sy(p.y) - 100);
      const bl = Math.hypot(bx, by) || 1;
      let lx = clamp(bx * (p.facing || 1) / bl, -1, 1) * 2.6, ly = clamp(by / bl, -1, 1) * 2.4;
      const ex1 = cx + 7, ex2 = cx + 20, ey = cy - 2;
      const blink = A.blink < 0.12;
      if (o.face === 'dizzy') {
        g.strokeStyle = OUT; g.lineWidth = 2;
        for (const ex of [ex1, ex2]) { g.beginPath(); for (let k = 0; k < 14; k++) { const a = k * 0.9 + time * 8, q = k * 0.4; g.lineTo(ex + Math.cos(a) * q, ey + Math.sin(a) * q); } g.stroke(); }
      } else if (blink || o.face === 'happy') {
        g.strokeStyle = OUT; g.lineWidth = 2.6;
        for (const ex of [ex1, ex2]) { g.beginPath(); if (o.face === 'happy') g.arc(ex, ey + 2, 4.5, Math.PI * 1.15, Math.PI * 1.85); else { g.moveTo(ex - 5, ey); g.lineTo(ex + 5, ey); } g.stroke(); }
      } else {
        const ey2 = o.face === 'effort' || o.face === 'roar' ? 5.5 : 7;
        for (const ex of [ex1, ex2]) {
          g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(ex, ey, 5.2, ey2, 0, 0, TAU); g.fill(); g.strokeStyle = OUT; g.lineWidth = 1.8; g.stroke();
          g.fillStyle = '#20131f'; circle(ex + lx, ey + ly, 2.9); g.fill();
          g.fillStyle = '#fff'; circle(ex + lx + 1, ey + ly - 1, 0.9); g.fill();
        }
      }
      if (ch.goggles) {
        g.strokeStyle = OUT; g.lineWidth = 2.5; g.fillStyle = 'rgba(80,200,255,0.35)';
        for (const ex of [ex1, ex2]) { g.beginPath(); g.ellipse(ex, ey, 7.5, 8.5, 0, 0, TAU); g.fill(); g.stroke(); }
        g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.beginPath(); g.moveTo(ex1 - 7, ey); g.lineTo(cx - 24, ey - 3); g.stroke();
      }
      // 눈썹
      g.strokeStyle = ch.brow; g.lineWidth = 3.2; g.lineCap = 'round';
      const angry = o.face === 'effort' || o.face === 'roar' || o.face === 'focus', sad = o.face === 'sad' || o.face === 'hope';
      g.beginPath();
      g.moveTo(ex1 - 5, ey - 10 + (angry ? -2 : sad ? 2 : 0)); g.lineTo(ex1 + 4, ey - 11 + (angry ? 2 : sad ? -2 : 0));
      g.moveTo(ex2 - 4, ey - 11 + (angry ? 2 : sad ? -2 : 0)); g.lineTo(ex2 + 5, ey - 10 + (angry ? -2 : sad ? 2 : 0));
      g.stroke();
      // 코
      g.strokeStyle = ch.shade; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(cx + 25, ey + 3); g.quadraticCurveTo(cx + 30, ey + 9, cx + 24, ey + 11); g.stroke();
      // 입
      const mx = cx + 16, my = cy + 17;
      g.strokeStyle = OUT; g.lineWidth = 2.4; g.fillStyle = '#5a1720';
      if (o.face === 'happy' || o.face === 'roar') {
        g.beginPath(); g.moveTo(mx - 9, my - 3); g.quadraticCurveTo(mx, my + 11, mx + 9, my - 3); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#fff'; g.fillRect(mx - 6, my - 2.5, 12, 3);
      } else if (o.face === 'effort') {
        g.fillStyle = '#fff'; rr(mx - 7, my - 3, 14, 7, 2); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(mx - 7, my + 0.5); g.lineTo(mx + 7, my + 0.5); g.stroke();
      } else if (o.face === 'sad') {
        g.beginPath(); g.arc(mx, my + 6, 6, Math.PI * 1.2, Math.PI * 1.8); g.stroke();
      } else if (o.face === 'dizzy') {
        g.beginPath(); for (let k = 0; k <= 8; k++) g.lineTo(mx - 8 + k * 2, my + Math.sin(k * 1.6 + time * 10) * 2); g.stroke();
      } else if (o.face === 'hope') {
        g.beginPath(); g.ellipse(mx, my, 3.5, 4.5, 0, 0, TAU); g.fill(); g.stroke();
      } else if (o.face === 'smirk') {
        g.beginPath(); g.moveTo(mx - 6, my); g.quadraticCurveTo(mx + 2, my + 4, mx + 8, my - 4); g.stroke();
      } else {
        g.beginPath(); g.moveTo(mx - 6, my); g.quadraticCurveTo(mx, my + 5, mx + 6, my - 1); g.stroke();
      }
    }

    // ── 슛 게이지 ────────────────────────────────────────
    function drawGauge(p, marker, flash, grade, half) {
      const x = sx(p.x) - (p.facing || 1) * 66, top = sy(p.y) - 196, h = 112, w = 18;
      g.fillStyle = OUT; rr(x - w / 2 - 5, top - 5, w + 10, h + 10, 8); g.fill();
      g.fillStyle = '#2a2550'; rr(x - w / 2 - 2, top - 2, w + 4, h + 4, 6); g.fill();
      const gc = C.greenCenter, ph = half || p.greenHalf || C.perfectHalf;
      const gr = g.createLinearGradient(0, top + h, 0, top);
      gr.addColorStop(0, '#d0182a'); gr.addColorStop(Math.max(0, gc - ph * 3.2), '#ffc93c');
      gr.addColorStop(Math.max(0, gc - ph * 1.01), '#ffe266'); gr.addColorStop(Math.max(0, gc - ph), '#35e05a'); gr.addColorStop(Math.min(1, gc + ph), '#35e05a');
      gr.addColorStop(Math.min(1, gc + ph * 1.01), '#ffe266'); gr.addColorStop(Math.min(1, gc + ph * 3.2), '#ffc93c'); gr.addColorStop(1, '#d0182a');
      g.save(); rr(x - w / 2, top, w, h, 5); g.clip();
      g.fillStyle = gr; g.fillRect(x - w / 2, top, w, h);
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x - w / 2, top, w / 3, h);
      g.restore();
      // 초록 구간 테두리
      g.strokeStyle = '#ffffff'; g.lineWidth = 1.5;
      g.strokeRect(x - w / 2, top + h - (gc + ph) * h, w, ph * 2 * h);
      const my = top + h - marker * h;
      g.fillStyle = OUT; g.beginPath(); g.moveTo(x + w / 2 + 3, my); g.lineTo(x + w / 2 + 13, my - 7); g.lineTo(x + w / 2 + 13, my + 7); g.closePath(); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(x + w / 2 + 5, my); g.lineTo(x + w / 2 + 11, my - 4); g.lineTo(x + w / 2 + 11, my + 4); g.closePath(); g.fill();
      g.fillStyle = OUT; g.fillRect(x - w / 2 - 4, my - 3, w + 8, 6);
      g.fillStyle = '#fff'; g.fillRect(x - w / 2 - 3, my - 1.5, w + 6, 3);
      if (flash > 0) {
        const col = grade === 'perfect' ? '#5dff7a' : '#ffb84a';
        g.strokeStyle = hexA(col, flash); g.lineWidth = 4;
        rr(x - w / 2 - 7, top - 7, w + 14, h + 14, 10); g.stroke();
      }
    }

    // ── 이펙트 ──────────────────────────────────────────
    function banner(text, c1, c2, big, sub) { fx.banners = [{ text, c1, c2, t: 0, big, sub, rot: (Math.random() - 0.5) * 0.08 }]; }
    function pop(x, y, text, color) { fx.pops.push({ x, y, text, color, t: 0 }); if (fx.pops.length > 3) fx.pops.shift(); }
    function part(o) { fx.parts.push(Object.assign({ t: 0, life: 0.6, vx: 0, vy: 0, grav: 0, size: 4, rot: 0, vr: 0, color: '#fff', type: 'dust' }, o)); }
    function dust(x, y, n, dir) {
      for (let k = 0; k < n; k++) part({ type: 'dust', x: x + (Math.random() - 0.5) * 24, y: y - 2, vx: (dir || (Math.random() - 0.5) * 2) * (30 + Math.random() * 80), vy: -12 - Math.random() * 36, life: 0.5 + Math.random() * 0.3, size: 8 + Math.random() * 8, color: 'rgba(240,215,175,' });
    }
    function sparks(x, y, n, colors, spd) {
      for (let k = 0; k < n; k++) { const a = Math.random() * TAU, v = (0.4 + Math.random()) * (spd || 380); part({ type: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, grav: 500, life: 0.4 + Math.random() * 0.4, size: 2 + Math.random() * 2.5, color: colors[(Math.random() * colors.length) | 0] }); }
    }
    function confetti(x, y, n, spread) {
      const cols = ['#ff7a1a', '#17b3a3', '#ffd23f', '#ff5d8f', '#7b6cff', '#ffffff'];
      for (let k = 0; k < n; k++) part({ type: 'confetti', x: x + (Math.random() - 0.5) * (spread || 40), y, vx: (Math.random() - 0.5) * 300, vy: -200 - Math.random() * 300, grav: 420, life: 1.6 + Math.random(), size: 5 + Math.random() * 4, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 14, color: cols[(Math.random() * cols.length) | 0] });
    }
    function ring(x, y, col, max, w) { fx.rings.push({ x, y, col, t: 0, max: max || 90, w: w || 6 }); }
    function cameraFlashes(n) { for (let k = 0; k < n; k++) fx.camFlash.push({ x: Math.random() * W, y: 340 + Math.random() * 150, t: -Math.random() * 0.6 }); }

    function onEvents(s, events) {
      for (const e of events) {
        const p = e.who != null ? s.players[e.who] : null;
        const A = e.who != null ? fx.anim[e.who] : null;
        switch (e.type) {
          case 'score': {
            const hoop = e.team === 0 ? 1 : 0;
            const rc = P3(rimXOf(hoop), C.rimY, 0);
            fx.net[hoop].swish = 1;
            fx.cheer = e.dunk || e.pts === 3 ? 1.6 : 1.1;
            const T = TEAMS[e.team];
            if (e.super && e.pts === 3) { banner('레인보우 3점!!!', '#ffffff', '#ff5df2', true, '★ 무지개 슛 ★'); for (let k = 0; k < 7; k++) ring(rc.x, rc.y, RAINBOW[k], 120 + k * 22, 6); confetti(rc.x, rc.y, 90, 80); cameraFlashes(18); fx.led = { text: '★ RAINBOW 3 ★  ', color: '#ff5df2', t: 0 }; }
            else if (e.super) {
              const kind = s.players[e.team].superKind === 'thunder' ? 'thunder' : 'meteor';
              banner(kind === 'thunder' ? '썬더 덩크!!!' : '메테오 슬램!!!', '#fff1a8', kind === 'thunder' ? '#2fa8ff' : '#ff6a00', true, '★ 특수기 ★');
              confetti(rc.x, rc.y, 70, 80); cameraFlashes(18); fx.led = { text: kind === 'thunder' ? '★ THUNDER DUNK ★  ' : '★ METEOR SLAM ★  ', color: kind === 'thunder' ? '#5fc8ff' : '#ff8a2a', t: 0 };
            }
            else if (e.dunk) { banner(['덩크!!!', '쾅!!!', '슬램 덩크!!!'][s.tick % 3], '#fff4b0', '#ff8a00', true); cameraFlashes(12); fx.led = { text: '★ DUNK ★  ', color: T.glow, t: 0 }; }
            else if (e.pts === 3) { banner('3점 슛!!!', '#e8fdff', '#1fb6ff', true, '먼 거리에서!'); confetti(rc.x, rc.y, 40, 40); cameraFlashes(6); fx.led = { text: '★ 3 POINTS ★  ', color: '#4fe3ff', t: 0 }; }
            else { banner(fx.perfectBall ? '클린 슛!!' : '골!!!', '#fff7c2', '#ffb020', false); fx.led = { text: `★ ${T.tag} +2 ★  `, color: T.glow, t: 0 }; }
            for (let k = 0; k < 14; k++) part({ type: 'spark', x: rc.x + (Math.random() - 0.5) * 30, y: rc.y + 30, vx: (Math.random() - 0.5) * 120, vy: 40 + Math.random() * 120, grav: 200, life: 0.5, size: 2, color: '#ffffff' });
            fx.shake = Math.max(fx.shake, e.dunk ? 4 : 3);
            break;
          }
          case 'slam': {
            const hoop = BB.Sim.targetHoop(p.team);
            const rc = P3(rimXOf(hoop), C.rimY, 0);
            fx.net[hoop].shake = 1.6; fx.net[hoop].sway = 1;
            fx.shake = e.super ? 22 : 14; fx.flash = e.super ? 0.55 : 0.3; fx.flashColor = e.super ? '#ffd0ff' : '#fff6d0';
            ring(rc.x, rc.y, '#ffffff', e.super ? 220 : 140, 10);
            ring(rc.x, rc.y, TEAMS[p.team].glow, e.super ? 300 : 190, 6);
            sparks(rc.x, rc.y, e.super ? 60 : 32, ['#fff7c2', '#ffb020', '#ffffff', TEAMS[p.team].light], e.super ? 560 : 420);
            break;
          }
          case 'rim': {
            const h = s.ball.x < C.courtW / 2 ? 0 : 1;
            fx.net[h].shake = Math.min(1.2, fx.net[h].shake + 0.6); fx.net[h].sway = 0.8;
            sparks(sx(rimXOf(h)), sy(C.rimY), 5, ['#ffd0a0', '#ffffff'], 160);
            break;
          }
          case 'block': {
            banner('블록!!!', '#ffe0e0', '#ff3b4f', false);
            const b = s.ball; ring(sx(b.x), sy(b.y), '#ff6464', 90, 6);
            sparks(sx(b.x), sy(b.y), 22, ['#ffffff', '#ff6464', '#ffd23f'], 380);
            fx.shake = Math.max(fx.shake, 8); fx.cheer = 0.9;
            break;
          }
          case 'steal': {
            pop(p.x, 2.15, '스틸!', '#7dff8a');
            const o = s.players[1 - e.who];
            sparks(sx(o.x) + (p.facing || 1) * 20, sy(o.y + 0.5), 14, ['#ffffff', '#7dff8a', '#ffd23f'], 260);
            ring(sx(o.x), sy(o.y + 0.5), '#7dff8a', 60, 4);
            fx.cheer = Math.max(fx.cheer, 0.6); A.stealT = 0;
            break;
          }
          case 'reach': A.stealT = 0; break;
          case 'shot': {
            fx.frozen[e.who] = { marker: p.marker, until: s.tick + 40, grade: e.grade, born: s.tick, half: p.greenHalf };
            const label = { perfect: 'PERFECT!', early: '빨라요', late: '늦어요' }[e.grade];
            pop(p.x, p.y + 2.25, label, e.grade === 'perfect' ? '#5dff7a' : '#ffb84a');
            fx.perfectBall = e.grade === 'perfect';
            A.relT = 0;
            if (e.grade === 'perfect') { const gx = sx(p.x) - (p.facing || 1) * 58; ring(gx, sy(p.y) - 118, '#5dff7a', 50, 4); }
            break;
          }
          case 'jump': A.sqV = 6; A.sq = 1.12; dust(sx(p.x), FLOOR, 4); break;
          case 'land': A.sq = 0.82; A.sqV = 0; dust(sx(p.x), FLOOR + 4, 6); break;
          case 'dash': dust(sx(p.x), FLOOR + 4, 7, -(p.facing || 1)); break;
          case 'super': {
            const SF = SUPER_FX[e.kind] || SUPER_FX.meteor;
            banner(SF.name + '!!!', SF.c1, SF.c2, true, '★ 특수기 ★');
            fx.flash = 0.35; fx.flashColor = SF.flash; fx.shake = Math.max(fx.shake, 6); fx.cheer = 1.2; A.superT = 0;
            const px0 = sx(p.x), py0 = sy(p.y) - 80;
            if (e.kind === 'meteor') { fx.superBall = true; ring(px0, py0, '#ff8a2a', 160, 8); sparks(px0, py0, 30, ['#fff1a8', '#ff8a2a', '#ff3d00'], 420); }
            if (e.kind === 'rainbow') { for (let k = 0; k < 7; k++) ring(px0, py0, RAINBOW[k], 80 + k * 18, 5); confetti(px0, py0, 30, 40); }
            if (e.kind === 'thunder') { for (let k = 0; k < 3; k++) fx.bolts.push({ x0: px0 + (k - 1) * 60, y0: 0, x1: px0, y1: py0, t: -k * 0.06, life: 0.3, col: '#5fc8ff', w: 7 }); sparks(px0, py0, 30, ['#ffffff', '#5fc8ff', '#bfe9ff'], 420); }
            if (e.kind === 'freeze') { ring(px0, py0, '#bff6ff', 260, 10); ring(px0, py0, '#38d6ff', 200, 6); for (let k = 0; k < 40; k++) { const a = Math.random() * TAU, v = 150 + Math.random() * 300; part({ type: 'snow', x: px0, y: py0, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5, life: 0.9, size: 3 + Math.random() * 4, color: '#ffffff' }); } }
            break;
          }
          case 'zap': {
            const by = s.players[e.by];
            fx.anim[e.who].zapT = 0;
            fx.bolts.push({ x0: sx(by.x), y0: sy(by.y) - 70, x1: sx(p.x), y1: sy(p.y) - 70, t: 0, life: 0.35, col: '#8fd8ff', w: 6 });
            fx.bolts.push({ x0: sx(p.x) + 30, y0: 0, x1: sx(p.x), y1: sy(p.y) - 90, t: 0.05, life: 0.3, col: '#5fc8ff', w: 8 });
            pop(p.x, p.y + 2.3, '찌릿!', '#8fd8ff'); fx.shake = Math.max(fx.shake, 10); fx.flash = 0.25; fx.flashColor = '#d0ecff';
            break;
          }
          case 'frozen': pop(p.x, p.y + 2.3, '꽁꽁!', '#bff6ff'); ring(sx(p.x), sy(p.y) - 80, '#bff6ff', 120, 8); fx.shake = Math.max(fx.shake, 6); break;
          case 'freezeMiss': pop(p.x, p.y + 2.3, '빗나감…', '#bff6ff'); break;
          case 'crossover': dust(sx(p.x), FLOOR + 4, 3, p.facing); break;
          case 'fake': pop(p.x, p.y + 2.1, '페이크!', '#ffe14a'); break;
          case 'pickup': fx.perfectBall = false; fx.superBall = false; break;
          case 'inbound': fx.fadeIn = 0.35; fx.perfectBall = false; fx.superBall = false; fx.trail = []; break;
          case 'tipoff': banner('시작!', '#ffffff', '#ffd23f', false); fx.cheer = 0.8; break;
          case 'overtime': banner('연장전!', '#ffffff', '#ff7a1a', false, '먼저 넣으면 승리'); break;
          case 'final': {
            banner('경기 종료', '#ffffff', '#ffd23f', true);
            confetti(W / 2, 300, 120, W * 0.8); fx.cheer = 2;
            break;
          }
        }
      }
    }

    function updateFx(dt, s) {
      time += dt;
      fx.cheer = Math.max(0, fx.cheer - dt * 0.45);
      if (fx.led) fx.led.t += dt;
      fx.flash = Math.max(0, fx.flash - dt * 1.8);
      fx.fadeIn = Math.max(0, fx.fadeIn - dt);
      for (const n of fx.net) { n.swish = Math.max(0, n.swish - dt * 2.2); n.shake = Math.max(0, n.shake - dt * 3); n.sway *= Math.pow(0.04, dt); }
      for (const c of fx.camFlash) c.t += dt;
      fx.camFlash = fx.camFlash.filter((c) => c.t < 0.25);
      for (const q of fx.parts) {
        q.t += dt; q.vy += q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
        if (q.type === 'dust') { q.vx *= 0.9; q.vy *= 0.9; }
        if (q.type === 'confetti') { q.vx *= 0.985; if (q.vy > 120) q.vy = 120; }
      }
      fx.parts = fx.parts.filter((q) => q.t < q.life);
      for (const r of fx.rings) r.t += dt;
      fx.rings = fx.rings.filter((r) => r.t < 0.5);
      if (!s) return;
      // 선수 애니메이션 상태
      for (let i = 0; i < 2; i++) {
        const p = s.players[i], A = fx.anim[i];
        A.phase += Math.abs(p.vx) * dt / 0.8 * TAU;
        A.blink -= dt; if (A.blink < 0) A.blink = 2 + Math.random() * 2.5;
        // 스프링으로 찌그러짐 복원
        A.sqV += (1 - A.sq) * 260 * dt; A.sqV *= Math.pow(0.0005, dt); A.sq += A.sqV * dt;
        A.relT += dt; A.stealT += dt; A.zapT += dt;
        if (dt > 0) { A.hist.push([p.x, p.y]); if (A.hist.length > 8) A.hist.shift(); }
        if (p.act === 'thunder' && Math.random() < 0.5) sparks(sx(p.x), sy(p.y) - 60 - Math.random() * 60, 2, ['#bfe9ff', '#ffffff', '#5fc8ff'], 200);
        if (p.act === 'frozen' && Math.random() < 0.3) part({ type: 'snow', x: sx(p.x) + (Math.random() - 0.5) * 90, y: sy(p.y) - 180, vx: (Math.random() - 0.5) * 20, vy: 40 + Math.random() * 30, life: 1.2, size: 3 + Math.random() * 3, color: '#ffffff' });
        if (p.act === 'super') A.superT = (A.superT || 0) + dt / C.superFlightTime; else A.superT = 0;
        if (p.dashT > 0 && Math.random() < 0.6) part({ type: 'line', x: sx(p.x) - (p.facing || 1) * 30, y: sy(p.y) - 20 - Math.random() * 90, vx: -(p.facing || 1) * 300, vy: 0, life: 0.18, size: 18 + Math.random() * 22, color: 'rgba(255,255,255,' });
        if (p.act === 'super') for (let k = 0; k < 3; k++) part({ type: 'fire', x: sx(p.x) + (Math.random() - 0.5) * 40, y: sy(p.y) - 60 + (Math.random() - 0.5) * 60, vx: -p.vx * 30, vy: -40, life: 0.35, size: 10 + Math.random() * 10 });
      }
      // 공 회전·궤적
      const b = s.ball;
      if (b.state === 'held') fx.ballAng += (s.players[b.holder].facing || 1) * dt * 6;
      else fx.ballAng += (b.vx * dt) / (C.ballR * 1.1);
      const fast = (b.state === 'flight' || b.state === 'loose') && (Math.hypot(b.vx, b.vy) > 4 || b.rainbow);
      if (fast && dt > 0) { fx.trail.push(ballScreen(b)); if (fx.trail.length > (b.rainbow ? 40 : 10)) fx.trail.shift(); }
      else if (fx.trail.length && dt > 0) fx.trail.shift();
      fx.rainbowBall = !!b.rainbow;
      if (b.rainbow && Math.random() < 0.7) part({ type: 'star', x: sx(b.x) + (Math.random() - 0.5) * 30, y: sy(b.y) + (Math.random() - 0.5) * 30, vx: (Math.random() - 0.5) * 40, vy: 30, life: 0.7, size: 5 + Math.random() * 4, color: RAINBOW[(Math.random() * 7) | 0] });
      for (const bo of fx.bolts) bo.t += dt;
      fx.bolts = fx.bolts.filter((bo) => bo.t < bo.life);
      if (fx.superBall && b.state !== 'held') for (let k = 0; k < 2; k++) part({ type: 'fire', x: sx(b.x) + (Math.random() - 0.5) * 12, y: sy(b.y) + (Math.random() - 0.5) * 12, vx: -b.vx * 12, vy: -30, life: 0.3, size: 8 + Math.random() * 8 });
      if (b.state === 'held' || b.state === 'dead') { if (s.ball.holder >= 0 && !s.players[s.ball.holder].charging && s.players[s.ball.holder].act !== 'super') fx.superBall = false; }
    }

    function drawParticles() {
      for (const q of fx.parts) {
        const k = q.t / q.life, a = 1 - k;
        if (q.type === 'dust') { g.fillStyle = q.color + (a * 0.55) + ')'; circle(q.x, q.y, q.size * (1 + k * 1.5)); g.fill(); }
        else if (q.type === 'spark') { g.strokeStyle = q.color; g.globalAlpha = a; g.lineWidth = q.size; g.lineCap = 'round'; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - q.vx * 0.03, q.y - q.vy * 0.03); g.stroke(); g.globalAlpha = 1; }
        else if (q.type === 'confetti') { g.save(); g.translate(q.x, q.y); g.rotate(q.rot); g.scale(1, Math.cos(q.rot * 2)); g.globalAlpha = Math.min(1, a * 2); g.fillStyle = q.color; g.fillRect(-q.size / 2, -q.size / 3, q.size, q.size * 0.66); g.restore(); g.globalAlpha = 1; }
        else if (q.type === 'snow') { g.fillStyle = `rgba(255,255,255,${a})`; starPath(q.x, q.y, q.size, 6, 0.35); g.fill(); }
        else if (q.type === 'star') { g.fillStyle = q.color; g.globalAlpha = a; starPath(q.x, q.y, q.size * (1 - k * 0.5), 5, 0.45); g.fill(); g.globalAlpha = 1; }
        else if (q.type === 'line') { g.strokeStyle = q.color + (a * 0.6) + ')'; g.lineWidth = 2; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x + q.size * Math.sign(q.vx || 1), q.y); g.stroke(); }
        else if (q.type === 'fire') {
          const rg = g.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.size * (1 - k * 0.5));
          rg.addColorStop(0, `rgba(255,250,200,${a})`); rg.addColorStop(0.4, `rgba(255,150,30,${a * 0.8})`); rg.addColorStop(1, 'rgba(255,40,0,0)');
          g.fillStyle = rg; circle(q.x, q.y, q.size); g.fill();
        }
      }
      for (const bo of fx.bolts) { if (bo.t >= 0) { g.globalAlpha = 1 - bo.t / bo.life; bolt(bo.x0, bo.y0, bo.x1, bo.y1, bo.col, bo.w); g.globalAlpha = 1; } }
      for (const r of fx.rings) {
        const k = ease(r.t / 0.5);
        g.strokeStyle = hexA(r.col, 1 - r.t / 0.5); g.lineWidth = r.w * (1 - k) + 1;
        g.beginPath(); g.ellipse(r.x, r.y, r.max * k, r.max * k * 0.55, 0, 0, TAU); g.stroke();
      }
    }

    function comicText(text, x, y, size, c1, c2, rot, alpha, scaleX) {
      g.save(); g.translate(x, y); g.rotate(rot || 0); g.scale(scaleX || 1, 1); g.globalAlpha = alpha;
      g.font = `${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.fillStyle = 'rgba(10,5,25,0.45)'; g.fillText(text, 5, 7);
      g.lineWidth = size * 0.3; g.strokeStyle = '#ffffff'; g.strokeText(text, 0, 0);
      g.lineWidth = size * 0.17; g.strokeStyle = OUT; g.strokeText(text, 0, 0);
      const gr = g.createLinearGradient(0, -size * 0.5, 0, size * 0.5); gr.addColorStop(0, c1); gr.addColorStop(0.55, c2); gr.addColorStop(1, shadeHex(c2.length === 7 ? c2 : '#ffb020', 0.7));
      g.fillStyle = gr; g.fillText(text, 0, 0);
      g.restore(); g.globalAlpha = 1;
    }
    function drawBanners(dt) {
      for (const b of fx.banners) {
        b.t += dt;
        const inK = elastic(b.t / 0.45), out = b.t > 1.15 ? clamp((b.t - 1.15) / 0.3, 0, 1) : 0;
        const a = 1 - out, sc = (0.3 + 0.7 * inK) * (1 + out * 0.4);
        const size = b.big ? 104 : 80, y = 214;
        // 뒤 폭발 모양
        g.save(); g.translate(W / 2, y); g.rotate(time * 0.6); g.scale(sc, sc * 0.62); g.globalAlpha = a * 0.95;
        g.fillStyle = OUT; starPath(0, 0, size * 1.9 + 8, 14, 0.62); g.fill();
        const bg2 = g.createRadialGradient(0, 0, 10, 0, 0, size * 1.9);
        bg2.addColorStop(0, '#fff2a8'); bg2.addColorStop(1, b.c2);
        g.fillStyle = bg2; starPath(0, 0, size * 1.9, 14, 0.62); g.fill();
        g.restore(); g.globalAlpha = 1;
        comicText(b.text, W / 2, y, size * sc, b.c1, b.c2, b.rot + Math.sin(b.t * 7) * 0.02, a);
        if (b.sub) comicText(b.sub, W / 2, y + size * 0.72, 30 * sc, '#ffffff', '#ffd23f', 0, a);
      }
      fx.banners = fx.banners.filter((b) => b.t < 1.45);
      for (const p of fx.pops) {
        p.t += dt;
        const a = Math.max(0, 1 - p.t / 0.9), k = elastic(p.t / 0.3);
        comicText(p.text, sx(p.x), sy(p.y) - p.t * 50, 36 * (0.5 + 0.5 * k), '#ffffff', p.color, 0, a);
      }
      fx.pops = fx.pops.filter((p) => p.t < 0.9);
    }

    // ── HUD ─────────────────────────────────────────────
    function seg(str, x, y, h, col) {
      const w = h * 0.55, t = h * 0.13;
      g.lineCap = 'round';
      let cx = x;
      for (const chh of str) {
        if (chh === '.') { g.fillStyle = col; circle(cx - w * 0.15, y + h, t * 0.7); g.fill(); cx += w * 0.25; continue; }
        const m = SEG[chh] || 0;
        const L = [[cx + t, y, cx + w - t, y], [cx + w, y + t, cx + w, y + h / 2 - t], [cx + w, y + h / 2 + t, cx + w, y + h - t], [cx + t, y + h, cx + w - t, y + h], [cx, y + h / 2 + t, cx, y + h - t], [cx, y + t, cx, y + h / 2 - t], [cx + t, y + h / 2, cx + w - t, y + h / 2]];
        for (let k = 0; k < 7; k++) {
          const on = m & (1 << k);
          g.strokeStyle = on ? col : 'rgba(255,255,255,0.06)'; g.lineWidth = t;
          if (on) { g.shadowColor = col; g.shadowBlur = 10; }
          g.beginPath(); g.moveTo(L[k][0], L[k][1]); g.lineTo(L[k][2], L[k][3]); g.stroke(); g.shadowBlur = 0;
        }
        cx += w + t * 2.2;
      }
      return cx;
    }
    function emblem(x, y, team, superM, ready, look) {
      const T = TEAMS[team];
      // 슈퍼 게이지 링
      g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 7; circle(x, y, 33); g.stroke();
      if (superM > 0) {
        g.strokeStyle = ready ? (Math.sin(time * 12) > 0 ? '#ff5df2' : '#ffd23f') : '#b07cff';
        if (ready) { g.shadowColor = '#ff5df2'; g.shadowBlur = 16; }
        g.beginPath(); g.arc(x, y, 33, -Math.PI / 2, -Math.PI / 2 + TAU * superM); g.stroke(); g.shadowBlur = 0;
      }
      g.fillStyle = OUT; circle(x, y, 28); g.fill();
      const eg = g.createRadialGradient(x - 8, y - 10, 2, x, y, 26); eg.addColorStop(0, T.light); eg.addColorStop(1, T.dark);
      g.fillStyle = eg; circle(x, y, 26); g.fill();
      // 선수 얼굴 미니 초상
      g.save(); circle(x, y, 25); g.clip();
      g.translate(x - 2, y + 30); g.scale(0.62 * (team === 0 ? 1 : -1), 0.62);
      drawHead(0, -44, CHARS[look] || CHARS.band, { face: ready ? 'roar' : 'normal', tilt: 0 }, { x: 0, y: 0, facing: 1 }, { ball: { x: 0, y: 1.0 } }, team);
      g.restore();
    }
    function drawHUD(s, view) {
      const cx = W / 2, top = 8;
      // 점수판 몸체
      g.fillStyle = 'rgba(0,0,0,0.35)'; rr(cx - 262, top + 6, 524, 92, 20); g.fill();
      const pg = g.createLinearGradient(0, top, 0, top + 90); pg.addColorStop(0, '#2b2f63'); pg.addColorStop(1, '#141737');
      g.fillStyle = pg; rr(cx - 260, top, 520, 88, 18); g.fill();
      g.strokeStyle = '#c9cff5'; g.lineWidth = 3; g.stroke();
      g.strokeStyle = OUT; g.lineWidth = 1.5; rr(cx - 255, top + 5, 510, 78, 14); g.stroke();
      // 점수 창
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        const bx = cx + side * 102 - 46;
        g.fillStyle = '#05060f'; rr(bx, top + 14, 92, 60, 8); g.fill();
        g.strokeStyle = TEAMS[i].main; g.lineWidth = 2; g.stroke();
        const str = String(s.score[i]).padStart(2, ' ');
        seg(str, bx + 14, top + 22, 42, '#ffc93c');
        emblem(cx + side * 210, top + 44, i, s.players[i].superM, s.players[i].superM >= 1, view.looks[i]);
      }
      // 시계
      g.fillStyle = '#05060f'; rr(cx - 50, top + 14, 100, 40, 8); g.fill();
      const clockCol = s.overtime ? '#ff7a1a' : s.clock < 10 ? '#ff5a4a' : '#7dff8a';
      if (s.overtime) { g.fillStyle = clockCol; g.font = `24px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('연장', cx, top + 35); }
      else {
        const t = s.clock >= 10 ? String(Math.ceil(s.clock - 0.0001)).padStart(2, ' ') : s.clock.toFixed(1);
        seg(t, cx - (t.length > 2 ? 32 : 26), top + 22, 24, clockCol);
      }
      // 이름표
      g.font = `14px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1, x = cx + side * 102;
        g.fillStyle = TEAMS[i].main; rr(x - 54, top + 78, 108, 22, 8); g.fill(); g.strokeStyle = OUT; g.lineWidth = 2; g.stroke();
        g.fillStyle = '#fff'; g.fillText(view.names[i], x, top + 89.5);
      }
      g.fillStyle = 'rgba(255,255,255,0.6)'; g.font = `12px ${FONT_UI}`; g.fillText(s.overtime ? 'GOLDEN GOAL' : 'TIME', cx, top + 66);
      // 슈퍼 준비 안내
      for (let i = 0; i < 2; i++) {
        if (s.players[i].superM >= 1 && view.superKeys[i]) {
          const side = i === 0 ? -1 : 1, x = cx + side * 210;
          const k = 1 + Math.sin(time * 10) * 0.06;
          const nm = (SUPER_FX[s.players[i].superKind] || SUPER_FX.meteor).name;
          comicText(`${nm}! ${view.superKeys[i]}`, x, top + 100, 17 * k, '#ffffff', '#ff5df2', 0, 1);
        }
      }
      // 조작 안내(왼쪽 위)
      if (view.keys) { // 간단한 키 칩: [키] 동작
        let x = 14, y = 14;
        for (const row of view.keys) {
          x = 14;
          for (const [k, label] of row) {
            g.font = `bold 12px ${FONT_UI}`;
            const lw = g.measureText(label).width, kw = Math.max(22, k.length * 8 + 10), w = kw + lw + 16;
            g.fillStyle = 'rgba(12,14,40,0.8)'; rr(x, y, w, 24, 12); g.fill();
            keycap(x + 3, y + 3, k);
            g.fillStyle = '#e8ecff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(label, x + kw + 9, y + 12.5);
            x += w + 5;
          }
          y += 28;
        }
      }
      if (view.debug && s.lastShotInfo) {
        const L = s.lastShotInfo;
        g.textAlign = 'left'; g.font = '13px Consolas, monospace'; g.fillStyle = '#fff';
        g.fillText(`마지막 슛: ${L.kind} ${L.value}점 거리 ${L.dist.toFixed(2)}m 게이지 ${L.marker.toFixed(2)} (${L.grade}) 성공확률 ${(L.prob * 100) | 0}%`, 16, H - 14);
      }
    }
    function keycap(x, y, label) {
      const w = Math.max(22, label.length * 8 + 10);
      g.fillStyle = '#0a0c22'; rr(x, y + 2, w, 18, 4); g.fill();
      g.fillStyle = '#e8ecff'; rr(x, y, w, 17, 4); g.fill();
      g.fillStyle = '#1c1230'; g.font = `bold 11px ${FONT_UI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x + w / 2, y + 9);
    }

    // ── 메인 그리기 ─────────────────────────────────────
    function draw(s, view) {
      const now = performance.now();
      const dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 1 / 60;
      lastNow = now;
      fit();
      if (!bg) buildBackground();
      updateFx(view.paused ? 0 : dt, s);
      g.save();
      if (fx.shake > 0) { g.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake); fx.shake *= Math.pow(0.0001, dt); if (fx.shake < 0.3) fx.shake = 0; }
      if (fx.shake > 0) g.drawImage(bg, -24, -24, W + 48, H + 48); // 흔들릴 때 가장자리 빈틈 방지
      g.drawImage(bg, 0, 0, W, H);
      drawCrowd(); drawLED();
      drawHoopBack(0); drawHoopBack(1);
      if (view.debug) drawDebug(s);
      drawBallShadow(s.ball);
      const poses = [0, 1].map((i) => poseOf(s.players[i], i, s));
      for (let i = 0; i < 2; i++) drawShadowOf(s.players[i], i, view);
      // 공이 림 근처면 림 앞부분·그물 뒤에 그린다
      const b = s.ball;
      const nearRim = b.holder < 0 && [0, 1].some((h) => Math.abs(b.x - rimXOf(h)) < C.rimR + 0.2 && b.y < C.rimY + 0.15 && b.y > C.rimY - 0.7);
      drawTrail();
      const order = b.holder === 0 ? [1, 0] : [0, 1];
      const drawOne = (i) => {
        const p = s.players[i], o = poses[i], A = fx.anim[i];
        // 잔상: 대시·번개 돌파·메테오 비행
        const ghost = p.dashT > 0 || p.act === 'thunder' || p.act === 'super';
        if (ghost && A.hist.length) {
          const tint = p.act === 'thunder' ? '#5fc8ff' : p.act === 'super' ? '#ff8a2a' : '#ffffff';
          for (let k = 0; k < A.hist.length; k += 2) {
            const hpos = A.hist[k], q = Object.assign({}, p, { x: hpos[0], y: hpos[1] });
            g.globalAlpha = 0.12 + 0.2 * (k / A.hist.length);
            drawPlayer(q, i, s, view.looks[i], 0, o); drawPlayer(q, i, s, view.looks[i], 1, o);
            g.globalAlpha = 1;
          }
          if (p.act === 'thunder') { g.globalCompositeOperation = 'lighter'; electric(sx(p.x), sy(p.y) - 75, 50, 90, tint); g.globalCompositeOperation = 'source-over'; }
        }
        drawPlayer(p, i, s, view.looks[i], 0, o);
        if (b.holder === i) {
          const bp = o.ballAt || [sx(b.x), sy(b.y)];
          drawBallAt(bp[0], bp[1], fx.ballAng, p.act === 'super' ? '#ff6a00' : p.act === 'thunder' ? '#5fc8ff' : null);
        }
        drawPlayer(p, i, s, view.looks[i], 1, o);
      };
      for (const i of order) if (s.players[i].act !== 'hang') drawOne(i);
      if (b.holder < 0 && nearRim) drawLooseBall(s);
      drawHoopFront(0); drawHoopFront(1);
      for (const i of order) if (s.players[i].act === 'hang') drawOne(i); // 림에 매달린 선수는 림 앞에
      if (b.holder < 0 && !nearRim) drawLooseBall(s);
      drawParticles();
      // 게이지
      for (let i = 0; i < 2; i++) {
        const p = s.players[i], fr = fx.frozen[i];
        if (p.charging && !p.dunk) drawGauge(p, p.marker, 0);
        else if (fr && s.tick < fr.until) drawGauge(p, fr.marker, 1 - (s.tick - fr.born) / 40, fr.grade, fr.half);
      }
      g.restore();
      // 화면 전체 효과
      if (fx.flash > 0) { g.fillStyle = hexA(fx.flashColor, Math.min(0.7, fx.flash)); g.fillRect(0, 0, W, H); }
      vignette();
      drawHUD(s, view);
      drawBanners(view.paused ? 0 : dt);
      // 득점 후 화면 전환(어두워졌다 밝아짐)
      let fade = 0;
      if (s.phase === 'scored' && !(s.clock <= 0 || s.overtime)) fade = clamp((s.phaseT - (C.scoreDelay - 0.3)) / 0.3, 0, 1);
      if (fx.fadeIn > 0) fade = Math.max(fade, fx.fadeIn / 0.35);
      if (fade > 0) { g.fillStyle = `rgba(8,6,20,${fade * 0.85})`; g.fillRect(0, 0, W, H); }
      if (s.phase === 'countdown') {
        const n = Math.ceil(C.countdown - s.phaseT), fr = 1 - ((C.countdown - s.phaseT) % 1);
        if (n > 0) {
          g.fillStyle = 'rgba(8,6,20,0.35)'; g.fillRect(0, 0, W, H);
          g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 10; circle(W / 2, 330, 90); g.stroke();
          g.strokeStyle = '#ffd23f'; g.beginPath(); g.arc(W / 2, 330, 90, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - fr)); g.stroke();
          comicText(String(n), W / 2, 334, 120 * (1 + (1 - elastic(fr / 0.4)) * 0.5), '#ffffff', '#ffd23f', 0, 1);
          comicText('준비', W / 2, 460, 34, '#ffffff', '#7dd3ff', 0, 1);
        }
      }
    }
    function vignette() {
      const vg = g.createRadialGradient(W / 2, H * 0.55, H * 0.45, W / 2, H * 0.55, H * 1.0);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(5,3,20,0.45)');
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
    }
    function drawDebug(s) {
      for (let hoop = 0; hoop < 2; hoop++) {
        const rx = rimXOf(hoop), inward = hoop === 0 ? 1 : -1;
        g.strokeStyle = '#4fe3ff'; g.setLineDash([6, 6]); g.lineWidth = 2;
        g.beginPath(); g.moveTo(sx(rx + inward * C.threeDist), 120); g.lineTo(sx(rx + inward * C.threeDist), FLOOR); g.stroke();
        g.strokeStyle = '#ffb020';
        g.beginPath(); g.moveTo(sx(rx + inward * C.dunkRange), 220); g.lineTo(sx(rx + inward * C.dunkRange), FLOOR); g.stroke();
        g.setLineDash([]);
      }
      for (const p of s.players) {
        g.strokeStyle = 'rgba(255,255,0,0.8)'; g.lineWidth = 1;
        g.strokeRect(sx(p.x - 0.38), sy(p.y + C.playerH + C.handReach), 0.76 * PX, (C.playerH * 0.45 + C.handReach) * PX);
        g.strokeStyle = 'rgba(0,255,0,0.6)';
        g.strokeRect(sx(p.x - C.playerW / 2), sy(p.y + C.playerH), C.playerW * PX, C.playerH * PX);
      }
    }

    // 메뉴 뒤 배경(경기 없음)
    function drawIdle() {
      const now = performance.now();
      const dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 1 / 60;
      lastNow = now;
      fit(); if (!bg) buildBackground();
      updateFx(dt, null);
      if (Math.random() < dt * 0.6) cameraFlashes(1);
      fx.cheer = Math.max(fx.cheer, 0.3 + Math.sin(time * 0.7) * 0.3);
      g.drawImage(bg, 0, 0, W, H);
      drawCrowd(); drawLED();
      drawHoopBack(0); drawHoopBack(1); drawHoopFront(0); drawHoopFront(1);
      vignette();
      g.fillStyle = 'rgba(8,6,24,0.35)'; g.fillRect(0, 0, W, H);
    }

    // 메뉴 카드용 초상화
    function drawPortrait(cv, look, team) {
      const prev = g; g = cv.getContext('2d');
      const w = cv.width, h = cv.height;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      const sc = h / 150;
      g.translate(w / 2 - 6 * sc, h + 18 * sc); g.scale(sc, sc);
      const T = TEAMS[team];
      // 어깨·유니폼
      g.beginPath(); g.moveTo(-46, 0); g.quadraticCurveTo(-44, -52, 0, -56); g.quadraticCurveTo(44, -52, 46, 0); g.closePath();
      const jg = g.createLinearGradient(-46, 0, 46, 0); jg.addColorStop(0, T.dark); jg.addColorStop(0.4, T.main); jg.addColorStop(1, T.light);
      g.fillStyle = jg; g.fill(); g.strokeStyle = OUT; g.lineWidth = 3; g.stroke();
      g.strokeStyle = T.trim; g.lineWidth = 4; g.beginPath(); g.moveTo(-14, -55); g.lineTo(2, -36); g.lineTo(16, -55); g.stroke();
      g.save(); g.scale(1.25, 1.25);
      drawHead(0, -70, CHARS[look] || CHARS.band, { face: 'smirk', tilt: 0 }, { x: 0, y: 0, facing: 1 }, { ball: { x: 0.25, y: 1.2 } }, 0);
      g.restore();
      g = prev;
    }

    return {
      draw, drawIdle, drawPortrait, onEvents,
      reset: () => { fx.banners = []; fx.pops = []; fx.parts = []; fx.rings = []; fx.frozen = [null, null]; fx.trail = []; fx.anim = [newAnim(), newAnim()]; fx.perfectBall = false; fx.superBall = false; fx.fadeIn = 0; fx.led = null; fx.bolts = []; },
      rebuild: () => { bg = null; }, LOOKS, TEAMS, CHARS, _fx: fx,
    };
  }

  BB.Render = { makeRenderer, W, H };
})();

// 효과음: 파일 없이 WebAudio로 직접 합성 (독자 사운드)
window.BB = window.BB || {};
(function () {
  let ctx = null, muted = false;
  function ensure() {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; } }
    if (ctx && ctx.state !== 'running') { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } // 'suspended'와 아이폰의 'interrupted'(전화 등)
    return ctx;
  }
  // 아이폰·사파리는 화면을 누를 때만 소리를 켤 수 있다. 온라인 경기는 상대의 신호로 시작하므로, 그 전에 아무 데나 누를 때 켜 둔다
  for (const k of ['touchend', 'click', 'keydown']) window.addEventListener(k, ensure, { capture: true, passive: true });
  // 지금 소리를 낼 수 있나. 꺼져 있는 동안의 소리는 버린다(쌓였다가 켜지는 순간 한꺼번에 나왔다). 막 켜는 중(0.3초)은 봐준다
  let offAt = 0;
  function live() {
    const c = ensure(); if (!c || muted) return null; if (c.state === 'running') { offAt = 0; return c; }
    if (!offAt) offAt = Date.now(); return Date.now() - offAt < 300 ? c : null;
  }
  function tone(freq, dur, type, vol, slide) {
    const c = live(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(vol || 0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, hp) {
    const c = live(); if (!c) return;
    const n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'highpass'; f.frequency.value = hp || 1500; g.gain.value = vol || 0.15;
    src.buffer = buf; src.connect(f); f.connect(g); g.connect(c.destination); src.start();
  }
  // 관중 함성: 대역 필터를 거친 잡음이 부풀었다 잦아듦
  function crowd(dur, vol) {
    const c = live(); if (!c) return;
    const n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.buffer = buf; src.connect(f); f.connect(g); g.connect(c.destination); src.start();
  }
  const SFX = {
    cheer: (big) => crowd(big ? 1.8 : 1.1, big ? 0.22 : 0.12),
    squeak: () => { tone(1800, 0.06, 'square', 0.025, 1.25); },
    bounce: () => tone(120, 0.08, 'sine', 0.25, 0.6),
    rim: () => { tone(520, 0.12, 'square', 0.06, 0.8); tone(780, 0.1, 'triangle', 0.05); },
    swish: () => noise(0.25, 0.12, 2500),
    dunk: () => { tone(90, 0.3, 'sawtooth', 0.18, 0.5); noise(0.2, 0.15, 600); },
    jump: () => tone(300, 0.07, 'triangle', 0.05, 1.6),
    steal: () => { tone(660, 0.06, 'square', 0.06); tone(990, 0.08, 'square', 0.05); },
    block: () => { tone(200, 0.15, 'square', 0.12, 0.4); },
    whistle: () => { tone(2100, 0.35, 'sine', 0.08); tone(2150, 0.35, 'sine', 0.06); },
    buzzer: () => tone(180, 0.8, 'sawtooth', 0.12),
    slamHit: () => { tone(70, 0.5, 'sawtooth', 0.26, 0.4); tone(140, 0.25, 'square', 0.12, 0.5); noise(0.3, 0.22, 400); },
    fanfare: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, i === 3 ? 0.5 : 0.14, 'square', 0.05), i * 110)); },
    lose: () => { [392, 349, 311, 233].forEach((f, i) => setTimeout(() => tone(f, i === 3 ? 0.8 : 0.24, 'triangle', 0.09, i === 3 ? 0.8 : 1), 350 + i * 230)); },
    perfect: () => tone(1320, 0.1, 'sine', 0.06),
  };
  function onEvents(events) {
    for (const e of events) {
      switch (e.type) {
        case 'bounce': if (e.v > 2) SFX.bounce(); break;
        case 'rim': SFX.rim(); break;
        case 'score': if (!e.dunk) SFX.swish(); SFX.cheer(e.dunk || e.pts === 3); break; // 덩크 소리는 'slam'에서
        case 'dash': SFX.squeak(); break;
        case 'slam': SFX.dunk(); break;
        case 'jump': SFX.jump(); break;
        case 'steal': SFX.steal(); break;
        case 'block': case 'blown': SFX.block(); break;
        case 'magnet': SFX.steal(); break;
        case 'stepback': SFX.squeak(); break;
        case 'tipoff': SFX.whistle(); break;
        case 'final': SFX.buzzer(); break;
        case 'shot': if (e.grade === 'perfect') SFX.perfect(); break;
      }
    }
  }
  BB.Audio = { ensure, onEvents, sfx: (k, a) => SFX[k] && SFX[k](a), toggle: () => (muted = !muted), get muted() { return muted; } };
})();

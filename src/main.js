// 게임 흐름: 첫 화면 → (커리어 / 빠른 경기 / 온라인 / 2인) → 경기 → 결과. 60Hz 고정 스텝.
// 경기 한 판은 "두 선수의 입력을 어디서 가져오는가"만 다르다:
//   솔로·커리어 = [키보드, AI], 2인 = [키보드1, 키보드2], 온라인 = [내 키보드, 네트워크(롤백 넷코드)]
window.BB = window.BB || {};
(function () {
  const C = BB.CONFIG;
  const canvas = document.getElementById('game');
  const R = BB.Render.makeRenderer(canvas);
  const $ = (id) => document.getElementById(id);
  const CR = BB.Career;
  const NET_V = 9; // 온라인 규칙 버전: 경기 규칙이나 주고받는 내용이 바뀌면 올린다(다르면 연결할 때 알려 줌)
  BB.Screens.init(R);

  const app = {
    screen: 'menu', mode: null, cfg: null, state: null, ai: null, net: null,
    debug: false, paused: false, acc: 0, last: 0, view: null, mstats: null, report: null,
    style: 'slasher', level: 'easy', online: { phase: 'idle', peer: null, mineAgain: false, peerAgain: false, me: 0, stallT: 0 },
  };
  // 처음 온 사람인가: 이 게임이 남긴 기록이 하나도 없으면 처음(잠금 화면 기록은 빼고 본다). 같은 창에서 새로고침해도 처음으로 친다
  const NEWCOMER = (() => { try { if (/[?&]first=1/.test(location.search)) return true; if (sessionStorage.getItem('hd_newcomer')) return true; const first = !Object.keys(localStorage).some((k) => /^hd_/.test(k) && !/^hd_lock/.test(k)); if (first) sessionStorage.setItem('hd_newcomer', '1'); localStorage.setItem('hd_visit', '1'); return first; } catch (e) { return false; } })();
  const store = (k, v) => { if (v !== undefined) { BB.Store.put(k, String(v)); return null; } try { return localStorage.getItem(k); } catch (e) { return null; } };
  const has = (T, k) => Object.prototype.hasOwnProperty.call(T, k), saved = (k, T, def) => { const v = store(k); return v !== null && has(T, v) ? v : def; }; // 고른 것이 깨졌거나 없어진 것이면 처음 값
  app.level = saved('hd_level', BB.AI_LEVELS, 'easy');
  app.oChar = saved('hd_ochar', R.CHARS, 'jun');
  app.oSuper = saved('hd_osuper', BB.SUPERS, 'meteor');
  app.oKit = saved('hd_okit', BB.KITS, 'classic');
  const ITEM_OR_NONE = Object.assign({ none: 1 }, BB.ITEMS);
  app.oItem = saved('hd_oitem', ITEM_OR_NONE, 'shoes');
  // 3D 그래픽(시험판): 켜면 three.js 묶음 파일을 그때 불러온다(2D만 쓰면 안 받음). 주소에 ?3d=1 을 붙여도 켜짐
  // [사용자 피드백] 3D를 켜는 걸 몰라 계속 2D로 보임 → 이제 기본으로 켬(3D 버튼으로 끄면 끈 채로 기억). WebGL이 없으면 2D
  const glOK = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } })();
  app.use3d = /[?&]3d=0/.test(location.search) ? false : /[?&]3d=1/.test(location.search) || (store('hd_3d') !== '0' && glOK);
  function load3d() {
    if (BB.R3D || document.getElementById('r3dScript')) return;
    BB.r3dFail = false; const sc = document.createElement('script'); sc.id = 'r3dScript'; sc.src = 'src/player3d.bundle.js?v=80';
    sc.onerror = () => { sc.remove(); /* 3D 단추를 다시 누르면 새로 받는다 */ app.use3d = false; BB.use3d = false; BB.r3dFail = true; if (app.view) app.view.use3d = false; $('btn3d').classList.add('off'); };
    sc.onload = () => { refreshPortraits(); preload3d(); };
    document.head.appendChild(sc);
  }
  // 3D 선수 미리 받기: 내 선수부터, 나머지는 메뉴에 있을 때 한 명씩(경기 시작 때 기다리지 않게)
  function preload3d() {
    if (!BB.R3D || !BB.R3D.state) return;
    let mine = null; try { mine = BB.Career.load().char; } catch (e) { /* 커리어 기록 없음 */ }
    const q = [...new Set([store('hd_char') || 'jun', mine, app.oChar].filter(Boolean).slice(0, BB.lite ? 1 : 3).concat(BB.lite || NEWCOMER || (navigator.connection && navigator.connection.saveData) ? [] : Object.keys(R.CHARS)))]; let cur = null; // 휴대폰·첫 방문은 고른 선수 것만, 상대는 경기를 시작할 때 받음
    const id = setInterval(() => { if (cur && BB.R3D.state(cur) === 'wait') return; if (!app.use3d || app.screen === 'match' || app.screen === 'demo' || app.screen === 'ceremony') return; cur = q.shift(); if (!cur) { clearInterval(id); return; } BB.R3D.state(cur); }, 250);
  }
  // 경기에 나올 3D 선수를 아직 받는 중인가(최대 10초까지만 기다림)
  function hold3d(dt) {
    const V = app.view; if (!V || !V.use3d || app.loadT > (app.mode === 'intro' ? 3 : 10)) return false;
    const w = BB.R3D ? V.looks.some((k) => BB.R3D.state && BB.R3D.state(k) === 'wait') : !BB.r3dFail; if (w) app.loadT = (app.loadT || 0) + dt; return w;
  }
  BB.use3d = app.use3d;
  // 화면에 떠 있는 선수 얼굴(선수 고르기·상대 카드·스토리 등)을 지금 설정(2D/3D)으로 다시 그림
  function refreshPortraits() { document.querySelectorAll('canvas[data-look]').forEach((cv) => { cv.__r3dTry = 0; R.drawPortrait(cv, cv.dataset.look, +cv.dataset.team, cv.dataset.kit || null, cv.dataset.face || null); }); }
  if (app.use3d) load3d();
  app.qItem = saved('hd_qitem', ITEM_OR_NONE, 'shoes');
  const ITEM_KEYS = Object.keys(BB.ITEMS);
  const ARENA_KEYS = Object.keys(BB.ARENAS);
  // 내 이름: 최대 10자, 앞뒤 공백·제어 문자 제거. 비어 있으면 '나'
  const cleanName = (t) => String(t || '').replace(/[\x00-\x1f<>]/g, '').trim().slice(0, 10);
  app.name = cleanName(store('hd_name'));
  const savedName = () => { const v = store('hd_name'); return v === null ? app.name : cleanName(v); }; // 다른 창에서 바꾼 이름까지
  const myName = () => app.name || '나';
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const curState = () => (app.mode === 'online' && app.net ? app.net.state : app.state);

  // ── 경기 시작 ─────────────────────────────────────
  // cfg: { mode, seed, supers, perks, looks, names, style, level, me(온라인), delay(온라인) }
  let autoFull = () => {}; // 휴대폰 전체 화면(아래에서 채움)
  let snNow = null; // 지금 보여 주는 저장 알림
  function startMatch(cfg) {
    autoFull();
    // [버그 수정] F3 조작감 조절 값은 연습용: 커리어·온라인 경기는 항상 기본값으로(보상·동기화가 어긋나지 않게)
    if (cfg.mode === 'career' || cfg.mode === 'online' || cfg.mode === 'watch') resetTuning();
    app.mode = cfg.mode; app.cfg = cfg; if (BB.Patch.isOpen()) BB.Patch.hide(); if (snNow) { BB.Store.notes.unshift(snNow); snNow = null; $('saveNote').classList.add('hidden'); } // 알림을 읽기 전에 온라인 경기가 시작되면 접어 두었다가 끝난 뒤 다시 보여 준다
    const seed = cfg.seed || ((Date.now() ^ (Math.random() * 1e9)) >>> 0);
    const setup = { seed, supers: cfg.supers, perks: cfg.perks || [[], []], items: cfg.items || [null, null], superStart: cfg.superStart || null, head: cfg.head || null, stats: cfg.stats || null };
    R.setArena(cfg.arena || ARENA_KEYS[seed % ARENA_KEYS.length]); // 커리어는 도장 테마, 친선전은 시드로 고른 경기장
    app.rec = { setup: JSON.parse(JSON.stringify(setup)), inputs: [], conf: Object.assign({}, C) }; app.hl = null; // 하이라이트용 입력 기록(그때의 조작감 값도)
    if (cfg.mode === 'online') { app.net = BB.Netcode.createSession({ me: cfg.me, setup, delay: cfg.delay || 3 }); app.state = null; }
    else { app.net = null; app.state = BB.Sim.createMatch(setup); }
    app.ai = (cfg.mode === 'solo' || cfg.mode === 'career') ? BB.AI.createAI(1, cfg.style, seed + 99, cfg.level) : null;
    app.intro = cfg.mode === 'intro' ? BB.Intro.begin(app.state) : null; $('introSkip').classList.toggle('hidden', !app.intro);
    app.train = cfg.mode === 'train' ? (app.trainInit = JSON.stringify(app.state), BB.Train.begin(cfg.lesson, app.state)) : null;
    app.demo = null; app.cele = null; app.celeNo = false; app.loadT = 0; app.overT = 0; app.warm = false; app.hlGen = null; app.hlRes = null; $('hlNav').classList.add('hidden'); app.myKeys = newKeyLog();
    app.trainShown = '';
    app.mstats = cfg.mode === 'career' ? CR.newMatchStats() : null; if (app.mstats && cfg.head) app.mstats.opp = cfg.head[1]; // 하드: 뒤진 채로 시작한 점수도 역전 기록에 넣음
    const soloLike = cfg.mode !== 'local2';
    const me = cfg.mode === 'online' ? cfg.me : 0;
    app.view = {
      debug: app.debug, names: cfg.names, looks: cfg.looks, kits: fixKits(cfg.kits),
      superKeys: cfg.mode === 'local2' ? ['V', 'K'] : cfg.mode === 'online' ? (me === 0 ? ['Z', ''] : ['', 'Z']) : ['Z', ''],
      ring: cfg.mode === 'local2' ? [R.TEAMS[0].glow, R.TEAMS[1].glow] : me === 0 ? ['#7dff8a', null] : [null, '#7dff8a'],
      keys: soloLike && cfg.mode !== 'train' && cfg.mode !== 'intro' ? [[['↑', '슛'], ['X', '스틸'], ['Z', '특수기']].concat(setup.items[me] ? [['C', '아이템']] : []), [['←→', '이동·크로스오버'], ['←←', '대시'], ['↓', '페이크·손 들기']]] : null,
      itemKeys: cfg.mode === 'local2' ? ['C', 'J'] : cfg.mode === 'online' ? (me === 0 ? ['C', ''] : ['', 'C']) : ['C', ''],
      paused: false, net: null, use3d: app.use3d,
      cdIdx: cfg.mode === 'local2' ? null : me, // 쿨타임 표시할 선수
    };
    if (cfg.mode === 'watch') Object.assign(app.view, { ring: [null, null], keys: null, superKeys: ['', ''], itemKeys: ['', ''], cdIdx: null });
    R.reset(); BB.Input.clear();
    app.screen = 'match'; app.paused = false; app.wAcc = 0; app.acc = 0; app.report = null;
    showOnly(null);
    $('trainHud').classList.toggle('hidden', cfg.mode !== 'train' && cfg.mode !== 'intro');
    $('hint').classList.toggle('two', cfg.mode === 'local2'); $('hint').textContent = cfg.mode === 'intro' ? '머리 위 말풍선의 키를 눌러 보세요 · Enter 건너뛰고 경기 시작' : cfg.mode === 'train' ? '머리 위 말풍선의 키를 누르세요 · R 시범 다시 보기 · Esc 일시정지' : cfg.mode === 'local2'
      ? '1P: WASD · B 슛/스틸 · V 특수기 · C 아이템 · 왼Shift 대시    2P: 방향키 · L 슛/스틸 · K 특수기 · J 아이템 · 오른Shift 대시    Esc 일시정지'
      : cfg.mode === 'watch' ? '👀 관전 중 · Esc 모임방으로 · M 소리'
      : cfg.mode === 'online' ? '온라인 경기 중에는 일시정지가 없어요 · 다른 탭으로 가도 경기는 계속 흘러요 · Esc 나가기'
      : '↓ 펌프 페이크 / 수비 때 꾹 누르면 손 들기(앞 공격수 X슛 봉쇄) · ↑ 블록 점프 · Esc 일시정지 · F2 판정 표시 · F3 조작감 조절 · M 소리';
    BB.Audio.ensure();
  }

  // 두 선수가 같은 유니폼이면 오른쪽 선수는 팀 기본색으로(구분되도록)
  function fixKits(k) {
    const a = k && R.KITS[k[0]] ? k[0] : null; let b = k && R.KITS[k[1]] ? k[1] : null;
    if (b && b === a && b !== 'classic') b = null;
    return [a, b];
  }
  function quickKit() { const d = CR.load(); const k = store('hd_kit'); return d.kits.indexOf(k) >= 0 ? k : d.kit; }
  function quickStart(style, lv) { // lv: 다시 하기는 방금 경기의 난이도로(처음 온 사람의 첫 경기는 입문)
    const level = BB.AI_LEVELS[lv] ? lv : app.level;
    const d = CR.load();
    const mine = d.chars.indexOf(store('hd_char')) >= 0 ? store('hd_char') : d.char;
    const sup = d.supers.indexOf(store('hd_super')) >= 0 ? store('hd_super') : d.superKind;
    let other = R.LOOKS[style]; if (other === mine) other = R.ROSTER[(R.ROSTER.indexOf(mine) + 3) % R.ROSTER.length];
    app.style = style;
    // 친선전: 아이템 제한 없음(모든 아이템 Lv3). 내가 아이템을 들면 상대 AI도 아무 아이템이나 하나 든다
    const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    const myIt = app.qItem !== 'none' ? { k: app.qItem, lv: 3 } : null;
    const aiIt = myIt ? { k: ITEM_KEYS[seed % ITEM_KEYS.length], lv: 3 } : null;
    startMatch({ mode: 'solo', seed, style, level, supers: [sup, BB.AI_STYLES[style].superKind], looks: [mine, other], kits: [quickKit(), null], items: [myIt, aiIt],
      names: [myName(), `${BB.AI_STYLES[style].name} · ${BB.AI_LEVELS[level].name}`] });
  }
  // 스토리: 도장을 처음 시작할 때 아직 안 본 장면(앞 장 마무리 → 이 장 시작 → 경기 전 대화)을 먼저 보여 준다
  function storyMe() { const d = CR.load(); return { name: myName(), look: d.char, kit: d.kit }; }
  function playStory(ids, done) {
    if (BB.Story.play(ids, storyMe(), done)) { app.screen = 'story'; app.state = null; app.view = null; app.net = null; $('trainHud').classList.add('hidden'); showOnly('story'); }
  }
  function careerStart(o, noStory) {
    if (!noStory) { const q = BB.Story.queueFor(o); if (q.length) { playStory(q, () => careerStart(o, true)); return; } }
    const set = CR.matchSetup(o);
    app.careerOpp = o; app.careerGoals = set.goals; app.goalSeen = {};
    startMatch({ mode: 'career', style: o.style, level: o.level, supers: set.supers, perks: set.perks, looks: set.looks, kits: set.kits, items: set.items, arena: set.arena, superStart: set.superStart, head: set.head,
      names: [myName(), (o.hard ? '🔥 ' : '') + o.title] });
  }
  function rankStart() { careerStart(CR.rankOpp()); }
  // 기술 배우기: 레슨 하나 = 장면을 세워 놓고 한 가지 기술 반복
  function trainStart(id, noDemo) {
    const d = CR.load();
    const mine = d.chars.indexOf(store('hd_char')) >= 0 ? store('hd_char') : d.char;
    const sup = d.supers.indexOf(store('hd_super')) >= 0 ? store('hd_super') : d.superKind;
    app.lesson = id; { const LL = BB.Train.LESSONS.find((l) => l.id === id); if (LL) app.trainCat = LL.cat; }
    const trainItem = id === 'item' ? { k: app.qItem !== 'none' && app.qItem !== 'megaphone' && BB.ITEMS[app.qItem] ? app.qItem : 'shoes', lv: 3 } : null; // 메가폰은 지고 있을 때만 써져서 연습에는 로켓 운동화
    startMatch({ mode: 'train', lesson: id, seed: 12345, supers: [sup, 'meteor'], items: [trainItem, null], looks: [mine, mine === 'kofi' ? 'jun' : 'kofi'], kits: [quickKit(), null], arena: 'street',
      names: [myName(), '연습 상대'] });
    if (!noDemo) startDemo();
  }
  // ── 바로 한 판: 30초 체험 → 이어서 입문 상대와 진짜 경기 ──
  function introStart() {
    const d = CR.load(), mine = d.chars.indexOf(store('hd_char')) >= 0 ? store('hd_char') : d.char;
    startMatch({ mode: 'intro', seed: 777, supers: [d.superKind, 'meteor'], stats: BB.Intro.STATS, looks: [mine, mine === 'dre' ? 'jun' : 'dre'], kits: [quickKit(), null], arena: 'street', names: [myName(), '연습 상대'] });
  }
  function introHud() {
    if (app.view && app.trainShown) app.view.hudY = app.hudY;
    const T = app.intro, S = BB.Intro.STEPS, key = T.step + T.msg + T.end; if (key === app.trainShown) return; app.trainShown = key;
    const st = S[Math.min(T.step, S.length - 1)];
    $('thName').textContent = T.end ? '준비 끝!' : `${T.step + 1}. ${st.name}`; $('thHow').textContent = T.end ? '이제 진짜 경기예요. 60초 동안 더 많이 넣으면 이겨요!' : st.how;
    $('thProg').textContent = S.map((x, k) => (k < T.step ? (T.ok[k] ? '🟢' : '⚪') : k === T.step ? '🟠' : '⚪') + ' ' + x.name).join('   ');
    const m = $('thMsg'); m.textContent = T.end ? '' : T.msg; m.classList.toggle('ok', !!T.good && T.wait > 0); app.hudY = hudY();
  }
  function firstMatch() { store('hd_intro', '1'); $('menu').classList.remove('first'); quickStart('slasher', 'rookie'); }
  // ── 시범 영상: 모범 조작을 1번은 보통 속도, 2번째는 단계마다 멈춰 설명 카드를 보여 주며 슬로모션으로 → 연습 시작 ──
  function startDemo() {
    const P = BB.Train.prepareDemo(app.lesson, app.trainInit);
    if (!P) return; // 시범을 못 만들면 바로 연습
    app.demo = { P, pass: 1, outro: 0 };
    demoRewind();
    app.screen = 'demo'; BB.Input.clear();
  }
  function demoRewind() {
    const D = app.demo, x = BB.Train.demoState(D.P);
    D.s = x.s; D.T = x.T; D.f = D.P.start; D.frac = 0; D.si = 0; D.hold = null; D.holdT = 0; app.view.paused = false; D.klog = newKeyLog(); D.prev = JSON.parse(JSON.stringify(D.s));
    R.reset();
  }
  // 누른 키 기록: 새로 누른 순간마다 한 칸씩 쌓고 1.5초(90틱) 뒤 사라짐(누르고 있는 키는 남음), 최대 5칸
  const KEY_BITS = [BB.BTN.L, BB.BTN.R, BB.BTN.UP, BB.BTN.DOWN, BB.BTN.ACT, BB.BTN.SUP, BB.BTN.DASH, BB.BTN.ITEM];
  const KEY_LABEL = { [BB.BTN.L]: '←', [BB.BTN.R]: '→', [BB.BTN.UP]: '↑', [BB.BTN.DOWN]: '↓', [BB.BTN.ACT]: 'X', [BB.BTN.SUP]: 'Z', [BB.BTN.DASH]: 'Shift', [BB.BTN.ITEM]: 'C' };
  function newKeyLog() { return { last: 0, cur: 0, list: [] }; }
  function lastOf(L, bit) { for (let k = L.list.length - 1; k >= 0; k--) if (L.list[k].bit === bit) return L.list[k]; return null; }
  function keyLogPush(L, bits, now) {
    const edge = bits & ~L.last; L.last = bits; L.cur = bits;
    for (const b of KEY_BITS) if (edge & b) L.list.push({ bit: b, f: now });
    L.list = L.list.filter((p) => now - p.f < 90 || ((bits & p.bit) && p === lastOf(L, p.bit))).slice(-5);
  }
  function keyLogView(L, now) { return L.list.map((p) => ({ bit: p.bit, age: Math.min(1, (now - p.f) / 90), held: !!(L.cur & p.bit) && p === lastOf(L, p.bit) })); }
  function demoRestart() { if (!app.demo) return; app.demo.pass = 1; app.demo.outro = 0; demoRewind(); }
  function endDemo() {
    if (!app.demo) return;
    app.demo = null; app.view.demo = null; app.view.coach = null; app.view.paused = false; app.screen = 'match'; app.acc = 0; app.trainShown = '';
    R.reset(); BB.Input.clear();
  }
  // Space·클릭: 설명 중이면 다음으로, 1번째 재생 중이면 바로 슬로모션 설명으로
  function demoSkip() {
    const D = app.demo; if (!D || D.outro > 0) return;
    if (D.hold) D.holdT = 0;
    else if (D.pass === 1) { D.pass = 2; demoRewind(); }
  }
  function demoFrame(dt) {
    const D = app.demo, P = D.P;
    if (D.hold) { D.holdT -= dt; if (D.holdT <= 0) D.hold = null; }
    if (D.hold) { /* 설명을 읽는 동안 화면을 멈춤 */ }
    else if (D.outro > 0) { D.outro -= dt; if (D.outro <= 0) { endDemo(); return; } }
    else {
      const slow = D.pass === 2 && P.slow.some((f) => D.f >= f - 36 && D.f <= f + 30);
      D.slow = slow;
      D.frac += dt * 60 * (slow ? 0.25 : D.pass === 2 ? 0.7 : 1);
      while (D.frac >= 1) {
        const st = D.pass === 2 && D.si < P.stops.length && P.stops[D.si].f <= D.f ? P.stops[D.si] : null;
        if (st) { D.si++; D.hold = st; D.holdMax = D.holdT = 1.4 + (st.text.length + st.why.length) * 0.065; D.frac = 0; break; }
        D.frac -= 1;
        if (D.f >= P.end) { if (D.pass === 1) { D.pass = 2; demoRewind(); } else { D.outro = 1.4; D.frac = 0; } break; }
        D.prev = JSON.parse(JSON.stringify(D.s));
        const ins = P.inputs[D.f];
        BB.Sim.step(D.s, ins); R.onEvents(D.s, D.s.events); BB.Audio.onEvents(D.s.events); BB.Train.update(D.T, D.s);
        keyLogPush(D.klog, ins[0], D.f);
        D.f++;
      }
    }
    let cap = D.pass === 1 ? '먼저 한 번 잘 보세요!' : '이번엔 천천히!';
    for (const m of P.marks) if (m.f <= D.f + (D.pass === 2 ? 24 : 8)) cap = m.text; // 곧 나올 동작을 미리 알려 줌
    const steal = app.lesson === 'steal' || app.lesson === 'block'; // 터치에서 X를 '스틸'로 부르는 레슨
    const pk = keyLogView(D.klog, D.f).filter((p) => p.held || p.age < 0.35);
    app.view.coach = pk.length ? { k: pk.map((p) => KEY_LABEL[p.bit] || '?'), t: '', now: true, demo: true, steal } : null;
    app.view.paused = !!D.hold;
    if (D.hold) app.view.coach = D.hold.k.length ? { k: D.hold.k, t: D.hold.act || '', now: true, demo: true, steal } : null;
    app.view.demo = { hold: D.hold ? Object.assign({ steal, no: D.si, of: P.stops.length, left: D.holdT / D.holdMax }, D.hold) : null, pass: D.pass, slow: !!D.slow, caption: D.hold ? D.hold.text : cap, presses: null, steal, prog: (D.f - P.start) / Math.max(1, P.end - P.start), outro: D.outro > 0 };
  }
  function renderTrain() {
    const done = BB.Train.load(), CATS = BB.Train.CATS, cat = app.trainCat || 'basic', CT = CATS.find((c) => c.id === cat) || CATS[0];
    const L = BB.Train.LESSONS.filter((l) => l.cat === cat);
    const n = L.filter((l) => done[l.id]).length;
    $('trainTitle').textContent = CT.icon + ' ' + (cat === 'shot' ? '슛 교실' : '기술 배우기');
    $('trainInfo').textContent = `${n}/${L.length} 완료 · 처음 완료하면 커리어 코인 +${BB.Train.REWARD} · 연습 중에는 시간이 흐르지 않아요`;
    $('trainTabs').innerHTML = CATS.map((c) => { const ls = BB.Train.LESSONS.filter((l) => l.cat === c.id), d = ls.filter((l) => done[l.id]).length; return `<button class="${c.id === cat ? 'on' : ''}" data-tcat="${c.id}"><b>${c.icon} ${esc(c.name)} <span class="dim">${d}/${ls.length}</span></b><small>${esc(c.desc)}</small></button>`; }).join('');
    document.querySelectorAll('[data-tcat]').forEach((b) => b.addEventListener('click', () => { app.trainCat = b.dataset.tcat; renderTrain(); }));
    $('lessonList').innerHTML = L.map((l, k) => `<button class="lesson${done[l.id] ? ' done' : ''}" data-lesson="${l.id}"><span class="st">${done[l.id] ? '✓ 완료' : '+' + BB.Train.REWARD + '코인'}</span><b>${k + 1}. ${l.icon} ${esc(l.name)}</b><small>${esc(BB.keyText(l.how, keyX(l)))}</small></button>`).join('');
    document.querySelectorAll('[data-lesson]').forEach((b) => b.addEventListener('click', () => trainStart(b.dataset.lesson)));
  }
  // 설명 상자의 아랫변이 경기장 그림(1280×720)의 어디쯤인가 → 도움말 말풍선을 그 아래에 그린다
  function hudY() { const a = $('trainHud').getBoundingClientRect(), c = canvas.getBoundingClientRect(); return a.height && c.height ? (a.bottom - c.top) / c.height * 720 : 0; }
  window.addEventListener('resize', () => { app.trainShown = ''; });
  const keyX = (L) => (L.id === 'steal' || L.id === 'block' ? '스틸' : ''); // 터치 글에서 단추를 부르는 이름: 상대가 공을 든 레슨이면 X는 스틸, ↑는 점프. 나머지는 제자리·슛
  function trainHud() {
    const T = app.train; if (!T) return; if (app.view && app.trainShown) app.view.hudY = app.hudY;
    const key = T.L.id + T.n + '|' + (T.msgT > 0 ? T.msg : '') + (T.okT > 0) + (app.demo ? 'demo' : '');
    if (key === app.trainShown) return; app.trainShown = key;
    $('thName').textContent = T.L.icon + ' ' + T.L.name;
    $('thHow').textContent = BB.keyText(T.L.how, keyX(T.L));
    if (app.demo) { $('thProg').textContent = ''; const m = $('thMsg'); m.textContent = BB.touch ? '화면을 누르면 다음으로 넘어가요' : 'Space: 다음 · Enter: 바로 연습 · R: 처음부터 · Esc: 목록'; m.classList.remove('ok'); app.hudY = hudY(); return; }
    $('thProg').textContent = Array.from({ length: T.L.goal }, (_, k) => (k < T.n ? '🟢' : '⚪')).join('') + `  ${T.n}/${T.L.goal}`;
    const IT = T.L.id === 'item' && app.state ? BB.ITEMS[app.state.players[0].item] : null; // 아이템 레슨: 지금 든 아이템의 효과
    const m = $('thMsg'); m.textContent = T.msgT > 0 ? BB.keyText(T.msg, keyX(T.L)) : IT ? `${IT.icon} ${IT.name}: ${IT.desc}` : ''; m.classList.toggle('ok', T.okT > 0); app.hudY = hudY();
  }
  function trainEnd() {
    if (app.screen !== 'match') return;
    const T = app.train, L = BB.Train.LESSONS.filter((l) => l.cat === T.L.cat), k = L.indexOf(T.L);
    app.screen = 'trainEnd'; $('trainHud').classList.add('hidden');
    $('trainEndTitle').textContent = T.L.icon + ' ' + T.L.name + ' 완료!';
    $('trainEndDetail').innerHTML = (T.reward ? `<div class="lvup">처음 완료 보상: 커리어 코인 +${T.reward}</div>` : '') + `<div class="dim" style="margin-top:6px">${esc(BB.keyText(T.L.tip, keyX(T.L)))}</div>`;
    const nx = L[k + 1];
    $('btnTrainNext').classList.toggle('hidden', !nx);
    if (nx) $('btnTrainNext').textContent = `다음: ${nx.name} (Enter)`;
    showOnly('trainEnd');
  }
  function trainNext() { const cur = BB.Train.LESSONS.find((l) => l.id === app.lesson), L = BB.Train.LESSONS.filter((l) => !cur || l.cat === cur.cat), k = L.findIndex((l) => l.id === app.lesson); if (L[k + 1]) trainStart(L[k + 1].id); else go('train'); }
  function local2Start() {
    const it = app.qItem !== 'none' ? { k: app.qItem, lv: 3 } : null; // 빠른 경기에서 고른 아이템을 둘 다 들고 시작
    startMatch({ mode: 'local2', supers: ['meteor', 'thunder'], looks: ['jun', 'dre'], items: [it, it], names: [app.name || '1P', '2P'] });
  }

  function inputs() {
    const s = app.state;
    if (app.mode === 'solo' || app.mode === 'career') return [BB.Input.solo(), BB.AI.think(app.ai, s)];
    if (app.mode === 'intro') return [BB.Input.solo(), BB.Intro.bot(app.intro, s)];
    if (app.mode === 'train') return [BB.Input.solo(), BB.Train.bot(app.train, s)];
    return [BB.Input.p1(), BB.Input.p2()];
  }

  // ── 루프 ──────────────────────────────────────────
  // 다른 탭·최소화: 브라우저가 화면 갱신을 멈추면 상대 화면까지 멈추므로, 온라인 경기 중에는 작은 일꾼(Worker) 시계로 계산만 계속한다
  let bg = null;
  function bgSync() {
    const need = document.hidden && app.mode === 'online' && app.screen === 'match' && !!app.net;
    if (need && !bg) { try { bg = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),16)']))); bg.onmessage = () => { if (document.hidden && app.mode === 'online' && app.screen === 'match' && app.net) step(performance.now()); }; } catch (e) { bg = null; } }
    else if (!need && bg) { bg.terminate(); bg = null; if (app.screen === 'match') R.reset(); } // 안 보는 동안 쌓인 먼지·불꽃을 한꺼번에 보여 주지 않는다
  }
  document.addEventListener('visibilitychange', () => { BB.Input.clear(); bgSync(); }); setInterval(bgSync, 500);
  function frame(now) { requestAnimationFrame(frame); touchSync(); step(now); }
  // 터치 단추: 경기 중에만 보이고, 세로로 들면 가로로 돌리라고 알린다(혼자 하는 경기는 멈춰 둠)
  function touchSync() {
    if (!BB.touch) return;
    const up = BB.Touch.portrait, cl = document.body.classList; if (cl.contains('upright') !== up) cl.toggle('upright', up);
    if (up && app.screen === 'match' && !app.paused && app.mode !== 'online' && app.mode !== 'watch') togglePause();
    const on = app.screen === 'match' && !app.paused && !up && app.mode !== 'watch' && app.mode !== 'local2';
    BB.Touch.show(on, on ? curState() : null, app.mode === 'online' && app.cfg ? app.cfg.me : 0);
    const dm = app.screen === 'demo'; if (cl.contains('demo') !== dm) cl.toggle('demo', dm);
  }
  function step(now) {
    const dtReal = Math.min(0.1, (now - (app.last || now)) / 1000);
    app.last = now;
    if (app.screen === 'replay') { replayFrame(dtReal); return; }
    if (app.cele && (app.screen === 'ceremony' || app.screen === 'result')) { ceremonyFrame(dtReal); return; }
    if ((app.screen === 'match' || app.screen === 'demo') && app.view) { // 3D 선수가 준비될 때까지 시작을 잠깐 미룸(온라인은 두 컴퓨터가 어긋나면 안 돼서 카운트다운 동안 모습만 가림)
      const h = hold3d(dtReal), cs = curState(); app.view.hold3d = h && (app.mode !== 'online' || (!!cs && cs.phase === 'countdown'));
      if (h && app.mode !== 'online' && !app.paused) { R.draw(app.demo ? app.demo.s : cs, app.view); return; }
    }
    if (app.screen === 'demo' && BB.touch && BB.Touch.portrait) return; // '가로로 돌려 주세요'에 가려진 동안 시범이 혼자 지나가지 않게
    if (app.screen === 'demo' && app.demo) { demoFrame(dtReal); if (app.demo) { trainHud(); R.draw(app.demo.frac > 0 && !app.demo.outro ? lerpState(app.demo.prev, app.demo.s, app.demo.frac) : app.demo.s, app.view); return; } }
    if (app.screen === 'match' && !app.paused) {
      if (app.mode === 'watch') watchTick(dtReal); else app.acc += dtReal * (app.mode === 'online' && app.net ? app.net.pace() : 1);
      let n = 0;
      while (app.acc >= C.dt && n < 6) {
        if (app.mode === 'online') onlineTick();
        else {
          const ins = inputs(); app.rec.inputs.push([ins[0] | 0, ins[1] | 0]);
          if (app.train) keyLogPush(app.myKeys, ins[0] | 0, app.state.tick);
          BB.Sim.step(app.state, ins);
          R.onEvents(app.state, app.state.events);
          BB.Audio.onEvents(app.state.events);
          if (app.mstats) CR.countEvents(app.mstats, app.state.events, 0);
          if (app.train) BB.Train.update(app.train, app.state);
          if (app.intro) BB.Intro.update(app.intro, app.state);
        }
        app.acc -= C.dt; n++;
      }
      if (n === 6) app.acc = 0;
      const s = curState();
      // [버그 수정 2026-12-22] "온라인에서 지면 재대전이 안 뜸": 한쪽이 먼저 세리머니·결과로 넘어가면 입력 전송이 멈춰서, 다른 쪽은 '모든 입력 확정'을
      //  영원히 기다렸다 → 경기가 끝난 프레임까지의 상대 입력만 확정되면 결과가 바뀔 일이 없으므로 그때 넘어간다. 시간도 멈출 수 있는 경기 시계 대신 실제 시간으로 잰다
      if (s && !app.warm && app.view.use3d && app.mode !== 'train' && s.phase === 'countdown' && s.phaseT > 0.15) { const V = app.view, k = V.kits || []; // 세리머니에 쓸 그림을 미리 올려 둠
        const c0 = (i, t) => ({ look: V.looks[i], team: i, kit: k[i] || null, name: '', foe: { look: V.looks[1 - i], team: 1 - i, kit: k[1 - i] || null }, t, held: 0, slide: 0, fired: true });
        if (BB.Ceremony.has(V.looks[0])) app.warm = R.warmCeremony(c0(0, 1)); else app.warm = true; }
      const over = s && s.phase === 'over';
      app.overT = over ? (app.overT || 0) + dtReal : 0;
      const confirmed = app.mode !== 'online' || (over && app.net.S.rollbackFrom === Infinity && app.net.S.remConfirmed >= app.net.S.frame - Math.floor(s.phaseT / C.dt)); // 되감기가 남아 있으면 아직 예측한 화면이다(늦게 온 버저비터로 결과가 뒤집힐 수 있음)
      if (over && confirmed && app.mode === 'online' && app.cfg.lgSent !== true) leagueOver(s); // 주간 리그: 두 사람이 각자 결과를 보냄
      if (over && confirmed && app.mode === 'online' && app.online.ser) BB.Party.gameOver(app.online.ser, s); // 친선전·토너먼트: 이 판의 결과를 모임방에 알림
      if (over && app.overT > 0.8 && confirmed && startCeremony(s)) return;
      if (over && app.overT > 1.6 && confirmed) showResult();
      if (app.mode === 'career' && app.careerGoals && app.careerGoals.length && app.mstats) {
        const gl = CR.goalsLive(app.careerGoals, app.state), now = performance.now();
        app.goalSeen = app.goalSeen || {};
        for (const g of gl) { if (g.state === 'done' && !app.goalSeen[g.key]) app.goalSeen[g.key] = now; g.flash = g.state === 'done' ? Math.max(0, 1 - (now - app.goalSeen[g.key]) / 1600) : 0; }
        app.view.goals = gl;
      }
      if (app.intro) { app.view.coach = BB.Intro.coach(app.intro, app.state); introHud(); if (app.intro.end && app.intro.at > 1.3) firstMatch(); }
      if (app.train) { app.view.coach = BB.Train.coach(app.train, app.state); trainHud(); if (app.train.done && app.state.tick - app.train.finishedAt > 80) trainEnd(); }
    }
    const s = curState();
    if (s && app.view) { app.view.debug = app.debug; app.view.paused = app.paused; if (!bg) R.draw(s, app.view); }
    else if (!(now - app.idleAt < 30)) { app.idleAt = now; R.drawIdle(); } // 메뉴 뒤의 흐린 배경은 1초에 30번이면 충분하다(배터리와 열)
  }

  // 관전: 받은 입력으로 같은 경기를 계산. 늦게 들어왔으면 소리·효과 없이 빨리 감는다
  function watchTick(dt) {
    app.wAcc = Math.min(0.2, (app.wAcc || 0) + dt); const n = Math.floor(app.wAcc / C.dt); app.wAcc -= n * C.dt;
    const k = BB.Party.watchSteps(n);
    for (let i = 0; i < k; i++) {
      const ins = BB.Party.watchNext(); app.rec.inputs.push(ins); BB.Sim.step(app.state, ins);
      if (k <= 12) { R.onEvents(app.state, app.state.events); BB.Audio.onEvents(app.state.events); }
    }
  }

  // ── 화면 전환 ─────────────────────────────────────
  function showOnly(id) { for (const el of document.querySelectorAll('.overlay')) el.classList.toggle('hidden', el.id !== id); setTimeout(saveNotice, 0); }
  function go(id) {
    $('hlNav').classList.add('hidden'); if (app.hl && app.hl.live) { Object.assign(C, app.hl.live); app.hl.live = null; } // 하이라이트를 보다가 다른 화면으로 가도 넘기는 단추가 남지 않게
    app.screen = id; app.state = null; app.net = null; app.view = null; app.demo = null; app.cele = null;
    if (id === 'menu') refreshHome();
    if (id === 'quick') renderQuick();
    if (id === 'career') renderCareer();
    if (id === 'online') renderOnline();
    if (id === 'train') renderTrain();
    $('trainHud').classList.add('hidden'); app.train = null; app.intro = null; $('introSkip').classList.add('hidden');
    showOnly(id);
  }
  // ── 저장 알림: 깨진 기록을 고쳤거나 저장에 실패했을 때. 경기 중에는 띄우지 않고 끝난 뒤에 하나씩 보여 준다 ──
  function saveNotice() {
    if (snNow || !BB.Store.notes.length || ['match', 'demo', 'ceremony', 'replay', 'story'].includes(app.screen) || app.intro) return;
    const n = snNow = BB.Store.notes.shift(), full = n.kind === 'full';
    $('snT').textContent = full ? '⚠️ 기록을 저장하지 못했어요' : `⚠️ ${n.name} 기록이 깨져 있었어요`;
    $('snP').textContent = full ? '이 창을 닫으면 방금부터 한 것이 사라져요. 브라우저 저장 공간이 꽉 찼거나, 사생활 보호 창일 수 있어요. 창을 닫기 전에 커리어의 기록 탭에서 \'파일로 저장\'을 해 두세요.'
      : (n.all ? '읽을 수 없어서 처음부터 시작해요. ' : '읽을 수 없는 칸만 처음 값으로 되돌렸고, 나머지는 그대로예요. ') + (n.kept ? '깨진 원본은 이 브라우저에 따로 한 벌 보관했어요.' : '저장 공간이 모자라 원본을 따로 보관하지 못했어요. 지금 파일로 저장해 두세요.');
    $('snFile').classList.toggle('hidden', full); $('saveNote').classList.remove('hidden');
  }
  function saveNoticeOk() { $('saveNote').classList.add('hidden'); snNow = null; saveNotice(); }
  $('snOk').addEventListener('click', saveNoticeOk);
  $('snFile').addEventListener('click', () => { $('snFile').blur(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([snNow.raw], { type: 'text/plain' })); a.download = `후프듀얼_깨진기록_${snNow.name}_${BB.Backup.day()}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
  BB.Store.onNote = () => setTimeout(saveNotice, 0);
  function refreshHome() {
    const d = CR.load();
    const stars = Object.values(d.stars).reduce((a, b) => a + (b | 0), 0);
    { const done = BB.Train.load(); for (const [id, cats] of [['trainSub', ['basic', 'move']], ['shotSub', ['shot']]]) { const L = BB.Train.LESSONS.filter((l) => cats.indexOf(l.cat) >= 0), n = L.filter((l) => done[l.id]).length; if (n) $(id).textContent = n >= L.length ? '모두 완료! 언제든 다시 연습' : `${n}/${L.length} 완료 · 다음: ${L.find((l) => !done[l.id]).name}`; } }
    $('careerSub').textContent = d.stats.games ? `이어하기 · Lv ${d.level} · 별 ${stars} · ${CR.rankInfo(d.rank).label}` : '도장깨기 · 랭크 리그 · 매일 미션';
  }
  // 야투 기록 표: 양쪽 선수의 골밑·미들·3점 성공/시도와 전체 야투율
  function fgHTML(s) {
    const cell = (m, a) => (a ? `${m}/${a}` : '-');
    const row = (t) => { const f = s.fg[t], m = f[1] + f[3] + f[5], a = f[0] + f[2] + f[4]; return `<tr><td>${esc((app.view && app.view.names && app.view.names[t]) || (t ? '상대' : '나'))}</td><td><b>${a ? Math.round(m / a * 100) + '%' : '-'}</b> <span class="dim">${m}/${a}</span></td><td>${cell(f[1], f[0])}</td><td>${cell(f[3], f[2])}</td><td>${cell(f[5], f[4])}</td></tr>`; };
    return `<div class="fgbox"><table><tr><th></th><th>야투율</th><th>골밑</th><th>미들</th><th>3점</th></tr>${row(0)}${row(1)}</table></div>`;
  }
  // ── 승리 세리머니 ── 이긴 선수가 상대 위로 덩크하고 포즈, 진 선수는 좌절. 내가 졌으면(lost) 좌절하는 내 선수를 비춘다. 그 장면 옆에 결과 카드를 띄운다
  function startCeremony(s) {
    if (app.cele || app.celeNo || app.mode === 'train') return false;
    const me = app.mode === 'online' ? app.cfg.me : app.mode === 'local2' || app.mode === 'watch' ? s.winner : 0, look = app.view.looks[s.winner];
    if (!app.view.use3d || !BB.R3D || !BB.R3D.hero || !BB.Ceremony.has(look)) { app.celeNo = true; return false; }
    app.cele = { look, team: s.players[s.winner].team, kit: (app.view.kits || [])[s.winner] || null, lost: s.winner !== me, name: app.view.names[me], foe: { look: app.view.looks[1 - s.winner], team: s.players[1 - s.winner].team, kit: (app.view.kits || [])[1 - s.winner] || null }, t: 0, held: 0, slide: 0 };
    const pick = BB.Ceremony.choose(s); Object.assign(app.cele, { scene: pick.scene, tag: pick.tag, lostTag: pick.lost, how: pick.how }); // 경기 내용에 맞는 장면·문구
    app.screen = 'ceremony'; BB.Audio.sfx('squeak'); return true;
  }
  function ceremonyFrame(dt) {
    const c = app.cele, M = BB.Ceremony.MOVES[BB.Ceremony.key(c)];
    if (c.t < M.ti && c.t + dt >= M.ti) { c.t = M.ti; BB.Audio.sfx(c.scene === 'three' ? 'swish' : c.scene === 'ankle' ? 'steal' : 'slamHit'); if (c.scene === 'block') BB.Audio.sfx('block'); BB.Audio.sfx('cheer', true); BB.Audio.sfx(c.lost ? 'lose' : 'fanfare'); }
    else if (c.t === M.ti && c.held < BB.Ceremony.hold) c.held += dt; // '탁' 멈춤
    else c.t += dt * (c.t < M.ti && c.t > M.ti - 0.35 ? 0.55 : 1); // 꽂기 직전은 살짝 느리게
    if (app.screen === 'ceremony' && c.t < M.ti - 0.4) hlSlice(); else if (app.screen === 'ceremony' && c.t > M.ti + 0.3) hlSlice(); // 꽂는 순간에는 쉼
    if (app.screen === 'result') c.slide = Math.min(1, c.slide + dt * 3.2);
    const e = c.slide * c.slide * (3 - 2 * c.slide), q = Object.assign({}, c, { slide: e }), ok = R.drawCeremony(q, dt); c.fired = q.fired;
    if (!ok) { app.cele = null; app.celeNo = true; if (app.screen === 'ceremony') app.screen = 'match'; return; }
    if (app.screen === 'ceremony' && c.t > M.end + (c.lost ? 1.1 : 0.75)) showResult();
  }
  function skipCeremony() { const c = app.cele, M = BB.Ceremony.MOVES[BB.Ceremony.key(c)]; if (c.t < M.end) { c.t = M.end; c.held = 9; } showResult(); }
  function showResult() {
    if (app.screen === 'result') return;
    $('result').classList.toggle('win3d', !!app.cele);
    app.screen = 'result';
    const s = curState(), win = s.winner;
    // 학습형 AI: 이번 경기에서 본 내 습관과 전술 성적을 저장(다음 경기에 이어짐)
    const learned = app.ai && app.ai.prof ? (BB.AI.saveLearn(app.ai, s), BB.AI.learnInsights(app.ai.prof)) : null;
    const detail = $('resultDetail'); detail.innerHTML = '';
    const btns = { again: $('btnAgain'), menu: $('btnMenu2') };
    btns.again.disabled = false; btns.menu.classList.toggle('hidden', app.mode === 'watch' || (app.mode === 'online' && !!app.online.ser && app.online.ser.w && Math.max(app.online.ser.w[0], app.online.ser.w[1]) >= app.online.ser.need));
    if (app.mode === 'career') {
      const m = app.mstats; m.points = s.score[0]; m.allowed = s.score[1]; m.won = win === 0; m.ot = !!s.overtime;
      app.report = CR.finish(app.careerOpp, m, app.careerGoals);
      $('resultTitle').textContent = win === 0 ? '승리!' : '패배';
      detail.innerHTML = BB.Screens.careerResultHTML(app.report);
      if (app.report.rank && app.report.rank.end) setTimeout(() => { if (app.screen === 'result' && app.report && BB.Screens.seasonPop(app.report.rank)) BB.Audio.sfx(app.report.rank.end === 'up' ? 'fanfare' : app.report.rank.end === 'down' ? 'lose' : 'swish'); }, 900);
      if (app.careerOpp.kind !== 'rank') { detail.innerHTML = BB.Story.resultLine(app.careerOpp, win === 0, storyMe()) + detail.innerHTML; BB.Screens.portraits(detail); }
      app.nextPlay = app.careerOpp.kind === 'rank' ? null : CR.nextPlay(app.careerOpp.id, app.careerOpp.hard);
      // 마지막 장 관장을 처음 이기면 엔딩
      if (!app.careerOpp.hard && app.careerOpp.boss && app.careerOpp.ci === CR.CHAPTERS.length - 1 && app.report.promoted) app.nextPlay = { ending: true };
      const nb = $('btnNextStage'); nb.classList.toggle('hidden', !app.nextPlay);
      if (app.nextPlay) nb.textContent = app.nextPlay.ending ? '🏁 엔딩 보기 (Enter)' : `${BB.Story.queueFor(app.nextPlay.stage).length ? '📖' : '▶'} ${app.nextPlay.why}: ${app.nextPlay.stage.title} (Enter)`;
      btns.again.textContent = app.nextPlay ? '커리어로 (Esc)' : '커리어로 (Enter)'; btns.again.classList.toggle('primary', !app.nextPlay);
      btns.menu.textContent = app.careerOpp.kind === 'rank' ? '다음 랭크전' : '다시 도전';
    } else if (app.mode === 'watch') {
      $('btnNextStage').classList.add('hidden'); btns.again.classList.add('primary');
      const W = BB.Party.watching, w = W ? W.w.slice() : [0, 0]; w[win]++;
      $('resultTitle').textContent = `${app.view.names[win]} 승리!`;
      detail.innerHTML = W ? serHTML(W, w, app.view.names) + `<div class="dim" style="text-align:center">${Math.max(w[0], w[1]) >= W.need ? '경기가 끝났어요' : '다음 판이 시작되면 자동으로 이어서 보여요'}</div>` : '';
      btns.again.textContent = '모임방으로 (Enter)';
    } else if (app.mode === 'online' && app.online.ser) {
      $('btnNextStage').classList.add('hidden'); btns.again.classList.add('primary');
      const S = app.online.ser, me = app.cfg.me; BB.Party.gameOver(S, s);
      $('resultTitle').textContent = S.done && !S.cut ? (win === me ? '최종 승리!' : '최종 패배') : win === me ? '승리!' : '패배';
      detail.innerHTML = serHTML(S, S.w, S.names) + (S.cut ? `<div class="dim" style="text-align:center">${esc(S.cut)}. 이 판까지만 했어요</div>` : S.done ? '' : '<div class="dim" style="text-align:center">둘 다 누르면 바로, 아니면 20초 뒤에 다음 판을 시작해요</div>');
      btns.again.textContent = S.done ? '모임방으로 (Enter)' : '다음 판 (Enter)'; btns.menu.textContent = '모임방으로';
      if (!S.done && app.online.peerAgain) setTimeout(() => { if (app.screen === 'result' && app.online.peerAgain) againMsg('상대는 준비됐어요! 다음 판을 누르면 바로 시작해요'); }, 0);
    } else if (app.mode === 'online') {
      $('btnNextStage').classList.add('hidden');
      const me = app.cfg.me;
      $('resultTitle').textContent = win === me ? '승리!' : '패배';
      detail.innerHTML = `<div class="dim" style="text-align:center">상대: ${app.online.peer ? esc(app.online.peer.name) : ''} · 재대전은 둘 다 누르면 시작해요</div>`;
      btns.again.textContent = '재대전'; btns.menu.textContent = '나가기';
      // (재대전 표시는 beginOnline에서만 초기화: 상대의 '재대전'이 결과 화면보다 먼저 와도 잃지 않게)
      if (app.online.peerAgain) setTimeout(() => { if (app.screen === 'result' && app.online.peerAgain) againMsg('상대가 재대전을 원해요! 재대전을 누르면 바로 시작해요'); }, 0);
    } else {
      $('btnNextStage').classList.add('hidden'); btns.again.classList.add('primary');
      $('resultTitle').textContent = app.mode === 'local2' ? `${win === 0 ? '1P' : '2P'} 승리!` : (win === 0 ? '승리!' : '패배');
      btns.again.textContent = '다시 하기 (Enter)'; btns.menu.textContent = '나가기 (Esc)';
    }
    $('resultScore').textContent = `${s.score[0]} : ${s.score[1]}`;
    if (app.mode !== 'train' && s.fg) { const sb = detail.querySelector('.serbox'); if (sb) sb.insertAdjacentHTML('afterend', fgHTML(s)); else detail.insertAdjacentHTML('afterbegin', fgHTML(s)); } // 점수 바로 아래. (innerHTML +=는 앞서 그린 상대 얼굴 캔버스를 지워서 쓰지 않음)
    if (learned) detail.insertAdjacentHTML('beforeend', `<div class="learnbox"><b>🧠 학습형 AI가 지금까지 파악한 내 플레이</b>${learned.length ? learned.map((t) => `<div>· ${esc(t)}</div>`).join('') : '<div class="dim">아직 더 지켜보는 중이에요</div>'}</div>`);
    app.hl = app.hlRes || buildHighlights(); app.hlRes = null; app.hlGen = null;
    BB.League.show();
    $('btnLink').classList.toggle('hidden', app.mode !== 'online');
    $('btnHL').classList.toggle('hidden', !app.hl.sets.best.length);
    $('btnHL').textContent = `명장면 ${app.hl.sets.best.length} (H)`;
    $('btnHLFull').classList.toggle('hidden', !app.hl.sets.full.length);
    $('btnHLFull').textContent = `풀 하이라이트 ${app.hl.sets.full.length} (F)`;
    showOnly('result');
  }
  // 몇 판 몇 선승: 이름 사이에 지금까지 이긴 판 수
  function serHTML(S, w, names) { const dots = (n) => '●'.repeat(n) + '○'.repeat(Math.max(0, S.need - n)); return `<div class="serbox"><small>${esc(S.title || '친선전')} · ${BB.Cup.needText(S.need)}</small><div><span>${esc(names[0])}<i>${dots(w[0])}</i></span><b>${w[0]} : ${w[1]}</b><span>${esc(names[1])}<i>${dots(w[1])}</i></span></div></div>`; }
  function resultAgain() {
    if (app.mode === 'career') go('career');
    else if (app.mode === 'watch') BB.Party.leaveWatch();
    else if (app.mode === 'online' && app.online.ser && app.online.ser.done) serLeave();
    else if (app.mode === 'online') onlineAgain();
    else if (app.mode === 'local2') local2Start();
    else quickStart(app.style, app.cfg.level);
  }
  function resultOther() {
    if (app.mode === 'career') { if (app.careerOpp.kind === 'rank') rankStart(); else careerStart(app.careerOpp); }
    else if (app.mode === 'watch') BB.Party.leaveWatch();
    else if (app.mode === 'online' && app.online.ser) serLeave();
    else if (app.mode === 'online') { onlineLeave(); go('online'); }
    else go('menu');
  }
  function togglePause() {
    if (app.screen !== 'match') return;
    if (app.mode === 'career' && app.state && app.state.phase === 'over') return; // 이미 끝난 경기: 곧 결과 화면이 나온다(여기서 나가면 승리와 보상이 사라졌다)
    if (app.mode === 'watch') { BB.Party.leaveWatch(); return; }
    if (app.mode === 'online' && app.online.ser) { if (confirm('경기를 멈추고 모임방으로 돌아갈까요? (이 판은 처음부터 다시 해요)' + leagueWarn())) serLeave(); return; }
    if (app.mode === 'online') { if (confirm('온라인 경기를 나갈까요?' + leagueWarn())) { onlineLeave(); go('online'); } return; }
    app.paused = !app.paused; pauseText();
    showOnly(app.paused ? 'pause' : null);
    BB.Input.clear();
  }
  // 커리어 랭크전에서 지다가 나가거나 다시 시작하면 패배로 기록한다. 누르기 전에 알 수 있게 일시정지 화면에 적어 둔다
  const rankLosing = () => app.mode === 'career' && app.careerOpp.kind === 'rank' && !!app.state && app.state.phase !== 'over' && app.state.score[0] < app.state.score[1];
  function pauseText() {
    if (!$('pauseNote')) return; // 배포 직후 잠깐, 저장돼 있던 옛 index.html과 새 코드가 섞일 수 있다
    const L = rankLosing(), sh = L && CR.load().cons.shield > 0; $('pauseNote').classList.toggle('hidden', !L); $('btnRestart').textContent = L ? '다음 랭크전' : '다시 시작';
    if (L) $('pauseNote').textContent = `지고 있어요 (${app.state.score[0]}:${app.state.score[1]}). 나가거나 다음 랭크전으로 넘어가면 ` + (sh ? '🔰 랭크 방패 1개를 쓰고, 이 판은 없던 걸로 해요' : '이 판은 패배로 기록돼요');
  }
  // 기록했으면 true. 이 판으로 시즌이 끝났으면 커리어 화면에서 결과를 보여 준다
  function rankGiveUp(next) {
    if (!rankLosing()) return false;
    const m = app.mstats; m.points = app.state.score[0]; m.allowed = app.state.score[1]; const K = CR.giveUp(app.careerOpp, m).rank;
    if (next && !K.end) { rankStart(); return true; }
    go('career'); BB.Party.toast({ kind: 'info', once: 'rq', text: K.shielded ? '🔰 랭크 방패를 써서 이 판은 없던 걸로 했어요' : `랭크전 패배로 기록했어요 (${m.points}:${m.allowed})` });
    if (K.end) BB.Screens.seasonPop(K); return true;
  }
  // 모임방 쪽지의 '지금 입장'을 직접 누름: 지고 있던 랭크전은 패배로 기록(시간이 되어 저절로 넘어갈 때는 기록하지 않음)
  const losingNow = () => app.screen === 'match' && rankLosing();
  function rankToRoom() {
    if (!losingNow()) return; const m = app.mstats; m.points = app.state.score[0]; m.allowed = app.state.score[1]; const K = CR.giveUp(app.careerOpp, m).rank;
    BB.Party.toast({ kind: 'info', once: 'rq', ttl: 20000, text: (K.shielded ? '🔰 랭크 방패를 써서 그 판은 없던 걸로 했어요' : `랭크전 패배로 기록했어요 (${m.points}:${m.allowed})`) + (K.end && K.msg ? '. ' + K.msg : '') });
  }
  function quitMatch() {
    if (rankGiveUp(false)) return;
    if (app.mode === 'intro') go('menu'); else if (app.mode === 'career') go('career'); else if (app.mode === 'solo') go('quick'); else if (app.mode === 'train') go('train'); else go('menu');
  }

  // ── 이름 ──────────────────────────────────────────
  $('myName').value = app.name;
  $('myName').addEventListener('input', (e) => {
    app.name = cleanName(e.target.value); store('hd_name', app.name); $('frName').value = app.name;
    $('nameSaved').textContent = app.name ? '저장됨' : '';
    sendHello();
  });
  $('myName').addEventListener('change', (e) => { e.target.value = app.name; }); // 걸러진 이름을 칸에도 반영

  // ── 버튼 ──────────────────────────────────────────
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));
  $('menu').classList.toggle('first', NEWCOMER && !store('hd_intro'));
  $('goNow').addEventListener('click', introStart);
  $('introSkip').addEventListener('click', (e) => { e.currentTarget.blur(); if (app.intro) firstMatch(); });
  $('demoGo').addEventListener('click', () => { if (app.screen === 'demo') endDemo(); });
  const fullScreen = () => { const el = document.documentElement, f = el.requestFullscreen || el.webkitRequestFullscreen; if (!f) return; Promise.resolve(f.call(el)).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => { /* 아이폰은 직접 돌려야 함 */ }); };
  // [2026-12-24 갤럭시 S21 실측] 주소창·단추줄이 있으면 게임 자리가 725×224로 줄어든다 → 휴대폰은 메뉴를 누르거나 경기를 시작할 때 전체 화면으로. 직접 빠져나왔으면 다시 켜지 않는다
  let fsLeft = false, fsWas = false;
  // 확인 창이 뜨면 안드로이드 크롬은 전체 화면을 끝낸다. 직접 빠져나온 것이 아니므로 다음에 다시 켠다. 창이 떠 있는 동안 손을 떼도 조이스틱·단추가 눌린 채 남지 않게 지운다
  let askT = -1e9; const ask0 = window.confirm; window.confirm = (t) => { BB.Input.clear(); const r = ask0.call(window, t); askT = performance.now(); return r; };
  document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; if (fsWas && !on && !document.hidden && performance.now() - askT > 1000) fsLeft = true; if (on) fsLeft = false; fsWas = on; });
  autoFull = () => { if (!BB.lite || fsLeft || document.fullscreenElement || !document.fullscreenEnabled || !(navigator.userActivation && navigator.userActivation.isActive)) return; fullScreen(); };
  $('menu').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.id !== 'btnFull') autoFull(); });
  $('btnFull').addEventListener('click', fullScreen); $('btnTurn').addEventListener('click', fullScreen);
  if (!document.fullscreenEnabled && !document.webkitFullscreenEnabled) { $('btnFull').classList.add('hidden'); $('btnTurn').classList.add('hidden'); }
  $('goCareer').addEventListener('click', () => go('career'));
  $('goQuick').addEventListener('click', () => go('quick'));
  $('goOnline').addEventListener('click', () => go('online'));
  $('btnLocal2').addEventListener('click', local2Start);
  $('goTrain').addEventListener('click', () => { app.trainCat = 'basic'; go('train'); });
  $('goShot').addEventListener('click', () => { app.trainCat = 'shot'; go('train'); });
  // 패치 공고: 처음 한 번 자동으로, 이후엔 버튼으로
  $('btnPatch').addEventListener('click', () => { BB.Patch.show(); $('pnNew').textContent = ''; });
  $('pnClose').addEventListener('click', () => BB.Patch.hide());
  $('pnShot').addEventListener('click', () => { BB.Patch.hide(); app.trainCat = 'shot'; go('train'); });
  if (BB.Patch.unseen() && !NEWCOMER) { // 처음 온 사람에게는 소식을 띄우지 않는다(다음에 다시 왔을 때부터)
    $('pnNew').textContent = 'NEW'; setTimeout(() => { if (app.screen === 'menu') { BB.Patch.show(true); $('pnNew').textContent = ''; } }, 2000); }
  $('btnTrainNext').addEventListener('click', trainNext);
  $('btnTrainAgain').addEventListener('click', () => trainStart(app.lesson, true));
  $('btnTrainList').addEventListener('click', () => go('train'));
  document.querySelectorAll('[data-style]').forEach((b) => b.addEventListener('click', () => quickStart(b.dataset.style)));
  $('btnResume').addEventListener('click', togglePause);
  $('btnRestart').addEventListener('click', () => { if (app.mode === 'train') trainStart(app.lesson, true); else if (app.mode === 'career') { if (!rankGiveUp(true)) careerStart(app.careerOpp); } else if (app.mode === 'local2') local2Start(); else if (app.mode === 'intro') introStart(); else quickStart(app.style, app.cfg.level); });
  $('btnMenu').addEventListener('click', quitMatch);
  $('btnAgain').addEventListener('click', resultAgain);
  function goNextPlay() { const n = app.nextPlay; if (!n) return; if (n.ending) playStory(['out:world'], () => { BB.Screens.cv.tab = 'story'; go('career'); }); else careerStart(n.stage); }
  $('btnNextStage').addEventListener('click', goNextPlay);
  $('btnMenu2').addEventListener('click', resultOther);
  $('btnHL').addEventListener('click', () => playHighlights('best'));
  $('btnHLFull').addEventListener('click', () => playHighlights('full'));

  // ── 하이라이트 ────────────────────────────────────
  // 경기는 결정적이라, 시작 설정과 매 프레임 입력만 있으면 어느 장면이든 다시 계산해 그대로 재생할 수 있다.
  function matchInputs() {
    if (app.mode === 'online' && app.net) {
      const S = app.net.S, out = [];
      for (let f = 0; f < S.frame; f++) out.push([S.inp[0][f] | 0, S.inp[1][f] | 0]);
      return out;
    }
    return app.rec ? app.rec.inputs : [];
  }
  // 하이라이트 고르기는 경기 전체를 다시 계산해서 0.1초 넘게 걸린다 → 세리머니가 나오는 동안 조금씩 나눠 계산(한 번에 다 하면 결과 카드가 뜰 때 끊김)
  function buildHighlights() { const it = app.hlGen || highlightSteps(); app.hlGen = null; let r; do r = it.next(); while (!r.done); return r.value; }
  function hlSlice() { if (!app.hlGen) app.hlGen = highlightSteps(); if (app.hlRes) return; const t = performance.now(); let r; do r = app.hlGen.next(); while (!r.done && performance.now() - t < 2.5); if (r.done) app.hlRes = r.value; }
  function* highlightSteps() {
    const inputs = matchInputs();
    // 경기 도중에 F3으로 값을 바꿨으면 똑같이 다시 계산할 수 없다(없던 장면이 나온다)
    if (!app.rec || !inputs.length || app.rec.tuned) return { clips: [], full: [], sets: { best: [], full: [] }, inputs };
    const s = BB.Sim.createMatch(JSON.parse(JSON.stringify(app.rec.setup)));
    const cand = [];
    const me = app.mode === 'online' ? app.cfg.me : app.mode === 'local2' || app.mode === 'watch' ? -1 : 0; // 2인용·관전은 어느 쪽 편도 들지 않는다
    const who = (t) => app.view.names[t];
    for (let f = 0; f < inputs.length; f++) {
      BB.Sim.step(s, inputs[f]); if (f % 40 === 39) yield;
      for (const e of s.events) {
        let label = null, w = 0, team = -1;
        if (e.type === 'score') {
          team = e.team;
          if (e.super) { label = e.pts === 3 ? '무지개 3점' : '특수기 덩크'; w = 10; }
          else if (e.dunk) { label = '덩크'; w = 7; }
          else if (e.pts === 3) { label = '3점 슛'; w = 7; }
          else { label = '2점 슛'; w = 2; }
          if (s.overtime) { label = '연장 결승골 · ' + label; w += 5; }
          else if (s.clock <= 0.02) { label = '버저비터 · ' + label; w += 5; } // 시간이 끝난 뒤 들어간 슛
        } else if (e.type === 'block') { team = s.players[e.who].team; label = '블록'; w = 6; }
        else if (e.type === 'steal') { team = s.players[e.who].team; label = '스틸'; w = 4; }
        else if (e.type === 'zap') { team = s.players[e.by].team; label = '번개 감전'; w = 5; }
        else if (e.type === 'frozen') { team = s.players[e.by].team; label = '얼음 땡'; w = 5; }
        else if (e.type === 'ankle') { team = s.players[e.by].team; label = '스틸 피하기'; w = 5; }
        else if (e.type === 'broke') { team = s.players[e.by].team; label = e.euro ? '유로 스텝' : '발목 브레이커'; w = 5; }
        else if (e.type === 'blown') { team = s.players[e.by].team; label = '회오리 스핀'; w = 6; }
        else if (e.type === 'magnet' && e.from === 1 - e.who) { team = s.players[e.who].team; label = '자석 강탈'; w = 6; }
        else if (e.type === 'putback') { team = s.players[e.who].team; label = '풋백'; w = 4; }
        if (label) cand.push({ f, team, kind: label, label: who(team) + ' · ' + label, w: w + (team === me ? 2 : 0) });
      }
    }
    cand.sort((a, b) => b.w - a.w || a.f - b.f);
    const pick = [];
    // 같은 종류 장면만 몰리지 않게: 이미 고른 종류는 점수를 깎고 다시 고름
    const pool = cand.slice();
    while (pick.length < 5 && pool.length) {
      for (const c of pool) c.adj = c.w - 4 * pick.filter((p) => p.kind === c.kind).length;
      pool.sort((a, b) => b.adj - a.adj || a.f - b.f);
      const c = pool.shift();
      if (pick.every((p) => Math.abs(p.f - c.f) > 210)) pick.push(c);
    }
    pick.sort((a, b) => a.f - b.f);
    const best = pick.map((c) => ({ label: c.label, at: c.f, slowAt: [c.f], start: Math.max(0, c.f - 150), end: Math.min(inputs.length, c.f + 70) }));
    // 풀 하이라이트: 모든 득점·블록·스틸 등을 시간 순서로. 가까운 장면은 한 클립으로 묶고, 큰 장면만 슬로모션
    const full = [];
    for (const c of cand.slice().sort((a, b) => a.f - b.f)) {
      const last = full[full.length - 1];
      if (last && c.f - 110 <= last.end) { last.end = Math.min(inputs.length, c.f + 50); last.label += ' → ' + (c.team === last.team ? c.kind : c.label); last.team = c.team; /* 다른 사람의 장면이면 이름도 적는다 */ if (c.w >= 7) last.slowAt.push(c.f); }
      else full.push({ team: c.team, label: c.label, at: c.f, slowAt: c.w >= 7 ? [c.f] : [], start: Math.max(0, c.f - 110), end: Math.min(inputs.length, c.f + 50) });
    }
    return { inputs, clips: best, full, sets: { best, full } };
  }
  function playHighlights(kind) {
    if (!app.hl) return;
    app.hl.kind = kind || 'best';
    app.hl.clips = app.hl.sets[app.hl.kind];
    if (!app.hl.clips.length) return;
    app.hl.live = Object.assign({}, C); if (app.rec && app.rec.conf) Object.assign(C, app.rec.conf); // 경기 때와 같은 값으로 다시 보여 주고, 끝나면 지금 값으로 되돌린다
    app.hl.idx = -1; app.screen = 'replay'; showOnly(null);
    app.view.keys = null;
    $('hlDots').innerHTML = app.hl.clips.map((c, k) => `<button data-hl="${k}" title="${k + 1}. ${esc(c.label)}"></button>`).join('');
    document.querySelectorAll('[data-hl]').forEach((b) => b.addEventListener('click', () => { b.blur(); goClip(+b.dataset.hl); }));
    $('hlNav').classList.remove('hidden');
    nextClip();
  }
  // [사용자 요청 2026-12-22] 하이라이트를 장면별로 앞뒤로 넘겨 보기: ◀ ▶ 버튼, 아래 점, ←/→, 밀기
  function nextClip() { goClip(app.hl.idx + 1); }
  function prevClip() { goClip(Math.max(0, app.hl.idx - 1)); }
  function goClip(k) {
    const H = app.hl; H.idx = k;
    if (H.idx >= H.clips.length) { endHighlights(); return; }
    $('hlPrev').disabled = k === 0;
    $('hlNext').textContent = k === H.clips.length - 1 ? '✓' : '▶'; $('hlNext').title = k === H.clips.length - 1 ? '끝내기 (→)' : '다음 장면 (→)';
    document.querySelectorAll('[data-hl]').forEach((b, i) => { b.classList.toggle('on', i === k); b.classList.toggle('seen', i < k); });
    const c = H.clips[H.idx];
    const s = BB.Sim.createMatch(JSON.parse(JSON.stringify(app.rec.setup)));
    for (let f = 0; f < c.start; f++) BB.Sim.step(s, H.inputs[f]);
    R.reset();
    H.cur = s; H.prev = JSON.parse(JSON.stringify(s)); H.f = c.start; H.frac = 0;
  }
  function endHighlights() {
    app.screen = 'result'; app.view.replay = null; R.reset(); $('hlNav').classList.add('hidden'); if (app.hl && app.hl.live) { Object.assign(C, app.hl.live); app.hl.live = null; }
    showOnly('result');
    if (app.mode === 'online' && O.peerAgain && !O.mineAgain) againMsg(O.ser ? '상대는 준비됐어요! 다음 판을 누르면 바로 시작해요' : '상대가 재대전을 원해요! 재대전을 누르면 바로 시작해요'); // 보는 동안 온 것
  }
  function lerpState(a, b, t) {
    const o = JSON.parse(JSON.stringify(b));
    for (let i = 0; i < 2; i++) { o.players[i].x = a.players[i].x + (b.players[i].x - a.players[i].x) * t; o.players[i].y = a.players[i].y + (b.players[i].y - a.players[i].y) * t; }
    o.ball.x = a.ball.x + (b.ball.x - a.ball.x) * t; o.ball.y = a.ball.y + (b.ball.y - a.ball.y) * t;
    return o;
  }
  function replayFrame(dtReal) {
    const H = app.hl, c = H.clips[H.idx];
    const slow = c.slowAt.some((t) => H.f >= t - 36 && H.f <= t + 30); // 결정적 순간 앞뒤는 슬로모션
    H.frac += dtReal * 60 * (slow ? 0.3 : 1);
    while (H.frac >= 1) {
      H.frac -= 1;
      if (H.f >= c.end) { nextClip(); return; }
      H.prev = JSON.parse(JSON.stringify(H.cur));
      BB.Sim.step(H.cur, H.inputs[H.f]); H.f++;
      R.onEvents(H.cur, H.cur.events); BB.Audio.onEvents(H.cur.events);
    }
    app.view.replay = { label: c.label, idx: H.idx, n: H.clips.length, slow, prog: (H.f - c.start) / (c.end - c.start), kind: H.kind === 'full' ? '풀 하이라이트' : '명장면' };
    app.view.paused = false;
    R.draw(lerpState(H.prev, H.cur, H.frac), app.view);
  }
  // 화면을 클릭하면 다음(왼쪽 1/4은 이전), 왼쪽·오른쪽으로 밀면 다음·이전
  //  톡 누르기는 click에서 처리한다: 손을 떼는 순간(pointerup) 결과 화면을 띄우면, 뒤이어 오는 click이 그 자리의 단추를 누를 수 있다
  let hlDown = null, hlTap = null;
  const hlClick = () => { if (hlTap === null) return; const r = canvas.getBoundingClientRect(), x = hlTap; hlTap = null; if (x < r.left + r.width * 0.25) prevClip(); else nextClip(); };
  canvas.addEventListener('pointerdown', (e) => { hlDown = app.screen === 'replay' ? e.clientX : null; });
  canvas.addEventListener('click', () => { if (app.screen === 'ceremony') skipCeremony(); else if (app.screen === 'demo') demoSkip(); else if (app.screen === 'replay') hlClick(); });
  window.addEventListener('pointerup', (e) => {
    if (hlDown === null || app.screen !== 'replay') { hlDown = null; return; }
    const dx = e.clientX - hlDown; hlDown = null; hlTap = Math.abs(dx) > 40 ? null : e.clientX;
    if (hlTap === null) { if (dx < 0) nextClip(); else prevClip(); }
  });
  for (const [id, fn] of [['hlPrev', prevClip], ['hlNext', nextClip], ['hlClose', endHighlights]]) $(id).addEventListener('click', () => { $(id).blur(); if (app.screen === 'replay') fn(); });

  window.addEventListener('keydown', (e) => {
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range') return; // 글자 입력 칸에서만 단축키를 끈다
    if (e.repeat && ['Enter', 'Escape', 'Space', 'KeyP', 'KeyH', 'KeyF', 'KeyM', 'KeyR', 'F2', 'F3'].includes(e.code)) { e.preventDefault(); return; } // 누르고 있기: 한 번만(일시정지가 깜빡이거나 결과 화면을 지나쳐 버리지 않게)
    const wantFile = snNow && document.activeElement === $('snFile') && e.code !== 'Escape'; // Tab으로 '파일로 저장'을 골랐으면 그 단추가 눌리게 둔다
    if (snNow && !BB.Screens.seasonPopOpen()) { if (!e.repeat && !wantFile && ['Enter', 'Escape', 'Space'].includes(e.code)) { saveNoticeOk(); e.preventDefault(); } return; } // 시즌 결과가 함께 뜨면 그쪽이 위에 있으니 먼저 닫는다
    if (BB.Screens.seasonPopOpen()) { if (e.code === 'Enter' || e.code === 'Escape' || e.code === 'Space') { BB.Screens.seasonPopHide(); e.preventDefault(); } return; }
    if (app.screen === 'story') { BB.Story.key(e); return; }
    if (app.screen === 'ceremony') { if (!e.repeat && ['Enter', 'Space', 'Escape'].includes(e.code)) { skipCeremony(); e.preventDefault(); } return; }
    if (app.screen === 'replay') {
      if (e.code === 'Escape') { endHighlights(); e.preventDefault(); }
      else if (e.code === 'ArrowLeft') { if (!e.repeat) prevClip(); e.preventDefault(); }
      else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight') { if (!e.repeat) nextClip(); e.preventDefault(); }
      return;
    }
    if (e.code === 'Enter' && app.screen === 'match' && app.intro && !app.paused && !e.repeat) { firstMatch(); e.preventDefault(); return; }
    if (e.code === 'KeyH' && app.screen === 'result' && app.hl) { playHighlights('best'); return; }
    if (e.code === 'KeyF' && app.screen === 'result' && app.hl) { playHighlights('full'); return; }
    // 결과 화면 Esc = 나가기(커리어는 커리어 화면으로)
    if (e.code === 'Escape' || e.code === 'KeyP') { if (app.screen === 'match') togglePause(); else if (app.screen === 'result' && app.mode !== 'online') { if (app.mode === 'career') resultAgain(); else resultOther(); } }
    if (e.code === 'F2') { e.preventDefault(); app.debug = !app.debug; }
    if (e.code === 'F3') { e.preventDefault(); $('tuning').classList.toggle('hidden'); }
    if (e.code === 'KeyM') { BB.Audio.toggle(); $('btnSound').classList.toggle('off', BB.Audio.muted); }
    if (e.code === 'Enter' && app.screen === 'result' && (app.mode !== 'online' || app.online.ser) && !$('btnAgain').disabled) { if (app.mode === 'career' && app.nextPlay) goNextPlay(); else resultAgain(); }
    if (BB.Patch && BB.Patch.isOpen()) { if (e.code === 'Enter' || e.code === 'Escape' || e.code === 'Space') { BB.Patch.hide(); e.preventDefault(); } return; }
    if (app.screen === 'demo') { if (e.code === 'Space') { if (!e.repeat) demoSkip(); e.preventDefault(); } else if (e.code === 'Enter') { endDemo(); e.preventDefault(); } else if (e.code === 'KeyR') demoRestart(); else if (e.code === 'Escape') go('train'); return; }
    if (app.screen === 'match' && app.mode === 'train' && e.code === 'KeyR' && !app.paused) startDemo();
    if (app.screen === 'trainEnd') { if (e.code === 'Enter') trainNext(); else if (e.code === 'Escape') go('train'); }
  });
  $('btnPause').addEventListener('click', (e) => { e.currentTarget.blur(); togglePause(); });
  $('btn3d').classList.toggle('off', !app.use3d);
  $('btn3d').addEventListener('click', (e) => {
    e.currentTarget.blur(); app.use3d = !app.use3d; BB.use3d = app.use3d; store('hd_3d', app.use3d ? '1' : '0');
    if (app.use3d) load3d();
    if (app.view) app.view.use3d = app.use3d;
    e.currentTarget.classList.toggle('off', !app.use3d);
    refreshPortraits();
  });
  $('btnSound').addEventListener('click', (e) => { e.currentTarget.blur(); BB.Audio.toggle(); e.currentTarget.classList.toggle('off', BB.Audio.muted); });

  // ── 빠른 경기 화면 ────────────────────────────────
  function renderQuick() {
    const d = CR.load();
    const ch = d.chars.indexOf(store('hd_char')) >= 0 ? store('hd_char') : d.char;
    const sp = d.supers.indexOf(store('hd_super')) >= 0 ? store('hd_super') : d.superKind;
    BB.Screens.charPicker($('charRow'), { selected: ch, onPick: (k) => { store('hd_char', k); renderQuick(); } });
    BB.Screens.superPicker($('superRow'), { selected: sp, onPick: (k) => { store('hd_super', k); renderQuick(); } });
    BB.Screens.kitPicker($('kitRow'), { selected: quickKit(), onPick: (k) => { store('hd_kit', k); renderQuick(); } });
    itemPicker($('qItemRow'), app.qItem, (k) => { app.qItem = k; store('hd_qitem', k); renderQuick(); });
    document.querySelectorAll('[data-level]').forEach((b) => b.classList.toggle('on', b.dataset.level === app.level));
    const lb = $('learnPanel');
    if (app.level === 'genius') {
      const p = BB.AI.loadLearn(), ins = BB.AI.learnInsights(p);
      lb.classList.remove('hidden');
      lb.innerHTML = `<b>🧠 학습형</b> 전설급 실력에, 경기마다 내 습관(슛 위치·페이크·스틸·점프 반응)과 어떤 전술이 나한테 통했는지를 기억해 다음 경기에 써요. 학습한 경기 ${Math.round(p.games)}판` +
        (ins.length ? ins.map((t) => `<div>· ${esc(t)}</div>`).join('') : '<div class="dim">아직 기록이 없어요. 몇 판 해 보세요!</div>') + `<button class="mini" id="btnLearnReset">학습 기록 지우기</button>`;
      $('btnLearnReset').addEventListener('click', () => { if (confirm('학습형 AI가 기억한 내 플레이 기록을 지울까요?')) { BB.AI.resetLearn(); renderQuick(); } });
    } else lb.classList.add('hidden');
  }
  document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => { app.level = b.dataset.level; store('hd_level', app.level); renderQuick(); }));

  // 친선전 아이템 고르기(모두 사용 가능)
  function itemPicker(box, sel, onPick) {
    box.innerHTML = `<button class="kit ${sel === 'none' ? 'on' : ''}" data-it="none">없음</button>` + ITEM_KEYS.map((k) => `<button class="kit ${sel === k ? 'on' : ''}" data-it="${k}" title="${esc(BB.ITEMS[k].desc)}">${BB.ITEMS[k].icon} ${esc(BB.ITEMS[k].name)}</button>`).join('');
    box.querySelectorAll('[data-it]').forEach((b) => b.addEventListener('click', () => onPick(b.dataset.it)));
    // [사용자 피드백] "아이템이 뭔지 모르겠음" → 고른 아이템의 역할·효과를 바로 아래에 글로 보여 줌
    let help = box.nextElementSibling;
    if (!help || !help.classList.contains('itemhelp')) { help = document.createElement('div'); help.className = 'itemhelp'; box.after(help); }
    const I = BB.ITEMS[sel];
    help.innerHTML = '<b>아이템이란?</b> 경기 중 <kbd>C</kbd>' + (BB.touch ? '으로' : '로') + ' 쓰는 한 번짜리 기술이에요. 내 이름표 옆 원이 다 차서 초록으로 깜빡이면 쓸 수 있고, 쓰고 나면 다시 차요. 지고 있으면 더 빨리 차요(3점 차 ×1.4, 6점 차 ×1.8).' +
      (I ? `<div class="ih-sel">${I.icon} <b>${esc(I.name)}</b> <span class="ih-type">${esc(I.type)}</span> — ${esc(I.desc)} <span class="dim">(다시 차는 데 ${I.rc[2]}초)</span></div>` : '<div class="ih-sel dim">아이템 없이 경기해요.</div>');
  }
  // ── 커리어 화면 ───────────────────────────────────
  function renderCareer() { BB.Screens.careerRender({ startStage: careerStart, startRank: rankStart, playScene: (ids) => playStory(ids, () => go('career')) }); }
  BB.Screens._rerender = renderCareer;

  // ── 온라인 ────────────────────────────────────────
  const O = app.online;
  function netStatus(text, kind) { const el = $('netStatus'); el.textContent = text; el.className = 'netstatus ' + (kind || ''); }
  function renderOnline() {
    BB.Screens.charPicker($('oCharRow'), { all: true, selected: app.oChar, onPick: (k) => { app.oChar = k; store('hd_ochar', k); renderOnline(); sendHello(); } });
    BB.Screens.superPicker($('oSuperRow'), { all: true, selected: app.oSuper, onPick: (k) => { app.oSuper = k; store('hd_osuper', k); renderOnline(); sendHello(); } });
    BB.Screens.kitPicker($('oKitRow'), { all: true, selected: app.oKit, onPick: (k) => { app.oKit = k; store('hd_okit', k); renderOnline(); sendHello(); } });
    itemPicker($('oItemRow'), app.oItem, (k) => { app.oItem = k; store('hd_oitem', k); renderOnline(); sendHello(); });
    const pb = $('peerBox');
    if (O.peer) { pb.classList.remove('hidden'); pb.innerHTML = `상대: <b>${esc(O.peer.name)}</b> · ${R.CHARS[O.peer.char].name} · 특수기 ${BB.SUPERS[O.peer.super].name}${BB.Online.role === 'host' ? ' · <b style="color:#ffd23f">곧 시작해요…</b>' : ' · 방장이 시작하기를 기다리는 중'}`; }
    else pb.classList.add('hidden');
    BB.Party.render();
  }
  // 연결이 끊겨도 경기 상태는 두 컴퓨터에 그대로 있다 → 다시 붙으면 서로 못 받은 입력만 채워 받고 그 순간부터 이어 한다
  // 경기마다 연결 상태를 재 둔다: 결과 화면의 '연결 기록 복사'(핑·끊긴 횟수·되감은 정도). 이름·방 코드·주소는 담지 않는다
  const freshLink = () => ({ ping: [], lost: 0, lostMs: 0, lostAt: 0, path: '' });
  function linkReport() {
    const L = O.link || freshLink(), S = app.net && app.net.S, p = L.ping.slice().sort((a, b) => a - b), q = (k) => (p.length ? Math.round(p[Math.min(p.length - 1, Math.floor(p.length * k))]) + 'ms' : '-');
    const sec = S ? S.frame / 60 : 0, pc = (v) => (S && S.ticks ? (v / S.ticks * 100).toFixed(1) : '0') + '%', ver = (document.querySelector('script[src*="main.js"]') || { src: '' }).src.split('v=')[1] || '?';
    const net = navigator.connection && navigator.connection.type ? { wifi: '와이파이', cellular: '휴대폰 데이터', ethernet: '유선' }[navigator.connection.type] : '';
    return ['[후프 듀얼 연결 기록]', `버전 v${ver} · 온라인 규칙 ${NET_V} · ${BB.lite ? '휴대폰' : BB.touch ? '태블릿' : '컴퓨터'}${net ? ' · ' + net : ''}`, `경기 ${Math.floor(Math.round(sec) / 60)}분 ${Math.round(sec) % 60}초 · 연결 방식: ${L.path || '모름'}`,
      `핑: 보통 ${q(0.5)} · 가장 짧음 ${q(0)} · 느릴 때 ${q(0.95)} · 가장 김 ${q(1)} (${p.length}번 잼)`,
      `끊김: ${L.lost}번${L.lost ? ` · 다시 잇는 데 모두 ${((L.lostMs + (L.lostAt ? performance.now() - L.lostAt : 0)) / 1000).toFixed(1)}초` : ''}`,
      S ? `되감기: ${S.rollbacks}번 · 한 번에 평균 ${(S.rolled / Math.max(1, S.rollbacks)).toFixed(1)}프레임 · 최대 ${S.maxRollback}프레임 · 입력 지연 ${S.delay}프레임` : '', S ? `기다리느라 멈춤: ${pc(S.stalls)} · 두 화면 일치: ${S.desync == null ? '예' : '아니요(프레임 ' + S.desync + ')'}` : ''].filter(Boolean).join('\n');
  }
  $('btnLink').addEventListener('click', async () => {
    const t = linkReport(), b = $('btnLink'); let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch (e) { /* 아래에서 직접 보여 줌 */ }
    if (ok) { b.textContent = '✓ 복사했어요'; setTimeout(() => { b.textContent = '📋 연결 기록 복사'; }, 2000); return; }
    let x = $('linkText'); if (!x) { x = document.createElement('textarea'); x.id = 'linkText'; x.readOnly = true; x.rows = 6; x.style.cssText = 'width:100%;font-size:12px;margin-top:6px;user-select:text;-webkit-user-select:text'; $('resultDetail').appendChild(x); } x.value = t; x.select();
  });
  const askMissing = (r) => { if (app.net && app.cfg) BB.Online.send({ t: 'rs', s: app.cfg.seed >>> 0, f: app.net.S.remConfirmed + 1, r }); };
  const callbacks = {
    onStatus: netStatus,
    onFail: (kind, title, fix, more) => { netStatus('', 'err'); $('netStatus').innerHTML = `<b>${esc(title)}</b>${more ? ` <small>(${esc(more)})</small>` : ''}<div class="netfix">👉 ${esc(fix)}</div>`; $('netStatus').dataset.fail = kind; if (O.ser) BB.Party.toast({ kind: 'info', once: 'fail', ttl: kind === 'version' ? 20000 : 5000, text: kind === 'version' ? `${more || title}. ${/^상대/.test(more || '') ? '상대가 ' : ''}창을 닫지 말고 새로고침하면 이 방으로 돌아와서 이어 할 수 있어요` : title + ' ' + fix }); },
    onPing: (ms) => { if (O.link && app.screen === 'match') { O.link.ping.push(ms); if (!O.link.path) { O.link.path = '…'; BB.Online.path().then((p) => { O.link.path = p; }); } } },
    canResume: () => app.mode === 'online' && !!app.net && O.phase === 'match' && !(O.ser && O.ser.done) && ['match', 'ceremony', 'result', 'replay'].includes(app.screen),
    onLost: () => { O.lost = true; BB.League.lost(); if (O.link) { O.link.lost++; O.link.lostAt = performance.now(); } if (app.screen === 'result') againMsg('연결이 끊겨서 다시 연결하는 중…'); },
    onReopen: () => askMissing(0),
    onResumed: () => { O.lost = false; BB.League.back(); if (O.link && O.link.lostAt) { O.link.lostMs += performance.now() - O.link.lostAt; O.link.lostAt = 0; } askMissing(0); if (O.mineAgain) sendAgain(); if (app.screen === 'result') againMsg(O.mineAgain ? '상대를 기다리는 중…' : '다시 연결됐어요!'); BB.Party.toast({ kind: 'info', once: 'net', text: '다시 연결됐어요. 이어서 해요!' }); },
    onCode: (code) => { $('roomBox').classList.remove('hidden'); $('roomCode').textContent = code; netStatus('친구를 기다리는 중 · 코드나 링크를 보내세요', 'wait'); },
    onOpen: (role) => { O.phase = 'lobby'; O.me = role === 'host' ? 0 : 1; netStatus(role === 'host' ? '친구가 들어왔어요!' : '방에 들어왔어요!', 'ok'); sendHello(); },
    onMsg: onNetMsg,
    onClose: (reason) => {
      O.lost = false; leagueGone('left');
      if (O.ser) { if (!O.ser.done) BB.Party.dropped(reason); return; } // 모임방 경기: 방으로 돌아감(끝난 뒤 상대가 먼저 나간 건 그대로 둠)
      // [버그 수정 2026-12-31] 전에는 지난 경기의 점수와 단추가 그대로 남거나, 나갈 단추가 숨어 있어 갇혔다. 막 끝난 경기의 승패도 '연결 끊김'이 덮어썼다
      const st = app.net && app.net.state, ended = !!st && st.phase === 'over';
      if (app.screen === 'replay') endHighlights();
      if (app.screen === 'ceremony' || (app.screen === 'match' && ended)) showResult(); // 끝난 경기는 결과를 그대로 보여 준다
      O.peer = null;
      if (app.screen === 'match' || app.screen === 'result') {
        if (app.screen === 'match') {
          app.screen = 'result'; $('result').classList.remove('win3d'); showOnly('result');
          $('resultTitle').textContent = '연결 끊김'; $('resultDetail').innerHTML = ''; $('resultScore').textContent = st ? `${st.score[0]} : ${st.score[1]}` : '';
          for (const id of ['btnNextStage', 'btnHL', 'btnHLFull']) $(id).classList.add('hidden');
          app.hl = null; $('btnAgain').textContent = '재대전'; $('btnLink').classList.remove('hidden');
        }
        O.mineAgain = O.peerAgain = false; againMsg(reason);
        $('btnAgain').disabled = true; $('btnMenu2').textContent = '나가기'; $('btnMenu2').classList.remove('hidden'); BB.League.show();
      } else { netStatus(reason, 'err'); renderOnline(); }
      O.phase = 'idle';
    },
  };
  // v3: 특수기·선수가 늘어남(v2와는 같이 못 함 — 모르는 특수기를 다르게 계산해 어긋남)
  function sendHello() { if (BB.Online.connected) BB.Online.send({ t: 'hello', v: NET_V, char: app.oChar, super: app.oSuper, kit: app.oKit, item: app.oItem, name: app.name, lg: BB.League.id || undefined }); }
  // v6: 속도 맞춤 방식이 바뀜(옛 버전과 섞이면 한쪽만 느려짐)
  function onNetMsg(m) {
    if (m.t === 'full') { netStatus('그 방은 이미 두 명이 있어요', 'err'); BB.Online.leave(); return; }
    if (m.t === 'hello') {
      if (m.v !== NET_V) { BB.Online.fail('version', +m.v > NET_V ? '내 게임이 옛 버전이에요' : '상대 게임이 옛 버전이에요'); return; }
      O.peer = { char: R.CHARS[m.char] ? m.char : 'jun', super: BB.SUPERS[m.super] ? m.super : 'meteor', kit: R.KITS[m.kit] ? m.kit : 'classic', item: BB.ITEMS[m.item] ? m.item : 'none', name: cleanName(m.name) || '친구', lg: /^[0-9a-f]{20}$/.test(m.lg) ? m.lg : '' };
      renderOnline();
      if (BB.Online.role === 'host' && O.phase === 'lobby') { O.phase = 'starting'; setTimeout(hostStart, 1500); } // 잠깐 기다려 지연(RTT) 측정
      return;
    }
    // [버그 수정] 시작 신호는 방장만 보낼 수 있고, 인사(hello)를 받은 뒤에만 받는다
    if (m.t === 'start') { if (BB.Online.role === 'guest' && O.peer && Number.isFinite(m.seed) && Array.isArray(m.supers) && Array.isArray(m.looks)) beginOnline(m); return; }
    if (m.t === 'again') { if (m.s !== undefined && app.cfg && m.s !== app.cfg.seed >>> 0) return; /* 지난 판에 대한 재대전 요청이 늦게 온 것 */ O.peerAgain = true; if (BB.Online.role === 'host' && O.mineAgain) hostStart(); else if (app.screen === 'result') againMsg(O.ser ? '상대는 준비됐어요! 다음 판을 누르면 바로 시작해요' : '상대가 재대전을 원해요! 재대전을 누르면 바로 시작해요'); return; }
    if (m.t === 'rs') { // 다시 연결된 상대가 못 받은 입력을 달라고 함
      if (app.net && app.cfg && m.s === app.cfg.seed >>> 0) { const h = app.net.history(m.f); if (h.length) BB.Online.send({ t: 'n', m: h }); if (!m.r) askMissing(1); }
      else if (BB.Online.role === 'host' && O.lastStart) BB.Online.send(O.lastStart); // 끊긴 사이 새 판이 시작됨 → 시작 신호를 다시 보냄
      return;
    }
    if (m.t === 'n' && app.net && Array.isArray(m.m)) { for (const x of m.m) app.net.receive(x); }
  }
  function hostStart() {
    if (!BB.Online.connected || !O.peer) return;
    const rtt = BB.Online.rtt || 80;
    const delay = Math.max(2, Math.min(6, Math.round(rtt / 2 / (1000 / 60)) + 2));
    const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    const it = (k) => (BB.ITEMS[k] ? { k, lv: 3 } : null); // 온라인(친선전)은 모든 아이템 Lv3로 공평하게
    const m = { t: 'start', seed, delay, supers: [app.oSuper, O.peer.super], kits: [app.oKit, O.peer.kit], items: [it(app.oItem), it(O.peer.item)], arena: ARENA_KEYS[seed % ARENA_KEYS.length], looks: [app.oChar, O.peer.char === app.oChar ? (app.oChar === 'dre' ? 'jun' : 'dre') : O.peer.char] };
    O.lastStart = m; BB.Online.send(m); beginOnline(m);
  }
  function beginOnline(m) {
    if (O.phase === 'match' && app.mode === 'online' && app.net && app.cfg && app.cfg.seed === m.seed >>> 0) return; // 다시 받은 같은 시작 신호
    O.mineAgain = false; O.peerAgain = false; O.phase = 'match'; O.stallT = 0; O.lost = false; O.link = freshLink();
    startMatch({ mode: 'online', me: O.me, seed: m.seed >>> 0, delay: Math.max(2, Math.min(8, Math.round(m.delay) || 3)), supers: m.supers, looks: m.looks, kits: m.kits, arena: BB.ARENAS[m.arena] ? m.arena : 'dusk',
      items: Array.isArray(m.items) ? m.items.map((x) => (x && BB.ITEMS[x.k] ? { k: x.k, lv: 3 } : null)) : [null, null],
      names: O.me === 0 ? [myName(), O.peer.name] : [O.peer.name, myName()] });
    BB.Party.gameStart(O.ser, app.cfg); BB.League.matchStart({ seed: app.cfg.seed, side: O.me, opp: O.peer && O.peer.lg });
  }
  function onlineTick() {
    const r = app.net.tick(BB.Input.solo());
    if (r.events.length) { R.onEvents(app.net.state, r.events); BB.Audio.onEvents(r.events); }
    const out = app.net.drain();
    if (out.length) BB.Online.send({ t: 'n', m: out });
    if (O.ser) BB.Party.pump(false);
    O.stallT = r.stalled ? O.stallT + C.dt : 0;
    if (r.stalled && O.stallT > 1 && Math.floor(O.stallT) !== Math.floor(O.stallT - C.dt)) askMissing(0); // 오래 멈추면 빠진 입력이 있는지 1초마다 물어봄
    app.view.net = { lost: O.lost, rtt: BB.Online.rtt, waiting: O.stallT > 0.3, desync: app.net.S.desync };
  }
  // 재대전 안내 한 줄(야투율 표는 그대로 두고 맨 위에 보여 줌)
  function againMsg(t) { let e = $('againMsg'); if (!e) { e = document.createElement('div'); e.id = 'againMsg'; e.style.cssText = 'text-align:center;color:#ffd23f;font-weight:800;font-size:15px;margin-bottom:4px'; $('resultDetail').prepend(e); } e.textContent = t; }
  const sendAgain = () => BB.Online.send({ t: 'again', s: app.cfg ? app.cfg.seed >>> 0 : undefined }); // s = 어느 판 뒤의 재대전인지
  function onlineAgain() {
    O.mineAgain = true; sendAgain();
    $('btnAgain').disabled = true;
    againMsg('상대를 기다리는 중…');
    if (BB.Online.role === 'host' && O.peerAgain) hostStart();
  }
  // ── 주간 리그에 알리기 ──
  function leagueOver(s) { app.cfg.lgSent = true; BB.League.matchOver({ seed: app.cfg.seed, side: app.cfg.me, opp: O.peer && O.peer.lg, score: s.score, ot: s.overtime, same: app.net.S.desync == null }); }
  // 끝나기 전에 헤어진 경기. 상대와 끊겨서 기다리던 중에 나간 것은 내가 나간 것으로 치지 않는다. 막 끝난 참이었으면 그 결과 그대로
  function leagueGone(who) { if (!BB.League.live || app.mode !== 'online' || !app.net) return; const s = app.net.state; if (s.phase === 'over') leagueOver(s); else BB.League.gone(who === 'quit' && O.lost ? 'left' : who, s.score); }
  const leagueWarn = () => (BB.League.live && !O.lost ? '\n리그 경기예요. 지금 나가면 몰수패예요(4점 이상 이기고 있으면 무효).' : '');
  // [버그 수정 2026-12-31] O.lost를 안 지워서, 끊긴 경기에서 나온 사람은 다음 경기에서 지다가 나가도 '상대가 나갔다'로 알려 몰수패를 피했다
  function onlineLeave() { leagueGone('quit'); BB.Online.leave(); O.lost = false; O.peer = null; O.phase = 'idle'; $('roomBox').classList.add('hidden'); netStatus('아직 연결 안 됨'); }
  $('btnHost').addEventListener('click', () => { O.peer = null; $('roomBox').classList.add('hidden'); BB.Online.host(callbacks).catch((e) => netStatus(e.message, 'err')); });
  $('btnJoin').addEventListener('click', () => { O.peer = null; $('roomBox').classList.add('hidden'); BB.Online.join($('joinCode').value, callbacks).catch((e) => netStatus(e.message, 'err')); });
  $('joinCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnJoin').click(); });
  $('btnCopyLink').addEventListener('click', () => { const t = BB.Online.inviteLink(); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => netStatus('초대 링크를 복사했어요: ' + t, 'ok'), () => netStatus(t, 'ok')); });
  $('btnCopyCode').addEventListener('click', () => { const t = BB.Online.code; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => netStatus('코드를 복사했어요: ' + t, 'ok'), () => netStatus('복사가 안 됐어요. 직접 알려 주세요: ' + t, 'ok')); });
  $('onlineBack').addEventListener('click', () => {
    if (BB.Friends.room) { if (!confirm(BB.Friends.isHost() ? '모임방을 닫고 처음으로 갈까요?' : '모임방에서 나가고 처음으로 갈까요?')) return; BB.Friends.leaveRoom(); }
    onlineLeave(); go('menu');
  });
  // ── 친구·모임방 경기 연결(party.js) ──
  function startSeries(conn, again, role, ser) { onlineLeave(); O.ser = ser; O.mineAgain = O.peerAgain = false; BB.Online.attach(conn, role, callbacks, again); }
  function leaveSeries() { O.ser = null; O.mineAgain = O.peerAgain = false; onlineLeave(); }
  function serLeave() { BB.Party.stopFeed(!(O.ser && O.ser.done)); leaveSeries(); BB.Party.setTab('room'); go('online'); }
  function setName(v) { app.name = cleanName(v); store('hd_name', app.name); $('myName').value = app.name; $('frName').value = app.name; }
  $('frName').value = app.name;
  // 다른 창에서 이름을 바꾸면 이 창도 따라간다(옛 이름을 친구나 리그에 다시 알리지 않게). 커리어 화면을 켜 두었으면 새로 그린다
  window.addEventListener('storage', (e) => {
    if (e.key === 'hd_name') { app.name = savedName(); for (const id of ['myName', 'frName']) if (document.activeElement !== $(id)) $(id).value = app.name; }
    if (/^hd_(char|super|kit)$/.test(e.key) && app.screen === 'quick') renderQuick(); // 고른 표시가 실제로 나올 선수와 같게
    if (e.key === 'hd_career_v2' && app.screen === 'career' && !(document.activeElement && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName))) renderCareer(); // 코드를 붙여 넣는 중이면 그대로 둠
  });
  // 창을 닫거나 새로고침. 모임방 경기는 '나갈까요?'를 묻는데, 취소할 수 있으므로 정말 닫힐 때(pagehide)만 연결을 끊는다
  //  friends.js가 닫힐 때 친구 연결을 모두 끊기 전에 먼저 불러 준다(cb.bye). 순서가 바뀌면 '끊김'으로 보여서 나간 사람이 상대 탓을 하게 된다
  const bye = () => { leagueGone('quit'); BB.Online.leave(); }; BB.Friends.cb.bye = bye;
  window.addEventListener('pagehide', bye);
  window.addEventListener('beforeunload', () => { if (!(O.ser && !O.ser.done && app.screen === 'match')) BB.Online.leave(); });

  // ── 튜닝 패널 (F3) ────────────────────────────────
  const TUNE = [
    ['runSpeed', '달리기 속도', 1.5, 7, 0.1], ['jumpV', '점프 초속', 4, 10, 0.1], ['gravity', '중력', 6, 30, 0.2],
    ['gaugeFill', '게이지 차는 시간(초)', 0.25, 1.5, 0.05], ['greenCenter', '초록 띠 위치', 0.3, 0.95, 0.01], ['perfectHalf', '초록 띠 반폭', 0.02, 0.2, 0.005],
    ['contestNearMul', '수비 1m 안 성공률 배율', 0.3, 1, 0.05], ['contestTightMul', '바짝 붙은 수비 배율', 0.3, 1, 0.05], ['fadeProbMul', '페이더웨이 배율', 0.5, 1, 0.02],
    ['threeDist', '3점 거리(m)', 1.5, 7, 0.05], ['dunkRange', '덩크 거리(m)', 0.6, 3, 0.05], ['dashSpeed', '대시 속도', 3, 14, 0.25],
    ['stealRange', '스틸 거리(m)', 0.4, 1.6, 0.05], ['stealFront', '스틸 성공률(정면)', 0.1, 1, 0.05], ['stunTime', '스틸 당한 경직(초)', 0, 1.5, 0.05],
  ];
  const DEFAULTS = Object.assign({}, C);
  const tuneRows = [];
  function resetTuning() {
    if (C.threeDist !== DEFAULTS.threeDist) R.rebuild(); // 바닥의 3점 선도 다시 그린다
    Object.assign(C, DEFAULTS);
    for (const [key, inp, out] of tuneRows) { inp.value = C[key]; out.textContent = C[key]; }
  }
  for (const [key, label, min, max, stepv] of TUNE) {
    const row = document.createElement('label');
    row.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" step="${stepv}" value="${C[key]}"><b>${C[key]}</b>`;
    const inp = row.querySelector('input'), out = row.querySelector('b');
    tuneRows.push([key, inp, out]);
    inp.addEventListener('input', () => {
      // 커리어·온라인 경기 중에는 바꿀 수 없음(보상·동기화 보호)
      if (['online', 'career', 'watch'].includes(app.mode) && app.screen !== 'menu' && app.screen !== 'quick') { inp.value = C[key]; return; }
      if (app.screen === 'replay') { inp.value = C[key]; return; }
      C[key] = parseFloat(inp.value); out.textContent = inp.value; if (app.rec && ['match', 'ceremony'].includes(app.screen)) app.rec.tuned = true; if (key === 'threeDist') R.rebuild();
    });
    $('tuneRows').appendChild(row);
  }
  $('tuneReset').addEventListener('click', () => { if (['match', 'ceremony', 'replay'].includes(app.screen)) { if (app.mode === 'online' || app.mode === 'watch' || app.screen === 'replay') return; if (app.rec && Object.keys(DEFAULTS).some((k) => C[k] !== DEFAULTS[k])) app.rec.tuned = true; } resetTuning(); }); // 전에는 화면을 새로 열어서 하던 경기가 사라졌다
  $('tuneCopy').addEventListener('click', () => {
    const o = {}; for (const [k] of TUNE) o[k] = C[k];
    const text = JSON.stringify(o, null, 1);
    navigator.clipboard && navigator.clipboard.writeText(text);
    $('tuneOut').textContent = text;
  });

  // 웹 글꼴이 늦게 오면 배경(글자 포함)을 다시 그림
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => R.rebuild());
  BB.Screens.portraits();

  // ── 시작: 초대 링크(?room=CODE)면 바로 온라인 참가, 개발용 ?demo=… 이면 장면 재생 ──
  const qs = new URLSearchParams(location.search);
  BB.App = app; BB.AppR = R;
  BB.League.init({ name: savedName, look: () => { const k = store('hd_ochar'); return has(R.CHARS, String(k)) ? k : app.oChar; }, setName, toast: (text) => BB.Party.toast({ kind: 'info', once: 'lg', ttl: 8000, text }), shown: (seed) => app.screen === 'result' && app.mode === 'online' && !!app.cfg && app.cfg.seed >>> 0 === seed, rewarded: () => { if (app.screen === 'career') renderCareer(); } });
  const partyLink = BB.Party.init({ netV: NET_V, app, store, go, setName, startSeries, leaveSeries, again: onlineAgain, losing: losingNow, giveUp: rankToRoom, endNow: () => { if (app.screen === 'ceremony' || (app.screen === 'match' && app.mode === 'career' && app.state && app.state.phase === 'over')) showResult(); },
    startWatch: (c) => startMatch({ mode: 'watch', seed: c.seed >>> 0, supers: c.supers.map((k) => (BB.SUPERS[k] ? k : 'meteor')), looks: c.looks.map((k) => (R.CHARS[k] ? k : 'jun')), kits: c.kits, arena: BB.ARENAS[c.arena] ? c.arena : 'dusk',
      items: Array.isArray(c.items) ? c.items.map((x) => (x && BB.ITEMS[x.k] ? { k: x.k, lv: 3 } : null)) : [null, null], names: [0, 1].map((i) => cleanName(c.names && c.names[i]) || '선수') }) });
  if (qs.has('demo')) BB.Dev && BB.Dev.run(qs, { app, R, startMatch, inputs });
  else if (partyLink) go('online');
  else if (qs.get('room')) { BB.Party.setTab('code'); go('online'); $('joinCode').value = qs.get('room'); setTimeout(() => $('btnJoin').click(), 50); }
  else go('menu');
  requestAnimationFrame(frame);
  BB.App = app; BB.AppR = R; // 디버그용
  BB.AppApi = { startMatch, go, careerStart, quickStart, curState, trainStart };
})();

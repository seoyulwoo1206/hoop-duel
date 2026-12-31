// 하드 모드 검사: 규칙(열림·별·보상·저장이 보통과 섞이지 않는지) + 승률(보통보다 어렵지만 깰 수는 있는지)
// 실행: node tools/hard-test.js [도장마다 경기 수=14]   (0이면 규칙만)
//  - 승률은 두 가지로 잰다: '섞는 봇'(0.2초 늦게 보는 사람 흉내, exploit-test.js)과 '잘하는 봇'(전설 AI + 카드 3장)
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os');
const { makeBot } = require('./exploit-test.js');

function load(saved) {
  const store = saved ? { hd_career_v2: JSON.stringify(saved) } : {};
  const ctx = { console, Math, JSON, Object, Array, Date, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } } };
  ctx.window = ctx; vm.createContext(ctx);
  for (const f of ['config.js', 'store.js', 'sim.js', 'ai.js', 'career.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
  ctx.BB._store = store; return ctx.BB;
}

function rules() {
  let bad = 0, n = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('  ✗ ' + t); } };
  const BB = load(), CR = BB.Career, A = CR.ALL_STAGES, L = BB.AI_LEVEL_ORDER;
  const m = (my, op) => Object.assign(CR.newMatchStats(), { points: my, allowed: op, won: my > op });
  const s0 = A[0], h0 = CR.hardOf(s0), last = A[A.length - 1];
  ok(CR.hardStatus(s0) === 'locked', '보통에서 이기기 전에는 잠김');
  CR.finish(s0, m(10, 2), CR.goalsFor());
  ok(CR.hardStatus(s0) === 'open' && CR.hardStatus(A[1]) === 'locked', '이긴 도장만 하드가 열림');
  ok(CR.load().stars[s0.id] === 3 && !CR.load().hstars[s0.id], '보통 별은 하드에 안 들어감');
  let r = CR.finish(h0, m(3, 9), CR.goalsFor());
  ok(CR.hardStatus(s0) === 'open' && r.stars.got === 0 && CR.nextPlay(s0.id, true) === null, '하드에서 지면 그대로 열림, 다음 도장 안내 없음');
  r = CR.finish(h0, m(8, 7), CR.goalsFor());
  ok(CR.load().hstars[s0.id] === 1 && CR.load().hwins[s0.id] === 1 && CR.load().wins[s0.id] === 1 && CR.load().stars[s0.id] === 3, '하드 승리는 하드 기록만 바꿈');
  ok(r.firstWin && r.lines.some((x) => x.label === '하드 첫 승리 보너스') && r.stars.sum.hard && r.stars.sum.max === 21, '하드 첫 승리 보상과 별 요약');
  const c0 = r.coins; r = CR.finish(h0, m(8, 7), CR.goalsFor()); ok(!r.firstWin && r.coins < c0, '같은 하드 도장을 반복하면 보상이 줄어듦');
  CR.finish(h0, m(9, 3), CR.goalsFor()); ok(CR.load().hstars[s0.id] === 3 && CR.load().stats.hstarsTotal === 3 && CR.load().stats.starsTotal === 3, '별 합계가 따로 셈');
  ok(CR.missionState(CR.MISSIONS.find((x) => x.id === 'hstars')).ready, '하드 별 미션 진행');
  for (const st of A) {
    const h = CR.hardOf(st), up = L.indexOf(h.level) - L.indexOf(st.level);
    ok(st.hard === undefined && h.id === st.id && (up > 0 || h.head > 0), st.id + ' 하드가 보통보다 셈');
    ok(new Set(h.perks).size === h.perks.length && h.perks.every((k) => BB.PERKS[k]) && (!h.item || BB.ITEMS[h.item]), st.id + ' 카드·아이템이 있는 것');
    const set = CR.matchSetup(h), s = BB.Sim.createMatch({ seed: 5, supers: set.supers, perks: set.perks, items: set.items, head: set.head });
    ok(s.score[0] === 0 && s.score[1] === CR.HARD_HEAD[st.ci] && CR.matchSetup(st).head === null, st.id + ' 시작 점수');
  }
  for (const st of A) { CR.finish(st, m(9, 2), CR.goalsFor()); }
  const hb = CR.finish(CR.hardOf(last), m(9, 8), CR.goalsFor());
  ok(CR.load().kits.includes('blaze') && hb.unlocks.length && hb.promoted, '마지막 하드 관장 보상 유니폼');
  ok(CR.nextPlay(s0.id, true).stage.hard && CR.nextPlay(s0.id, true).stage.id === A[1].id, '하드 다음 도장');
  const saved = JSON.parse(BB._store.hd_career_v2), again = load(saved).Career.load();
  ok(JSON.stringify(again.hstars) === JSON.stringify(saved.hstars) && again.stats.hstarsTotal === saved.stats.hstarsTotal, '저장하고 다시 읽기');
  delete saved.hstars; delete saved.hwins; delete saved.stats.hstarsTotal; const old = load(saved).Career;
  ok(Object.keys(old.load().hstars).length === 0 && old.load().stats.hstarsTotal === 0 && old.load().stats.starsTotal === 168 && old.hardStatus(s0) === 'open', '하드가 없던 예전 저장도 그대로 이어짐');
  console.log(`규칙 ${n - bad}/${n} 통과`); return bad;
}

function play(BB, st, kind, sd, k) {
  const CR = BB.Career, late = kind === 'pro' ? ['quickstep', 'dunker', 'ankle'] : [], set = CR.matchSetup(st);
  const s = BB.Sim.createMatch({ seed: sd, supers: ['meteor', set.supers[1]], perks: [late, set.perks[1]], items: [{ k: 'shoes', lv: 1 }, set.items[1]], head: set.head });
  BB.AI.resetLearn();
  const me = kind === 'pro' ? BB.AI.createAI(0, ['slasher', 'shooter', 'trickster'][k % 3], sd + 3, 'legend') : null, bot = me ? null : makeBot(BB, 'mix', sd * 7 + 5), ai = BB.AI.createAI(1, st.style, sd + 2, st.level);
  let t = 0; while (s.phase !== 'over' && t++ < 14400) BB.Sim.step(s, [me ? BB.AI.think(me, s) : bot(s), BB.AI.think(ai, s)]);
  const d = s.score[0] - s.score[1]; return { win: +(s.winner === 0), big: +(d >= 6), open: +(s.phase !== 'over') };
}

if (!isMainThread) {
  if (workerData && workerData.hard) {
    const { w, W, games } = workerData, BB = load(), out = [];
    BB.Career.ALL_STAGES.forEach((st, i) => { if (i % W !== w) return;
      for (const kind of ['mix', 'pro']) for (const hard of [0, 1]) for (let k = 0; k < games; k++) out.push([kind + hard, st.ci, play(BB, hard ? BB.Career.hardOf(st) : st, kind, 5000 + k * 17 + st.ci * 311 + st.si * 71, k)]); });
    parentPort.postMessage(out);
  }
} else {
  let bad = rules(); const games = process.argv[2] === undefined ? 14 : +process.argv[2];
  if (!games) process.exit(bad ? 1 : 0);
  const W = Math.max(1, +process.env.JOBS || Math.floor(os.cpus().length / 2)), T = {}; let left = W;
  for (let w = 0; w < W; w++) new Worker(__filename, { workerData: { hard: true, w, W, games } }).on('error', (e) => { console.error(e); process.exit(1); }).on('exit', (c) => { if (c) { console.error('일꾼이 멈춤: ' + c); process.exit(1); } }).on('message', (rows) => {
    for (const [k, ci, r] of rows) { const a = ((T[k] = T[k] || [])[ci] = T[k][ci] || { n: 0, win: 0, big: 0, open: 0 }); a.n++; for (const q in r) a[q] += r[q]; }
    if (--left) return;
    const pc = (a, q) => Math.round(a[q] / a.n * 100), name = { mix: '섞는 봇', pro: '잘하는 봇' };
    console.log('승률 % (괄호는 ★★★ 확률) · 1장 → 8장');
    for (const k of ['mix', 'pro']) for (const h of [0, 1]) console.log(`${name[k]} ${h ? '하드' : '보통'}: ` + T[k + h].map((a) => `${pc(a, 'win')}(${pc(a, 'big')})`).join('  '));
    const all = (k, q) => T[k].reduce((x, a) => x + a[q], 0);
    if (Object.values(T).flat().some((a) => a.open)) { bad++; console.log('✗ 끝나지 않은 경기가 있음'); }
    for (const k of ['mix', 'pro']) if (all(k + 1, 'win') >= all(k + 0, 'win') * 0.8) { bad++; console.log(`✗ ${name[k]}: 하드가 충분히 어렵지 않음`); }
    if (T.pro1.some((a) => a.win / a.n < 0.1)) { bad++; console.log('✗ 잘하는 봇도 거의 못 이기는 장이 있음'); }
    process.exit(bad ? 1 : 0);
  });
}

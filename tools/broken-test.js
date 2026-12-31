// 깨진 저장 검사(빠른 것): 무작위로 망가뜨린 저장으로 켜서 커리어·친구·리그·기술 배우기를 두루 써 본다. 오류가 나거나 숫자가 깨지면 실패
// 실행: node tools/broken-test.js [개수=3000] [첫 번호=0]   화면까지 보는 것은 node tools/browser/broken.js
const fs = require('fs'), path = require('path'), vm = require('vm'), { make } = require('./broken-saves.js');
const N = +process.argv[2] || 3000, FROM = +process.argv[3] || 0, SRC = path.join(__dirname, '..', 'src'), CODE = ['config.js', 'store.js', 'sim.js', 'ai.js', 'career.js', 'train.js', 'backup.js', 'cup.js', 'friends.js', 'league.js'].filter((f) => fs.existsSync(path.join(SRC, f))).map((f) => new vm.Script(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f }));
const why = {}; let bad = 0; const fail = (i, hit, e) => { bad++; const at = (String(e.stack || '').match(/\((\w+\.js:\d+)/) || [])[1] || ''; const k = `${e.message} ${at}`; (why[k] = why[k] || []).push(`${i}(${hit})`); };
const nums = (o, p, out) => { if (typeof o === 'number' && !Number.isFinite(o)) out.push(p); else if (o && typeof o === 'object') for (const k in o) nums(o[k], p + '.' + k, out); return out; };
for (let i = FROM; i < FROM + N; i++) {
  const { save, hit } = make(i), m = new Map(Object.entries(save)), noop = () => {};
  const c = { console, Math, JSON, Object, Array, Date, Promise, URLSearchParams, AbortController, TextEncoder, TextDecoder, crypto: globalThis.crypto, setTimeout: () => 0, clearTimeout: noop, setInterval: () => 0, clearInterval: noop, addEventListener: noop, document: { getElementById: () => null, addEventListener: noop }, navigator: {}, fetch: () => new Promise(noop),
    location: { hostname: 'localhost', search: '?league=8787', origin: 'http://localhost', pathname: '/' }, localStorage: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }, sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop } };
  c.window = c; vm.createContext(c);
  try {
    for (const s of CODE) s.runInContext(c); const BB = c.BB, CR = BB.Career; let d = CR.load();
    const look = () => { d = CR.load(); CR.ALL_STAGES.forEach((s) => { CR.stageStatus(s); CR.hardStatus(s); CR.nextPlay(s.id); CR.nextPlay(s.id, true); }); CR.CHAPTERS.forEach((_, ci) => { CR.starSummary(ci); CR.starSummary(ci, true); }); CR.rankInfo(d.rank); CR.weeklyBoard(); CR.attendState(); CR.dailyState(); CR.MISSIONS.forEach(CR.missionState); CR.claimableCount(); const n = nums(d, 'career', []); if (n.length) throw new Error('숫자 깨짐 ' + n[0].replace(/\.\d+/g, '')); };
    look(); const won = i % 3 > 0, ms = () => Object.assign(CR.newMatchStats(), { won, points: won ? 15 : 8, allowed: 9, dunks: 2, threes: 1 }), st = CR.nextStage() || CR.ALL_STAGES[0];
    CR.matchSetup(st); const r = CR.finish(st, ms(), CR.goalsFor()); if (nums(r, 'rep', []).length) throw new Error('보상 숫자 깨짐'); const ro = CR.rankOpp(); CR.matchSetup(ro); CR.finish(ro, ms(), []); CR.claimAttend(); CR.claimWeekly(); CR.claimAll(); CR.buyChar('mina'); CR.buyPerk('ankle'); CR.toggleEquip('ankle'); CR.buyItem('glove'); CR.upgradeItem('shoes'); CR.buyCons('shield'); CR.setChar(d.char); look();
    const s = BB.Sim.createMatch(Object.assign({ seed: i }, CR.matchSetup(st))); for (let k = 0; k < 5; k++) BB.Sim.step(s, [0, 0]);
    BB.AI.learnInsights(); const ai = BB.AI.createAI(1, 'slasher', 3, 'genius'); BB.AI.think(ai, s); if (nums(ai.prof || {}, 'learn', []).length) throw new Error('학습 숫자 깨짐');
    BB.Train.LESSONS.forEach((l) => BB.Train.load()[l.id]); BB.Backup.canUndo(); BB.Backup.undos(); BB.Backup.pack(); BB.Backup.undo(); BB.Backup.brief(CR.load());
    const F = BB.Friends; F.pretty(F.code); F.friends.map((f) => F.pretty(f.c) + f.n.length + F.linked(f.c)); F.out.map((o) => F.pretty(o.c)); F.request('ZZZZ2222'); F.cancel('ZZZZ2222'); F.refresh(); if (F.friends[0]) F.remove(F.friends[0].c);
    BB.League.init({ name: () => '가', look: () => 'jun', toast: noop, shown: () => false, setName: noop }); if (typeof BB.League.id !== 'string') throw new Error('리그 번호가 글자가 아님'); BB.League.matchStart({ seed: 1, side: 0, opp: 'c'.repeat(20) }); BB.League.gone('left', [3, 1]); BB.League._.flush().catch(noop);
    for (const k of ['hd_career_v2', 'hd_friends', 'hd_league']) JSON.parse(m.get(k) || '{}');
  } catch (e) { fail(i, hit, e); }
}
for (const [k, v] of Object.entries(why).sort((a, b) => b[1].length - a[1].length).slice(0, 25)) console.log(`실패 ${v.length}개 · ${k} · 예: ${v.slice(0, 3).join(' ')}`);
console.log(bad ? `\n깨진 저장 ${N}개 중 ${bad}개에서 오류` : `모두 통과 (깨진 저장 ${N}개)`); process.exit(bad ? 1 : 0);

// 깨진 저장 만들기: 그럴듯한 기록을 무작위로 망가뜨린다. broken-test.js(빠른 검사)와 browser/broken.js(진짜 브라우저)가 함께 쓴다
const fs = require('fs'), path = require('path'), vm = require('vm');
const FILES = ['config.js', 'store.js', 'sim.js', 'ai.js', 'career.js'].filter((f) => fs.existsSync(path.join(__dirname, '..', 'src', f))), CODE = FILES.map((f) => new vm.Script(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), { filename: f }));
const rng = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// 경기를 n판 한 커리어(결과만 넣음)
function career(n, seed) {
  const m = new Map(), c = { console, Math, JSON, Object, Array, Date, Promise, localStorage: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) } }; c.window = c; vm.createContext(c); CODE.forEach((s) => s.runInContext(c));
  const CR = c.BB.Career, r = rng(seed); CR.load();
  for (let k = 0; k < n; k++) {
    CR.claimAttend(); const d = CR.load(), st = k % 5 === 4 && d.level >= CR.RANK_LEVEL ? CR.rankOpp() : k % 7 === 6 && CR.ALL_STAGES.find((s) => CR.hardStatus(s) === 'open') ? CR.hardOf(CR.ALL_STAGES.find((s) => CR.hardStatus(s) === 'open')) : CR.nextStage() || CR.ALL_STAGES[0];
    const won = r() < 0.8, ms = Object.assign(CR.newMatchStats(), { won, points: won ? 18 : 9, allowed: 11, dunks: 3, threes: 2, perfect: 2, steals: 1, blocks: 1, superScore: 1, supers: 1, items: 2 });
    CR.finish(st, ms, st.kind === 'rank' ? [] : CR.goalsFor()); CR.claimAll(); CR.buyPerk('battery'); CR.toggleEquip('battery'); CR.buyItem('glove'); CR.buyCons('drink'); CR.weeklyBoard();
  }
  CR.save(); return m.get('hd_career_v2');
}
const F = (c, n) => ({ c, k: 'k'.repeat(20), n, l: 'dre', t: 1.79e12 });
function bases() {
  const learn = JSON.stringify({ games: 4, shots: [3, 4, 5], fakes: 3, poss: 40, dashes: 10, stealTries: 4, closeT: 30, aiFakes: 5, bites: 2, aiShots: 20, blockJumps: 9, gapSum: 100, gapN: 90, off: { base: [5, 4], drive: [3, 5] }, def: { base: [4, 3], sag: [3, 1] } });
  const common = { hd_train_v1: JSON.stringify({ shoot: 1, drive: 2, steal: 1 }), hd_learn_v1: learn, hd_name: '가나다', hd_level: 'normal', hd_char: 'max', hd_super: 'meteor', hd_kit: 'classic', hd_qitem: 'shoes', hd_ochar: 'dre', hd_osuper: 'rainbow', hd_okit: 'classic', hd_oitem: 'none', hd_need: '2', hd_3d: '0', hd_patch_seen: '2026-12-21b', hd_patch_seen_ids: '["2026-12-21b"]', hd_intro: '1', hd_visit: '1',
    hd_friends: JSON.stringify({ on: false, code: 'ABCD2345', tok: 'T'.repeat(16), friends: [F('BCDE2345', '친구'), F('CDEF2345', '둘째')], out: [{ c: 'DEFG2345', k: 'q'.repeat(20), t: 1.79e12 }] }),
    hd_league: JSON.stringify({ tok: 'a'.repeat(48), id: 'b'.repeat(20), n: '가나다', l: 'dre', got: '2026-12-21', q: [{ k: 'left', seed: 5, side: 0, opp: 'c'.repeat(20), score: [5, 2], ot: false, at: Date.now(), n: 2 }] }) };
  const v1 = JSON.stringify({ xp: 120, level: 9, coins: 900, chars: ['jun', 'tae', 'dre'], supers: ['meteor'], perks: ['battery'], equipped: ['battery'], kits: ['classic'], kit: 'classic', char: 'dre', superKind: 'meteor', league: 2, champion: false, stats: { games: 30, wins: 20 } });
  return [6, 40, 160].map((n, i) => Object.assign({}, common, { hd_career_v2: career(n, i + 1), hd_career_undo: JSON.stringify(i === 1 ? { career: { level: 3, coins: 5 }, train: {} } : [{ at: 1767000000000, career: { level: 3, coins: 5 }, train: {} }, { at: 1766000000000, career: { level: 8, stars: { 'street-1': 2 } }, train: { shoot: 1 } }]) })).concat(Object.assign({}, common, { hd_career_v1: v1 }));
}
const JUNK = () => [null, 0, -1, 1, 3, 0.5, 1e15, -1e15, 99999, true, false, '', 'x', '0', '가', 'jun', '__proto__', 'constructor', 'toString', [], [null], [1, 'x', {}], [[]], {}, { a: 1 }, { length: 3 }, { street: { a: 1 } }, 'z'.repeat(3000)];
function twist(o, r) { // 안쪽 어딘가 한 곳을 망가뜨림
  const pickIn = (v) => { let p = null, k = null, cur = v; for (let d = 0; d < 6; d++) { const ks = cur && typeof cur === 'object' ? Object.keys(cur) : []; if (!ks.length) break; p = cur; k = ks[Math.floor(r() * ks.length)]; cur = cur[k]; if (r() < 0.35) break; } return [p, k]; };
  const [p, k] = pickIn(o); if (!p) return; const j = JUNK(), z = r();
  if (z < 0.15) { if (Array.isArray(p)) p.splice(+k, 1); else delete p[k]; } else if (z < 0.22 && Array.isArray(p)) p.push(j[Math.floor(r() * j.length)]); else if (z < 0.27 && !Array.isArray(p)) Object.defineProperty(p, ['zzz', '__proto__', 'constructor', '9'][Math.floor(r() * 4)], { value: j[Math.floor(r() * j.length)], enumerable: true, configurable: true, writable: true }); else p[k] = j[Math.floor(r() * j.length)];
}
function breakText(t, r) {
  const z = r(); if (z < 0.06) return ['', 'null', '[]', '5', '"x"', '{}', 'true', 'undefined', '{', '[{}]', '\u0000'][Math.floor(r() * 11)];
  if (z < 0.16) return t.slice(0, Math.floor(r() * t.length)); if (z < 0.24) { const i = Math.floor(r() * t.length); return t.slice(0, i) + String.fromCharCode(32 + Math.floor(r() * 90)) + t.slice(i + 1); } if (z < 0.28) return t + t.slice(-20);
  let o = null; try { o = JSON.parse(t); } catch (e) { /* 글자 값 */ } if (!o || typeof o !== 'object') return ['', 'x', '0', '-1', '__proto__', 'constructor', 'null', '<b>', 'z'.repeat(5000)][Math.floor(r() * 9)];
  for (let k = 1 + Math.floor(r() * r() * 12); k > 0; k--) twist(o, r); return JSON.stringify(o);
}
let B = null;
// 번호 하나 = 늘 같은 깨진 저장 하나. 절반은 커리어를, 나머지는 아무 칸(1~3개)을 망가뜨린다
function make(i) { B = B || bases(); const r = rng(i * 7919 + 13), s = Object.assign({}, B[i % B.length]), ks = Object.keys(s), main = 'hd_career_v2' in s ? 'hd_career_v2' : 'hd_career_v1', hit = new Set(r() < 0.55 ? [main] : []); for (let n = hit.size ? (r() < 0.3 ? 1 : 0) : 1 + Math.floor(r() * 3); n > 0; n--) hit.add(ks[Math.floor(r() * ks.length)]); for (const k of hit) s[k] = breakText(s[k], r); return { save: s, hit: [...hit] }; }
module.exports = { make, career, bases, rng };

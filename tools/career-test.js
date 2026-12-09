// 커리어 진행 시뮬레이션: '나' 자리에 AI를 넣어 리그를 끝까지 진행해 보고 보상·레벨·승급 속도를 본다
// 실행: node tools/career-test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON, Object, Array }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['config.js', 'sim.js', 'ai.js', 'career.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx);
const BB = ctx.BB, CR = BB.Career;
CR.reset();
const myLevel = process.argv[2] || 'normal';
let n = 0;
while (n < 200) {
  const d = CR.load();
  if (d.champion) break;
  const o = CR.allOpps().find((q) => CR.oppStatus(q) === 'next');
  if (!o) break;
  // 모은 코인으로 카드 사고 장착(간단한 전략)
  for (const k of ['battery', 'quickstep', 'dunker', 'ankle']) { CR.buyPerk(k); if (CR.load().perks.indexOf(k) >= 0 && CR.load().equipped.indexOf(k) < 0) CR.toggleEquip(k); }
  const set = CR.matchSetup(o);
  const s = BB.Sim.createMatch({ seed: 7000 + n, supers: set.supers, perks: set.perks });
  const ais = [BB.AI.createAI(0, 'slasher', n + 1, myLevel), BB.AI.createAI(1, o.style, n + 2, o.level)];
  const m = CR.newMatchStats();
  let t = 0;
  while (s.phase !== 'over' && t < 60 * 200) { BB.Sim.step(s, [BB.AI.think(ais[0], s), BB.AI.think(ais[1], s)]); CR.countEvents(m, s.events, 0); t++; }
  m.points = s.score[0]; m.allowed = s.score[1]; m.won = s.winner === 0;
  const rep = CR.finish(o, m, set.goals);
  n++;
  const d2 = CR.load();
  console.log(`#${String(n).padStart(3)} ${o.league.name} ${o.title.padEnd(10)} ${s.score[0]}:${s.score[1]} ${m.won ? '승' : '패'} | 목표 ${rep.goals.filter((g) => g.ok).length}/3 +${rep.xp}xp +${rep.coins}c | Lv${d2.level} 코인${d2.coins} 카드[${d2.equipped}]` + (rep.promoted ? ` ▶ 승급: ${rep.promoted}` : '') + (rep.unlocks.length ? ` 해금: ${rep.unlocks.join(', ')}` : '') + (rep.achievements.length ? ` 과제: ${rep.achievements.map((a) => a.t).join(', ')}` : ''));
}
const d = CR.load();
console.log(`\n총 ${n}경기, ${d.stats.wins}승 ${d.stats.losses}패, Lv${d.level}, 선수 ${d.chars.length}명, 특수기 ${d.supers.join('/')}, 챔피언=${d.champion}`);

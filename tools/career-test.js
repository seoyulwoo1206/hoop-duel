// 커리어 v2 진행 시뮬레이션: '나' 자리에 AI를 넣어 도장·랭크를 진행하고 성장 속도를 본다
// 실행: node tools/career-test.js [내 AI 난이도=hard] [경기 수=300]
//  - 하루 6경기로 치고 하루마다 출석·데일리·미션 보상을 받는다(Date를 흉내 냄)
const fs = require('fs'), path = require('path'), vm = require('vm');
const store = {};
let fakeDay = 0;
const RealDate = Date;
class FakeDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.UTC(2026, 11, 1) + fakeDay * 86400000 + 3600000 * 3); } static now() { return RealDate.now(); } }
const ctx = { console, Math, JSON, Object, Array, Date: FakeDate, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } } };
ctx.window = ctx; vm.createContext(ctx);
for (const f of ['config.js', 'store.js', 'sim.js', 'ai.js', 'career.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
const BB = ctx.BB, CR = BB.Career;
CR.reset();
const myLevel = process.argv[2] || 'hard', N = +process.argv[3] || 300;
let bad = 0;
function play(o, n) {
  const set = CR.matchSetup(o);
  const s = BB.Sim.createMatch({ seed: 9000 + n, supers: set.supers, perks: set.perks, items: set.items, superStart: set.superStart });
  const ais = [BB.AI.createAI(0, 'slasher', n + 1, myLevel), BB.AI.createAI(1, o.style, n + 2, o.level)];
  const m = CR.newMatchStats();
  let t = 0;
  while (s.phase !== 'over' && t < 60 * 240) { BB.Sim.step(s, [BB.AI.think(ais[0], s), BB.AI.think(ais[1], s)]); CR.countEvents(m, s.events, 0); t++; }
  if (s.phase !== 'over') { bad++; console.log('✗ 끝나지 않은 경기 #' + n); }
  m.points = s.score[0]; m.allowed = s.score[1]; m.won = s.winner === 0;
  return { rep: CR.finish(o, m, set.goals), m };
}
const marks = [];
for (let n = 1; n <= N; n++) {
  if (n % 6 === 1) { fakeDay++; CR.claimAttend(); }
  const d = CR.load();
  // 장비: 코인으로 카드 사서 장착, 토큰으로 아이템 강화
  for (const k of ['battery', 'quickstep', 'dunker', 'ankle']) { CR.buyPerk(k); if (d.perks.indexOf(k) >= 0 && d.equipped.indexOf(k) < 0) CR.toggleEquip(k); }
  CR.upgradeItem('shoes');
  // 랭크(Lv 5부터, 세 판 중 한 판) / 도장(다음 도장, 별이 모자라면 별 덜 모은 도장 다시)
  let o;
  if (d.level >= CR.RANK_LEVEL && n % 3 === 0) o = CR.rankOpp();
  else {
    o = CR.nextStage();
    if (!o) {
      const boss = CR.ALL_STAGES.find((s) => CR.stageStatus(s) === 'needStars');
      if (boss) o = CR.ALL_STAGES.filter((s) => s.ci === boss.ci && !s.boss).sort((a, b) => (d.stars[a.id] | 0) - (d.stars[b.id] | 0))[0];
      else o = CR.rankOpp();
    }
  }
  const { rep } = play(o, n);
  for (const k of CR.dailyState().picks) CR.claimDaily(k); CR.claimDailyBonus();
  for (const ms of CR.MISSIONS) while (CR.claimMission(ms.id));
  const d2 = CR.load();
  if (rep.promoted || rep.levelUps.some((l) => l % 5 === 0) || (rep.rank && rep.rank.msg && /승급!/.test(rep.rank.msg))) {
    marks.push(`#${String(n).padStart(3)} Lv${d2.level} ${rep.promoted || ''} ${rep.rank && rep.rank.msg && /승급!/.test(rep.rank.msg) ? rep.rank.msg : ''}`.trim());
  }
}
const d = CR.load(), R = CR.rankInfo(d.rank);
console.log(marks.join('\n'));
const stars = Object.values(d.stars).reduce((a, b) => a + b, 0);
console.log(`\n총 ${N}경기(${fakeDay}일) | ${d.stats.wins}승 ${d.stats.losses}패 | Lv${d.level} (${d.xp}/${CR.xpNeed(d.level)}) | 별 ${stars}/${CR.ALL_STAGES.length * 3} | 지역 ${Object.keys(d.chapterDone).length}/${CR.CHAPTERS.length} | 랭크 ${R.label} ${R.pts}점/${R.log.length}판 | 코인 ${d.coins} 토큰 ${d.tokens} | 선수 ${d.chars.length} 특수기 ${d.supers.length}`);
// 숫자가 깨지거나(NaN, 음수, 최대 레벨 초과) 다시 불러왔을 때 달라지면 실패
for (const [k, v] of Object.entries({ 레벨: d.level, 경험치: d.xp, 코인: d.coins, 토큰: d.tokens, 별: stars })) if (!Number.isInteger(v) || v < 0) { bad++; console.log('✗ 이상한 값', k, v); }
if (d.level > 50 || stars > CR.ALL_STAGES.length * 3 || d.stats.wins + d.stats.losses !== N) { bad++; console.log('✗ 레벨·별·경기 수가 맞지 않음'); }
process.exit(bad ? 1 : 0);

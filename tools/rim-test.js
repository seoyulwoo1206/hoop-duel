// 림 튕김 측정: AI 경기에서 슛마다 공이 림·백보드에 몇 번 맞는지, 림 위에 머무는 시간
// 실행: node tools/rim-test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON, Object, Array }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['config.js', 'sim.js', 'ai.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx);
const BB = ctx.BB, C = BB.CONFIG;
const styles = Object.keys(BB.AI_STYLES);
let shots = 0, makes = 0, makeTouched = 0, misses = 0, missHits = [], over3 = 0, hang = [];
for (let g = 0; g < 45; g++) {
  const s = BB.Sim.createMatch({ seed: 300 + g, supers: ['meteor', 'meteor'] });
  const ais = [BB.AI.createAI(0, styles[g % 3], g + 1, 'normal'), BB.AI.createAI(1, styles[(g + 1) % 3], g + 2, 'normal')];
  let cur = null;
  while (s.phase !== 'over') {
    BB.Sim.step(s, [BB.AI.think(ais[0], s), BB.AI.think(ais[1], s)]);
    for (const e of s.events) {
      if (e.type === 'shot') { cur = { hits: 0, nearT: 0, make: s.lastShotInfo.make }; shots++; }
      if (!cur) continue;
      if (e.type === 'rim') cur.hits++;
      if (e.type === 'score' || e.type === 'pickup' || e.type === 'block') {
        if (e.type === 'score' && !e.dunk) { makes++; if (cur.hits) makeTouched++; }
        else if (cur.make === false) { misses++; missHits.push(cur.hits); if (cur.hits >= 3) over3++; hang.push(cur.nearT); }
        cur = null;
      }
    }
    if (cur) { const b = s.ball; if ([0, 1].some((h) => Math.abs(b.x - BB.Sim.rimX(h)) < C.rimR + 0.35) && b.y > C.rimY - 0.3 && b.y < C.rimY + 0.8) cur.nearT += C.dt; }
  }
}
const avg = (a) => (a.reduce((x, y) => x + y, 0) / (a.length || 1));
console.log(`슛 ${shots}개 | 성공 ${makes}(그중 림에 닿고 들어감 ${makeTouched}) | 빗나감 ${misses}`);
console.log(`빗나간 슛 1개당 림·백보드 충돌 평균 ${avg(missHits).toFixed(2)}회, 3회 이상 튄 비율 ${(over3 / (misses || 1) * 100).toFixed(0)}%, 림 근처에 머문 시간 평균 ${avg(hang).toFixed(2)}초`);
process.exit(shots > 0 && makes > 0 && misses > 0 && [...missHits, ...hang].every(Number.isFinite) ? 0 : 1); // 재는 도구: 슛이 아예 없거나 숫자가 깨지면 실패

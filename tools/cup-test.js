// 모임방 대진표 검사: 인원 2~8명 × 방식 × 선승 수, 무작위 결과·기권을 넣어 끝까지 가는지 본다. 실행: node tools/cup-test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'cup.js'), 'utf8'), ctx);
const Cup = ctx.BB.Cup; let bad = 0, runs = 0;
// 무작위 값은 번호로 고정(다시 돌려 볼 수 있게). 다른 번호로: node tools/cup-test.js 7
let seed = (+process.argv[2] || 1) * 2654435761 >>> 0; const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const must = (ok, why) => { if (!ok) { bad++; if (bad < 20) console.log('실패:', why); } };
for (let n = 2; n <= 8; n++) for (const mode of ['duel', 'cup', 'league']) for (const need of [1, 2, 3, 4]) for (let t = 0; t < 60; t++) {
  runs++;
  const ps = Array.from({ length: n }, (_, i) => 'P' + i); let C = Cup.make(mode, ps, need), guard = 0; const quit = t % 3 === 0, tag = `${n}명 ${mode} ${need}선승 #${t}`;
  while (!C.over && guard++ < 2000) {
    C = JSON.parse(JSON.stringify(C)); must(Cup.valid(C), tag + ' 모양');
    const L = Cup.live(C), busy = L.flatMap((m) => [m.a, m.b]);
    must(L.length > 0, tag + ' 열린 경기가 없는데 안 끝남'); if (!L.length) break;
    must(new Set(busy).size === busy.length, tag + ' 한 사람이 두 경기');
    must(busy.every((c) => c && !C.out.includes(c)), tag + ' 나간 사람이 경기 중');
    if (quit && rnd() < 0.08) { Cup.drop(C, ps[Math.floor(rnd() * n)]); continue; }
    const m = L[Math.floor(rnd() * L.length)], gi = m.wa + m.wb, s = rnd() < 0.5 ? 0 : 1;
    must(Cup.report(C, m.id, gi, s, s ? [3, 7] : [8, 2]), tag + ' 결과 거부');
    must(!Cup.report(C, m.id, gi, s, [1, 0]), tag + ' 같은 판을 두 번 셈');
  }
  must(C.over, tag + ' 안 끝남');
  if (C.out.length < n) must(C.champ && !C.out.includes(C.champ), tag + ' 우승자 ' + C.champ);
  if (!C.out.length) {
    const played = C.ms.filter((m) => !m.bye).length, want = n === 2 ? 1 : mode === 'league' ? n * (n - 1) / 2 : n - 1;
    must(played === want, `${tag} 경기 수 ${played}≠${want}`);
    must(C.ms.every((m) => m.bye || Math.max(m.wa, m.wb) === need), tag + ' 선승 수');
    if (C.mode === 'league') { const T = Cup.table(C); must(T[0].c === C.champ && T.reduce((a, x) => a + x.w, 0) === want, tag + ' 순위표'); }
    if (C.mode === 'cup') must(C.ms.filter((m) => m.bye).every((m) => m.r === 0), tag + ' 부전승은 첫 라운드만');
  }
}
console.log(bad ? `실패 ${bad}건 / ${runs}번` : `모두 통과 (${runs}번)`); process.exit(bad ? 1 : 0);

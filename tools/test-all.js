// 모든 검사를 한 번에 돌린다. 하나라도 틀리면 실패(끝값 1)로 끝난다. 실행: npm test   (일부만: npm test -- league cup)
//  - tools/*-test.js는 새로 만들면 저절로 들어간다. 이름이 '-test'가 아닌 것과 따로 줄 값은 아래 EXTRA·ARGS에 적는다
//  - 두 개씩 함께 돌린다. 여러 코어를 쓰는 무거운 검사(HEAVY)는 하나씩만. 다른 프로그램이 느려지지 않게 우선순위도 낮춘다
//  - 컴퓨터가 뜨거워지면 JOBS=2 npm test: 무거운 검사 안에서도 두 개까지만 함께 돌린다(그만큼 오래 걸림)
//  - 검사는 끝에서 process.exit를 불러야 한다. 중간에 조용히 멈추면 실패로 본다(ended.js)
//  - 여기서 하는 시험은 모두 내 컴퓨터 안에서만 돈다(공개 서버에 아무것도 보내지 않음)
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..'), HEAVY = ['hard-test', 'exploit-test', 'league-fuzz-test'], LONG = ['headless-test', 'cup-test', 'net-test', 'broken-test 뒤', 'broken-test 앞', 'career-test'], LIMIT = 10 * 60e3;
const EXTRA = [['net-lag', ['tools/net-lag.js']], ['net-lag 높은 핑', ['tools/net-lag.js', '150', '30']], ['shot-table', ['tools/shot-table.js']], ['버전 숫자', ['tools/bump.js', 'check']], ['broken-test 앞', ['tools/broken-test.js', '1500', '0']], ['broken-test 뒤', ['tools/broken-test.js', '1500', '1500']]], SPLIT = ['broken-test'], ARGS = { 'net-test': ['60', '20'], 'league-fuzz-test': ['3000'] };
try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { /* 못 낮춰도 검사는 된다 */ }
const ls = (d, re) => fs.readdirSync(path.join(ROOT, d)).filter((f) => re.test(f)).map((f) => d + '/' + f);
const syntax = [...ls('src', /\.js$/), ...ls('tools', /\.js$/), ...ls('tools/browser', /\.js$/), 'lock.js', 'server/league/worker.mjs'];
let jobs = [...EXTRA, ...ls('tools', /-test\.js$/).filter((f) => !SPLIT.includes(path.basename(f, '.js'))).map((f) => { const n = path.basename(f, '.js'); return [n, [f, ...(ARGS[n] || [])]]; }), ['문법', ['--check']]];
const pick = process.argv.slice(2); if (pick.length) jobs = jobs.filter(([n]) => pick.some((p) => n.includes(p)));
jobs.sort((a, b) => LONG.indexOf(b[0]) - LONG.indexOf(a[0])); // 오래 걸리는 것부터 시작해야 전체가 빨리 끝난다
if (!jobs.length) { console.error('그런 검사가 없어요: ' + pick.join(', ')); process.exit(1); }
function run([name, args]) {
  return new Promise((done) => {
    const t0 = Date.now(), list = args[0] === '--check' ? syntax.map((f) => ['--check', f]) : [args]; let out = '', code = 0;
    const next = () => {
      const a = list.shift(); if (!a || code) return done({ name, code, out, ms: Date.now() - t0 });
      const p = spawn(process.execPath, a[0] === '--check' ? a : ['-r', path.join(__dirname, 'ended.js'), ...a], { cwd: ROOT, windowsHide: true }), kill = setTimeout(() => { out += '\n(10분이 지나도 끝나지 않아 멈춤)'; code = 1; p.kill(); }, LIMIT);
      p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
      p.on('error', (e) => { out += e; code = 1; }); p.on('close', (c) => { clearTimeout(kill); if (c !== 0) code = 1; next(); });
    }; next();
  });
}
(async () => {
  const t0 = Date.now(), bad = [], show = (r) => { console.log(`${r.code ? '실패' : '통과'} · ${r.name} (${(r.ms / 1000).toFixed(1)}초)`); if (r.code) { bad.push(r.name); console.log(r.out.trim().split('\n').slice(-25).map((l) => '   ' + l.slice(0, 300)).join('\n')); } };
  const light = jobs.filter(([n]) => !HEAVY.includes(n)), heavy = jobs.filter(([n]) => HEAVY.includes(n));
  await Promise.all(Array.from({ length: Math.min(2, +process.env.JOBS || 2) }, async () => { while (light.length) show(await run(light.shift())); }));
  for (const j of heavy) show(await run(j));
  console.log(bad.length ? `\n${jobs.length}개 중 ${bad.length}개 실패: ${bad.join(', ')}` : `\n${jobs.length}개 모두 통과 (${((Date.now() - t0) / 1000).toFixed(0)}초)`); process.exit(bad.length ? 1 : 0);
})();

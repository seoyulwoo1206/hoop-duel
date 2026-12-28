// '연결 기록 복사'의 "기다리느라 멈춤" 검사: 상대 입력을 일부러 끊어 멈추게 하고, 게임과 같은 식으로 셈한 값이 맞는지 본다.
// 실행: node tools/stall-test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, JSON, Object, Array, Infinity }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['config.js', 'sim.js', 'netcode.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx);
let bad = 0; const is = (name, ok, got) => { if (!ok) bad++; console.log(`${ok ? '통과' : '실패'} · ${name} (나온 값 ${got})`); };
// main.js의 셈식을 그대로 꺼내 쓴다(여기에 베껴 두면 게임만 틀려도 모르고 지나감)
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8').match(/pc = (\(v\) => \(S && S\.ticks .*?\+ '%'),/); if (!src) throw new Error('main.js에서 셈식을 찾지 못함');
const shown = (S) => new Function('S', `return (${src[1]})(S.stalls)`)(S);
const make = () => [0, 1].map((me) => ctx.BB.Netcode.createSession({ me, setup: { seed: 7, supers: ['thunder', 'rainbow'] }, delay: 3 }));
// 둘이 잘 이어진 600틱
const [a, b] = make(), swap = () => { const x = a.drain(), y = b.drain(); x.forEach(b.receive); y.forEach(a.receive); };
for (let i = 0; i < 600; i++) { a.tick(0); b.tick(0); swap(); }
is('잘 이어지면 0%', a.S.stalls === 0 && shown(a.S) === '0.0%', shown(a.S)); is('부른 횟수를 셈', a.S.ticks === 600, a.S.ticks);
// 상대 입력이 200틱 동안 안 옴 → 20프레임쯤 앞서 간 뒤 멈춤
for (let i = 0; i < 200; i++) a.tick(0);
const want = (a.S.stalls / 800 * 100).toFixed(1) + '%';
is('일부러 멈추면 멈춘 틱이 생김', a.S.stalls > 150 && a.S.stalls < 200, a.S.stalls); is('연결 기록에 0%보다 크게 나옴', parseFloat(shown(a.S)) > 0 && shown(a.S) === want, `${shown(a.S)}, 바란 값 ${want}`);
console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);

// 친구 맺기·모임방 준비 검사(가짜 접속, 진짜 friends.js·party.js): 한쪽만 친구가 되거나 끝없이 기다리는 일이 없는지. 실행: node tools/friends-test.js
const world = require('./friends-world.js'); let bad = 0; const is = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(`${ok ? '통과' : '실패'} · ${name}${ok ? '' : ` | 나온 값 ${JSON.stringify(got).slice(0, 300)} | 바란 값 ${JSON.stringify(want)}`}`); };
const LO = 'BBBB2222', HI = 'WWWW9999', both = (a, b) => { const A = a.F.friends, B = b.F.friends; return [A.length, B.length, A[0] && B[0] && A[0].k === B[0].k, a.F.online(B.length ? b.F.code : ''), b.F.online(A.length ? a.F.code : ''), a.F.inbox.length + b.F.inbox.length + a.F.out.length + b.F.out.length]; }, GOOD = [1, 1, true, true, true, 0];
const pair = (p) => { const w = world(), A = w.browser(p ? HI : LO), B = w.browser(p ? LO : HI); return { w, A, B, a: p ? HI : LO, b: p ? LO : HI }; };
(async () => {
  for (const p of [0, 1]) {
    const tag = p ? ' (코드 순서 반대)' : '';
    { const { w, A, B, b } = pair(p), x = A.open('new', '', true), y = B.open('new', '', true); await w.run(3000); x.F.request(b); await w.run(3000); y.F.accept(y.F.inbox[0].c); await w.run(3000); is('보통 친구 추가' + tag, both(x, y), GOOD); }
    { // 서로 상대가 꺼져 있을 때 코드를 넣음
      const { w, A, B, a, b } = pair(p); let x = A.open('new', '', true); await w.run(3000); x.F.request(b); await w.run(3000); x.close(); await w.run(3000); const y = B.open('new', '', true); await w.run(3000); y.F.request(a); await w.run(3000); x = A.open('new', '', true); await w.run(30000); is('서로 꺼져 있을 때 코드를 넣어도 다시 만나면 둘 다 친구' + tag, both(x, y), GOOD); }
    { const { w, A, B, b } = pair(p), x = A.open('new', '', true), y = B.open('new', '', true); await w.run(3000); x.F.request(b); await w.run(3000); const n = y.F.inbox.length; x.F.cancel(b); await w.run(3000); is('취소한 요청은 상대에게서도 사라짐' + tag, [n, y.F.inbox.length, both(x, y)[5]], [1, 0, 0]); }
    { // 상대가 꺼져 있을 때 친구를 지움 → 상대가 다시 켜고 코드를 넣으면 다시 친구가 될 수 있음
      const { w, A, B, a, b } = pair(p); let x = A.open('new', '', true), y = B.open('new', '', true); await w.run(3000); x.F.request(b); await w.run(3000); y.F.accept(a); await w.run(3000); x.close(); await w.run(3000); y.F.remove(a); await w.run(2000); x = A.open('new', '', true); await w.run(12000); const said = x.F.request(b); await w.run(3000); if (y.F.inbox.length) y.F.accept(a); await w.run(3000); is('나를 지운 친구에게 다시 신청할 수 있음' + tag, [said, both(x, y)], ['', GOOD]); is('진짜 친구에게는 그대로 "이미 친구예요"' + tag, x.F.request(b), '이미 친구예요'); }
  }
  { // 대전 신청을 거절하거나 1분 동안 답이 없음
    for (const how of ['거절', '무시']) { const { w, A, B, a, b } = pair(0), x = A.open('new', '', true), y = B.open('new', '', true); await w.run(3000); x.F.request(b); await w.run(3000); y.F.accept(a); await w.run(3000); x.F.createRoom({ mode: 'duel', need: 1, auto: true }); x.F.invite(b); await w.run(2000); const on = !!x.F.room; if (how === '거절') y.F.refuse(a, x.F.room.id); await w.run(how === '거절' ? 3000 : 70000); is(`대전 신청을 ${how}하면 신청한 쪽의 기다리는 방이 닫힘`, [on, !!x.F.room], [true, false]); }
  }
  { // 게임을 켜 둔 채 초대 링크를 다른 창에서 엶
    const w = world(), H = w.browser(LO), G = w.browser(HI), h = H.open('new', '', true), g1 = G.open('new', '', true); await w.run(3000); g1.F.request(LO); await w.run(3000); h.F.accept(HI); await w.run(3000); h.F.createRoom({ mode: 'cup', need: 1 }); await w.run(500); const link = new URL(h.F.link(h.F.room)).search, g2 = G.open('new', link, true); await w.run(40000); g2.P.setTab('room'); g2.P.render(); const seen = g2.el('rmBody').innerHTML; is('초대 링크를 두 번째 창에서 열면 까닭과 "이 창에서 접속" 단추가 보임', /data-f="take"/.test(seen), true); g2.click('otRoom', { f: 'take' }); await w.run(15000); is('단추를 누르면 모임방에 들어감', !!g2.F.room && g2.F.room.id === h.F.room.id, true); }
  console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

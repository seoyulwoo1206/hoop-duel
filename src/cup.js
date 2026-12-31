// 모임방 대진표: 친선전(1:1) · 토너먼트 · 풀리그의 순수 계산(네트워크·화면과 분리, tools/cup-test.js로 검사)
// [사용자 요청 2026-12-22] "친구 여러 명 모아서 몇 판 몇 선승제 이런 거 하고 토너먼트도"
//  - 방장 컴퓨터의 대진표가 기준. 결과가 올 때마다 report → settle로 다음 경기를 연다.
//  - 대진표 C는 그대로 JSON으로 보내므로 함수나 undefined를 넣지 않는다.
window.BB = window.BB || {};
(function () {
  const NEEDS = [1, 2, 3, 4];
  const needText = (n) => (n <= 1 ? '단판' : `${n * 2 - 1}판 ${n}선승`);
  const MODE_NAME = { duel: '1:1 친선전', cup: '토너먼트', league: '풀리그' };
  const MAX = 8;

  // 시드 순서: 1번과 2번이 결승에서야 만나고, 빈자리(부전승)가 한쪽에 몰리지 않게
  function seedOrder(size) { let o = [0]; while (o.length < size) { const n = o.length * 2; o = o.flatMap((x) => [x, n - 1 - x]); } return o; }
  const M = (id, r, k, a, b) => ({ id, r, k, a: a || null, b: b || null, ra: true, rb: true, wa: 0, wb: 0, s: 'wait', w: null, g: [], bye: false, ff: false });

  // codes: 참가자 코드(순서 = 시드, 섞기는 부르는 쪽에서)
  function make(mode, codes, need) {
    const ps = codes.slice(0, MAX), C = { mode: ps.length < 3 ? 'duel' : mode === 'league' ? 'league' : 'cup', need: NEEDS.includes(need) ? need : 2, ps, ms: [], out: [], rounds: 1, champ: null, over: false };
    if (C.mode === 'duel') C.ms.push(M('m0', 0, 0, ps[0], ps[1]));
    else if (C.mode === 'cup') {
      let size = 2; while (size < ps.length) size *= 2;
      const o = seedOrder(size); C.rounds = Math.log2(size);
      for (let k = 0; k < size / 2; k++) C.ms.push(M('m0-' + k, 0, k, ps[o[k * 2]], ps[o[k * 2 + 1]]));
      for (let r = 1; r < C.rounds; r++) for (let k = 0; k < size >> (r + 1); k++) { const m = M(`m${r}-${k}`, r, k); m.ra = m.rb = false; C.ms.push(m); }
    } else {
      // 원형 돌리기: 라운드마다 모두 한 경기씩(홀수면 한 명 쉼)
      const L = ps.slice(); if (L.length % 2) L.push(null);
      const n = L.length; C.rounds = n - 1;
      for (let r = 0; r < n - 1; r++) {
        for (let k = 0; k < n / 2; k++) { const a = L[k], b = L[n - 1 - k]; if (a && b) C.ms.push(M(`m${r}-${k}`, r, k, r % 2 ? b : a, r % 2 ? a : b)); }
        L.splice(1, 0, L.pop());
      }
    }
    settle(C); return C;
  }
  const find = (C, id) => C.ms.find((m) => m.id === id) || null;
  const live = (C) => C.ms.filter((m) => m.s === 'live');
  const matchOf = (C, code) => C.ms.find((m) => m.s === 'live' && (m.a === code || m.b === code)) || null;

  // 부전승·기권을 정리하고, 두 선수가 정해진 경기를 연다. 바뀐 게 없을 때까지 반복
  function settle(C) {
    const gone = (c) => !c || C.out.includes(c);
    for (let again = true; again;) {
      again = false;
      for (const m of C.ms) {
        if (m.s === 'done' || !m.ra || !m.rb) continue;
        const ga = gone(m.a), gb = gone(m.b);
        if (ga || gb) {
          m.w = ga && gb ? null : ga ? m.b : m.a; m.s = 'done';
          m.bye = !m.a || !m.b; m.ff = !m.bye; pass(C, m); again = true;
        } else if (m.s === 'wait' && (C.mode !== 'league' || (!matchOf(C, m.a) && !matchOf(C, m.b)))) { m.s = 'live'; again = true; }
      }
    }
    if (C.ms.every((m) => m.s === 'done')) { C.over = true; C.champ = C.mode === 'league' ? (table(C).find((x) => !C.out.includes(x.c)) || {}).c || null : C.ms[C.ms.length - 1].w; }
  }
  function pass(C, m) {
    if (C.mode !== 'cup') return;
    const n = C.ms.find((x) => x.r === m.r + 1 && x.k === m.k >> 1); if (!n) return;
    if (m.k & 1) { n.b = m.w; n.rb = true; } else { n.a = m.w; n.ra = true; }
  }
  // 한 판 결과. gi = 그 경기의 몇 번째 판인지(두 선수가 똑같이 보내므로 먼저 온 것만 셈). side 0 = a 승
  function report(C, id, gi, side, score) {
    const m = find(C, id);
    if (!m || m.s !== 'live' || gi !== m.wa + m.wb || (side !== 0 && side !== 1)) return false;
    if (side === 0) m.wa++; else m.wb++;
    m.g.push([score && score[0] | 0, score && score[1] | 0]);
    if (m.wa >= C.need || m.wb >= C.need) { m.s = 'done'; m.w = m.wa > m.wb ? m.a : m.b; pass(C, m); settle(C); }
    return true;
  }
  // 참가자가 나감: 남은 경기는 모두 기권패
  function drop(C, code) { if (C.over || !C.ps.includes(code) || C.out.includes(code)) return false; C.out.push(code); settle(C); return true; }

  // 풀리그 순위: 이긴 경기 → 판 차이 → 골 득실 → 서로 맞붙은 결과 → 시드
  function table(C) {
    const T = C.ps.map((c, i) => ({ c, i, w: 0, l: 0, gd: 0, pd: 0 })), at = (c) => T.find((x) => x.c === c);
    for (const m of C.ms) {
      if (m.s !== 'done' || !m.w) continue;
      const W = at(m.w), L = at(m.w === m.a ? m.b : m.a); if (!W || !L) continue;
      W.w++; L.l++;
      const A = at(m.a), B = at(m.b), d = m.wa - m.wb, p = m.g.reduce((s, x) => s + x[0] - x[1], 0);
      A.gd += d; B.gd -= d; A.pd += p; B.pd -= p;
    }
    const h2h = (x, y) => { const m = C.ms.find((q) => q.s === 'done' && ((q.a === x.c && q.b === y.c) || (q.a === y.c && q.b === x.c))); return !m || !m.w ? 0 : m.w === x.c ? -1 : 1; };
    return T.sort((x, y) => y.w - x.w || y.gd - x.gd || y.pd - x.pd || h2h(x, y) || x.i - y.i);
  }
  function roundName(C, r) {
    if (C.mode === 'duel') return '친선전';
    if (C.mode === 'league') return `${r + 1}라운드`;
    const left = C.rounds - r; return left === 1 ? '결승' : left === 2 ? '준결승' : `${2 ** left}강`;
  }
  // 받은 대진표가 그릴 수 있는 모양인지(다른 사람이 보낸 값이라 한 번 확인)
  function valid(C) { return !!C && MODE_NAME[C.mode] && NEEDS.includes(C.need) && Number.isInteger(C.rounds) && C.rounds <= MAX && Array.isArray(C.ps) && C.ps.length <= MAX && Array.isArray(C.out) && Array.isArray(C.ms) && C.ms.length <= 40 && C.ms.every((m) => m && /^m[\d-]{1,8}$/.test(m.id) && ['wait', 'live', 'done'].includes(m.s) /* 둘 다 화면의 태그 속성에 그대로 들어간다 */ && Array.isArray(m.g) && Number.isInteger(m.wa) && Number.isInteger(m.wb) && Number.isInteger(m.r) && Number.isInteger(m.k)); }

  BB.Cup = { NEEDS, needText, MODE_NAME, MAX, make, find, live, matchOf, report, drop, table, roundName, valid };
})();

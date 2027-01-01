// 온라인 동기화(롤백 넷코드) — 네트워크 전송과 분리된 순수 로직
// 원리
//  - 두 컴퓨터가 같은 시드·같은 설정으로 같은 결정적 시뮬레이션(sim.js)을 돌린다. 주고받는 것은 '버튼 입력'뿐.
//  - 내 입력은 delay 프레임 뒤에 적용(짧은 입력 지연)하고, 상대 입력이 아직 안 왔으면 '마지막 입력이 계속된다'고
//    예측해서 먼저 진행한다. 나중에 실제 입력이 예측과 다르면 그 프레임으로 되감아(스냅샷) 다시 계산한다(롤백).
//  - 상대보다 너무 앞서 나가면(maxAhead) 잠깐 멈춰 기다린다. 조금 앞서거나 뒤처지면 멈추지 않고 시계만 몇 % 늦추거나 당겨(pace) 맞춘다.
//    [버그 수정 2026-12-22] 전에는 상대 입력이 늦게 오는 만큼(핑) '내가 앞섰다'고 착각해 두 쪽이 동시에 8틱마다 한 번씩 쉬었다
//    → 핑이 높으면 화면이 계속 뚝뚝 끊기고 경기가 12% 느려짐. 이제 서로의 '앞선 정도'를 주고받아 핑을 빼고 진짜 차이만 본다.
//  - 확정된 프레임의 상태 해시를 주기적으로 교환해 두 화면이 정말 같은지 확인한다.
window.BB = window.BB || {};
(function () {
  const clone = (s) => JSON.parse(JSON.stringify(s));

  function createSession(opts) {
    const me = opts.me, rem = 1 - me;
    const delay = opts.delay || 2, maxAhead = opts.maxAhead || 20;
    const S = {
      me, delay, frame: 0,
      state: BB.Sim.createMatch(opts.setup),
      inp: [[], []],          // inp[player][frame] = 확정 입력
      used: [],               // used[frame] = 그 프레임을 계산할 때 쓴 상대 입력(예측 포함)
      snaps: {},              // snaps[f] = frame f를 계산하기 직전 상태
      remConfirmed: -1,       // 상대 입력이 빠짐없이 도착한 마지막 프레임
      remLatest: -1,          // 받은 상대 입력 중 가장 늦은 프레임
      rollbackFrom: Infinity,
      rollbacks: 0, maxRollback: 0, rolled: 0, stalls: 0, ticks: 0, // rolled = 되감아 다시 계산한 프레임 합, ticks = tick을 부른 횟수(멈춘 틱 포함)
      hashesMine: {}, hashesPeer: {}, desync: null, hashedUpTo: -1,
      shown: [],              // 화면·소리로 이미 내보낸 사건 { k: 종류, f: 프레임, gone: 되감아서 다시 확인하는 중 }
      later: [],              // 되감다가 찾았지만 상대 입력이 아직 안 온 구간의 사건 { e, f }: 확정되면 내보낸다(아니었던 일의 소리가 나지 않게)
      sendBuf: [], lead: 0,   // lead = 내가 상대보다 실제로 앞선 프레임 수(부드럽게 평균)
    };
    for (let f = 0; f < delay; f++) { S.inp[0][f] = 0; S.inp[1][f] = 0; }
    S.remConfirmed = delay - 1; S.remLatest = delay - 1;

    function lastKnownRemote(f) {
      for (let k = Math.min(f, S.remLatest); k >= 0; k--) if (S.inp[rem][k] !== undefined) return S.inp[rem][k];
      return 0;
    }
    // [2027-01-01] 연결이 0.2초 넘게 막힌 동안에는 상대가 피했을지 모르는 것(스틸·발목 브레이커)을 미리 외치지 않고, 확정되면 내보낸다
    const HOLD = 12, UNSURE = ['steal', 'broke', 'ankle'];
    // 되감아 다시 계산하면 상대의 사건(스틸·슛·대시 등)이 그때 처음 나타난다. [버그 수정 2026-12-31] 전에는 이것을 버려서 핑이 높으면 상대의 소리와 글자가 절반 가까이 안 나왔다
    //  → 이미 내보낸 것(최대로 되감는 20틱 안의 같은 사건)과 짝지어 보고, 짝이 없는 새 사건만 한 번 내보낸다
    function show(e, f, out, again) {
      const k = [e.type, e.who, e.team, e.pts, e.grade, e.beat].join(); let hit = null;
      for (const o of S.shown) if (o.gone && o.k === k && Math.abs(o.f - f) <= maxAhead && (!hit || Math.abs(o.f - f) < Math.abs(hit.f - f))) hit = o;
      if (hit) { hit.gone = false; hit.f = f; } else if (f > S.remConfirmed && (again || (f - S.remConfirmed > HOLD && UNSURE.includes(e.type)))) S.later.push({ e, f }); else { S.shown.push({ k, f, gone: false }); out.push(e); }
    }
    function simOne(f, out, again) {
      S.snaps[f] = clone(S.state);
      const r = S.inp[rem][f] !== undefined ? S.inp[rem][f] : lastKnownRemote(f);
      S.used[f] = r;
      const ins = me === 0 ? [S.inp[0][f] | 0, r] : [r, S.inp[1][f] | 0];
      BB.Sim.step(S.state, ins);
      for (const e of S.state.events) show(e, f, out, again);
    }
    function doRollback(events) {
      if (S.rollbackFrom === Infinity) return;
      const from = S.rollbackFrom; S.rollbackFrom = Infinity;
      if (!S.snaps[from]) return;
      S.state = clone(S.snaps[from]);
      S.shown = S.shown.filter((o) => o.f > S.frame - 90); for (const o of S.shown) if (o.f >= from) o.gone = true;
      S.later = S.later.filter((x) => x.f < from);
      for (let f = from; f < S.frame; f++) simOne(f, events, true);
      S.rollbacks++; S.rolled += S.frame - from; S.maxRollback = Math.max(S.maxRollback, S.frame - from);
    }
    function checkHashes() {
      // 확정된 프레임(양쪽 입력이 모두 확정되고 이미 계산함)의 해시를 60프레임마다 기록·전송
      const upto = Math.min(S.remConfirmed, S.frame - 1);
      for (let f = Math.ceil((S.hashedUpTo + 1) / 60) * 60; f <= upto; f += 60) {
        const st = S.snaps[f + 1] || (f + 1 === S.frame ? S.state : null);
        if (!st) continue;
        const h = BB.Sim.hash(st);
        S.hashesMine[f] = h; S.sendBuf.push({ t: 'h', f, h });
        if (S.hashesPeer[f] !== undefined && S.hashesPeer[f] !== h && !S.desync) S.desync = f;
        S.hashedUpTo = f;
      }
      // 오래된 스냅샷 정리(확정된 것은 되감을 일이 없음). 해시용으로 60프레임 여유
      for (const k in S.snaps) if (+k < S.remConfirmed - 90) delete S.snaps[k];
    }

    // 받은 입력만 보고 잰 '앞선 정도'(핑이 섞여 있음). 상대가 잰 값과의 차이를 반으로 나누면 핑이 지워진다
    const ahead = () => S.frame - (S.remLatest - delay);
    // 시계 빠르기: 앞섰으면 최대 8% 천천히, 뒤처졌으면 최대 5% 빨리(눈에 안 띄는 정도)
    const pace = () => (S.lead > 0.6 ? 1 - Math.min(0.08, (S.lead - 0.6) * 0.02) : S.lead < -0.6 ? 1 + Math.min(0.05, (-S.lead - 0.6) * 0.015) : 1);
    // 다시 연결됐을 때: 상대가 못 받은 프레임부터 내 입력을 모두 다시 보냄
    function history(f0) {
      const out = [], L = S.inp[me]; if (!Number.isInteger(f0) || f0 < 0) return out;
      for (let f = f0; f < L.length; f += 100) out.push({ t: 'i', f, b: L.slice(f, f + 100).map((x) => x | 0) });
      return out;
    }

    // 매 틱(1/60초) 호출. 반환: { events, stalled }
    function tick(localBits) {
      const events = [];
      S.ticks++;
      doRollback(events);
      if (S.later.length) { const L = S.later; S.later = []; for (const x of L) if (x.f <= S.remConfirmed) show(x.e, x.f, events); else S.later.push(x); }
      // 내 입력을 delay 프레임 뒤로 예약하고 전송(최근 6프레임을 겹쳐 보내 끊김에 대비)
      const lf = S.frame + delay;
      if (S.inp[me][lf] === undefined) S.inp[me][lf] = localBits | 0;
      const from = Math.max(0, lf - 5), bits = [];
      for (let f = from; f <= lf; f++) bits.push(S.inp[me][f] | 0);
      S.sendBuf.push({ t: 'i', f: from, b: bits, a: ahead() });
      // 너무 앞서 있으면 멈춤
      if (S.frame - S.remConfirmed > maxAhead) { S.stalls++; return { events, stalled: true }; }
      simOne(S.frame, events);
      S.frame++;
      checkHashes();
      return { events, stalled: false };
    }

    // 상대 메시지 처리
    function receive(msg) {
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'i') {
        // 상대가 보낸 값 검사(잘못된 메시지로 멈추거나 메모리를 크게 쓰지 않게)
        if (!Array.isArray(msg.b) || !Number.isInteger(msg.f) || msg.f < 0 || msg.f > S.frame + 600 || msg.b.length > 120) return;
        for (let k = 0; k < msg.b.length; k++) {
          const f = msg.f + k, v = msg.b[k] | 0;
          if (S.inp[rem][f] !== undefined) continue;
          S.inp[rem][f] = v;
          if (f > S.remLatest) S.remLatest = f;
          if (f < S.frame && S.used[f] !== v) S.rollbackFrom = Math.min(S.rollbackFrom, f);
        }
        while (S.inp[rem][S.remConfirmed + 1] !== undefined) S.remConfirmed++;
        if (Number.isFinite(msg.a)) S.lead += (Math.max(-60, Math.min(60, (ahead() - msg.a) / 2)) - S.lead) * 0.08;
      } else if (msg.t === 'h' && Number.isInteger(msg.f) && msg.f >= 0) {
        S.hashesPeer[msg.f] = msg.h;
        if (S.hashesMine[msg.f] !== undefined && S.hashesMine[msg.f] !== msg.h && !S.desync) S.desync = msg.f;
      }
    }
    function drain() { const out = S.sendBuf; S.sendBuf = []; return out; }

    return { S, tick, receive, drain, pace, history, get state() { return S.state; } };
  }

  BB.Netcode = { createSession };
})();

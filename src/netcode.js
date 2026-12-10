// 온라인 동기화(롤백 넷코드) — 네트워크 전송과 분리된 순수 로직
// 원리
//  - 두 컴퓨터가 같은 시드·같은 설정으로 같은 결정적 시뮬레이션(sim.js)을 돌린다. 주고받는 것은 '버튼 입력'뿐.
//  - 내 입력은 delay 프레임 뒤에 적용(짧은 입력 지연)하고, 상대 입력이 아직 안 왔으면 '마지막 입력이 계속된다'고
//    예측해서 먼저 진행한다. 나중에 실제 입력이 예측과 다르면 그 프레임으로 되감아(스냅샷) 다시 계산한다(롤백).
//  - 상대보다 너무 앞서 나가면(maxAhead) 잠깐 멈춰 기다리고, 조금 앞서면 속도를 살짝 늦춰 두 화면을 맞춘다.
//  - 확정된 프레임의 상태 해시를 주기적으로 교환해 두 화면이 정말 같은지 확인한다.
window.BB = window.BB || {};
(function () {
  const clone = (s) => JSON.parse(JSON.stringify(s));

  function createSession(opts) {
    const me = opts.me, rem = 1 - me;
    const delay = opts.delay || 2, maxAhead = opts.maxAhead || 14;
    const S = {
      me, delay, frame: 0,
      state: BB.Sim.createMatch(opts.setup),
      inp: [[], []],          // inp[player][frame] = 확정 입력
      used: [],               // used[frame] = 그 프레임을 계산할 때 쓴 상대 입력(예측 포함)
      snaps: {},              // snaps[f] = frame f를 계산하기 직전 상태
      remConfirmed: -1,       // 상대 입력이 빠짐없이 도착한 마지막 프레임
      remLatest: -1,          // 받은 상대 입력 중 가장 늦은 프레임
      rollbackFrom: Infinity,
      rollbacks: 0, maxRollback: 0, stalls: 0, ticks: 0,
      hashesMine: {}, hashesPeer: {}, desync: null, hashedUpTo: -1,
      sendBuf: [],
    };
    for (let f = 0; f < delay; f++) { S.inp[0][f] = 0; S.inp[1][f] = 0; }
    S.remConfirmed = delay - 1; S.remLatest = delay - 1;

    function lastKnownRemote(f) {
      for (let k = Math.min(f, S.remLatest); k >= 0; k--) if (S.inp[rem][k] !== undefined) return S.inp[rem][k];
      return 0;
    }
    function simOne(f, collect) {
      S.snaps[f] = clone(S.state);
      const r = S.inp[rem][f] !== undefined ? S.inp[rem][f] : lastKnownRemote(f);
      S.used[f] = r;
      const ins = me === 0 ? [S.inp[0][f] | 0, r] : [r, S.inp[1][f] | 0];
      BB.Sim.step(S.state, ins);
      if (collect) for (const e of S.state.events) collect.push(e);
    }
    function doRollback() {
      if (S.rollbackFrom === Infinity) return;
      const from = S.rollbackFrom; S.rollbackFrom = Infinity;
      if (!S.snaps[from]) return;
      S.state = clone(S.snaps[from]);
      for (let f = from; f < S.frame; f++) simOne(f, null);
      S.rollbacks++; S.maxRollback = Math.max(S.maxRollback, S.frame - from);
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

    // 매 틱(1/60초) 호출. 반환: { events, stalled }
    function tick(localBits) {
      const events = [];
      S.ticks++;
      doRollback();
      // 내 입력을 delay 프레임 뒤로 예약하고 전송(최근 6프레임을 겹쳐 보내 끊김에 대비)
      const lf = S.frame + delay;
      if (S.inp[me][lf] === undefined) S.inp[me][lf] = localBits | 0;
      const from = Math.max(0, lf - 5), bits = [];
      for (let f = from; f <= lf; f++) bits.push(S.inp[me][f] | 0);
      S.sendBuf.push({ t: 'i', f: from, b: bits });
      // 너무 앞서 있으면 멈춤
      if (S.frame - S.remConfirmed > maxAhead) { S.stalls++; return { events, stalled: true }; }
      // 조금 앞서 있으면 가끔 한 틱 쉬어 상대와 보폭을 맞춤
      const remFrameEst = S.remLatest - delay;
      if (S.frame - remFrameEst > 4 && S.ticks % 8 === 0) return { events, stalled: false, waited: true };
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
      } else if (msg.t === 'h' && Number.isInteger(msg.f) && msg.f >= 0) {
        S.hashesPeer[msg.f] = msg.h;
        if (S.hashesMine[msg.f] !== undefined && S.hashesMine[msg.f] !== msg.h && !S.desync) S.desync = msg.f;
      }
    }
    function drain() { const out = S.sendBuf; S.sendBuf = []; return out; }

    return { S, tick, receive, drain, get state() { return S.state; } };
  }

  BB.Netcode = { createSession };
})();

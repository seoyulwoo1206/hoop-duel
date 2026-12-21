// 패치 공고: 업데이트 뒤 첫 화면에서 한 번 띄우고, 첫 화면의 '📢 패치 노트' 버튼으로 다시 볼 수 있다.
// [사용자 요청 2026-12-21] "밸런스 패치 공고해 줘"
window.BB = window.BB || {};
(function () {
  const C = BB.CONFIG;
  const NOTES = [
    {
      id: '2026-12-21', title: '12월 21일 밸런스 패치', sub: '새 기술 5개 · 슛 교실 · 대시·자석 손 너프 · AI 수비 수정',
      sections: [
        { h: '🆕 새 기술', items: [
          ['🔄 더블 클러치', '덩크 점프 중 ↓ → 공을 허리 아래로 내렸다가 반대 손 레이업. 레이업은 블록할 수 없고 약 76% 들어가요.'],
          ['🐍 유로 스텝', '골대 쪽으로 대시하다가 ↓ → 두 걸음으로 비켜 가요. 앞을 막은 수비가 60% 확률로 휘청, 0.9초 동안 슛 견제 무시.'],
          ['🪶 플로터', '골대로 달리면서 X (림에서 1.4~3.4m) → 공을 높이 띄워 블록 손 위로. 블록 불가, 거리별 55~78%.'],
          ['↩️ 페이더웨이', '골대 반대쪽 방향키를 누른 채 ↑ → 뒤로 물러나며 점프슛. 수비 견제 무시, 대신 초록 칸이 20% 좁아요.'],
          ['🪞 뱅크슛 조준', '점프슛을 뗄 때 ↓를 누르고 있으면 백보드를 노려요(림에서 1.2~4.6m). 초록 밖이어도 +12%, 들어가면 반드시 백보드를 맞고 쏙.'],
        ] },
        { h: '🎯 새 연습', items: [
          ['슛 교실', '첫 화면에 새 버튼! 초록 타이밍 · 제자리 슛 · 3점슛 · 뱅크슛 · 페이더웨이 · 플로터 6과정.'],
          ['마무리 기술', '기술 배우기에 새 탭: 셀프 앨리웁 · 더블 클러치 · 유로 스텝. 모든 과정에 시범 영상이 있어요.'],
        ] },
        { h: '⚖️ 밸런스', items: [
          ['💨 대시 (너프)', `쿨타임 1.1 → ${C.dashCooldown}초 · 공을 들고 대시하면 거리 −10% · 대시가 끝난 뒤 스틸 무적 0.12 → ${C.evadeAfter}초`],
          ['🧲 자석 손 (너프)', `사거리 ${C.magnetRange}m (밖이면 발동하지 않고 게이지는 그대로) · 공이 날아오는 시간 0.5 → ${C.magnetTime}초 · 상대가 ${C.magnetLock}초 뒤부터 날아오는 공을 가로챌 수 있음 · 게이지 충전 −15%`],
          ['🤖 AI 수비 (수정)', '코트 끝에서 버티면 압박하지 않던 문제 수정: 0.8초 뒤 따라 나와 붙어요. 지고 있거나 남은 시간 20초 안이면 바로 나와요.'],
          ['🤖 AI 공격', 'AI도 유로 스텝 · 플로터 · 페이더웨이 · 더블 클러치 · 뱅크슛을 상황에 맞게 써요.'],
        ] },
      ],
    },
  ];
  const KEY = 'hd_patch_seen';
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function html(n) {
    return `<div class="pn-head"><div class="pn-badge">📢 패치 공고</div><div class="pn-title">${esc(n.title)}</div><div class="pn-sub">${esc(n.sub)}</div></div>` +
      n.sections.map((s) => `<div class="pn-sec"><h3>${esc(s.h)}</h3>${s.items.map(([a, b]) => `<div class="pn-item"><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>`).join('');
  }
  function show() {
    const el = document.getElementById('patchNote'); if (!el) return;
    document.getElementById('pnBody').innerHTML = html(NOTES[0]);
    el.classList.remove('hidden');
    try { localStorage.setItem(KEY, NOTES[0].id); } catch (e) { /* 저장 불가 */ }
  }
  function hide() { const el = document.getElementById('patchNote'); if (el) el.classList.add('hidden'); }
  function isOpen() { const el = document.getElementById('patchNote'); return !!el && !el.classList.contains('hidden'); }
  function unseen() { try { return localStorage.getItem(KEY) !== NOTES[0].id; } catch (e) { return false; } }
  BB.Patch = { NOTES, show, hide, isOpen, unseen };
})();

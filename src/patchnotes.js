// 업데이트 소식(뉴스): 새 소식이 있으면 첫 화면에서 한 번 자동으로 띄우고, 첫 화면의 '📰 업데이트 소식' 버튼으로 언제든 다시 본다.
// [사용자 요청 2026-12-21] "밸런스 패치 공고해 줘", "항상 크게 패치를 하면 공고를 올려 줘", "업데이트 소식 전하는 창, 뉴스처럼"
//  → 새 패치는 NEWS 맨 앞에 추가한다(맨 앞 id가 바뀌면 다시 자동으로 뜸).
window.BB = window.BB || {};
(function () {
  const C = BB.CONFIG;
  const pc = (v) => Math.round(v * 100) + '%';
  const NEWS = [
    {
      id: '2026-12-22k', date: '12월 22일', tag: '개선', title: '세리머니가 부드러워졌어요',
      sub: '덩크가 꽂히는 순간 멈칫하던 문제를 고쳤어요',
      sections: [
        { h: '🏆 세리머니', items: [
          ['끊김', '큰 글자와 3D 선수를 경기 시작할 때 미리 준비해 둬서, 덩크 순간에 멈추지 않아요'],
          ['경기 중 글자', '득점·특수기 글자가 튀어나올 때도 훨씬 가벼워졌어요'],
        ] },
        { h: '🏅 랭크 리그', items: [
          ['상대 별명', '별명이 플레이 스타일과 맞아요. 이제 "밤의 슈터"는 진짜 슈터예요'],
        ] },
      ],
    },
    {
      id: '2026-12-22j', date: '12월 22일', tag: '수정', title: '온라인 재대전 버그 수정',
      sub: '경기가 끝났는데 한쪽만 멈춰 있던 문제를 고쳤어요',
      sections: [
        { h: '🌐 온라인 대전', items: [
          ['재대전', '한쪽에 결과 화면과 재대전 버튼이 안 뜨던 문제를 고쳤어요. 두 사람 모두 새로고침(Ctrl+F5) 해 주세요'],
          ['안내', '상대가 재대전을 누르면 바로 알려 줘요. 야투율 표도 그대로 남아 있어요'],
        ] },
      ],
    },
    {
      id: '2026-12-22i', date: '12월 22일', tag: '새 기능', title: '승리 · 패배 세리머니!',
      sub: '이기면 상대 위로 덩크를 꽂고 승리 포즈! 상대는 옆에서 좌절해요',
      sections: [
        { h: '🏆 선수마다 다른 승리 덩크', items: [
          ['파워', '드레 파워 투핸드 · 태오 불도저 · 솔 툭 얹기 · 준호 토마호크 · 맥스 스카이 원핸드'],
          ['기술', '코피 윈드밀 · 레이 레그 스루 · 시온 360 · 레오 비하인드 백'],
          ['묘기', '미나 공중제비 · 유나 플라잉 · 카이 서핑'],
        ] },
        { h: '😭 진 상대', items: [
          ['내가 졌을 때', '좌절하는 내 선수를 비추고 "패배"가 떠요. 다음 판에 갚아 주세요!'],
          ['좌절', '막으려고 뛰었다가 덩크를 맞고 무릎을 꿇어요. 바닥을 치거나 고개를 푹 떨궈요'],
        ] },
        { h: '📊 결과 화면', items: [
          ['야투율', '포즈를 잡은 선수 옆에 점수와 야투율이 함께 나와요'],
          ['넘기기', 'Space · Enter · 클릭'],
        ] },
      ],
    },
    {
      id: '2026-12-22f', date: '12월 22일', tag: '새 모습', title: '선수 전원 새 모습!',
      sub: '선수 12명과 오 코치를 새 3D 캐릭터로 바꿨어요',
      sections: [
        { h: '🏀 새 3D 캐릭터', items: [
          ['선수 12명', '얼굴, 머리 모양, 체격, 등번호가 모두 달라졌어요. 맥스의 고글, 유나의 포니테일, 솔의 안경까지 그대로!'],
          ['오 코치', '스토리에서 호루라기를 건 새 모습으로 만나요'],
          ['유니폼', '상점에서 모은 유니폼 색도 그대로 입어요'],
        ] },
      ],
    },
    {
      id: '2026-12-22d', date: '12월 22일', tag: '밸런스', title: '랭크 MAX 난이도 상승 · 학습형 출몰',
      sub: 'MAX 레전드가 더 어려워지고, 마스터부터 학습형 AI가 나타나요',
      sections: [
        { h: '🔥 MAX 레전드 가는 길', items: [
          ['승리 점수', '+20 → +18, 연승 보너스 최대 +15 → +6'],
          ['패배 점수', '티어가 높을수록 많이 깎여요(브론즈 −5 ~ 마스터 −21)'],
          ['승급전', '다이아 → 마스터, 마스터 → MAX는 2번 연속 이겨야 해요'],
          ['마스터', '승급전까지 300점 → 400점'],
          ['이미 올라간 티어', '그대로예요. 내려가지 않아요'],
        ] },
        { h: '🧠 학습형 출몰', items: [
          ['마스터', '열 번에 네 번쯤 학습형 AI가 상대로 나와요'],
          ['MAX 승급전 · MAX 레전드', '항상 학습형이에요. 내 버릇을 읽고 전술을 바꿔요'],
        ] },
      ],
    },
    {
      id: '2026-12-22c', date: '12월 22일', tag: '수정', title: '스토리 화면 정리',
      sub: '잘리던 인물 그림을 고치고 배경을 경기장으로 바꿨어요',
      sections: [
        { h: '🎭 스토리', items: [
          ['인물', '얼굴이 반쯤 잘려 나오던 문제를 고쳤어요. 네모난 테두리도 없앴어요'],
          ['배경', '빈 하늘 대신 그 장의 경기장이 흐리게 보여요'],
        ] },
      ],
    },
    {
      id: '2026-12-22b', date: '12월 22일', tag: '편의', title: '하이라이트 넘겨 보기',
      sub: '명장면·풀 하이라이트를 장면별로 앞뒤로 넘길 수 있어요',
      sections: [
        { h: '🎬 하이라이트', items: [
          ['넘기기', '◀ ▶ 버튼, ← → 키, 또는 화면을 옆으로 밀기'],
          ['바로 가기', '아래쪽 점을 누르면 그 장면으로 바로 가요(마우스를 올리면 장면 이름이 보여요)'],
        ] },
      ],
    },
    {
      id: '2026-12-22a', date: '12월 22일', tag: '연습', title: '슬로모션 기술 설명 · 손 들기 레슨',
      sub: '기술마다 멈춰 가며 무슨 키를, 언제, 왜 누르는지 알려 줘요',
      sections: [
        { h: '🐢 슬로모션 설명', note: '기술 배우기의 시범이 끝나면 한 번 더 천천히 보여 주면서, 중요한 순간마다 화면을 멈추고 설명해요. 레슨 19개 모두 바뀌었어요.', items: [
          ['설명 카드', '언제 쓰는 기술인지 → 누를 키 → 결과 순서로 나와요'],
          ['조작', 'Space 다음 설명 · Enter 바로 연습 · R 처음부터'],
        ] },
        { h: '🙌 손 들기 레슨', items: [
          ['위치', '기술 배우기 → 기본기'],
          ['연습', '상대가 X슛과 점프슛을 번갈아 노려요. 앞에 붙어서 ↓를 꾹!'],
        ] },
        { h: '🛠️ 버그 수정', items: [
          ['더블 클러치', '덩크에 속아 먼저 뛴 수비에게도 늘 막히던 문제를 고쳤어요. 이제 공을 놓는 순간에 맞춰 뛴 수비만 막을 수 있어요'],
          ['골밑 레이업', '골대 바로 밑까지 파고든 더블 클러치가 최대 15%만 들어가던 문제를 고쳤어요(원래대로 약 ' + pc(C.clutchProb) + ')'],
        ] },
      ],
    },
    {
      id: '2026-12-21d', date: '12월 21일', tag: '수비 패치', title: '수비 강화 · 버저비터 수정',
      sub: '↓로 손 들기 · 플로터도 블록 · 버저비터가 백보드에 맞아도 끝까지',
      sections: [
        { h: '✋ 새 수비 기술: 손 들기', note: '공격수 앞에서 ↓를 꾹 누르고 있으면 두 손을 들어 슛을 방해해요. 손 든 동안은 조금 느리게 움직여요.',
          items: [
            ['X 제자리슛', '손 든 수비가 앞 ' + C.guardRange + 'm 안에 있으면 쏠 수 없어요'],
            ['↑ 점프슛', '초록 영역이 ' + pc(1 - C.guardGreenMul) + ' 줄어요'],
            ['블록 점프', '이제 ↑로만 해요(↓는 손 들기)'],
          ] },
        { h: '🧱 플로터 · 더블 클러치 블록', items: [
          ['예전', '레이업 계열은 아예 막을 수 없었어요'],
          ['지금', '공이 떠오르는 동안, 수비가 점프 꼭대기에 있을 때 손에 닿으면 블록! 슛하는 순간 바로 뛰면 맞아요'],
        ] },
        { h: '🛠️ 버그 수정', items: [
          ['버저비터', '종료 직전에 던진 공이 림·백보드에 맞으면 그 자리에서 경기가 끝나던 문제 → 공이 바닥에 닿거나 누가 잡을 때까지 기다려서, 튕겨 들어가면 득점으로 인정'],
          ['골대 밑 슛', '림 바로 밑에서 위로 던진 슛이 거의 다 들어가던 문제 → 최대 ' + pc(C.underRimProb) + ', 백보드 뒤에서 던지면 안 들어가요'],
        ] },
      ],
    },
    {
      id: '2026-12-21c', date: '12월 21일', tag: '밸런스', title: '실제 농구 야투율 반영',
      sub: '위치·동작·수비 거리에 따라 슛 성공률이 달라져요 · 결과 화면에 야투 기록',
      sections: [
        { h: '🏀 위치별 성공률', note: 'NBA 기록(오픈 3점 약 38%, 바짝 붙은 수비 앞 약 30%, 골밑 마무리 60~70%대)의 순서와 차이를 따르되, 게임이라 실제보다 잘 들어가게 맞췄어요.',
          table: { head: ['위치', '초록', '노랑(초록 옆)', '노랑(바깥)', '빨강'], rows: [
            ['골밑 (덩크 거리 끝)', 0], ['페인트 끝', 1], ['3점 라인', 2], ['먼 3점', 3], ['하프코트 근처', 4],
          ].map(([n, k]) => [n, pc(C.fgPerfect[k]), pc(C.fgGood[k]), pc(C.fgOk[k]), pc(C.fgBad[k])]) } },
        { h: '🛡️ 수비 거리', items: [
          ['수비 1m 안', `성공률 ×${C.contestNearMul}`],
          ['바짝 붙음 (0.55m 안)', `성공률 ×${C.contestTightMul}`],
          ['견제 무시', '페이더웨이 · 펌프 페이크 직후 · 유로 스텝 직후 · 불꽃 손 · 응원 메가폰'],
        ] },
        { h: '🤸 동작별', items: [
          ['덩크 · 앨리웁', '그대로 확실해요(대신 블록이 변수)'],
          ['더블 클러치', `${pc(C.clutchProb)} (76%에서 조정)`],
          ['플로터', `${pc(C.floaterProbFar)}~${pc(C.floaterProbNear)} (55~78%에서 조정)`],
          ['페이더웨이', `같은 위치 점프슛의 ×${C.fadeProbMul}, 견제 무시`],
          ['불꽃 손 · 조준경 · 클러치 카드', '예전처럼 초록이면 무조건 성공'],
        ] },
        { h: '📊 새 기능', items: [
          ['야투 기록', '경기가 끝나면 결과 화면에 양쪽 선수의 골밑 · 미들 · 3점 성공/시도와 야투율이 나와요.'],
        ] },
      ],
    },
    {
      id: '2026-12-21b', date: '12월 21일', tag: '새 기술', title: '새 기술 5개 · 밸런스 패치',
      sub: '새 기술 5개 · 슛 교실 · 대시·자석 손 너프 · AI 수비 수정',
      sections: [
        { h: '🆕 새 기술', items: [
          ['🔄 더블 클러치', '덩크 점프 중 ↓ → 공을 허리 아래로 내렸다가 반대 손 레이업. 레이업은 블록할 수 없어요.'],
          ['🐍 유로 스텝', '골대 쪽으로 대시하다가 ↓ → 두 걸음으로 비켜 가요. 앞을 막은 수비가 60% 확률로 휘청, 0.9초 동안 슛 견제 무시.'],
          ['🪶 플로터', '골대로 달리면서 X (림에서 1.4~3.4m) → 공을 높이 띄워 블록 손 위로. 블록 불가.'],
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
    {
      id: '2026-12-21a', date: '12월 21일', tag: '새 기술', title: '셀프 앨리웁 추가',
      sub: '공을 들고 골대로 대시하는 중 ↑',
      sections: [{ h: '🙌 셀프 앨리웁', items: [
        ['쓰는 법', '공을 들고 골대 쪽으로 대시하다가 림에서 1.4~4m 거리에서 ↑'],
        ['동작', '공을 림 위로 띄우고 뛰어올라 공중에서 잡아 내리꽂아요(덩크 2점). 공이 올라가는 동안 수비가 같이 뛰면 막혀요.'],
      ] }],
    },
    {
      id: '2026-12-21w', date: '12월 21일', tag: '커리어', title: '주간 순위 · 미션 보상 모두 받기',
      sub: '가상 선수 29명과 겨루는 주간 리그',
      sections: [{ h: '🏆 커리어', items: [
        ['주간 순위', '이번 주 도장·랭크 경기 포인트로 가상 선수 29명과 순위 경쟁. 월요일 0시 마감, 순위에 따라 코인·토큰 보상.'],
        ['보상 모두 받기', '미션 탭 맨 위 버튼 하나로 받을 수 있는 보상을 한 번에.'],
        ['미션 정리', '조건을 채울 수 없는 목표·미션은 뽑히지 않아요. 특수기 득점은 "특수기 쓰고 6초 안에 득점"으로.'],
      ] }],
    },
    {
      id: '2026-12-21s', date: '12월 21일', tag: '경기', title: '뱅크슛 · 공중 특수기 · 3점 라인 이동',
      sub: '끊김 해결도 함께',
      sections: [{ h: '🏀 경기', items: [
        ['뱅크슛', '들어가는 중거리 슛 일부가 백보드를 맞고 들어가요.'],
        ['공중 특수기', '점프 중·슛 게이지를 모으는 중에도 Z로 특수기를 쓸 수 있어요.'],
        ['3점 라인', '골대에서 더 멀리. 두 골대의 3점 라인이 코트 가운데에서 교차해요.'],
        ['끊김 해결', '3D 선수 화면과 화면 해상도 자동 조절 때문에 생기던 끊김을 고쳤어요.'],
      ] }],
    },
  ];
  const KEY = 'hd_patch_seen';
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let openId = NEWS[0].id;
  function article(n) {
    return n.sections.map((s) => `<div class="pn-sec"><h3>${esc(s.h)}</h3>` +
      (s.note ? `<div class="pn-note">${esc(s.note)}</div>` : '') +
      (s.table ? `<table class="pn-tab"><tr>${s.table.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${s.table.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>` : '') +
      (s.items || []).map(([a, b]) => `<div class="pn-item"><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('') + '</div>').join('');
  }
  function render() {
    const seen = lastSeen();
    document.getElementById('pnBody').innerHTML = `<div class="pn-head"><div class="pn-title">📰 업데이트 소식</div><div class="pn-sub">후프 듀얼의 새 기능과 밸런스 변경을 알려 드려요</div></div>` +
      NEWS.map((n, k) => {
        const on = n.id === openId, isNew = seen !== null && NEWS.findIndex((q) => q.id === seen) > k || seen === null && k === 0;
        return `<div class="pn-card${on ? ' on' : ''}" data-news="${n.id}"><div class="pn-row"><span class="pn-date">${esc(n.date)}</span><span class="pn-tag">${esc(n.tag)}</span>${isNew ? '<span class="pn-new">NEW</span>' : ''}<b>${esc(n.title)}</b><span class="pn-more">${on ? '▲' : '▼'}</span></div><div class="pn-s">${esc(n.sub)}</div>${on ? `<div class="pn-art">${article(n)}</div>` : ''}</div>`;
      }).join('');
    document.querySelectorAll('[data-news]').forEach((el) => el.querySelector('.pn-row').addEventListener('click', () => { openId = openId === el.dataset.news ? '' : el.dataset.news; render(); }));
  }
  function lastSeen() { try { const v = localStorage.getItem(KEY); return v === '2026-12-21' ? '2026-12-21b' : v; } catch (e) { return NEWS[0].id; } } // (첫 공고의 옛 id)
  // [사용자 요청 2026-12-22] "새로운 거 안 올라왔으면 다시 안 뜨는 걸로" → 본 소식 id를 모두 기억한다.
  //  (맨 앞 id 하나만 비교하면, 브라우저가 잠깐 옛 버전을 불러왔을 때 이미 본 소식이 또 떴다)
  function seenIds() { try { const v = JSON.parse(localStorage.getItem(KEY + '_ids')); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function show(auto) { // auto: 첫 화면에서 저절로 뜬 것
    document.getElementById('pnClose').textContent = auto === true ? '다시 보지 않기 (Enter)' : '확인 (Enter)';
    document.getElementById('pnOnce').classList.toggle('hidden', auto !== true);
    const el = document.getElementById('patchNote'); if (!el) return;
    openId = NEWS[0].id; render();
    el.classList.remove('hidden');
    document.getElementById('pnBody').scrollTop = 0;
    try { localStorage.setItem(KEY + '_ids', JSON.stringify([...new Set(seenIds().concat(NEWS.map((n) => n.id)))])); localStorage.setItem(KEY, NEWS[0].id); } catch (e) { /* 저장 불가 */ }
  }
  function hide() { const el = document.getElementById('patchNote'); if (el) el.classList.add('hidden'); }
  function isOpen() { const el = document.getElementById('patchNote'); return !!el && !el.classList.contains('hidden'); }
  function unseen() { return lastSeen() !== NEWS[0].id && seenIds().indexOf(NEWS[0].id) < 0; }
  BB.Patch = { NEWS, show, hide, isOpen, unseen };
})();

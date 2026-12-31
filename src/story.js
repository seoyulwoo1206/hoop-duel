// 커리어 스토리: "7번 코트를 지켜라" — 장(지역)마다 시작·마무리 장면, 도장마다 경기 전 대화·경기 후 한마디
// [사용자 피드백 2026-12-17] "커리어 좀 더 많이 만들고 스토리 형식으로도" → 이 파일은 이야기 글과 장면 재생만 맡는다.
//  - 등장인물은 모두 이 게임만의 가상 인물. 오 코치는 경기에는 안 나오는 안내 역할.
//  - 장면은 한 번 보면 저장되고(커리어 저장), 커리어 '스토리' 탭에서 다시 볼 수 있다.
//  - 대사 한 줄 = [누가, 글, 표정]. 누가: 'me'(나) · 'op'(이 도장 상대) · 'coach' · 'nar'(해설) · 선수 키('zion' 등)
window.BB = window.BB || {};
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const COACH = 'coach';

  // ── 장 시작(in:)·마무리(out:) 장면 ─────────────────────
  const SCENES = {
    'in:street': [
      ['nar', '비가 그친 저녁, 동네 끝의 낡은 농구 코트. 사람들은 이곳을 "7번 코트"라고 불렀다.'],
      ['nar', '골대 기둥에 종이 한 장이 붙어 있다. "이 코트는 다음 달 철거되어 주차장이 됩니다."'],
      [COACH, '{me}, 또 혼자 슛 연습이냐? 이 코트도 이제 한 달 남았다더라.'],
      ['me', '철거라니요… 전설의 7번 준호가 처음 공을 잡은 데가 여기잖아요!', 'sad'],
      [COACH, '그래서 말인데. 이 코트 출신이 전국에서 이름을 날리면, 구청도 함부로 못 부수겠지?'],
      [COACH, '동네 고수들부터 이겨 봐. 그리고 동네 관장 코피한테 인정받아라.'],
      ['me', '좋아요. 7번 코트, 제가 지킬게요!', 'roar'],
    ],
    'out:street': [
      ['kofi', '7번 코트에서 이렇게 끈질긴 녀석은 오랜만이다.', 'happy'],
      ['kofi', '옛날 준호 형도 딱 너처럼 뛰었지. 이 코트, 네가 지켜라.'],
      [COACH, '다음은 학교 체육관이다. 교내 리그에서 우승하면 지역 대회 추천서를 써 주지.'],
      ['nar', '그날 밤, 코트 밖 가로등 아래에서 누군가 휴대폰으로 경기를 찍고 있었다.'],
    ],
    'in:school': [
      ['nar', '교내 리그 첫날. 체육관 바닥이 반짝반짝 빛난다.'],
      [COACH, '농구부 애들은 기본기가 탄탄하다. 동네처럼 막 들이대면 안 돼.'],
      ['tae', '어? 놀이터에서 만났던 {me}! 나 농구부 들어갔어!', 'happy'],
      ['me', '반갑다! 근데 봐주는 건 없어.', 'happy'],
      [COACH, '목표는 농구부 주장 솔. 이기면 지역 대회 추천서는 네 거다.'],
    ],
    'out:school': [
      ['sol', '인정. 우리 농구부가 전부 졌네.', 'happy'],
      ['sol', '지역 대회 추천서는 코치님한테 맡겨 놨어. 가서 학교 이름도 좀 날려 줘.'],
      [COACH, '그 전에 네온 시티 밤거리 리그부터 다녀와라. 거기서 진짜 실전을 배운다.'],
      ['nar', '학교 게시판에 "7번 코트 지키기 서명"이 붙었다. 이름이 하나둘 늘기 시작했다.'],
    ],
    'in:city': [
      ['nar', '네온이 꺼지지 않는 도시. 밤마다 지하철 고가 아래 코트에서 리그가 열린다.'],
      ['max', '{me}! 나 밤엔 여기서 연습해. 이 도시는 동네랑 차원이 달라.'],
      [COACH, '여기 애들은 능력 카드를 쓴다. 상대 카드를 잘 보고 들어가.'],
      ['me', '시티 관장 드레를 이기면 되는 거죠?'],
      [COACH, '그래. 그리고… 요즘 후드 쓴 녀석 하나가 리그를 돌아다닌다더라. 조심해.'],
    ],
    'out:city': [
      ['dre', '하… 내 덩크가 막힐 줄이야. 시티 관장 자리, 오늘만 빌려준다.'],
      ['zion', '생각보다 하네. 근데 네 플레이, 벌써 다 읽혔어.', 'smirk'],
      ['me', '너, 그 후드…! 이름이 뭐야?', 'focus'],
      ['zion', '시온. AXIS 아카데미. 지역 대회에서 보자. 길거리 농구가 왜 끝났는지 보여 줄게.'],
      ['nar', '시온은 태블릿에 무언가를 적으며 사라졌다.'],
    ],
    'in:region': [
      ['nar', '지역 대회. 체육관 가득 학교 응원단의 함성이 울린다.'],
      [COACH, '예선부터 결승까지 쉬지 않고 간다. 아이템을 쓰는 상대도 있으니 조심해라.'],
      [COACH, '아이템은 경기 중에 C. 이름표 옆 원이 초록으로 깜빡이면 쓸 수 있어.'],
      ['me', '시온도 이 대회에 나오겠죠?'],
      [COACH, '아마 결승에서 만날 거다. 거기까지 올라가 봐.'],
    ],
    'out:region': [
      ['leo', '지역 우승컵, 가져가. 대신 전국에서 지면 내가 다시 찾으러 간다.', 'happy'],
      ['zion', '결승에서 진 건 데이터가 모자라서야. 다음엔 아니야.', 'focus'],
      [COACH, '전국 대회 전에 해변 컵에 나가자. 모래 위에서 뛰면 다리가 강해진다.'],
      ['nar', '지역 신문 한 귀퉁이에 작은 기사가 실렸다. "7번 코트 출신, 지역 대회 우승"'],
    ],
    'in:beach': [
      ['nar', '파도 소리와 함께 열리는 여름 해변 컵. 바닷바람에 공이 살짝 흔들린다.'],
      ['kai', '어이, 도시에서 온 친구! 여긴 내 바다야. 모래 위에서 대시는 생각보다 무겁다고.'],
      [COACH, '여기선 거의 모든 상대가 아이템을 쓴다. 상대 아이템이 켜지면 한 박자 쉬어 가.'],
      ['me', '해변의 왕 카이… 꼭 이기고 전국 대회 간다!', 'roar'],
    ],
    'out:beach': [
      ['kai', '파도보다 빠른 녀석은 처음이네. 전국에서 다시 붙자!', 'happy'],
      [COACH, '{me}, 이거 봐라. 7번 코트 서명이 천 명을 넘었다.'],
      ['me', '전국 대회에서 우승하면… 진짜 지킬 수 있겠죠?', 'hope'],
      [COACH, '그래. 그리고 거기엔 시온도 온다.'],
    ],
    'in:nation': [
      ['nar', '돔 스타디움. 수만 명의 관중과 전국 방송 카메라.'],
      ['zion', 'AXIS 시스템은 네 경기를 전부 학습했어. 이번엔 우리가 이긴다.'],
      ['me', '나도 그동안 놀기만 한 건 아니거든.', 'smirk'],
      [COACH, '여기서부턴 카드 두 장에 아이템까지 쓰는 상대들이다. 상대 정보부터 꼭 읽고 들어가.'],
    ],
    'out:nation': [
      ['mina', '전국 우승… 축하해. 너한테 진 건 하나도 안 억울해.', 'happy'],
      ['nar', '방송 인터뷰. "7번 코트를 지키고 싶어요!" 그 한마디가 전국에 퍼졌다.'],
      ['nar', '그날 밤, 7번 코트에 낯선 사람이 찾아왔다. 등번호 7번이 박힌 낡은 저지.'],
      ['jun', '네가 그 녀석이냐. 내 코트를 지키겠다고 한 게.'],
      ['jun', '챔피언십에서 기다리마. 날 이기면 그 말, 믿어 주지.', 'focus'],
    ],
    'in:champ': [
      ['nar', '챔피언십. 각 지역 최강자들만 오르는 무대.'],
      [COACH, '준호… 10년 만에 코트에 돌아왔구나.'],
      ['jun', '실력은 말로 증명하는 게 아니다. 마지막에 보자.'],
      ['me', '전설이든 뭐든, 이번엔 제가 이깁니다!', 'roar'],
    ],
    'out:champ': [
      ['jun', '…졌다. 이 저지, 가져가라. 이제 7번은 네 거다.', 'happy'],
      ['nar', '다음 날 구청 발표. "7번 코트 철거 보류. 월드 투어 결과를 보고 다시 결정합니다."'],
      ['zion', '월드 투어에서 기다릴게. 이번엔 너만 학습한 AXIS 완성판이야.', 'focus'],
      ['me', '좋아. 마지막 승부다.', 'focus'],
    ],
    'in:world': [
      ['nar', '월드 투어. 세계 각지의 전설들이 한자리에 모였다.'],
      [COACH, '여기 상대들은 카드·아이템·특수기를 전부 쓴다. 네가 배운 걸 다 꺼내.'],
      ['zion', '결승에서 기다린다. 네가 경기할 때마다 나는 너를 더 배워.'],
      ['me', '나도 경기마다 늘어. 그게 길거리 농구야.', 'smirk'],
    ],
    'out:world': [ // 엔딩
      ['zion', '…예측이 틀렸어. 처음이야.', 'sad'],
      ['zion', '데이터로는 안 보이는 게 있구나. 다음엔 나도 길거리 코트에서 뛰어 볼래.', 'hope'],
      ['nar', '월드 투어 우승. 7번 코트는 철거 대신 새 바닥과 새 조명을 얻었다.'],
      ['nar', '코트 입구에 새 간판이 걸렸다. "후프 듀얼 코트 — 누구나 와서 한 판!"'],
      [COACH, '잘했다, {me}. 이제 여기서 새 꼬마들이 공을 잡겠지.'],
      ['me', '그리고 누군가 또 저를 이기러 오겠죠. 언제든 환영이에요!', 'happy'],
      ['nar', '— 끝. 하지만 별 모으기와 랭크 리그는 계속된다.'],
    ],
  };

  // ── 도장마다: 경기 전 대화(pre, 처음 도전할 때 한 번) · 이긴 뒤(win) · 진 뒤(lose) 상대 한마디 ──
  const ST = {
    // 1장 동네 코트
    'street-1': { pre: [['op', '너도 농구해? 나 미끄럼틀 타고 내려오면서 덩크 연습했다!', 'happy'], [COACH, '저 꼬마는 무조건 골대로 달려든다. 골대 앞 길만 막고 있어도 반은 이긴 거야.'], ['me', '좋아, 첫 판이다!', 'focus']],
      win: '우와… 다음엔 진짜 이길 거야!', lose: '히히, 내가 더 빨랐지롱!' },
    'street-2': { pre: [['op', '줄넘기 2단 뛰기 500번이 내 준비 운동이야. 내 슛은 안 떨어져.', 'smirk'], [COACH, '슈터한테는 바짝 붙어. 상대가 슛하려고 뛰는 순간 같이 ↑로 블록!']],
      win: '…다음엔 꼭 복수할 거야. 기억해 둬!', lose: '거리만 주면 다 들어간다니까. 더 붙었어야지!' },
    'street-3': { pre: [['op', '이 골목은 아무도 못 지나가. 공 들고 오면 바로 뺏는다.'], [COACH, '손이 빠른 녀석이야. ↓ 페이크로 띄우고, 대시나 크로스오버로 스틸을 피해.']],
      win: '…골목이 뚫렸네. 너 좀 하는데?', lose: '골목에선 내가 왕이야. 공 간수 잘해.' },
    'street-4': { pre: [['op', '삼각김밥 걸고 한 판 어때? 내 드리블은 눈으로 못 따라와.', 'smirk'], ['me', '삼각김밥은 내가 먹는다!', 'happy'], [COACH, '흔드는 데 속지 말고, 슛할 때만 붙어.']],
      win: '자, 삼각김밥. 참치마요로 골랐어.', lose: '삼각김밥 잘 먹을게~' },
    'street-6': { pre: [['op', '이 동네 처음 왔는데, 여기가 그 7번 코트야? 생각보다 낡았네.'], ['me', '낡아도 우리 코트야. 한 판 해 보면 알걸?', 'focus']],
      win: '인정. 이 코트, 이상하게 슛 감이 좋네.', lose: '이제 이 동네 1등은 나야.' },
    'street-7': { pre: [['op', '배달 가는 길에 딱 한 판! 10분 안에 끝낸다.'], [COACH, '대시로 들이받는 녀석이다. 덩크하려고 뛸 때 맞춰서 블록!']],
      win: '이런, 배달 늦었다! 다음엔 안 봐준다!', lose: '배달도 덩크도 총알 배송~' },
    'street-5': { pre: [['nar', '7번 코트 한가운데, 동네 관장 코피가 팔짱을 끼고 서 있다.'], ['op', '준호 형이 떠난 뒤로 이 코트는 내가 지켜 왔다.'], ['op', '코트를 지키겠다고? 그럼 나부터 넘어 봐.', 'smirk'], [COACH, '코피는 스틸 장인이다. 공을 오래 들고 있지 말고, 대시로 빠져나가.']],
      win: '…좋아. 오늘부터 7번 코트는 너한테 맡긴다.', lose: '아직이다. 공 지키는 법부터 다시 배워 와.' },
    // 2장 학교 체육관
    'school-1': { pre: [['op', '드디어 붙는다! 나 키도 3cm 컸다!', 'happy'], ['me', '오, 진짜 컸네? 그래도 봐주진 않아.', 'happy'], [COACH, '골밑 리바운드는 잘 잡는다. 밖에서 쏘는 게 좋아.']],
      win: '선배들한테 또 혼나겠다… 그래도 재밌었어!', lose: '봤지? 나 이제 농구부야!' },
    'school-2': { pre: [['op', '딩동댕~ 방송부입니다. 오늘 점심 특집, "줄넘기 저격수의 복수전"!', 'happy'], ['me', '또 너야? 이 학교 학생이었구나!'], [COACH, '클러치 카드: 경기 막판에 슛이 더 잘 들어간다. 끝까지 붙어.']],
      win: '…이건 방송에 내보내지 말아야지.', lose: '복수 성공~ 점심 방송에서 자랑해야지!' },
    'school-3': { pre: [['op', '100m 11초대. 농구는 결국 누가 더 빠르냐야.'], [COACH, '빠르기만 하고 멈추는 게 서툴러. 길을 막고 기다려.']],
      win: '속도로 안 되는 것도 있구나…', lose: '결승선 먼저 통과~' },
    'school-4': { pre: [['op', '드리블도 춤이야. 리듬 타는 거 보여 줄게.', 'smirk'], [COACH, '크로스오버로 흔든다. 슛할 때만 바짝 붙어.']],
      win: '리듬이 끊겼어… 너, 박자감 좋다?', lose: '원, 투, 쓰리… 넌 박자를 놓쳤어.' },
    'school-5': { pre: [['op', '나 이 학교로 전학 왔어. 이번엔 진짜 실력 보여 준다.'], [COACH, '페이크 카드를 쓴다. ↓로 흔들어도 바로 뛰지 마. 진짜 슛에만 블록.']],
      win: '또 졌네… 너 따라가려면 연습 두 배다.', lose: '이제 나도 이 학교 에이스야!' },
    'school-6': { pre: [['op', '골목에서 진 거 계속 생각났어. 이번엔 농구부 부주장으로서 막는다.', 'focus'], [COACH, '스틸 카드다. 공을 오래 들고 있지 말고 빨리 쏴.']],
      win: '…주장한테 다음은 네가 막아 달라고 해야겠다.', lose: '골목 빚은 갚았다.' },
    'school-7': { pre: [['nar', '체육관 불이 켜지고, 농구부 전원이 벤치에 앉았다.'], ['op', '교내 리그 결승이다. 골밑은 한 번도 안 내줬지.'], [COACH, '솔은 블록과 리바운드가 강하다. 페이크로 먼저 띄우고 밖에서 쏴.'], ['me', '골밑이 막히면 밖에서 넣으면 되지!', 'roar']],
      win: '…졌다. 지역 대회 추천서는 네 거다.', lose: '골밑은 내 땅이야. 다시 와.' },
    // 3장 네온 시티
    'city-1': { pre: [['op', '{me}! 우리 또 만났네. 여긴 카드 쓰는 녀석들 천지야. 조심해.'], [COACH, '클러치 카드. 막판에 점수를 벌려 놔야 편하다.']],
      win: '역시… 너랑 하면 실력이 느는 것 같아.', lose: '도시 물 좀 먹었지?' },
    'city-2': { pre: [['op', '어? 배달할 때 만났던! 여긴 내 진짜 무대야.', 'smirk'], [COACH, '덩크 하나만 판다. 골밑에서 기다렸다가 점프에 맞춰 블록.']],
      win: '지하철 막차 놓치겠다… 다음에 다시!', lose: '막차보다 빠른 덩크, 봤지?' },
    'city-3': { pre: [['op', '학교에선 졌지만, 밤의 골목은 달라.', 'smirk'], [COACH, '발목 브레이커 카드! 크로스오버할 때 너무 붙으면 넘어진다. 한 발 떨어져.']],
      win: '…네온 아래선 질 줄 몰랐는데.', lose: '발목 조심하라 그랬지~' },
    'city-4': { pre: [['op', '골목, 학교, 그리고 여기. 이번엔 진짜다.', 'focus'], ['me', '세 번째네. 이번에도 내가 이긴다.', 'smirk']],
      win: '…너한텐 손이 안 닿아.', lose: '드디어 이겼다!' },
    'city-6': { pre: [['op', '편의점 알바는 그만뒀어. 이젠 오토바이 배달왕이지.'], [COACH, '로켓 운동화 아이템. 갑자기 빨라지니 한 발 물러서서 막아.']],
      win: '삼각김밥 말고 이번엔 치킨 쏜다.', lose: '배달 완료~' },
    'city-7': { pre: [['nar', '코트 구석, 후드를 깊게 눌러쓴 사람이 태블릿을 보고 있다.'], ['op', '7번 코트 출신이라며. 네 경기 영상, 전부 봤어.'], ['op', '슛 전에 늘 한 발 옆으로 가지. 데이터로는 다 보여.', 'smirk'], ['me', '…누구야, 너?', 'focus']],
      win: '흥미롭네. 오늘은 데이터가 모자랐던 걸로 하지.', lose: '봐, 예측대로야.' },
    'city-5': { pre: [['op', '도시의 왕은 나야. 덩크 배터리 꽉 채우고 간다!', 'roar'], [COACH, '드레는 특수기 게이지가 빨리 찬다. 특수기를 쓸 때는 정면에 서지 마.']],
      win: '하… 시티 관장 자리, 오늘만 빌려준다.', lose: '도시는 그렇게 만만하지 않아.' },
    // 4장 지역 대회
    'region-6': { pre: [['op', '나 이번 지역 3점 대회 우승했어. 너랑은 결승에서 만나고 싶었는데, 예선이네.'], [COACH, '에너지 충전 카드: 특수기가 빨리 찬다. 무지개 3점 조심.']],
      win: '예선 탈락… 그래도 응원할게, {me}!', lose: '3점 대회 챔프는 다르지?' },
    'region-7': { pre: [['op', '학교에서 진 뒤로 훈련만 했어. 질주 본능, 보여 줄게.'], [COACH, '퀵스텝 카드. 대시를 두 배 자주 쓴다. 골밑에서 기다려.']],
      win: '다리가 아니라 머리로 뛰는구나, 너.', lose: '속도는 거짓말 안 해!' },
    'region-1': { pre: [['op', '교내 리그 이후로 골밑 마무리를 연습했다. 이번엔 다를 거야.'], [COACH, '튕긴 공을 다시 밀어 넣는다. 리바운드 싸움에서 지지 마.']],
      win: '역시 네가 추천서 받을 만했네.', lose: '골밑 마무리, 늘었지?' },
    'region-2': { pre: [['op', '8강이다. 네온 시티에서 페이크를 더 갈고닦았어.', 'smirk'], [COACH, '↓로 흔들어도 바로 뛰지 마. 진짜 슛에만 블록.']],
      win: '또 너냐… 결승까지 가라. 꼭!', lose: '이번엔 내가 이겼다!' },
    'region-3': { pre: [['op', '7번 코트를 맡겼더니 여기까지 올라왔구나.', 'happy'], ['op', '근데 대회에선 봐주는 거 없다. 장갑 끼고 간다.'], [COACH, '끈끈이 장갑: 스틸이 강해진다. 공을 오래 들고 있지 마.']],
      win: '됐다. 이제 진짜 동네 자랑이다.', lose: '아직 내 제자 수준이군.' },
    'region-4': { pre: [['nar', '결승 상대는 AXIS 아카데미의 시온.'], ['op', 'AXIS는 상대 습관을 데이터로 본다. 넌 경기 막판에 슛이 짧아지지.'], [COACH, '신경 쓰지 마. 데이터로 못 읽는 게 길거리 농구야.'], ['me', '그럼 데이터에 없는 걸 보여 줄게.', 'roar']],
      win: '…결승에서 진 건 데이터가 모자라서야.', lose: '예측 정확도, 92%.' },
    'region-5': { pre: [['nar', '우승자는 지난해 챔피언 레오와 챔피언 매치를 치른다.'], ['op', '편의점, 오토바이, 그리고 지난해 지역 챔피언. 그게 다 나야.', 'smirk'], [COACH, '스프링 아이템에 덩크, 발목 브레이커까지. 거리를 두고 블록 타이밍만 노려.']],
      win: '지역 우승컵, 가져가. 전국에서 지면 다시 찾으러 간다!', lose: '챔피언 자리, 아직은 내 거야.' },
    // 5장 해변 컵
    'beach-1': { pre: [['op', '여름엔 라이프가드 알바 중. 바다에서 공 뺏는 연습도 했지.'], ['me', '레이! 넌 어디든 있구나.', 'happy'], [COACH, '끈끈이 장갑. 공 들고 오래 서 있지 마.']],
      win: '호루라기 불어야겠다. 반칙급 실력이야.', lose: '구조 완료~ 공은 내가 건졌어.' },
    'beach-2': { pre: [['op', '노을 질 때 쏘는 슛이 제일 예뻐. 조준경 아이템도 챙겼지.'], [COACH, '조준경: 잠깐 초록 칸이 넓어진다. 아이템이 켜지면 꼭 붙어.']],
      win: '노을이 너무 눈부셨던 걸로 할게.', lose: '노을만큼 예쁜 3점, 봤어?' },
    'beach-3': { pre: [['op', '모래에서 뛰었더니 다리가 튼튼해졌다. 덩크가 더 높아졌지!', 'roar'], [COACH, '스프링 아이템. 덩크가 높으니 일찍 뛰지 말고 반 박자 늦게.']],
      win: '모래가 신발에 들어갔어… 핑계 아님!', lose: '바다까지 들리는 덩크!' },
    'beach-4': { pre: [['op', '파도처럼 밀었다 당기는 스텝, 새로 만들었어.', 'smirk'], [COACH, '미끄럼 왁스: 바닥에 깔아 둔 걸 밟으면 미끄러져 멈춘다. 발밑을 보고 움직여.']],
      win: '파도가 반대로 쳤네… 다음 파도는 다를걸?', lose: '철썩~ 발목 조심!' },
    'beach-5': { pre: [['op', '해변 구조대에서 일하면서 골밑을 더 단단하게 만들었다.'], [COACH, '블록 반응이 빠르다. 페이크 한 번, 그다음 슛.']],
      win: '넌 구조가 필요 없겠다.', lose: '골밑 구조 완료.' },
    'beach-6': { pre: [['op', '선글라스 끼면 햇빛 걱정 없지. 클러치 카드도 챙겼다.', 'smirk'], [COACH, '막판에 강하다. 점수 차를 미리 벌려 놔.']],
      win: '선글라스 탓이야. 진짜야.', lose: '해변의 3점왕, 맥스!' },
    'beach-7': { pre: [['nar', '해변 컵 결승. 파도 소리 사이로 관중들이 카이의 이름을 외친다.'], ['op', '여긴 내 바다야. 모래 위에서 내 대시는 못 잡아.'], [COACH, '번개 특수기에 로켓 운동화까지 쓴다. 특수기 게이지를 보고 미리 물러서.']],
      win: '파도보다 빠른 녀석은 처음이네. 전국에서 다시 붙자!', lose: '바다는 아직 내 편이야.' },
    // 6장 전국 대회
    'nation-1': { pre: [['op', '말했지? 전국에서 다시 붙자고.', 'happy'], [COACH, '오뚝이 카드: 멈춰도 금방 다시 움직인다. 정면 승부는 피하고 블록 타이밍으로.']],
      win: '역시 너야. 이번 대회 꼭 우승해.', lose: '바다에서 진 거, 갚았다!' },
    'nation-2': { pre: [['op', '줄넘기 저격수, 방송부, 3점 챔프, 노을 저격수… 오늘은 클러치 퀸이야.'], ['me', '너랑 몇 번째야, 대체!', 'happy'], [COACH, '막판 슛이 무섭다. 마지막 15초엔 한 발 더 붙어.']],
      win: '이제 인정할게. 넌 내 최고 라이벌이야.', lose: '클러치 퀸의 마지막 슛!' },
    'nation-3': { pre: [['op', '골밑 신입, 구조대 센터, 이제 철벽 센터다.'], [COACH, '보호대에 철벽 카드. 밖에서 쏘는 게 답이야.']],
      win: '철벽에도 구멍이 있었네.', lose: '철벽은 철벽이지.' },
    'nation-4': { pre: [['op', '몇 번 졌는지 세다가 그만뒀어. 오늘은 수비의 신이다.', 'focus'], [COACH, '미끄럼 왁스와 철벽 카드. 빈틈은 페이크로 만들어.']],
      win: '…너는 내 수비 인생 최고의 숙제야.', lose: '드디어 신이 됐다.' },
    'nation-6': { pre: [['op', '지역 대표로 다시 왔다. 우승컵 찾으러 간다고 했지?', 'smirk'], [COACH, '발목 브레이커와 덩크. 크로스오버할 때 바짝 붙지 마.']],
      win: '우승컵, 이번에도 네 거네.', lose: '약속대로 찾으러 왔다!' },
    'nation-7': { pre: [['nar', '준결승. AXIS 아카데미 벤치에 노트북 다섯 대가 켜져 있다.'], ['op', 'AXIS 시스템은 이제 너를 87% 예측해.'], ['me', '그럼 나머지 13%로 이기면 되지.', 'roar']],
      win: '13%가… 이렇게 컸나.', lose: '예측 정확도 100%.' },
    'nation-5': { pre: [['nar', '전국 대회 결승. 돔 스타디움을 가득 채운 관중.'], ['op', '학교, 네온 시티, 해변… 그리고 결승. 우리 참 많이 만났다.', 'smirk'], [COACH, '자석 특수기로 공을 끌어간다. 공이 없을 때도 방심하지 마. 메가폰은 지고 있을 때 쓴다.']],
      win: '전국 우승… 축하해.', lose: '결승 무대는 내가 더 익숙해.' },
    // 7장 챔피언십
    'champ-1': { pre: [['op', '덩크왕 결정전이다. 오늘은 막차 따위 상관없어!', 'roar'], [COACH, '덩크에 퀵스텝까지. 골밑을 지켜.']],
      win: '덩크왕 왕관, 너한테 잘 어울리네.', lose: '왕은 하나다!' },
    'champ-2': { pre: [['op', '불꽃 특수기. AXIS가 새로 짠 공격이야.'], [COACH, '불꽃은 6초 동안 초록 칸이 넓어진다. 그동안은 무조건 붙어.']],
      win: '아직 데이터가 모자라… 월드 투어까지 기다려.', lose: '불꽃 예측, 성공.' },
    'champ-3': { pre: [['op', '준호 형이 돌아왔다더라. 형 만나기 전에, 나부터 넘어.'], [COACH, '스틸 머신이다. 공을 오래 들지 말고 대시로 빠져.']],
      win: '준호 형한테 전해라. 동네에 진짜가 나왔다고.', lose: '준호 형 만나기엔 아직이야.' },
    'champ-4': { pre: [['op', '동네 이웃끼리 챔피언십이라니. 근데 양보는 없다.', 'happy'], [COACH, '아주 멀리서도 쏜다. 원 밖에서도 붙어 있어.']],
      win: '넌 진짜 내 목표야. 계속 쫓아갈게.', lose: '장거리 포, 발사 완료!' },
    'champ-6': { pre: [['op', '골밑의 산. 마지막까지 안 무너진다.'], [COACH, '카드 세 장에 리바운드까지 강하다. 한 번에 깔끔하게 넣어.']],
      win: '산도 무너지는구나.', lose: '산은 움직이지 않는다.' },
    'champ-7': { pre: [['op', '이번엔 실수 없는 슛만 쏠 거야. 무결점.', 'focus'], [COACH, '준호가 바로 다음이다. 여기서 지치지 마.']],
      win: '가서 이겨. 7번 코트 이름 걸고!', lose: '무결점, 성공!' },
    'champ-5': { pre: [['nar', '결승 상대가 코트에 들어서자 관중석이 조용해졌다.'], ['op', '7번 코트를 지키겠다는 게 너냐.'], ['op', '실력은 말로 증명하는 게 아니다.', 'focus'], [COACH, '저 사람은 막판에 절대 안 놓친다. 처음부터 점수를 벌려.'], ['me', '오늘은 제가 이깁니다!', 'roar']],
      win: '…7번 코트에서 나보다 늦게 남아 있던 녀석은 네가 처음이다.', lose: '아직이다. 코트에 더 늦게까지 남아 있어 봐.' },
    // 8장 월드 투어
    'world-1': { pre: [['op', '월드 투어에서 또 만나네! 이번엔 회오리 스핀까지 챙겼어.', 'happy'], [COACH, '회오리 스핀: 돌며 돌진해서 수비를 날린다. 특수기가 켜지면 옆으로 비켜.']],
      win: '세계 무대에서도 넌 빠르구나.', lose: '세계의 바다도 내 편!' },
    'world-2': { pre: [['op', '월드 센터. 카드 세 장에 보호대까지.'], [COACH, '블록, 리바운드, 철벽. 3점으로 넘겨.']],
      win: '산 너머 산이었는데… 넌 다 넘는구나.', lose: '월드 골밑은 다르다.' },
    'world-3': { pre: [['op', '자석 마술사. 이번엔 공도, 관중도 내 쪽으로 끌어올 거야.', 'smirk'], [COACH, '자석 특수기 조심. 공을 잡으면 빨리 처리해.']],
      win: '끌려간 건 나였네.', lose: '철컥, 공은 내 거~' },
    'world-4': { pre: [['op', '발목 사냥꾼. 이번엔 진짜 발목 노린다.', 'smirk'], [COACH, '크로스오버에 너무 붙지 마. 한 발 떨어져서 슛만 막아.']],
      win: '네 발목은 강철이냐.', lose: '사냥 성공!' },
    'world-6': { pre: [['op', '하늘을 나는 드레! 오늘 덩크는 대기권까지 간다!', 'roar'], [COACH, '카드 세 장 덩커. 블록 한 번이 경기를 바꾼다.']],
      win: '착륙 실패… 다음엔 우주까지!', lose: '대기권 돌파!' },
    'world-7': { pre: [['op', '월드 3점왕이 됐어. 동네 이웃 둘이 여기까지 왔네.', 'happy'], ['op', '결승 전에 마지막으로, 진짜 실력으로 붙자.', 'focus'], [COACH, '카드 세 장 슈터. 원 밖에서 절대 놓치지 마.']],
      win: '가라, {me}. 시온 이기고 오면 7번 코트에서 한 판 하자!', lose: '3점왕은 쉽게 안 진다!' },
    'world-5': { pre: [['nar', '월드 투어 결승. 시온의 이어폰에서 분석 음성이 흘러나온다.'], ['op', 'AXIS 완성판. 너랑 경기할 때마다 나는 너를 더 배워.'], ['op', '네가 지면 질수록 난 더 강해져.', 'smirk'], [COACH, '학습형이다. 같은 수만 쓰면 읽힌다. 슛 위치, 페이크, 대시를 계속 바꿔.'], ['me', '나도 경기마다 늘어. 그게 길거리 농구야!', 'roar']],
      win: '…예측이 틀렸어. 처음이야.', lose: '학습 완료. 다음 경기는 더 정확할 거야.' },
  };

  // ── 어떤 장면을 보여 줄지 ─────────────────────────────
  const CR = () => BB.Career;
  function seen(id) { return !!CR().load().story.seen[id]; }
  function markSeen(ids) { const d = CR().load(); for (const id of ids) d.story.seen[id] = true; CR().save(); }
  // 도장을 시작할 때: (앞 장 마무리를 아직 안 봤으면) → (이 장 시작을 아직 안 봤으면) → (이 도장 첫 도전이면 경기 전 대화)
  function queueFor(st) {
    if (!st || st.kind === 'rank') return [];
    const C = CR(), d = C.load(), out = [], ch = C.CHAPTERS[st.ci];
    if (st.ci > 0) { const prev = C.CHAPTERS[st.ci - 1]; if (d.chapterDone[prev.id] && !seen('out:' + prev.id)) out.push('out:' + prev.id); }
    if (!seen('in:' + ch.id)) out.push('in:' + ch.id);
    if (ST[st.id] && !d.wins[st.id] && !seen('pre:' + st.id)) out.push('pre:' + st.id);
    return out;
  }
  // 스토리 탭용 목록
  function chapterList() {
    const C = CR(), d = C.load();
    return C.CHAPTERS.map((ch, ci) => ({ ch, ci, open: C.chapterOpen(ci), done: !!d.chapterDone[ch.id], inSeen: seen('in:' + ch.id), outSeen: seen('out:' + ch.id) }));
  }

  // ── 장면 재생(화면) ──────────────────────────────────
  const ALT = ['tae', 'jun', 'yuna', 'kofi'];
  let P = null; // { lines, i, typed, timer, onDone }

  function chapterOf(id) {
    const C = CR(), key = id.split(':')[1];
    if (id.startsWith('pre:')) return C.stageById(key);
    return { ci: C.CHAPTERS.findIndex((c) => c.id === key) };
  }
  function labelOf(id) {
    const C = CR(), [kind, key] = id.split(':');
    if (kind === 'pre') { const st = C.stageById(key), ch = C.CHAPTERS[st.ci]; return `${st.ci + 1}장 ${ch.icon} ${ch.name} · ${st.boss ? '👑 관장전' : `도장 ${st.si + 1}`} — ${st.title}`; }
    const ci = C.CHAPTERS.findIndex((c) => c.id === key), ch = C.CHAPTERS[ci];
    if (kind === 'out' && key === 'world') return '🏁 엔딩 — 7번 코트의 약속';
    return `${ci + 1}장 ${ch.icon} ${ch.name}${kind === 'in' ? (ci === 0 ? ' · 프롤로그' : ' · 시작') : ' · 마무리'}`;
  }
  // 대사 한 줄 → 화면에 그릴 정보
  // 남이 나를 부르는 말. 이름을 안 정했으면(main.js가 '나'를 줌) '친구'라고 부른다
  const call = (me) => (me.name === '나' ? '친구' : me.name);
  function resolve(line, id, me) {
    const [who, text, face] = line, R = BB.Screens.getR(), C = CR();
    const look = (k) => (k === me.look ? ALT.find((x) => x !== me.look) : k);
    const out = { text: (BB.keyText ? BB.keyText(String(text)) : String(text)).replace(/\{me\}/g, call(me)), face: face || null, label: labelOf(id), ci: chapterOf(id).ci };
    if (who === 'nar') return Object.assign(out, { side: 'N', name: '' });
    if (who === 'me') return Object.assign(out, { side: 'L', name: me.name, look: me.look, face: face || 'normal' });
    if (who === COACH) return Object.assign(out, { side: 'R', name: '오 코치', look: 'coach', team: 0, kit: 'street', face: face || 'normal' });
    if (who === 'op') { const st = C.stageById(id.split(':')[1]); const nm = R.CHARS[st.char].name; return Object.assign(out, { side: 'R', name: st.title.indexOf(nm) >= 0 ? st.title : `${nm} · ${st.title}`, look: look(st.char), team: 1, face: face || 'smirk' }); }
    return Object.assign(out, { side: 'R', name: R.CHARS[who] ? R.CHARS[who].name : who, look: look(who), team: 1, face: face || 'normal' });
  }
  function play(ids, me, onDone) {
    ids = ids.filter((id) => SCENES[id] || (id.startsWith('pre:') && ST[id.slice(4)]));
    if (!ids.length) { onDone(); return false; }
    markSeen(ids);
    const lines = [];
    for (const id of ids) for (const l of (SCENES[id] || ST[id.slice(4)].pre)) lines.push(resolve(l, id, me));
    P = { lines, i: -1, me, onDone, typed: 0, timer: null, rightLook: null };
    show(0);
    return true;
  }
  function paint(cv, look, team, kit, face) { BB.Screens.getR().drawPortrait(cv, look, team, kit, face); }
  function show(i) {
    const L = P.lines[i], prev = P.lines[i - 1]; P.i = i;
    const A = BB.ARENAS[CR().CHAPTERS[Math.max(0, L.ci)].arena] || BB.ARENAS.dusk;
    const box = $('story');
    // [사용자 피드백 2026-12-22] "이런 이미지들 깔끔하게" → 빈 하늘·바닥 색 대신 그 장의 경기장을 흐리게 깔아 둔다(뒤의 게임 화면을 비침)
    BB.Screens.getR().setArena(CR().CHAPTERS[Math.max(0, L.ci)].arena);
    box.style.background = `linear-gradient(180deg, ${A.sky[0]}22 0%, rgba(10,8,30,0.12) 55%, rgba(10,8,30,0.6) 100%)`;
    $('stChap').textContent = L.label;
    if (!prev || prev.label !== L.label) { const c = $('stChap'); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
    // 왼쪽 = 나(항상), 오른쪽 = 지금(또는 마지막) 말한 다른 사람
    paint($('stL'), P.me.look, 0, P.me.kit, L.side === 'L' ? L.face : 'normal');
    let right = L.side === 'R' ? L : null;
    if (!right) for (let k = i - 1; k >= 0 && !right; k--) if (P.lines[k].side === 'R') right = P.lines[k];
    if (!right) for (let k = i + 1; k < P.lines.length && !right; k++) if (P.lines[k].side === 'R') right = Object.assign({}, P.lines[k], { face: 'normal' });
    $('stR').classList.toggle('gone', !right);
    if (right) paint($('stR'), right.look, right.team, right.kit || null, L === right ? right.face : 'normal');
    $('stL').classList.toggle('talk', L.side === 'L'); $('stR').classList.toggle('talk', L.side === 'R');
    $('stBox').classList.toggle('nar', L.side === 'N'); $('stBox').classList.toggle('right', L.side === 'R');
    $('stName').textContent = L.name; $('stName').classList.toggle('hidden', !L.name);
    $('stPage').textContent = `${i + 1} / ${P.lines.length}`;
    clearInterval(P.timer); P.typed = 0; $('stText').textContent = '';
    P.timer = setInterval(() => { P.typed += 2; $('stText').textContent = L.text.slice(0, P.typed); if (P.typed >= L.text.length) { clearInterval(P.timer); P.timer = null; } }, 24);
  }
  function next() {
    if (!P) return;
    const L = P.lines[P.i];
    if (P.timer) { clearInterval(P.timer); P.timer = null; $('stText').textContent = L.text; return; } // 글이 나오는 중이면 먼저 다 보여 줌
    if (P.i + 1 < P.lines.length) show(P.i + 1); else finish();
  }
  function finish() { if (!P) return; clearInterval(P.timer); const cb = P.onDone; P = null; cb(); }
  function key(e) {
    if (e.code === 'Enter' || e.code === 'Space' || e.code === 'ArrowRight') { e.preventDefault(); next(); }
    else if (e.code === 'Escape') { e.preventDefault(); finish(); }
  }
  $('stBox').addEventListener('click', next);
  $('stL').addEventListener('click', next); $('stR').addEventListener('click', next);
  $('stSkip').addEventListener('click', (e) => { e.stopPropagation(); finish(); });

  // 결과 화면: 상대 한마디(이긴 뒤·진 뒤)
  function resultLine(st, won, me) {
    const myLook = me.look;
    const s = st && ST[st.id]; if (!s) return '';
    const R = BB.Screens.getR(), look = st.char === myLook ? ALT.find((x) => x !== myLook) : st.char;
    const nm = R.CHARS[st.char].name;
    return `<div class="saybox"><canvas width="132" height="110" data-look="${look}" data-team="1" data-face="${won ? 'sad' : 'happy'}"></canvas>
      <div class="saytxt"><b>${esc(st.title.indexOf(nm) >= 0 ? st.title : nm + ' · ' + st.title)}</b>${esc((won ? s.win : s.lose).replace(/\{me\}/g, call(me)))}</div></div>`;
  }

  BB.Story = { SCENES, ST, queueFor, play, key, next, finish, chapterList, resultLine, labelOf, resolve, active: () => !!P };
})();

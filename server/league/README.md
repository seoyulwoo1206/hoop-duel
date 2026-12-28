# 주간 리그 서버

온라인 대전 결과를 모아 진짜 사람들끼리 순위를 겨루게 하는 작은 서버입니다. Cloudflare Workers(프로그램)와 D1(데이터베이스)을 씁니다.
게임은 이 서버 없이도 모두 돌아가고, `src/league.js`의 주소가 비어 있으면 커리어에는 가상 순위가 나옵니다.

## 저장하는 것

무작위 번호, 별명, 고른 선수, 리그 경기의 점수와 시각. 이메일, 인터넷 주소, 친구 코드, 커리어 기록은 저장하지 않습니다.
'리그 참가'를 누른 사람만 보내고, '리그 나가기'를 누르면 그 사람의 기록이 모두 지워집니다. 경기 기록은 15일이 지나면 지웁니다(순위는 남음).

## 규칙

- 두 사람이 각자 보낸 결과가 같을 때만 승점을 줍니다. 승 3, 연장패 1, 패 0. 승점이 같으면 득실 차, 승 수 순서입니다.
- 같은 상대와는 24시간에 5판까지. 한 주는 월요일 0시(한국 시각)에 바뀝니다.
- 경기 중에 나가면: 4점 이상 이기고 있었으면 무효, 그 밖에는 0:10 몰수패입니다. 말없이 사라지면 3분 뒤에 정해집니다.
- 두 사람의 연결만 끊기고 둘 다 인터넷은 되면 무효입니다.
- 못 막는 것: 둘이 짜고 보내는 결과, 게임 파일을 고쳐서 거짓으로 알리는 것 일부.

## 처음 올리기

1. Cloudflare에 가입합니다(무료 요금제).
2. 이 폴더에서 차례로 실행합니다.
   - `npx wrangler login` : 브라우저에서 허용
   - `npx wrangler d1 create hoop-duel-league` : 나온 `database_id`를 `wrangler.jsonc`에 넣기
   - `npx wrangler d1 execute hoop-duel-league --remote --file=schema.sql`
   - `npx wrangler deploy` : 나온 주소(`https://….workers.dev`)를 `src/league.js` 맨 위 `URL_`에 넣기
3. `npm run bump` 뒤에 게임을 배포합니다.

## 관리

나쁜 별명 숨기기(번호 앞 4자리는 순위표에서 별명이 겹칠 때 보임):

`npx wrangler d1 execute hoop-duel-league --remote --command "UPDATE players SET hidden = 1 WHERE name = '별명'"`

## 무료 한도

Workers는 하루 요청 10만 번, D1은 하루 읽기 500만 줄·쓰기 10만 줄입니다. 한도를 넘으면 돈이 나가는 것이 아니라 다음 날 오전 9시(한국 시각)까지 순위가 멈춥니다. 게임은 계속됩니다.

## 내 컴퓨터에서 시험

- `node tools/league-test.js` : 규칙 검사
- `node tools/league-local.js` : 시험 서버(8787). 게임을 `http://localhost:8765/?league=8787`로 열면 연결됩니다. 창 두 개로 시험할 때는 `&who=a`, `&who=b`를 붙입니다.

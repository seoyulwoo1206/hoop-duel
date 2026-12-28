-- 후프 듀얼 주간 리그 데이터베이스(Cloudflare D1). 여러 번 실행해도 괜찮다
-- 담는 것: 무작위 번호, 별명, 고른 선수, 경기 점수. 이메일·주소·친구 코드는 담지 않는다
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, look TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL
) WITHOUT ROWID;
-- state: 0 진행 중이거나 확인을 기다림 / 1 반영 / 2 두 사람의 말이 다름 / 3 같은 상대와 하루 한도를 넘음 / 4 둘 다 연결이 끊김 / 5 크게 이기던 사람이 나감
-- starts: 시작을 알린 사람(1 왼쪽, 2 오른쪽, 3 둘 다). side: 끝까지 한 결과를 먼저 보낸 쪽. la, lb: 상대와 끊겼다고 알려 온 시각. claim, cside: '상대가 나갔다'고 알려 온 시각과 쪽. ff: 나가서 끝난 경기
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY, pair TEXT NOT NULL, week TEXT NOT NULL, a TEXT NOT NULL, b TEXT NOT NULL, at INTEGER NOT NULL, state INTEGER NOT NULL DEFAULT 0,
  starts INTEGER NOT NULL DEFAULT 0, side INTEGER, sa INTEGER, sb INTEGER, ot INTEGER NOT NULL DEFAULT 0,
  la INTEGER, lb INTEGER, claim INTEGER, cside INTEGER, ff INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS matches_claim ON matches (claim) WHERE state = 0 AND claim IS NOT NULL;
CREATE INDEX IF NOT EXISTS matches_pair ON matches (pair, at);
-- week: 월요일 날짜(한국 시각) 또는 'all'(전체). p 승점, gd 득실 차
CREATE TABLE IF NOT EXISTS standings (
  week TEXT NOT NULL, id TEXT NOT NULL, p INTEGER NOT NULL, gd INTEGER NOT NULL, w INTEGER NOT NULL, g INTEGER NOT NULL,
  PRIMARY KEY (week, id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS standings_rank ON standings (week, p DESC, gd DESC, w DESC);

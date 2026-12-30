-- 후프 듀얼 주간 리그 데이터베이스(Cloudflare D1). 여러 번 실행해도 괜찮다
-- 담는 것: 무작위 번호, 별명, 고른 선수, 경기 점수. 이메일·주소·친구 코드는 담지 않는다
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, look TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL
) WITHOUT ROWID;
-- state: 0 진행 중이거나 확인을 기다림 / 1 반영 / 2 두 사람의 말이 다름 / 3 같은 상대와 하루 한도를 넘음 / 4 둘 다 연결이 끊김 / 5 크게 이기던 사람이 나감 / 6 이긴 사람이 그 경기를 버리고 다른 경기를 시작했음
-- starts: 시작을 알린 사람(1 왼쪽, 2 오른쪽, 3 둘 다). 끝을 알리지 않고 다른 경기를 시작한 사람은 4(왼쪽), 8(오른쪽)을 더함. side: 끝까지 한 결과를 먼저 보낸 쪽. la, lb: 상대와 끊겼다고 알려 온 시각. claim, cside: 상대를 기다리기 시작한 시각과 까닭(숫자의 뜻은 worker.mjs의 decide). ot: 1 연장 / 2 연장이지만 진 쪽이 하루 한도를 채워 승점 없음. ff: 1 나가서 끝난 경기 / 2 둘 다 끊긴 경기의 몰수패 / 3 몰수패만 기록하고 이긴 쪽에는 아무것도 안 더함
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
-- 하루 한도를 세는 줄: 그 사람이 언제 승점을 얻었나 등. 상대가 누구였는지는 담지 않고, 24시간이 지나면 지운다(나가면 바로)
-- kind: 1 승점 얻음 / 2 참가한 지 하루가 안 된 상대에게서 승점 얻음 / 3 끊김 무효를 씀 / 4 끊김으로 이김. n: 같은 시각끼리 겹치지 않게 하는 무작위 수
CREATE TABLE IF NOT EXISTS marks (
  id TEXT NOT NULL, at INTEGER NOT NULL, kind INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (id, at, kind, n)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS marks_at ON marks (at);
-- 그 사람이 가장 나중에 시작한 경기 하나(여러 경기를 동시에 하는 것을 막는 데 씀). mid에는 상대의 번호도 들어 있어서 둘 중 누가 리그를 나가도 지운다
CREATE TABLE IF NOT EXISTS playing (
  id TEXT PRIMARY KEY, mid TEXT NOT NULL, at INTEGER NOT NULL
) WITHOUT ROWID;

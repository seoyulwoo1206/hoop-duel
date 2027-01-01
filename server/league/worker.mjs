// 후프 듀얼 주간 리그 서버(Cloudflare Workers + D1)
// [사용자 요청 2026-12-28] "AI랑 순위 비교하는 거 말고 실제 인간들과 리그 순위 겨루는 거로"
//  - 온라인 경기가 끝나면 두 사람의 게임이 각자 결과를 보낸다. 둘이 같을 때만 승점을 준다(이기면 3, 연장에서 지면 1, 지면 0)
//  - 사람은 기기에만 있는 비밀 열쇠(token)로 구분한다. 공개되는 번호(id)는 열쇠를 해시한 값이라 id로 열쇠를 알 수 없다
//  - [사용자 요청 2026-12-28] "지고 있던 사람이 나가면 지는 거고, 큰 점수 차로 이기고 있었으면 무효, 작은 점수 차면 몰수패(3점 이하)"
//    → 4점 이상 이기고 있을 때 나가면 무효, 그 밖에는 0:10 몰수패. 둘 다 시작을 알린 경기만 해당한다
//    나가는 쪽이 직접 알리면 바로, 말없이 사라지면(인터넷을 끊는 등) 남은 쪽이 알리고 CLAIM_MS 동안 반박이 없을 때 정한다.
//  - [2026-12-28 허점 고침] 자세한 까닭과 못 막는 것은 README.md
//    A 둘 다 시작을 알리고 MIN_MS가 지난 결과만 받는다(가장 짧은 경기 = 준비 3초 + 60초. 시작 알림이 늦게 닿는 것까지 봐서 55초)
//    B 승점을 얻는 판은 24시간에 DAY_MAX, 참가한 지 24시간이 안 된 상대에게서는 모두 합쳐 NEW_MAX(나갔다 다시 참가하기를 되풀이해도 소용없게)
//    C 둘 다 '상대와 끊겼다'고 하면 지던 쪽은 하루 한 번만 무효, 다음부터는 몰수패([사용자 결정] "하루 한 번만 무효로"). 이렇게 이기는 것도 하루 한 번
//    D 이겼다는 결과를 보내고 QUIET_MS 동안 상대가 아무것도 안 보내면 인정
//    E 크게 이기다 나갔다고 해도 남은 사람이 CLAIM_MS 안에 다른 점수를 보내면 남은 사람 점수로 정한다
//  - [2026-12-31 허점 고침]
//    H 끊김으로 이기는 한도(CUT_WIN)를 채운 사람과 또 끊겨도 지던 쪽은 늘 몰수패. 이긴 쪽에는 아무것도 더하지 않는다([사용자 결정] "승점 없음")
//    I 한 사람이 여러 경기를 동시에 못 함: MIN_MS 안에 새 경기를 시작하면 끝을 알리지 않은 앞 경기는 버린 것. 새 경기는 막지 않고, 앞 경기에서 이길 수만 없다(상대의 승리는 그대로)
//    L 한 사람 점수는 SCORE_MAX까지. 연장 포함 약 7,500판을 재서 가장 높은 점수가 42점(한쪽이 일부러 도와줄 때)이었다
const SCORE_MAX = 60, PAIR_MAX = 5, DAY_MAX = 15, NEW_MAX = 3, MIN_MS = 55e3, QUIET_MS = 6e5, WAIT_MS = 864e5, CLAIM_MS = 18e4, CUT_MS = 2e4, FRESH_MS = 6e4, FF = 10, LEAD = 3, TOP = 50, IP_DAY = 1e4, CACHE_MS = 2e4;
// marks.kind: 승점 얻음(보통 상대 / 새 참가자), 끊김 무효를 씀, 끊김으로 이김
const WIN = 1, WIN_NEW = 2, CUT_USED = 3, CUT_WIN = 4;
const DAY = 864e5, KST = 9 * 36e5;
const ID = /^[0-9a-f]{20}$/, BAD = /시발|씨발|병신|개새끼|지랄|좆|섹스|fuck|shit|bitch|nigg/i;

// 주의 시작 = 월요일 0시(한국 시각)
export function weekOf(ms) { const d = Math.floor((ms + KST) / DAY), m = d - ((d + 3) % 7); return { key: new Date(m * DAY).toISOString().slice(0, 10), start: m * DAY - KST, end: (m + 7) * DAY - KST }; }
export async function idOf(token) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('hoop-duel-league:' + token)); return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 20); }
class Bad extends Error { constructor(code, status) { super(code); this.status = status || 400; } }
const cleanName = (t) => String(t || '').replace(/[\x00-\x1f\x7f<>\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').trim().slice(0, 10);

async function who(b) { if (typeof b.token !== 'string' || !/^[\w-]{24,64}$/.test(b.token)) throw new Bad('token'); return idOf(b.token); }

async function join(db, b, now) {
  const id = await who(b), name = cleanName(b.name), look = typeof b.look === 'string' && /^[a-z0-9]{2,12}$/.test(b.look) ? b.look : 'jun';
  if (!name) throw new Bad('noname'); if (BAD.test(name.replace(/[\s\d._-]/g, ''))) throw new Bad('badname');
  await db.prepare('INSERT INTO players (id, name, look, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (id) DO UPDATE SET name = ?2, look = ?3').bind(id, name, look, now).run(); cache.clear();
  return { id };
}
// 나가면 이 사람의 번호가 든 줄을 모두 지운다. 그 전에, 상대가 기다리던 경기(이겼다·나갔다고 이미 알림)는 바로 정해 준다
async function leave(db, b, now) {
  const id = await who(b), L = await db.prepare('SELECT * FROM matches WHERE (a = ?1 OR b = ?1) AND state = 0 AND claim IS NOT NULL LIMIT 2').bind(id).all();
  for (const m of L.results) if ((m.cside & 1 ? m.b : m.a) !== id) await decide(db, m, now);
  await db.batch(['DELETE FROM standings WHERE id = ?1', 'DELETE FROM playing WHERE id = ?1 OR instr(mid, ?1) > 0', 'DELETE FROM matches WHERE a = ?1 OR b = ?1', 'DELETE FROM marks WHERE id = ?1', 'DELETE FROM players WHERE id = ?1'].map((q) => db.prepare(q).bind(id)));
  cache.clear(); return { ok: true };
}

const STATE = ['wait', 'ok', 'differ', 'limit', 'cut', 'ahead', 'overlap'], num = (v) => Number.isInteger(v) && v >= 0 && v <= SCORE_MAX;
// matches.starts의 비트: 1·2 시작을 알림(왼쪽·오른쪽), 4·8 이 경기를 버리고 다른 경기를 시작함
const began = (m) => (m.starts & 3) === 3, gaveUp = (m, side) => !!(m.starts & (4 << side));
const row = (db, mid) => db.prepare('SELECT * FROM matches WHERE id = ?1').bind(mid).first();

// 두 사람과 경기를 확인한다. 상대가 리그에 없으면 null. 경기 줄은 시작을 알릴 때만 새로 만든다(fresh)
async function open(db, b, now, fresh) {
  const me = await who(b), side = b.side;
  if (!ID.test(b.opp) || b.opp === me || (side !== 0 && side !== 1) || !Number.isInteger(b.seed) || b.seed < 0 || b.seed > 0xffffffff) throw new Bad('result');
  const s = b.score; if (s !== undefined && (!Array.isArray(s) || s.length !== 2 || !num(s[0]) || !num(s[1]))) throw new Bad('result');
  const found = await db.prepare('SELECT id FROM players WHERE id IN (?1, ?2)').bind(me, b.opp).all(), has = (id) => found.results.some((r) => r.id === id);
  if (!has(me)) throw new Bad('nojoin'); if (!has(b.opp)) return null;
  const A = side ? b.opp : me, B = side ? me : b.opp, mid = `${b.seed}.${A}.${B}`;
  if (fresh) await db.prepare('INSERT INTO matches (id, pair, week, a, b, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (id) DO NOTHING').bind(mid, A < B ? A + B : B + A, weekOf(now).key, A, B, now).run();
  return { me, side, mid, s };
}
const uniq = () => crypto.getRandomValues(new Uint32Array(1))[0];
const mark = (db, id, kind, now) => db.prepare('INSERT INTO marks (id, at, kind, n) VALUES (?1, ?2, ?3, ?4)').bind(id, now, kind, uniq()).run();
// 결과를 정해 순위에 더한다. 하루 한도를 세는 것부터 더하는 것까지 모두 한 묶음(트랜잭션)이고, state가 0일 때만 더하고 1로 바꾼다
//  → 같은 결과가 동시에 두 번 와도 한 번만, 여러 경기의 결과가 동시에 와도 한도를 넘지 않는다. 한도를 넘었으면 state 3
//  (전에는 먼저 세어 본 다음 더해서, 세는 것과 더하는 것 사이에 다른 경기가 끼어들면 하루 45점을 넘을 수 있었다)
// ff: 1 나가서 몰수 / 2 끊겨서 몰수 / 3 끊겨서 몰수인데 이긴 쪽은 한도를 채워 아무것도 안 더함(진 쪽만 기록. 2로 부르면 여기서 가려 냄)
async function settle(db, m, sa, sb, ot, ff, now) {
  if (gaveUp(m, sa > sb ? 0 : 1)) { await close(db, m.id, 6); return; } // 버린 경기에서는 이길 수 없다
  const P = await db.prepare('SELECT id, at FROM players WHERE id IN (?1, ?2)').bind(m.a, m.b).all(), isNew = (id) => P.results.some((p) => p.id === id && m.at - p.at < DAY);
  const [win, lose] = sa > sb ? [m.a, m.b] : [m.b, m.a], from = now - DAY; if (gaveUp(m, sa > sb ? 1 : 0) && ot) ot = 2; // 버린 경기는 연장에서 져도 승점 없음
  // 승점을 얻는 판의 한도가 찼나(?2 = 사람, ?3 = 24시간 전). 새 참가자에게서 얻는 판은 따로도 센다
  const full = (foe) => `((SELECT COUNT(*) FROM marks k WHERE k.id = ?2 AND k.at > ?3 AND k.kind IN (${WIN}, ${WIN_NEW})) >= ${DAY_MAX}${isNew(foe) ? ` OR (SELECT COUNT(*) FROM marks k WHERE k.id = ?2 AND k.at > ?3 AND k.kind = ${WIN_NEW}) >= ${NEW_MAX}` : ''})`;
  const add = (col, sf, sg) => ['m.week', "'all'"].map((wk) => db.prepare(`INSERT INTO standings (week, id, p, gd, w, g)
    SELECT ${wk}, m.${col}, CASE WHEN m.${sf} > m.${sg} THEN 3 WHEN m.ot = 1 THEN 1 ELSE 0 END, m.${sf} - m.${sg}, m.${sf} > m.${sg}, 1 FROM matches m WHERE m.id = ?1 AND m.state = 0 AND NOT (m.ff = 3 AND m.${sf} > m.${sg})
    ON CONFLICT (week, id) DO UPDATE SET p = p + excluded.p, gd = gd + excluded.gd, w = w + excluded.w, g = g + 1`).bind(m.id));
  const note = (id, kind, when) => db.prepare(`INSERT INTO marks (id, at, kind, n) SELECT ?2, ?3, ?4, ?5 FROM matches WHERE id = ?1 AND state = 0 AND ${when}`).bind(m.id, id, now, kind, uniq());
  await db.batch([db.prepare('UPDATE matches SET sa = ?2, sb = ?3, ot = ?4, ff = ?5 WHERE id = ?1 AND state = 0').bind(m.id, sa, sb, ot, ff),
    ...(ff === 2 ? [db.prepare(`UPDATE matches SET ff = 3 WHERE id = ?1 AND state = 0 AND EXISTS (SELECT 1 FROM marks k WHERE k.id = ?2 AND k.at > ?3 AND k.kind = ${CUT_WIN})`).bind(m.id, win, from)] : []),
    db.prepare(`UPDATE matches SET state = 3 WHERE id = ?1 AND state = 0 AND ((SELECT COUNT(*) FROM matches q WHERE q.pair = matches.pair AND q.at > ?3 AND q.state = 1) >= ${PAIR_MAX} OR (ff <> 3 AND ${full(lose)}))`).bind(m.id, win, from),
    ...(ot === 1 ? [db.prepare(`UPDATE matches SET ot = 2 WHERE id = ?1 AND state = 0 AND ${full(win)}`).bind(m.id, lose, from)] : []), // 연장에서 졌지만 하루 한도를 채운 사람: 승점 없이 기록만
    ...add('a', 'sa', 'sb'), ...add('b', 'sb', 'sa'), note(win, isNew(lose) ? WIN_NEW : WIN, 'ff <> 3'), ...(ot === 1 ? [note(lose, isNew(win) ? WIN_NEW : WIN, 'ot = 1')] : []), ...(ff === 2 ? [note(win, CUT_WIN, 'ff = 2')] : []),
    db.prepare('UPDATE matches SET state = 1 WHERE id = ?1 AND state = 0').bind(m.id)]);
  cache.clear();
}
const close = (db, mid, state) => db.prepare('UPDATE matches SET state = ?2 WHERE id = ?1 AND state = 0').bind(mid, state).run();
const forfeit = (db, m, quitter, now, ff) => settle(db, m, quitter ? FF : 0, quitter ? 0 : FF, 0, ff || 1, now);
// cside = 알린 쪽(홀짝) + 무엇을 기다리나: 0 상대가 나갔다 / 2 이겼다는 결과 / 4 크게 이기다 나갔다(state 5) / 6 둘 다 끊겼다. 기다리는 시간이 지나면 그대로 정한다
async function decide(db, m, now) {
  if (m.cside >= 6) return cutLoss(db, m, behind([m.sa, m.sb]), now);
  return m.cside >= 2 ? settle(db, m, m.sa, m.sb, m.ot, 0, now) : forfeit(db, m, 1 - m.cside, now);
}
const behind = (s) => (s[0] === s[1] ? -1 : s[0] < s[1] ? 0 : 1); // 지고 있던 쪽(동점은 -1)
// 둘 다 끊겼다고 한 경기에서 T가 지는 것으로 정함. 상대가 오늘 끊김으로 이미 이겼으면 T의 패배만 기록(일부러 끊어 승점을 모으지 못하게. settle이 가려 냄)
const cutLoss = (db, m, T, now) => forfeit(db, m, T, now, 2);
// 둘 다 끊겼다고 한 경기를 먼저 알린 사람 x의 점수로 본다
async function cut(db, m, x, now) {
  const T = behind(x.s), id = [m.a, m.b], put = (state, claim) => db.prepare('UPDATE matches SET state = ?2, sa = ?3, sb = ?4, claim = ?5, cside = ?6 WHERE id = ?1 AND state = 0').bind(m.id, state, x.s[0], x.s[1], claim, 6 + x.side).run();
  if (T < 0) return put(4, null);
  // 지던 쪽의 첫 끊김이면 '무효를 씀'을 적고 무효로 닫는다(한 묶음: 두 경기가 동시에 끊겨도 한 번만 무효)
  const n = uniq(), used = `EXISTS (SELECT 1 FROM marks k WHERE k.id = ?2 AND k.at > ?3 AND k.kind = ${CUT_USED}`;
  const r = await db.batch([db.prepare(`INSERT INTO marks (id, at, kind, n) SELECT ?2, ?4, ${CUT_USED}, ?5 FROM matches WHERE id = ?1 AND state = 0 AND NOT ${used})`).bind(m.id, id[T], now - DAY, now, n),
    db.prepare(`UPDATE matches SET state = 4, sa = ?5, sb = ?6, claim = NULL, cside = ?7 WHERE id = ?1 AND state = 0 AND ${used} AND k.n = ?4)`).bind(m.id, id[T], now - DAY, n, x.s[0], x.s[1], 6 + x.side)]);
  if (!r[1].meta.changes) await put(0, now); // 오늘 이미 한 번 무효로 넘어갔으면 상대의 말을 들어 보고(없으면 CLAIM_MS 뒤) 몰수패
}
// 끊긴 경기에 두 번째 사람의 점수가 왔다. 누가 지고 있었는지가 다르면 무효이고, 둘 다 한 번씩 쓴 것으로 친다
async function cutAgain(db, m, x, now) {
  const T = behind([m.sa, m.sb]); if (behind(x.s) === T) { if (m.state === 0) await cutLoss(db, m, T, now); return; }
  const r = await db.prepare('UPDATE matches SET state = 4, claim = NULL, cside = NULL WHERE id = ?1 AND state = ?2 AND cside = ?3').bind(m.id, m.state, m.cside).run(); if (!r.meta.changes) return;
  for (const k of [0, 1]) if (k !== T || m.state === 0) await mark(db, [m.a, m.b][k], CUT_USED, now);
}
async function answer(db, x, now) {
  const m = await row(db, x.mid); if (!m) return { state: 'wait' };
  const won = x.side ? m.sb > m.sa : m.sa > m.sb; if (m.state === 1 && m.ff === 3 && won) return { state: 'nowin' }; // 상대만 몰수패
  const out = { state: STATE[m.state] }; if (m.ff) out.ff = Math.min(m.ff, 2);
  if (m.state === 0 && m.claim) { const res = (m.cside & 6) === 2; if (!res) out.state = 'claim'; if (!res || (m.cside & 1) === x.side) out.wait = Math.max(0, m.claim + (res ? QUIET_MS : CLAIM_MS) - now); }
  if (m.state === 1) { out.gain = won ? 3 : m.ot === 1 ? 1 : 0; out.me = await mine(db, m.week, x.me); }
  return out;
}

// 경기 시작을 알림. 둘 다 알린 경기만 결과·몰수패를 받는다(하지도 않은 경기를 이겼다고 할 수 없게)
async function start(db, b, now) {
  const x = await open(db, b, now, true); if (!x) return { state: 'noopp' };
  // 방금(MIN_MS 안에) 시작한 다른 경기가 있고, 그 끝(결과·상대가 나감)을 내가 아직 안 알렸으면 버린 것으로 적는다. 다시 보낸 시작 알림은 아무것도 안 바꾼다
  //  한 묶음(트랜잭션)이라 여러 경기를 한꺼번에 시작해도 차례로 처리되어 마지막 하나만 남는다
  const bit = x.side + 1, isNew = 'EXISTS (SELECT 1 FROM matches n WHERE n.id = ?2 AND n.starts & ?3 = 0)';
  await db.batch([
    db.prepare(`UPDATE matches SET starts = starts | CASE WHEN a = ?1 THEN 4 ELSE 8 END WHERE id = (SELECT mid FROM playing WHERE id = ?1 AND at > ?4) AND id <> ?2 AND state = 0
      AND (side IS NULL OR side <> (b = ?1)) AND (cside IS NULL OR cside & 1 <> (b = ?1)) AND ${isNew}`).bind(x.me, x.mid, bit, now - MIN_MS),
    db.prepare(`INSERT INTO playing (id, mid, at) SELECT ?1, ?2, ?4 WHERE ${isNew} ON CONFLICT (id) DO UPDATE SET mid = excluded.mid, at = excluded.at`).bind(x.me, x.mid, bit, now),
    db.prepare('UPDATE matches SET starts = starts | ?2 WHERE id = ?1').bind(x.mid, bit)]);
  await sweep(db, now);
  if (b.seed % 50 === 0) for (const T of ['matches', 'playing']) await db.prepare(`DELETE FROM ${T} WHERE at < ?1`).bind(now - 15 * DAY).run(); // 오래된 경기 기록은 가끔 지운다(순위에는 이미 반영됨)
  return { state: 'wait' };
}
const sweep = (db, now) => db.prepare('DELETE FROM marks WHERE at <= ?1').bind(now - DAY).run(); // 하루가 지난 횟수 기록 지우기
// 끝까지 한 경기의 결과
async function result(db, b, now) {
  if (!Array.isArray(b.score) || b.score[0] === b.score[1]) throw new Bad('result');
  const x = await open(db, b, now); if (!x) return { state: 'noopp' }; const ot = b.ot ? 1 : 0; let m = await row(db, x.mid);
  if (!m || (m.state === 0 && !began(m))) return { state: 'nostart' };
  const W = x.s[0] > x.s[1] ? 0 : 1; if (m.state === 0 && gaveUp(m, W)) { if (W !== x.side) await close(db, m.id, 6); return { state: 'overlap' }; } // 버린 경기를 이겼다는 말은 안 받음(상대가 인정하면 무효로 닫음)
  if (m.state === 0 && now - m.at < MIN_MS) return { state: 'wait', wait: m.at + MIN_MS - now }; // 경기가 끝날 수 없는 시간: 저장하지 않고 나중에 다시 보내게 함
  const won = x.s[x.side] > x.s[1 - x.side] ? 1 : 0; // 이겼다는 결과면 상대를 기다리는 시각(claim)도 적는다
  const put = await db.prepare(`UPDATE matches SET side = ?2, sa = ?3, sb = ?4, ot = ?5, claim = CASE WHEN claim IS NULL AND ?6 = 1 THEN ?7 ELSE claim END, cside = CASE WHEN claim IS NULL AND ?6 = 1 THEN ?2 + 2 ELSE cside END
    WHERE id = ?1 AND state = 0 AND side IS NULL`).bind(x.mid, x.side, x.s[0], x.s[1], ot, won, now).run(); m = await row(db, x.mid);
  if (m && m.state === 0) {
    if (m.claim && (m.cside & 6) !== 2 && (m.cside & 1) !== x.side) await close(db, m.id, 2); // 상대는 내가 나갔다는데 나는 끝까지 했다고 함
    else if (!put.meta.changes && m.side !== x.side) {
      if (now - m.at > WAIT_MS) return { state: 'late' };
      if (m.sa !== x.s[0] || m.sb !== x.s[1] || m.ot !== ot) await close(db, m.id, 2); else await settle(db, m, m.sa, m.sb, ot, 0, now);
    }
    await ripe(db, now);
  }
  return answer(db, x, now);
}
// 상대와 연결이 끊긴 순간 바로 알림(다시 이어질 수도 있음). 이걸 보낼 수 있었다 = 그때 내 인터넷은 됐다
async function lost(db, b, now) {
  const x = await open(db, b, now); if (!x) return { state: 'noopp' }; const foe = 3 - x.side; // 상대가 '이겼다'고 해 둔 것(cside)
  // 상대는 경기가 끝났다는데 나는 하던 중에 끊겼다고 함 → 자동으로 인정하지 않음
  await db.prepare(`UPDATE matches SET ${x.side ? 'lb' : 'la'} = ?2, claim = CASE WHEN cside = ?3 THEN NULL ELSE claim END, cside = CASE WHEN cside = ?3 THEN NULL ELSE cside END WHERE id = ?1 AND state = 0`).bind(x.mid, now, foe).run(); return { state: 'wait' };
}
// 끊겼다가 다시 이어졌음: 내가 적은 끊김 기록만 지운다(상대 것을 지우게 하면, 껐다 켠 사람이 남은 사람의 기록을 없앨 수 있다)
//  → 안 지우면 잠시 뒤 한쪽이 정말 나갔을 때 그 기록 때문에 '둘 다 끊김'이 되어 몰수패를 피했다
async function back(db, b, now) {
  const x = await open(db, b, now); if (!x) return { state: 'noopp' };
  await db.prepare(`UPDATE matches SET ${x.side ? 'lb' : 'la'} = NULL WHERE id = ?1 AND state = 0 AND claim IS NULL`).bind(x.mid).run(); return { state: 'wait' };
}
// 내가 나감
async function quit(db, b, now) {
  if (!Array.isArray(b.score)) throw new Bad('result');
  const x = await open(db, b, now); if (!x) return { state: 'noopp' }; const m = await row(db, x.mid);
  if (m && m.state === 0 && began(m) && now - m.at < WAIT_MS) {
    if (m.side === 1 - x.side) await close(db, m.id, 2);
    else if (x.s[x.side] - x.s[1 - x.side] > LEAD) await db.prepare('UPDATE matches SET state = 5, claim = ?2, cside = ?3 WHERE id = ?1 AND state = 0').bind(m.id, now, 4 + x.side).run();
    else await forfeit(db, m, x.side, now);
  }
  return answer(db, x, now);
}
// 상대가 나가서 돌아오지 않음
async function left(db, b, now) {
  if (!Array.isArray(b.score)) throw new Bad('result');
  const x = await open(db, b, now); if (!x) return { state: 'noopp' }; const m = await row(db, x.mid);
  if (!m || (m.state === 0 && !began(m))) return { state: 'late' };
  if (m.state === 0 && gaveUp(m, x.side)) return { state: 'overlap' }; const foeGone = gaveUp(m, 1 - x.side); // 상대가 다른 경기를 시작했으면 '둘 다 끊김'이 아니라 상대가 나간 것
  if (m.state === 5 && m.cside === 5 - x.side && now - m.claim < CLAIM_MS && x.s[1 - x.side] - x.s[x.side] <= LEAD) { // 크게 이기다 나갔다는데 남은 사람의 점수는 다르다 → 남은 사람을 믿음
    const r = await db.prepare('UPDATE matches SET state = 0, claim = NULL, cside = NULL WHERE id = ?1 AND state = 5').bind(m.id).run(); if (r.meta.changes) await forfeit(db, m, 1 - x.side, now);
  } else if ((m.state === 4 || m.state === 0) && m.cside >= 6) { if (m.cside !== 6 + x.side) await cutAgain(db, m, x, now); else await ripe(db, now); }
  else if (m.state === 0 && m.side !== x.side) {
    const L = x.side ? 'lb' : 'la', other = x.side ? m.la : m.lb, recent = (v) => v && now - v < FRESH_MS;
    if (!recent(m[L])) {
      if (recent(other) && !foeGone) return answer(db, x, now); // 상대는 끊긴 순간에 알렸는데 나는 못 알렸다 = 끊긴 쪽은 나. 껐다 켜서 무효로 만드는 것 막기
      await db.prepare(`UPDATE matches SET ${L} = ?2 WHERE id = ?1`).bind(m.id, now).run(); m[L] = now;
    }
    if (m.side === 1 - x.side) { // 상대는 끝까지 한 결과를 이미 보냈다: 내가 이긴 결과면 그대로 인정
      const s = [m.sa, m.sb]; if (s[x.side] > s[1 - x.side]) await settle(db, m, m.sa, m.sb, m.ot, 0, now); else await close(db, m.id, 2);
    } else if (other && !foeGone && Math.abs(other - m[L]) < CUT_MS) await cut(db, m, x, now);
    else if (x.s[1 - x.side] - x.s[x.side] > LEAD && (!m.claim || m.cside === x.side)) await close(db, m.id, 5);
    else if (!m.claim) await db.prepare('UPDATE matches SET claim = ?2, cside = ?3 WHERE id = ?1 AND state = 0 AND claim IS NULL').bind(m.id, now, x.side).run();
    await ripe(db, now);
  }
  return answer(db, x, now);
}
// 기다리는 시간이 지난 것('상대가 나갔다' 3분, '이겼다' 10분)을 정한다(순위를 볼 때도 부름)
async function ripe(db, now) { // 한 번에 둘씩: 무료 요금제는 요청 하나에 데이터베이스를 50번까지만 부를 수 있다
  const L = await db.prepare('SELECT * FROM matches WHERE state = 0 AND claim IS NOT NULL AND claim <= ?1 AND (cside NOT IN (2, 3) OR claim <= ?2) LIMIT 2').bind(now - CLAIM_MS, now - QUIET_MS).all();
  for (const m of L.results) await decide(db, m, now);
}

async function mine(db, week, id) {
  const r = await db.prepare('SELECT p, gd, w, g FROM standings WHERE week = ?1 AND id = ?2').bind(week, id).first(); if (!r) return null;
  const c = await db.prepare(`SELECT COUNT(*) AS n FROM standings s JOIN players p ON p.id = s.id WHERE s.week = ?1 AND p.hidden = 0 AND s.p >= ?2 AND (s.p > ?2 OR s.gd > ?3 OR (s.gd = ?3 AND s.w > ?4))`).bind(week, r.p, r.gd, r.w).first();
  return { r: c.n + 1, p: r.p, gd: r.gd, w: r.w, g: r.g };
}
// 순위표는 잠깐(CACHE_MS) 다시 쓴다: 여러 명이 한꺼번에 봐도 데이터베이스를 한 번만 읽게. 이 서버에서 순위가 바뀌면 바로 비운다
const cache = new Map();
async function table(db, q, now, keep) {
  const W = weekOf(now), prev = weekOf(W.start - 1).key, kind = q.get('week') || 'this', id = q.get('id') || '';
  const key = kind === 'all' ? 'all' : kind === 'last' ? prev : W.key;
  let c = cache.get(key);
  if (!c || !(now - c.at < keep)) {
    await ripe(db, now); await sweep(db, now);
    const L = await db.prepare(`SELECT s.id, p.name AS n, p.look AS l, s.p, s.gd, s.w, s.g FROM standings s JOIN players p ON p.id = s.id WHERE s.week = ?1 AND p.hidden = 0 ORDER BY s.p DESC, s.gd DESC, s.w DESC, s.id LIMIT ${TOP}`).bind(key).all();
    const rows = L.results; let k = 0;
    rows.forEach((r, i) => { const o = rows[i - 1]; r.r = o && o.p === r.p && o.gd === r.gd && o.w === r.w ? k : (k = i + 1); });
    const size = rows.length < TOP ? rows.length : (await db.prepare('SELECT COUNT(*) AS n FROM standings WHERE week = ?1').bind(key).first()).n;
    c = { at: now, size, rows }; if (cache.size > 20) cache.clear(); cache.set(key, c);
  }
  const { size, rows } = c;
  const out = { kind, week: key, endsIn: W.end - now, size, rows, me: null, last: null };
  if (ID.test(id)) { out.me = await mine(db, key, id); const l = kind === 'last' ? out.me : await mine(db, prev, id); if (l) out.last = Object.assign({ week: prev }, l); }
  return out;
}

// 한 주소가 하루에 보낼 수 있는 요청(1분 제한만으로는 하루 무료 한도 10만 번을 넘길 수 있다). 메모리에서만 세고 저장하지 않는다
//  → 서버가 다시 켜지거나 다른 지역의 서버로 가면 새로 세므로 어림값. 거절한 요청도 요청 수에는 들어가지만 데이터베이스는 지킨다
let ipDay = 0; const ipN = new Map();
function daily(ip, now) { const d = Math.floor(now / DAY); if (d !== ipDay || ipN.size > 5e4) { ipDay = d; ipN.clear(); } const n = (ipN.get(ip) || 0) + 1; ipN.set(ip, n); if (n > IP_DAY) throw new Bad('busy', 429); }

export default {
  async fetch(req, env) {
    const url = new URL(req.url), from = req.headers.get('origin') || '', ok = (env.ORIGINS || '').split(',').includes(from);
    const H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', vary: 'origin' }; if (ok) { H['access-control-allow-origin'] = from; H['access-control-allow-headers'] = 'content-type'; H['access-control-max-age'] = '86400'; }
    const say = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: H });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
    if (from && !ok) return say({ error: 'origin' }, 403);
    try {
      const ip = req.headers.get('cf-connecting-ip') || '', R = `${req.method} ${url.pathname}`, now = env.NOW ? env.NOW() : Date.now();
      const lim = async (rl, key) => { if (rl && !(await rl.limit({ key: key || ip })).success) throw new Bad('busy', 429); };
      await lim(env.RL); if (ip) daily(ip, now);
      if (R === 'GET /table') return say(await table(env.DB, url.searchParams, now, env.CACHE === undefined ? CACHE_MS : env.CACHE));
      const job = { 'POST /join': join, 'POST /start': start, 'POST /result': result, 'POST /lost': lost, 'POST /back': back, 'POST /quit': quit, 'POST /left': left, 'POST /leave': leave }[R]; if (!job) return say({ error: 'path' }, 404);
      if (job === join) await lim(env.RL_JOIN);
      const text = await req.text(); if (text.length > 1000) throw new Bad('big', 413);
      let b = null; try { b = JSON.parse(text); } catch (e) { /* 아래에서 거름 */ } if (!b || typeof b !== 'object') throw new Bad('json');
      await lim(env.RL_ID, await who(b)); // 한 사람 제한: 같은 와이파이를 쓰는 다른 사람은 영향이 없다
      return say(await job(env.DB, b, now));
    } catch (e) { if (e instanceof Bad) return say({ error: e.message }, e.status); console.error(e); return say({ error: 'server' }, 500); }
  },
};

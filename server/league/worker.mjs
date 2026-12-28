// 후프 듀얼 주간 리그 서버(Cloudflare Workers + D1)
// [사용자 요청 2026-12-28] "AI랑 순위 비교하는 거 말고 실제 인간들과 리그 순위 겨루는 거로"
//  - 온라인 경기가 끝나면 두 사람의 게임이 각자 결과를 보낸다. 둘이 같을 때만 승점을 준다(이기면 3, 연장에서 지면 1, 지면 0)
//  - 사람은 기기에만 있는 비밀 열쇠(token)로 구분한다. 공개되는 번호(id)는 열쇠를 해시한 값이라 id로 열쇠를 알 수 없다
//  - [사용자 요청 2026-12-28] "지고 있던 사람이 나가면 지는 거고, 큰 점수 차로 이기고 있었으면 무효, 작은 점수 차면 몰수패(3점 이하)"
//    → 4점 이상 이기고 있을 때 나가면 무효, 그 밖에는 0:10 몰수패. 둘 다 시작을 알린 경기만 해당한다
//    나가는 쪽이 직접 알리면 바로, 말없이 사라지면(인터넷을 끊는 등) 남은 쪽이 알리고 CLAIM_MS 동안 반박이 없을 때 정한다.
//    두 사람이 비슷한 때에 '상대와 끊겼다'고 하면 둘 다 인터넷은 되는 것이므로 연결 문제로 보고 무효
//  - 막는 것: 혼자 지어낸 결과, 같은 결과 두 번 보내기, 같은 상대와 하루에 여러 판. 못 막는 것: 둘이 짜고 보내는 결과
export const PAIR_MAX = 5, WAIT_MS = 864e5, CLAIM_MS = 18e4, CUT_MS = 2e4, FRESH_MS = 6e4, FF = 10, LEAD = 3, TOP = 50;
const DAY = 864e5, KST = 9 * 36e5;
const ID = /^[0-9a-f]{20}$/, BAD = /시발|씨발|병신|개새끼|지랄|좆|섹스|fuck|shit|bitch|nigg/i;

// 주의 시작 = 월요일 0시(한국 시각)
export function weekOf(ms) { const d = Math.floor((ms + KST) / DAY), m = d - ((d + 3) % 7); return { key: new Date(m * DAY).toISOString().slice(0, 10), start: m * DAY - KST, end: (m + 7) * DAY - KST }; }
export async function idOf(token) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('hoop-duel-league:' + token)); return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 20); }
class Bad extends Error { constructor(code, status) { super(code); this.status = status || 400; } }
const cleanName = (t) => String(t || '').replace(/[\x00-\x1f\x7f<>\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').trim().slice(0, 10);

async function who(b) { if (typeof b.token !== 'string' || !/^[\w-]{24,64}$/.test(b.token)) throw new Bad('token'); return idOf(b.token); }

async function join(db, b, now) {
  const id = await who(b), name = cleanName(b.name), look = /^[a-z0-9]{2,12}$/.test(b.look) ? b.look : 'jun';
  if (!name) throw new Bad('noname'); if (BAD.test(name.replace(/[\s\d._-]/g, ''))) throw new Bad('badname');
  await db.prepare('INSERT INTO players (id, name, look, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (id) DO UPDATE SET name = ?2, look = ?3').bind(id, name, look, now).run();
  return { id };
}
async function leave(db, b) {
  const id = await who(b);
  await db.batch([db.prepare('DELETE FROM standings WHERE id = ?1').bind(id), db.prepare('DELETE FROM matches WHERE a = ?1 OR b = ?1').bind(id), db.prepare('DELETE FROM players WHERE id = ?1').bind(id)]);
  return { ok: true };
}

const STATE = ['wait', 'ok', 'differ', 'limit', 'cut', 'ahead'], num = (v) => Number.isInteger(v) && v >= 0 && v < 200;
const row = (db, mid) => db.prepare('SELECT * FROM matches WHERE id = ?1').bind(mid).first();

// 두 사람과 경기를 확인하고 경기 줄을 준비한다. 상대가 리그에 없으면 null
async function open(db, b, now) {
  const me = await who(b), side = b.side;
  if (!ID.test(b.opp) || b.opp === me || (side !== 0 && side !== 1) || !Number.isInteger(b.seed) || b.seed < 0 || b.seed > 0xffffffff) throw new Bad('result');
  const s = b.score; if (s !== undefined && (!Array.isArray(s) || s.length !== 2 || !num(s[0]) || !num(s[1]))) throw new Bad('result');
  const found = await db.prepare('SELECT id FROM players WHERE id IN (?1, ?2)').bind(me, b.opp).all(), has = (id) => found.results.some((r) => r.id === id);
  if (!has(me)) throw new Bad('nojoin'); if (!has(b.opp)) return null;
  const A = side ? b.opp : me, B = side ? me : b.opp, mid = `${b.seed}.${A}.${B}`;
  await db.prepare('INSERT INTO matches (id, pair, week, a, b, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (id) DO NOTHING').bind(mid, A < B ? A + B : B + A, weekOf(now).key, A, B, now).run();
  return { me, side, mid, s };
}
// 결과를 정해 순위에 더한다. 한 묶음(트랜잭션)이고 state가 0일 때만 더하고 1로 바꾼다 → 같은 결과가 동시에 두 번 와도 한 번만 더해진다
async function settle(db, m, sa, sb, ot, ff, now) {
  const c = await db.prepare('SELECT COUNT(*) AS n FROM matches WHERE pair = ?1 AND at > ?2 AND state = 1').bind(m.pair, now - DAY).first();
  if (c.n >= PAIR_MAX) return close(db, m.id, 3);
  const add = (col, sf, sg) => ['m.week', "'all'"].map((wk) => db.prepare(`INSERT INTO standings (week, id, p, gd, w, g)
    SELECT ${wk}, m.${col}, CASE WHEN m.${sf} > m.${sg} THEN 3 WHEN m.ot = 1 THEN 1 ELSE 0 END, m.${sf} - m.${sg}, m.${sf} > m.${sg}, 1 FROM matches m WHERE m.id = ?1 AND m.state = 0
    ON CONFLICT (week, id) DO UPDATE SET p = p + excluded.p, gd = gd + excluded.gd, w = w + excluded.w, g = g + 1`).bind(m.id));
  await db.batch([db.prepare('UPDATE matches SET sa = ?2, sb = ?3, ot = ?4, ff = ?5 WHERE id = ?1 AND state = 0').bind(m.id, sa, sb, ot, ff),
    ...add('a', 'sa', 'sb'), ...add('b', 'sb', 'sa'), db.prepare('UPDATE matches SET state = 1 WHERE id = ?1 AND state = 0').bind(m.id)]);
}
const close = (db, mid, state) => db.prepare('UPDATE matches SET state = ?2 WHERE id = ?1 AND state = 0').bind(mid, state).run();
// quitter가 나간 경기를 정한다. s = 그때 점수
const forfeit = (db, m, quitter, s, now) => (s[quitter] - s[1 - quitter] > LEAD ? close(db, m.id, 5) : settle(db, m, quitter ? FF : 0, quitter ? 0 : FF, 0, 1, now));
async function answer(db, x, now) {
  const m = await row(db, x.mid); if (!m) return { state: 'wait' };
  const out = { state: STATE[m.state] }; if (m.ff) out.ff = 1;
  if (m.state === 0 && m.claim) { out.state = 'claim'; out.wait = Math.max(0, m.claim + CLAIM_MS - now); }
  if (m.state === 1) { const win = x.side ? m.sb > m.sa : m.sa > m.sb; out.gain = win ? 3 : m.ot ? 1 : 0; out.me = await mine(db, m.week, x.me); }
  return out;
}

// 경기 시작을 알림. 둘 다 알린 경기만 '나가면 패배'가 적용된다(하지도 않은 경기를 이겼다고 할 수 없게)
async function start(db, b, now) {
  const x = await open(db, b, now); if (!x) return { state: 'noopp' };
  await db.prepare('UPDATE matches SET starts = starts | ?2 WHERE id = ?1').bind(x.mid, x.side + 1).run();
  if (b.seed % 50 === 0) await db.prepare('DELETE FROM matches WHERE at < ?1').bind(now - 15 * DAY).run(); // 오래된 경기 기록은 가끔 지운다(순위에는 이미 반영됨)
  return { state: 'wait' };
}
// 끝까지 한 경기의 결과
async function result(db, b, now) {
  if (!Array.isArray(b.score) || b.score[0] === b.score[1]) throw new Bad('result');
  const x = await open(db, b, now); if (!x) return { state: 'noopp' }; const ot = b.ot ? 1 : 0;
  const put = await db.prepare('UPDATE matches SET side = ?2, sa = ?3, sb = ?4, ot = ?5 WHERE id = ?1 AND state = 0 AND side IS NULL').bind(x.mid, x.side, x.s[0], x.s[1], ot).run(), m = await row(db, x.mid);
  if (m && m.state === 0) {
    if (m.claim && m.cside !== x.side) await close(db, m.id, 2); // 상대는 내가 나갔다는데 나는 끝까지 했다고 함
    else if (!put.meta.changes && m.side !== x.side) {
      if (now - m.at > WAIT_MS) return { state: 'late' };
      if (m.sa !== x.s[0] || m.sb !== x.s[1] || m.ot !== ot) await close(db, m.id, 2); else await settle(db, m, m.sa, m.sb, ot, 0, now);
    }
  }
  return answer(db, x, now);
}
// 상대와 연결이 끊긴 순간 바로 알림(다시 이어질 수도 있음). 이걸 보낼 수 있었다 = 그때 내 인터넷은 됐다
async function lost(db, b, now) {
  const x = await open(db, b, now); if (!x) return { state: 'noopp' };
  await db.prepare(`UPDATE matches SET ${x.side ? 'lb' : 'la'} = ?2 WHERE id = ?1 AND state = 0`).bind(x.mid, now).run(); return { state: 'wait' };
}
// 내가 나감
async function quit(db, b, now) {
  if (!Array.isArray(b.score)) throw new Bad('result');
  const x = await open(db, b, now); if (!x) return { state: 'noopp' }; const m = await row(db, x.mid);
  if (m && m.state === 0 && m.starts === 3 && now - m.at < WAIT_MS) { if (m.side === 1 - x.side) await close(db, m.id, 2); else await forfeit(db, m, x.side, x.s, now); }
  return answer(db, x, now);
}
// 상대가 나가서 돌아오지 않음
async function left(db, b, now) {
  if (!Array.isArray(b.score)) throw new Bad('result');
  const x = await open(db, b, now); if (!x) return { state: 'noopp' }; let m = await row(db, x.mid);
  if (m && m.state === 0 && m.starts !== 3) return { state: 'late' };
  if (m && m.state === 0) {
    const L = x.side ? 'lb' : 'la', other = x.side ? m.la : m.lb, fresh = (v) => v && now - v < FRESH_MS;
    if (!fresh(m[L])) {
      if (fresh(other)) return answer(db, x, now); // 상대는 끊긴 순간에 알렸는데 나는 못 알렸다 = 끊긴 쪽은 나. 껐다 켜서 무효로 만드는 것 막기
      await db.prepare(`UPDATE matches SET ${L} = ?2 WHERE id = ?1`).bind(m.id, now).run(); m[L] = now;
    }
    if (m.side === 1 - x.side) { // 상대는 끝까지 한 결과를 이미 보냈다: 내가 이긴 결과면 그대로 인정
      const s = [m.sa, m.sb]; if (s[x.side] > s[1 - x.side]) await settle(db, m, m.sa, m.sb, m.ot, 0, now); else await close(db, m.id, 2);
    } else if (other && Math.abs(other - m[L]) < CUT_MS) await close(db, m.id, 4);
    else if (x.s[1 - x.side] - x.s[x.side] > LEAD && (!m.claim || m.cside === x.side)) await close(db, m.id, 5);
    else if (!m.claim) await db.prepare('UPDATE matches SET claim = ?2, cside = ?3 WHERE id = ?1 AND state = 0 AND claim IS NULL').bind(m.id, now, x.side).run();
    await ripe(db, now);
  }
  return answer(db, x, now);
}
// 기다리는 시간이 지난 '상대가 나갔다'를 정한다(순위를 볼 때도 부름)
async function ripe(db, now) {
  const L = await db.prepare('SELECT * FROM matches WHERE state = 0 AND claim IS NOT NULL AND claim <= ?1 LIMIT 5').bind(now - CLAIM_MS).all();
  for (const m of L.results) await settle(db, m, m.cside ? 0 : FF, m.cside ? FF : 0, 0, 1, now);
}

async function mine(db, week, id) {
  const r = await db.prepare('SELECT p, gd, w, g FROM standings WHERE week = ?1 AND id = ?2').bind(week, id).first(); if (!r) return null;
  const c = await db.prepare(`SELECT COUNT(*) AS n FROM standings s JOIN players p ON p.id = s.id WHERE s.week = ?1 AND p.hidden = 0 AND s.p >= ?2 AND (s.p > ?2 OR s.gd > ?3 OR (s.gd = ?3 AND s.w > ?4))`).bind(week, r.p, r.gd, r.w).first();
  return { r: c.n + 1, p: r.p, gd: r.gd, w: r.w, g: r.g };
}
async function table(db, q, now) {
  await ripe(db, now);
  const W = weekOf(now), prev = weekOf(W.start - 1).key, kind = q.get('week') || 'this', id = q.get('id') || '';
  const key = kind === 'all' ? 'all' : kind === 'last' ? prev : W.key;
  const L = await db.prepare(`SELECT s.id, p.name AS n, p.look AS l, s.p, s.gd, s.w, s.g FROM standings s JOIN players p ON p.id = s.id WHERE s.week = ?1 AND p.hidden = 0 ORDER BY s.p DESC, s.gd DESC, s.w DESC, s.id LIMIT ${TOP}`).bind(key).all();
  const rows = L.results; let k = 0;
  rows.forEach((r, i) => { const o = rows[i - 1]; r.r = o && o.p === r.p && o.gd === r.gd && o.w === r.w ? k : (k = i + 1); });
  const size = rows.length < TOP ? rows.length : (await db.prepare('SELECT COUNT(*) AS n FROM standings WHERE week = ?1').bind(key).first()).n;
  const out = { kind, week: key, endsIn: W.end - now, size, rows, me: null, last: null };
  if (ID.test(id)) { out.me = await mine(db, key, id); const l = kind === 'last' ? out.me : await mine(db, prev, id); if (l) out.last = Object.assign({ week: prev }, l); }
  return out;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), from = req.headers.get('origin') || '', ok = (env.ORIGINS || '').split(',').includes(from);
    const H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', vary: 'origin' }; if (ok) { H['access-control-allow-origin'] = from; H['access-control-allow-headers'] = 'content-type'; H['access-control-max-age'] = '86400'; }
    const say = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: H });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
    if (from && !ok) return say({ error: 'origin' }, 403);
    try {
      const ip = req.headers.get('cf-connecting-ip') || '', R = `${req.method} ${url.pathname}`, now = env.NOW ? env.NOW() : Date.now();
      const lim = async (rl) => { if (rl && !(await rl.limit({ key: ip })).success) throw new Bad('busy', 429); };
      await lim(env.RL);
      if (R === 'GET /table') return say(await table(env.DB, url.searchParams, now));
      const job = { 'POST /join': join, 'POST /start': start, 'POST /result': result, 'POST /lost': lost, 'POST /quit': quit, 'POST /left': left, 'POST /leave': leave }[R]; if (!job) return say({ error: 'path' }, 404);
      if (job === join) await lim(env.RL_JOIN);
      const text = await req.text(); if (text.length > 1000) throw new Bad('big', 413);
      let b = null; try { b = JSON.parse(text); } catch (e) { /* 아래에서 거름 */ } if (!b || typeof b !== 'object') throw new Bad('json');
      return say(await job(env.DB, b, now));
    } catch (e) { if (e instanceof Bad) return say({ error: e.message }, e.status); console.error(e); return say({ error: 'server' }, 500); }
  },
};

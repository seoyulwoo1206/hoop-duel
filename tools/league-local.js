// 주간 리그 서버를 내 컴퓨터에서 돌린다(Cloudflare 없이). 서버 코드는 server/league/worker.mjs를 그대로 쓰고, D1만 node에 든 SQLite로 흉내 낸다
// 실행: node tools/league-local.js [포트=8787]  → 게임은 http://localhost:8765/?league=8787 로 연다(데이터는 끄면 사라짐)
const fs = require('fs'), path = require('path'), http = require('http'), { DatabaseSync } = require('node:sqlite'), { pathToFileURL } = require('url');
const DIR = path.join(__dirname, '..', 'server', 'league');
function d1() {
  const db = new DatabaseSync(':memory:'); db.exec(fs.readFileSync(path.join(DIR, 'schema.sql'), 'utf8'));
  const st = (sql, args) => ({ bind: (...a) => st(sql, a), async first() { return db.prepare(sql).get(...args) || null; }, async all() { return { results: db.prepare(sql).all(...args) }; }, run1() { return { meta: { changes: Number(db.prepare(sql).run(...args).changes) } }; }, async run() { return this.run1(); } });
  return { raw: db, prepare: (sql) => st(sql, []), async batch(list) { db.exec('BEGIN'); try { const r = list.map((s) => s.run1()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
}
async function make(opts) { const W = await import(pathToFileURL(path.join(DIR, 'worker.mjs')).href), env = Object.assign({ DB: d1(), ORIGINS: 'http://localhost:8765,http://127.0.0.1:8765' }, opts); return { W, env, fetch: (r) => W.default.fetch(r, env) }; }
module.exports = { make };
if (require.main === module) (async () => {
  const port = +(process.argv[2] || 8787), S = await make();
  http.createServer(async (q, a) => {
    const buf = []; for await (const c of q) buf.push(c);
    const r = await S.fetch(new Request(`http://127.0.0.1:${port}${q.url}`, { method: q.method, headers: q.headers.origin ? { origin: q.headers.origin } : {}, body: q.method === 'POST' ? Buffer.concat(buf) : undefined }));
    a.writeHead(r.status, Object.fromEntries(r.headers)); a.end(Buffer.from(await r.arrayBuffer()));
  }).listen(port, '127.0.0.1', () => console.log(`주간 리그 시험 서버: http://127.0.0.1:${port}`));
})();

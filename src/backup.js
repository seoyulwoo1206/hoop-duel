// 커리어 내보내기·불러오기: 코드(글자)나 파일로 옮긴다. 서버에는 아무것도 보내지 않는다
// [사용자 요청 2026-12-23] "커리어를 코드나 파일로 내보내고 불러오게. 불러오기 전에 지금 기록을 덮어쓴다고 알려줘"
//  - 담는 것: 커리어 기록과 기술 배우기 완료 기록. 이름·친구 목록·친구 코드는 담지 않는다(남에게 코드를 보여 줘도 괜찮게)
//  - 덮어쓰기 직전의 기록은 세 벌까지 남겨 두고 골라서 되살릴 수 있다(엉뚱한 코드를 불러온 뒤 맞는 코드를 또 불러와도 맨 처음 것이 남게)
//  - 코드의 끝 숫자는 복사하다 빠진 글자가 있는지 보는 용도(속임수를 막는 것은 아님)
window.BB = window.BB || {};
(function () {
  const CAREER = 'hd_career_v2', TRAIN = 'hd_train_v1', UNDO = 'hd_career_undo', UNDO_N = 3, MAX = 200000;
  const day = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
  const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  function sum(t) { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const un64 = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  async function pipe(u8, S) {
    const r = new Blob([u8]).stream().pipeThrough(S).getReader(), out = []; let n = 0;
    for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > MAX) throw new Error('big'); out.push(value); } // 엉뚱하게 부풀어 오르는 코드 막기
    return new Uint8Array(await new Blob(out).arrayBuffer());
  }
  const lessons = () => (BB.Train && BB.Train.all ? BB.Train.all() : get(TRAIN) || {}); // 저장이 안 되는 중이어도 이 창에서 끝낸 기술까지
  function pack() { BB.Career.save(); return JSON.stringify({ g: 'hoop-duel', v: 1, at: day(), career: BB.Career.load(), train: lessons() }); }
  async function code() {
    const j = pack(), u = new TextEncoder().encode(j), z = typeof CompressionStream === 'function' ? await pipe(u, new CompressionStream('deflate')) : null;
    const body = z ? 'z' + b64(z) : 'p' + b64(u); return `HD1.${body}.${sum(body)}`;
  }
  // 글자는 게임이 쓰는 모양만 통과(화면에 그대로 찍혀도 안전하게)
  const SAFE = /^[\w가-힣ㄱ-ㅎ:.\- ]{0,60}$/;
  function clean(v, d) {
    if (d > 6) return undefined;
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0; if (typeof v === 'boolean' || v === null) return v;
    if (typeof v === 'string') return SAFE.test(v) ? v : ''; if (Array.isArray(v)) return v.slice(0, 500).map((x) => clean(x, d + 1)).filter((x) => x !== undefined);
    if (typeof v === 'object') { const o = {}; for (const k of Object.keys(v).slice(0, 500)) if (SAFE.test(k) && k !== '__proto__') { const x = clean(v[k], d + 1); if (x !== undefined) o[k] = x; } return o; }
    return undefined;
  }
  function known(c) { // 이 버전에 없는 선수·특수기 등: 이름 모양이면 남겨 두고(career.js의 later가 맡아 둠) 이상한 것만 뺀다
    const pick = (k, list) => { if (Array.isArray(c[k])) c[k] = [...new Set(c[k])].filter((x) => list.includes(x) || (typeof x === 'string' && /^[A-Za-z]\w{0,23}$/.test(x))); };
    const chars = Object.keys(BB.Career.CHAR_KEYS || (BB.AppR && BB.AppR.CHARS) || {});
    if (chars.length) { pick('chars', chars); if (!chars.includes(c.char)) delete c.char; }
    pick('supers', Object.keys(BB.SUPERS)); if (!BB.SUPERS[c.superKind]) delete c.superKind;
    pick('perks', Object.keys(BB.PERKS)); pick('equipped', Object.keys(BB.PERKS)); if (BB.KITS) { pick('kits', Object.keys(BB.KITS)); if (!BB.KITS[c.kit]) delete c.kit; }
    return c;
  }
  // 읽기만 한다(아직 덮어쓰지 않음). 잘못된 코드면 이유를 담은 오류
  async function read(text) {
    let t = String(text || '').trim(); if (!t) throw new Error('코드를 붙여 넣거나 파일을 골라 주세요');
    if (t.length > MAX) throw new Error('너무 큰 내용이에요. 후프 듀얼에서 내보낸 것이 맞는지 확인해 주세요');
    try {
      if (t[0] !== '{') {
        t = t.replace(/\s+/g, ''); const m = /^HD1\.([zp][\w-]+)\.(\w+)$/.exec(t); if (!m) throw new Error('shape');
        if (sum(m[1]) !== m[2]) throw new Error('sum');
        if (m[1][0] === 'z' && typeof DecompressionStream !== 'function') throw new Error('old');
        const u = un64(m[1].slice(1)); t = new TextDecoder().decode(m[1][0] === 'z' ? await pipe(u, new DecompressionStream('deflate')) : u);
      }
      const o = JSON.parse(t); if (!o || o.g !== 'hoop-duel' || !o.career || typeof o.career !== 'object' || Array.isArray(o.career)) throw new Error('shape');
      if (!(o.v <= 1)) throw new Error('new');
      return { at: SAFE.test(o.at) ? o.at : '', career: known(clean(o.career, 0)), train: clean(o.train && typeof o.train === 'object' ? o.train : {}, 0) };
    } catch (e) {
      throw new Error(e.message === 'sum' ? '코드가 중간에 잘렸거나 글자가 바뀌었어요. 처음부터 끝까지 다시 복사해 주세요' : e.message === 'old' ? '이 브라우저는 코드를 풀 수 없어요. 브라우저를 업데이트하거나, 전에 하던 기기에서 \'파일로 저장\'한 것을 불러와 주세요' : e.message === 'new' ? '더 새로운 버전에서 내보낸 기록이에요. 새로고침(Ctrl+F5)한 뒤 다시 해 주세요' : '후프 듀얼 커리어 코드가 아니에요');
    }
  }
  const brief = (c) => { const L = (v) => Math.max(0, Math.floor(+v || 0)); return { level: Math.min(50, Math.max(1, L(c.level) || 1)), stars: Object.values(c.stars || {}).reduce((a, b) => a + (b | 0), 0), coins: L(c.coins), tokens: L(c.tokens), games: L(c.stats && c.stats.games) }; };
  function put(career, train) { localStorage.setItem(CAREER, JSON.stringify(career)); localStorage.setItem(TRAIN, JSON.stringify(train)); BB.Career.reload(); }
  // 되돌리기 목록: [{ at, career, train }] 새것부터. v78까지는 한 벌만 그대로 적었다(at 없음)
  const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o), same = (x) => JSON.stringify([x.career, x.train]);
  function kept() { const v = get(UNDO), ids = new Set(); return (Array.isArray(v) ? v : [v]).filter((x) => isObj(x) && isObj(x.career)).slice(0, UNDO_N).map((x) => { let at = Number.isFinite(x.at) ? x.at : 0; while (ids.has(at)) at++; ids.add(at); return { at, career: x.career, train: isObj(x.train) ? x.train : {} }; }); }
  const setKept = (L) => { if (L.length) localStorage.setItem(UNDO, JSON.stringify(L)); else localStorage.removeItem(UNDO); };
  const now = () => ({ career: BB.Career.load(), train: lessons() });
  function apply(d) {
    const keep = now(), old = localStorage.getItem(UNDO), L = kept(), k = same(keep); let at = Date.now(); while (L.some((x) => x.at === at)) at++;
    setKept([{ at, career: keep.career, train: keep.train }].concat(L.filter((x) => same(x) !== k)).slice(0, UNDO_N));
    try { put(d.career, d.train); } catch (e) { try { put(keep.career, keep.train); } finally { if (old === null) localStorage.removeItem(UNDO); else localStorage.setItem(UNDO, old); } throw e; }
  }
  const undos = () => kept().map((x) => ({ id: x.at, brief: brief(x.career) }));
  function undo(id) { // id가 없으면 가장 새것
    const L = kept(), k = id === undefined ? L[0] : L.find((x) => x.at === id); if (!k) return false;
    const keep = now(); try { put(k.career, k.train); } catch (e) { put(keep.career, keep.train); return false; }
    setKept(L.filter((x) => x !== k)); return true;
  }
  BB.Backup = { day, code, pack, read, apply, undo, undos, brief, canUndo: () => kept().length > 0 };
})();

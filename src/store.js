// 저장소(localStorage)를 안전하게 쓰는 공용 도구: 커리어, 친구, 리그, 기술 배우기 기록이 함께 쓴다
//  - 창을 두 개 켜면 먼저 켠 창은 오래된 기록을 들고 있다. 그대로 저장하면 다른 창의 새 기록이 사라지므로, 만지기 직전에 바뀌었는지 보고 다시 읽는다
//  - 한 번 확인하면 그 자리의 코드가 끝날 때까지는(같은 순간) 다시 보지 않는다. 고치는 도중에 값이 통째로 바뀌면 고치던 것이 사라지기 때문
//  - 깨진 기록을 만나면 원본을 hd_broken에 한 벌 남기고, 어긋난 칸만 고쳐서 쓰고, 사용자에게 알린다(알림 창은 main.js). 저장에 실패했을 때도 알린다
window.BB = window.BB || {};
(function () {
  const BROKEN = 'hd_broken', KEEP = 3; // 기록마다 깨진 원본을 세 벌까지(가장 오래된 것 하나와 새것 둘)
  const seen = {}, checked = {}; // seen = 이 창이 마지막으로 읽거나 쓴 글자 그대로
  const raw = (k) => { try { return localStorage.getItem(k); } catch (e) { return undefined; } }; // undefined = 저장소를 못 씀
  const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  function hold(k) { checked[k] = true; Promise.resolve().then(() => { checked[k] = false; }); }
  // 다른 창이 바꿨나
  function changed(k) { if (checked[k]) return false; hold(k); const t = raw(k); return t !== undefined && t !== seen[k]; }

  // ── 알림: 화면이 준비되면(main.js) 하나씩 보여 준다 ──
  const notes = []; let onNote = null; const full = new Set(); // full = 지금 저장이 안 되는 칸들
  function tell(n) { notes.push(n); if (onNote) onNote(); }
  // 저장 실패: 처음 한 번 알리고, 안 되던 칸이 모두 다시 저장된 뒤에 또 실패하면 다시 알린다
  function put(k, t) {
    try { localStorage.setItem(k, t); seen[k] = t; hold(k); full.delete(k); return true; } catch (e) { if (!full.size) tell({ kind: 'full' }); full.add(k); return false; }
  }
  const write = (k, o) => put(k, JSON.stringify(o));

  // ── 깨진 원본 남기기 ──
  function kept() { try { const L = JSON.parse(raw(BROKEN)); return Array.isArray(L) ? L.filter((x) => isObj(x) && typeof x.k === 'string' && typeof x.raw === 'string') : []; } catch (e) { return []; } }
  function keep(k, name, t) {
    let L = kept(); if (L.some((x) => x.k === k && x.raw === t)) return true;
    L.push({ k, name, at: Date.now(), raw: t }); const mine = L.filter((x) => x.k === k); if (mine.length > KEEP) L = L.filter((x) => x !== mine[1]);
    try { localStorage.setItem(BROKEN, JSON.stringify(L)); return true; } catch (e) { return false; }
  }
  // 읽기. fix(읽은 것 또는 null, bad)가 빠진 값을 채우고, 어긋난 칸을 고칠 때마다 bad()를 부른다
  function load(k, name, fix) {
    const t = raw(k); seen[k] = t; hold(k); let o = null, n = 0, all = false;
    if (t) { try { o = JSON.parse(t); } catch (e) { /* 깨진 글자 */ } if (!isObj(o)) { o = null; all = true; } }
    const D = fix(o, () => { n++; }, t);
    if (all || n) { const ok = keep(k, name, t); if (ok) put(k, JSON.stringify(D)); tell({ kind: 'broken', name, all, kept: ok, raw: t }); } // 원본을 못 남겼으면 덮어쓰지 않고 둔다
    return D;
  }
  // 늘 최신인 기록 하나. d.값으로 읽고 쓰며, 저장은 save()
  //  await 앞에서 꺼낸 안쪽 값(목록의 한 줄 등)은 옛것일 수 있으니, await 뒤에는 다시 꺼내 쓴다
  function box(k, name, fix) {
    let D = null; const cur = () => { if (!D || changed(k)) D = load(k, name, fix); return D; };
    return { d: new Proxy({}, { get: (_, p) => cur()[p], set: (_, p, v) => { cur()[p] = v; return true; }, has: (_, p) => p in cur() }), save: () => write(k, cur()), all: () => cur() }; // all() = 안쪽 값 그대로(통째로 옮겨 적을 때)
  }

  // ── 값의 모양: 각 칸은 (값, bad) → 쓸 수 있는 값. 없는 칸은 기본값을 채우기만 하고(옛 버전 기록), 어긋난 칸은 고치면서 bad() ──
  const is = {
    num: (def, min, max, int) => (v, bad) => { if (v === undefined) return def; if (typeof v !== 'number' || !Number.isFinite(v)) { bad(); return def; } let n = int ? Math.floor(v) : v; n = Math.max(min, Math.min(max, n)); if (n !== v) bad(); return n; },
    str: (def, ok) => (v, bad) => { if (v === undefined) return def; if (typeof v === 'string' && (ok instanceof RegExp ? ok.test(v) : typeof ok === 'function' ? ok(v) : v.length <= (ok || 40))) return v; bad(); return def; },
    bool: (def) => (v, bad) => { if (v === undefined) return def; if (typeof v === 'boolean' || v === 0 || v === 1) return !!v; bad(); return def; },
    // 못 쓰는 줄(undefined가 된 것)은 뺀다
    list: (one, max, def) => (v, bad) => { if (v === undefined) return def ? def() : []; if (!Array.isArray(v)) { bad(); return def ? def() : []; } const out = []; for (const x of v.slice(0, max)) { const y = x === undefined ? undefined : one(x, bad); if (y !== undefined) out.push(y); } if (v.length > max) bad(); return out; },
    map: (one, key) => (v, bad) => { const out = {}; if (v === undefined) return out; if (!isObj(v)) { bad(); return out; } for (const k of Object.keys(v)) { if (k === '__proto__' || (key && !key(k))) { bad(); continue; } const y = one(v[k], bad); if (y !== undefined) out[k] = y; } return out; },
    // must: 이 칸이 없거나 어긋나면 전체를 못 쓴다. 모르는 칸은 그대로 둔다(새 버전이 쓴 것일 수 있음)
    obj: (shape, must, def) => (v, bad) => {
      const no = () => (def ? def() : undefined); if (v === undefined || v === null) { if (v === null) bad(); return no(); } if (!isObj(v)) { bad(); return no(); }
      const out = {}; for (const k of Object.keys(v)) if (k !== '__proto__' && !(k in shape)) out[k] = v[k];
      for (const k of Object.keys(shape)) { let n = 0; const own = Object.prototype.hasOwnProperty.call(v, k) ? v[k] : undefined, y = shape[k](own, () => { n++; bad(); }); if (must && must.includes(k) && (n || own === undefined)) { bad(); return no(); } if (y !== undefined) out[k] = y; }
      return out;
    },
    or: (empty, one) => (v, bad) => (v === undefined || v === empty ? empty : one(v, bad)), // null처럼 비어 있어도 되는 칸
  };
  BB.Store = { load, write, put, changed, box, is, kept, BROKEN, get notes() { return notes; }, set onNote(f) { onNote = f; if (notes.length) f(); } };
})();

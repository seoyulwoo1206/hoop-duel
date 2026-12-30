// 저장소(localStorage)를 안전하게 쓰는 공용 도구: 커리어, 친구, 리그, 기술 배우기 기록이 함께 쓴다
//  - 창을 두 개 켜면 먼저 켠 창은 오래된 기록을 들고 있다. 그대로 저장하면 다른 창의 새 기록이 사라지므로, 만지기 직전에 바뀌었는지 보고 다시 읽는다
//  - 한 번 확인하면 그 자리의 코드가 끝날 때까지는(같은 순간) 다시 보지 않는다. 고치는 도중에 값이 통째로 바뀌면 고치던 것이 사라지기 때문
window.BB = window.BB || {};
(function () {
  const seen = {}, checked = {}; // seen = 이 창이 마지막으로 읽거나 쓴 글자 그대로
  const raw = (k) => { try { return localStorage.getItem(k); } catch (e) { return undefined; } }; // undefined = 저장소를 못 씀
  const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  function hold(k) { checked[k] = true; Promise.resolve().then(() => { checked[k] = false; }); }
  // 다른 창이 바꿨나
  function changed(k) { if (checked[k]) return false; hold(k); const t = raw(k); return t !== undefined && t !== seen[k]; }
  // 읽기: 없거나 못 읽으면 null
  function read(k) {
    const t = raw(k); seen[k] = t; hold(k); if (t == null) return null;
    let o = null; try { o = JSON.parse(t); } catch (e) { /* 깨진 글자 */ }
    return isObj(o) ? o : null;
  }
  function write(k, o) { const t = JSON.stringify(o); try { localStorage.setItem(k, t); seen[k] = t; hold(k); return true; } catch (e) { return false; } }
  // 늘 최신인 기록 하나. d.값으로 읽고 쓰며, fix(읽은 것)가 빠진 값을 채운다. 저장은 box.save()
  //  await 앞에서 꺼낸 안쪽 값(목록의 한 줄 등)은 옛것일 수 있으니, await 뒤에는 다시 꺼내 쓴다
  function box(k, fix) {
    let D = null; const cur = () => { if (!D || changed(k)) D = fix(read(k)); return D; };
    return { d: new Proxy({}, { get: (_, p) => cur()[p], set: (_, p, v) => { cur()[p] = v; return true; }, has: (_, p) => p in cur() }), save: () => write(k, cur()) };
  }
  BB.Store = { read, write, changed, box, checkedNow: (k) => !!checked[k] };
})();

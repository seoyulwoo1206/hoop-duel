// 급한 수정을 바로 퍼뜨리는 장치. 아래 RELOAD_ALL 숫자를 올려서 배포하면, 켜 둔 게임 화면이 1분쯤 안에 저절로 새로 고쳐져요.
//  - 게임을 켜 둔 화면이 1분마다 서버에 있는 이 파일을 다시 읽어서 숫자를 비교해요
//  - 경기 중이면 그 경기가 끝나 다른 화면으로 간 뒤에 새로 고쳐요
//  - 개발용 주소(localhost)에서는 아무것도 하지 않아요
(function () {
  'use strict';
  var RELOAD_ALL = 1;
  var CHECK_MS = 60 * 1000;
  var host = location.hostname;
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '') return;

  var SELF = (document.currentScript && document.currentScript.src) || 'lock.js';
  var SEEN_KEY = 'hd_lock_reload_seen';  // 이미 따라서 새로 고친 숫자
  var LOOP_KEY = 'hd_lock_reload_at';    // 마지막으로 스스로 새로 고친 때 (이 탭만)
  function load(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function save(key, val) { try { localStorage.setItem(key, val); } catch (e) { /* 저장 못 해도 괜찮아요 */ } }
  // 예전 방식이 남긴 기록은 지워요
  ['hd_lock_self', 'hd_lock_skew', 'hd_lock_remote', 'hd_lock_remote2', 'hd_lock_pass'].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) { /* 괜찮아요 */ } });

  var seen = Math.max(RELOAD_ALL, Number(load(SEEN_KEY)) || 0);
  var reloading = false, checking = false, lastCheck = 0;
  function inMatch() { var A = window.BB && window.BB.App; return !!(A && A.screen === 'match'); }

  function reload() {
    // 같은 탭에서 20초 안에 또 새로 고치려 하면(무언가 꼬였다는 뜻) 하지 않아요
    try {
      if (Date.now() - (Number(sessionStorage.getItem(LOOP_KEY)) || 0) < 20 * 1000) return;
      sessionStorage.setItem(LOOP_KEY, String(Date.now()));
    } catch (e) { return; }
    reloading = true;
    // 브라우저에 남아 있는 옛 파일을 새것으로 바꿔 놓은 다음 새로 고쳐요
    var went = false, go = function () { if (!went) { went = true; location.reload(); } };
    try { fetch(SELF, { cache: 'reload' }).then(go, go); } catch (e) { go(); }
    setTimeout(go, 4000);
  }

  function check() {
    if (reloading || checking || !window.fetch) return;
    checking = true; lastCheck = Date.now();
    fetch(SELF.split('?')[0] + '?t=' + lastCheck, { cache: 'no-store' }).then(function (res) { return res.ok ? res.text() : ''; }).then(function (text) {
      checking = false;
      var r = /RELOAD_ALL\s*=\s*(\d+)/.exec(text), wanted = r ? Number(r[1]) : 0;
      if (wanted <= seen || inMatch()) return;
      seen = wanted; save(SEEN_KEY, String(wanted)); reload();
    }).catch(function () { checking = false; /* 인터넷이 없으면 다음에 */ });
  }

  // 처음 한 번, 그리고 화면이 보이는 동안 1분마다. 다른 탭에 갔다 오거나 인터넷이 다시 이어져도 바로 확인해요
  function soon() { if (!document.hidden && Date.now() - lastCheck > 10 * 1000) check(); }
  setTimeout(check, 0);
  setInterval(function () { if (!document.hidden) check(); }, CHECK_MS);
  document.addEventListener('visibilitychange', soon);
  window.addEventListener('pageshow', soon);
  window.addEventListener('online', soon);
})();

// [2026-12-16 변경] 이제 모두에게 열려 있고, '내 컴퓨터 표시'(?selflock=1218)가 남은 브라우저만 LOCK_UNTIL까지 잠가요.
// 아래 줄은 예전 lock.js가 켜 둔 화면을 풀기 위한 것(예전 파일은 이 파일에서 OPEN_AT 시각을 읽어 가요. 지난 시각이라 바로 열림):
//   OPEN_AT = Date.parse('2026-12-01T00:00:00+09:00')
// 시험 기간 운영 중단 잠금 (반딧불 시 lock.js와 같은 방식).
// 모든 페이지의 <head> 맨 앞에서 불러요. 여는 시각 전이면 게임을 아예 불러오지 않고
// "운영 중단 공고"만 보여 주고, 여는 시각이 되면 저절로 새로 고쳐서 게임이 열려요.
// 잠금을 풀거나 날짜를 바꾸려면 아래 OPEN_AT 한 줄만 고치면 돼요.
//
// 게임을 이미 켜 둔 화면도 1분마다 서버에 있는 이 파일을 다시 읽어 봐요. 그래서 나중에 OPEN_AT을
// 앞날로 바꿔 배포하면, 새로 고치지 않고 놀던 사람도 1분쯤 안에 공고 화면으로 바뀌어요.
// (이 확인은 이 파일이 들어 있는 화면에서만 돼요. 이 파일이 생기기 전에 켜 둔 화면은 못 막아요.)
(function () {
  'use strict';

  var LOCK_UNTIL = Date.parse('2026-12-18T13:00:00+09:00'); // 내 컴퓨터를 다시 여는 시각 (한국 시간, 금요일 오후 1시)
  var OPEN_AT = LOCK_UNTIL;
  var NOTICE_DATE = '2026년 12월 9일';                    // 공고 날짜
  var RELOAD_ALL = 1; // 이 숫자를 올려서 배포하면, 켜 둔 게임 화면이 모두 1분쯤 안에 저절로 새로 고쳐져요 (급한 수정을 바로 퍼뜨릴 때)
  var CHECK_MS = 60 * 1000;                               // 서버를 다시 확인하는 간격

  // 이 파일의 주소. document.currentScript는 처음 실행될 때만 읽을 수 있어서 미리 적어 둬요.
  var SELF = (document.currentScript && document.currentScript.src) || 'lock.js';

  var host = location.hostname;
  var isDev = host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '';
  // 개발용 주소에서는 잠그지도, 서버를 확인하지도 않아요. 잠금 화면을 시험해 보려면 주소 끝에 ?lock=1 (시각을 바꿔 보려면 ?lock=2026-12-18T12:59:50+09:00)
  var testParam = isDev ? new URLSearchParams(location.search).get('lock') : null;
  if (isDev && !testParam) return;

  var SKEW_KEY = 'hd_lock_skew';
  var REMOTE_KEY = 'hd_lock_remote2';    // "내가 가진 LOCK_UNTIL:서버에서 읽은 LOCK_UNTIL"(예전 hd_lock_remote는 안 씀)
  var SEEN_KEY = 'hd_lock_reload_seen';  // 이미 따라서 새로 고친 RELOAD_ALL 숫자
  var LOOP_KEY = 'hd_lock_reload_at';    // 마지막으로 스스로 새로 고친 때 (이 탭만)
  var PASS_KEY = 'hd_lock_pass';         // 이스터에그로 연 기록. 이 창(탭)에만 남고(sessionStorage), 값 = "여는 시각:끝나는 시각"
  var PASS_MS = 60 * 60 * 1000;          // 이스터에그로 열리는 시간(1시간)
  function load(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function save(key, val) { try { localStorage.setItem(key, val); } catch (e) { /* 저장 못 해도 괜찮아요 */ } }
  function drop(key) { try { localStorage.removeItem(key); } catch (e) { /* 괜찮아요 */ } }

  // 기기 시계를 앞으로 돌려서 들어오는 것을 막으려고, 서버가 알려 준 시각과의 차이를 기억해 둬요.
  var skew = Number(load(SKEW_KEY)) || 0;
  var fakeTime = false;
  if (testParam && testParam !== '1') {
    var fake = Date.parse(testParam);
    if (!isNaN(fake)) { skew = fake - Date.now(); fakeTime = true; }
  }
  function now() { return Date.now() + skew; }

  // 브라우저에 잠깐(10분쯤) 남아 있는 옛 lock.js로 켜졌을 수도 있어요. 지난번에 서버에서 읽은 여는 시각이
  // 이 파일과 달랐다면 서버 쪽을 믿어요. 파일이 새것으로 바뀌면 이 기록은 저절로 안 쓰여요.
  var openAt = OPEN_AT;
  var remembered = (load(REMOTE_KEY) || '').split(':');
  if (!fakeTime && remembered.length === 2 && remembered[0] === String(OPEN_AT) && Number(remembered[1]) > 0) openAt = Number(remembered[1]);
  var reloadSeen = Math.max(RELOAD_ALL, Number(load(SEEN_KEY)) || 0);

  // 이스터에그: 공고 화면 옆 잡동사니를 정해진 순서로 누르면 이 브라우저에서만 잠금이 풀려요(여는 시각이 바뀌면 다시 잠겨요)
  // 창을 닫으면 사라지는 sessionStorage에 두고, 1시간이 지나면 다시 잠겨요.
  // 시간이 끝났을 때 경기 중이면 그 경기가 끝나 결과 화면이 뜰 때 잠겨요.
  function sload(key) { try { return sessionStorage.getItem(key); } catch (e) { return null; } }
  function ssave(key, val) { try { sessionStorage.setItem(key, val); } catch (e) { /* 저장 못 하면 이번 한 번만 열려요 */ } }
  drop(PASS_KEY); // 예전 방식(브라우저에 계속 남던 기록)은 지워서 다시 잠가요
  function passUntil() {
    var p = (sload(PASS_KEY) || '').split(':');
    return p.length === 2 && p[0] === String(openAt) ? Number(p[1]) || 0 : 0;
  }
  // 내 컴퓨터 표시: 주소 끝에 ?selflock=1218 을 붙여 한 번 열면 이 브라우저에 표시가 남아서, 잠금 기간 동안
  // 이스터에그가 작동하지 않아요(정답을 눌러도 안 열리고, 이미 열어 둔 창도 다시 잠겨요). 끄는 방법은 일부러 안 만들었어요.
  // 잠금 기간이 끝나면 표시는 저절로 지워져요.
  var SELF_KEY = 'hd_lock_self';
  var params = new URLSearchParams(location.search);
  if (params.get('selflock') === '1218') {
    save(SELF_KEY, String(openAt));
    params.delete('selflock');
    try { history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : '') + location.hash); } catch (e) { /* 괜찮아요 */ }
  }
  if (load(SELF_KEY) && now() >= openAt) drop(SELF_KEY);
  function selfLocked() { return !!load(SELF_KEY); }
  function passed() { return !selfLocked() && now() < passUntil(); }
  function inMatch() { var A = window.BB && window.BB.App; return !!(A && A.screen === 'match'); }
  // 잠그는 건 내 컴퓨터 표시가 남은 브라우저뿐(다른 사람은 이스터에그 없이 바로 플레이)
  function mustLock() { return now() < openAt && selfLocked(); }
  var locked = mustLock();
  var reloading = false;
  var checking = false;
  var lastCheck = 0;

  var CSS = [
    'html,body{margin:0;height:100%;background:#0b1026;}',
    'body>*:not(#examLock){display:none!important;}',
    '#examLock{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;',
    ' padding:20px;box-sizing:border-box;overflow:auto;color:#2b2a33;word-break:keep-all;touch-action:auto;',
    ' font-family:"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",system-ui,sans-serif;',
    ' background:radial-gradient(1200px 700px at 50% 0%,#2b2f63 0%,#161a40 45%,#0b0d24 100%);}',
    '#examLock .el-star{position:absolute;border-radius:50%;background:#fff6c9;box-shadow:0 0 8px 2px rgba(255,236,150,.55);',
    ' animation:elTwinkle 3.2s ease-in-out infinite;}',
    '@keyframes elTwinkle{0%,100%{opacity:.25;transform:scale(.8)}50%{opacity:1;transform:scale(1.15)}}',
    '#examLock .el-paper{position:relative;width:100%;max-width:440px;margin:auto;background:#fffdf5;border-radius:14px;',
    ' padding:26px 26px 22px;box-sizing:border-box;box-shadow:0 18px 50px rgba(0,0,0,.45);border-top:8px solid #ff7a1a;}',
    '#examLock .el-tag{display:inline-block;font-size:13px;font-weight:700;letter-spacing:.12em;color:#8a3500;',
    ' background:#ffe0c4;border-radius:999px;padding:4px 12px;}',
    '#examLock h1{margin:12px 0 4px;font-size:25px;line-height:1.3;color:#1d1c2b;}',
    '#examLock .el-sub{margin:0 0 16px;font-size:14px;color:#6c6a7c;}',
    '#examLock .el-body{margin:0 0 16px;font-size:15.5px;line-height:1.7;}',
    '#examLock dl{margin:0 0 16px;padding:12px 14px;background:#f6f1e1;border-radius:10px;font-size:14.5px;line-height:1.6;}',
    '#examLock dl div{display:flex;gap:10px;}',
    '#examLock dt{flex:0 0 78px;font-weight:700;color:#6b5a2e;}',
    '#examLock dd{margin:0;flex:1;}',
    '#examLock .el-count{text-align:center;background:#1b2250;color:#fff;border-radius:12px;padding:12px 10px 14px;}',
    '#examLock .el-count small{display:block;font-size:12.5px;opacity:.8;margin-bottom:4px;}',
    '#examLock .el-count b{font-size:25px;font-variant-numeric:tabular-nums;letter-spacing:.02em;color:#ffd23f;}',
    '#examLock .el-sign{margin:16px 0 0;text-align:right;font-size:13.5px;color:#6c6a7c;line-height:1.6;}',
    '#examLock .el-sign b{color:#2b2a33;}',
    '#examLock .el-junk{position:absolute;inset:0;pointer-events:none;}',
    '#examLock .el-item{position:absolute;pointer-events:auto;cursor:pointer;border:0;background:none;padding:4px;font-size:44px;line-height:1;',
    ' filter:drop-shadow(0 6px 6px rgba(0,0,0,.45));transition:transform .15s;user-select:none;-webkit-tap-highlight-color:transparent;}',
    '#examLock .el-item:hover{transform:scale(1.12) rotate(var(--r,0deg));}',
    '#examLock .el-item.poke{animation:elPoke .35s ease;}',
    '@keyframes elPoke{0%{transform:scale(1) rotate(var(--r,0deg))}40%{transform:scale(1.3) rotate(calc(var(--r,0deg) - 12deg))}100%{transform:scale(1) rotate(var(--r,0deg))}}',
    '#examLock .el-open{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;',
    ' background:rgba(255,253,245,.97);border-radius:14px;text-align:center;padding:20px;animation:elFade .4s ease;}',
    '#examLock .el-open b{font-size:24px;color:#1d1c2b;} #examLock .el-open span{font-size:52px;}',
    '@keyframes elFade{from{opacity:0;transform:scale(.9)}to{opacity:1;transform:none}}',
    '@media (max-width:820px){#examLock{flex-direction:column}#examLock .el-junk{position:static;display:flex;flex-wrap:wrap;justify-content:center;gap:2px;max-width:440px;margin:14px auto 0}#examLock .el-item{position:static;font-size:34px}}',
    '@media (max-width:420px){#examLock .el-paper{padding:20px 18px 18px}#examLock h1{font-size:21px}#examLock .el-count b{font-size:21px}}',
    '@media (max-height:520px){#examLock{align-items:flex-start}#examLock .el-body{margin-bottom:10px}#examLock dl{margin-bottom:10px}}'
  ].join('\n');

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  // 여는 시각을 한국 시간 글자로 ("12월 18일(금) 오후 1시")
  function openText() {
    var k = new Date(openAt + 9 * 3600 * 1000);
    var h = k.getUTCHours(), m = k.getUTCMinutes();
    var ampm = h < 12 ? '오전' : '오후';
    if (h === 0) ampm = '밤';
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return (k.getUTCMonth() + 1) + '월 ' + k.getUTCDate() + '일(' + '일월화수목금토'.charAt(k.getUTCDay()) + ') ' +
      ampm + ' ' + h12 + '시' + (m ? ' ' + m + '분' : '');
  }

  function remainText(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    function two(n) { return n < 10 ? '0' + n : '' + n; }
    return (d ? d + '일 ' : '') + two(h) + '시간 ' + two(m) + '분 ' + two(s) + '초';
  }

  function show() {
    if (document.getElementById('examLock')) return;
    if (!document.body) return; // 본문이 아직 없으면 DOMContentLoaded 때 다시 불려요
    document.title = '운영 중단 안내 · 후프 듀얼';

    var wrap = el('div');
    wrap.id = 'examLock';
    wrap.setAttribute('role', 'alertdialog');
    wrap.setAttribute('aria-label', '시험 기간 운영 중단 공고');
    for (var i = 0; i < 26; i++) {
      var star = el('i', 'el-star');
      var size = 2 + (i * 7) % 4;
      star.style.cssText = 'left:' + ((i * 37 + 11) % 100) + '%;top:' + ((i * 53 + 7) % 100) + '%;width:' + size +
        'px;height:' + size + 'px;animation-delay:' + ((i * 0.37) % 3.2).toFixed(2) + 's';
      wrap.appendChild(star);
    }

    var paper = el('div', 'el-paper');
    paper.appendChild(el('span', 'el-tag', '📢 공고'));
    paper.appendChild(el('h1', '', '시험 기간 운영 중단 안내'));
    paper.appendChild(el('p', 'el-sub', '🏀 후프 듀얼 (Hoop Duel)'));
    paper.appendChild(el('p', 'el-body',
      '이 컴퓨터는 운영자의 시험 기간 동안 후프 듀얼을 열 수 없도록 잠가 두었어요. ' +
      '아래 시각이 되면 자동으로 다시 열립니다. 시험 끝나고 만나요!'));

    var dl = el('dl');
    function row(k, v) {
      var div = el('div');
      div.appendChild(el('dt', '', k));
      var dd = el('dd', '', v);
      div.appendChild(dd);
      dl.appendChild(div);
      return dd;
    }
    var period = row('중단 기간', openText() + '까지 (한국 시간)');
    row('잠금 대상', '이 컴퓨터(차단 표시가 남은 브라우저)만 · 다른 사람은 그대로 플레이 가능');
    row('저장 기록', '커리어 레벨·코인·해금·이름은 그대로 남아 있으며, 다시 열리면 이어서 할 수 있습니다.');
    paper.appendChild(dl);

    var count = el('div', 'el-count');
    count.appendChild(el('small', '', '다시 열리기까지'));
    var left = el('b', '', remainText(openAt - now()));
    count.appendChild(left);
    paper.appendChild(count);

    var sign = el('p', 'el-sign');
    sign.appendChild(document.createTextNode(NOTICE_DATE));
    sign.appendChild(el('br'));
    sign.appendChild(el('b', '', '후프 듀얼 운영자'));
    paper.appendChild(sign);
    wrap.appendChild(paper);
    document.body.appendChild(wrap); // (내 컴퓨터는 이스터에그가 꺼져 있어서 잡동사니는 놓지 않아요)

    function tick() {
      var ms = openAt - now();
      period.textContent = openText() + '까지 (한국 시간)';
      if (ms <= 0) {
        left.textContent = '지금 여는 중…';
        if (!reloading) {
          reloading = true;
          if (testParam) location.replace(location.pathname); else location.reload();
        }
        return;
      }
      left.textContent = remainText(ms);
    }
    setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('pageshow', tick);
  }


  // ── 이스터에그: 공고 옆 잡동사니 ─────────────────────
  // 정답 순서는 코드에 그대로 적지 않고 해시값으로만 비교해요. 마지막으로 누른 4개가 정답 순서와 같으면 풀려요.
  var JUNK = [
    ['book', '📚', '15%', '12%', -8], ['ball', '🏀', '8%', '40%', 6], ['cup', '🥤', '18%', '66%', -4], ['sock', '🧦', '6%', '84%', 10],
    ['note', '📝', '24%', '30%', 12], ['clock', '⏰', '80%', '14%', 8], ['shoe', '👟', '90%', '38%', -10], ['banana', '🍌', '78%', '62%', 18],
    ['trophy', '🏆', '91%', '82%', -6], ['pencil', '✏️', '73%', '86%', 30], ['cap', '🧢', '27%', '88%', -14], ['whistle', '📣', '86%', '4%', -12]
  ];
  var SECRET = 3196337092, SECRET_LEN = 4;
  function hashOf(t) { var x = 2166136261; for (var i = 0; i < t.length; i++) { x ^= t.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x >>> 0; }
  function junk(wrap, paper) {
    var box = el('div', 'el-junk');
    var seq = [];
    JUNK.forEach(function (j) {
      var b = el('button', 'el-item', j[1]);
      b.type = 'button';
      b.setAttribute('aria-label', '잡동사니');
      b.style.left = j[2]; b.style.top = j[3]; b.style.setProperty('--r', j[4] + 'deg'); b.style.transform = 'rotate(' + j[4] + 'deg)';
      b.addEventListener('click', function () {
        b.classList.remove('poke'); void b.offsetWidth; b.classList.add('poke');
        seq.push(j[0]); if (seq.length > SECRET_LEN) seq.shift();
        if (seq.length === SECRET_LEN && hashOf(seq.join('>')) === SECRET) unlock(paper);
      });
      box.appendChild(b);
    });
    wrap.appendChild(box);
  }
  function unlock(paper) {
    if (selfLocked()) {
      var no = el('div', 'el-open');
      no.appendChild(el('span', '', '🚧'));
      no.appendChild(el('b', '', '이 컴퓨터에서는 통로가 막혀 있어요'));
      no.appendChild(el('p', '', '시험 끝나고 만나요! 다시 열리는 날까지 기다려 주세요.'));
      no.addEventListener('click', function () { no.remove(); });
      paper.appendChild(no);
      return;
    }
    ssave(PASS_KEY, openAt + ':' + (now() + PASS_MS));
    var o = el('div', 'el-open');
    o.appendChild(el('span', '', '🔓'));
    o.appendChild(el('b', '', '비밀 통로가 열렸어요!'));
    o.appendChild(el('p', '', '이 창에서 1시간 동안 플레이할 수 있어요. 창을 닫으면 다시 잠겨요. 곧 게임으로 들어가요…'));
    paper.appendChild(o);
    setTimeout(function () { reloading = true; location.reload(); }, 1600);
  }

  // 게임 화면을 가리고 공고를 띄워요. 가리는 스타일은 게임 화면 조각이 잠깐이라도 비치지 않게 본문을 읽기 전에 먼저 넣어요.
  function cover() {
    locked = true;
    if (!document.getElementById('examLockStyle')) {
      var style = el('style');
      style.id = 'examLockStyle';
      style.textContent = CSS;
      (document.head || document.documentElement).appendChild(style);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show); else show();
  }

  // 스스로 새로 고치기. 같은 탭에서 20초 안에 또 새로 고치려 하면(무언가 꼬였다는 뜻) 새로 고치지 않고,
  // 잠가야 하는 경우라면 그 자리에서 공고로 덮어요.
  function selfReload(mustLock) {
    if (reloading) return;
    var ok = false;
    try {
      var last = Number(sessionStorage.getItem(LOOP_KEY)) || 0;
      if (Date.now() - last >= 20 * 1000) { sessionStorage.setItem(LOOP_KEY, String(Date.now())); ok = true; }
    } catch (e) { /* 기록을 못 하면 새로 고치지 않아요 */ }
    if (!ok) { if (mustLock) cover(); return; }
    reloading = true;
    // 브라우저에 남아 있는 옛 lock.js를 새것으로 바꿔 놓은 다음 새로 고쳐요.
    var went = false;
    var go = function () { if (!went) { went = true; location.reload(); } };
    try { fetch(SELF, { cache: 'reload' }).then(go, go); } catch (e) { go(); }
    setTimeout(go, 4000);
  }

  // 서버에 있는 지금의 lock.js를 읽어서 (1) 서버 시각 (2) 여는 시각 (3) "모두 새로 고침" 숫자를 확인해요.
  function check() {
    if (fakeTime || reloading || checking || !window.fetch) return;
    checking = true;
    lastCheck = Date.now();
    var asked = lastCheck;
    fetch(SELF.split('?')[0] + '?t=' + asked, { cache: 'no-store' }).then(function (res) {
      var server = Date.parse(res.headers.get('Date') || '');
      if (!isNaN(server)) {
        var fresh = server - (asked + Date.now()) / 2;
        if (Math.abs(fresh) < 90 * 1000) fresh = 0; // 1~2분 차이는 그냥 기기 시계를 믿어요
        skew = fresh;
        save(SKEW_KEY, String(fresh));
      }
      return res.ok ? res.text() : '';
    }).then(function (text) {
      checking = false;
      var m = /LOCK_UNTIL\s*=\s*Date\.parse\(\s*['"]([^'"]+)['"]/.exec(text);
      var remote = m ? Date.parse(m[1]) : NaN;
      if (!isNaN(remote)) {
        openAt = remote;
        if (remote === OPEN_AT) drop(REMOTE_KEY); else save(REMOTE_KEY, OPEN_AT + ':' + remote);
      }
      var r = /RELOAD_ALL\s*=\s*(\d+)/.exec(text);
      var wanted = r ? Number(r[1]) : 0;
      var shouldLock = mustLock();
      if (shouldLock !== locked) { if (shouldLock && inMatch()) return; selfReload(shouldLock); return; }
      if (wanted > reloadSeen) {
        reloadSeen = wanted;
        save(SEEN_KEY, String(wanted));
        if (!locked) selfReload(false); // 공고 화면은 새로 고칠 필요가 없어요
      }
    }).catch(function () { checking = false; /* 인터넷이 없으면 기기 시계대로 */ });
  }

  // 처음 한 번, 그리고 화면이 보이는 동안 1분마다. 다른 탭에 갔다 오거나 인터넷이 다시 이어져도 바로 확인해요.
  function soon() { if (!document.hidden && Date.now() - lastCheck > 10 * 1000) check(); }
  setTimeout(check, 0);
  setInterval(function () { if (!document.hidden) check(); }, CHECK_MS);
  document.addEventListener('visibilitychange', soon);
  window.addEventListener('pageshow', soon);
  window.addEventListener('online', soon);

  if (!locked) return; // 열려 있으면 게임은 그대로 켜지고, 위의 확인만 뒤에서 계속 돌아요 // 열려 있으면 게임은 그대로 켜지고, 위의 확인만 뒤에서 계속 돌아요

  // 이스터에그로 연 창: 왼쪽 아래 남은 시간 표시, 시간이 끝나면 잠금(경기 중이면 그 경기가 끝난 뒤)
  function watchPass() {
    var badge = null;
    function mmss(ms) { var t = Math.max(0, Math.ceil(ms / 1000)); var m = Math.floor(t / 60), x = t % 60; return m + ':' + (x < 10 ? '0' : '') + x; }
    function tick() {
      if (!badge && document.body) {
        badge = el('div');
        badge.style.cssText = 'position:fixed;left:10px;bottom:8px;z-index:2147483646;pointer-events:none;padding:5px 11px;border-radius:999px;' +
          'background:rgba(16,18,48,.85);border:1px solid rgba(255,210,63,.6);color:#ffd23f;font:700 12px "Malgun Gothic",system-ui,sans-serif;';
        document.body.appendChild(badge);
      }
      var left = selfLocked() ? 0 : passUntil() - now();
      if (left > 0) { if (badge) badge.textContent = '🔓 비밀 통로 · 남은 시간 ' + mmss(left); return; }
      if (inMatch()) { if (badge) badge.textContent = '⏰ 시간 끝 · 이 경기가 끝나면 닫혀요'; return; }
      if (badge) badge.textContent = '⏰ 시간 끝 · 닫는 중…';
      selfReload(true);
    }
    tick();
    setInterval(tick, 1000);
  }

  // ───────── 여기부터 잠금 ─────────
  // 이 뒤에 나오는 스크립트(게임 본체)를 브라우저가 내려받지도, 실행하지도 못하게 막아요.
  // (페이지 읽기를 통째로 멈추는 window.stop()은 크롬에서 화면이 안 그려져서 쓰지 않아요.)
  var CSP = "script-src 'none'";
  try { document.write('<meta http-equiv="Content-Security-Policy" content="' + CSP + '">'); } catch (e) { /* 아래에서 한 번 더 */ }
  if (!document.querySelector('meta[http-equiv="Content-Security-Policy"]')) {
    var csp = document.createElement('meta');
    csp.httpEquiv = 'Content-Security-Policy';
    csp.content = CSP;
    (document.head || document.documentElement).appendChild(csp);
  }
  cover();
})();

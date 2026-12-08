// Loading screen shown once per browser session; Christmas theme from 1 Dec to 6 Jan.
(function () {
  var KEY = 'package-hub-splash';
  try {
    if (sessionStorage.getItem(KEY)) return;
    sessionStorage.setItem(KEY, '1');
  } catch (e) { /* storage blocked: show it every time */ }
  var now = new Date();
  var xmas = now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6);
  var el = document.createElement('div');
  el.id = 'app-loading';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-label', 'Loading');
  var flakes = '';
  if (xmas) for (var i = 0; i < 24; i++) flakes += '<i style="--x:' + (i * 4 + 2) + '%;--d:' + (2 + i % 4) + 's;--w:' + (i % 6) * 0.3 + 's">❄</i>';
  el.innerHTML = flakes +
    '<div class="app-loading-icon">' + (xmas ? '🎄' : '<img src="assets/package-hub-mark.svg" width="72" height="72" alt="">') + '</div>' +
    '<div class="app-loading-name" translate="no">Package Hub</div><div class="app-loading-bar"></div>';
  document.documentElement.appendChild(el);
  var start = Date.now();
  var closed = false;
  function close() {
    if (closed) return;
    closed = true;
    setTimeout(function () {
      el.classList.add('done');
      setTimeout(function () { el.remove(); }, 500);
    }, Math.max(0, 800 - (Date.now() - start)));
  }
  if (document.readyState === 'complete') close();
  else addEventListener('load', close);
  setTimeout(close, 8000); // never trap the user if a resource hangs
})();

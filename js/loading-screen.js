// Loading screen shown once per browser session. The look follows the season chosen in the admin panel
// (automatic by date by default); the choice is cached here and refreshed in the background.
(function () {
  var MODE_KEY = 'package-hub-season-mode';
  var mode = 'auto';
  try { mode = localStorage.getItem(MODE_KEY) || 'auto'; } catch (e) { /* storage blocked: automatic */ }
  // Refresh for the next visit; offline demo mode has no endpoint and keeps the cached value.
  fetch('/api/appearance', {credentials: 'same-origin'}).then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
    if (data && HubSeasons.valid(data.mode)) try { localStorage.setItem(MODE_KEY, data.mode); } catch (e) { /* ignore */ }
  }).catch(function () { /* keep cached value */ });
  var SEEN = 'package-hub-splash';
  try {
    if (sessionStorage.getItem(SEEN)) return;
    sessionStorage.setItem(SEEN, '1');
  } catch (e) { /* storage blocked: show it every time */ }
  var season = HubSeasons.active(mode);
  var el = document.createElement('div');
  el.id = 'app-loading';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-label', 'Loading');
  var flakes = '';
  if (season) for (var i = 0; i < 24; i++) flakes += '<i style="--x:' + (i * 4 + 2) + '%;--d:' + (2 + i % 4) + 's;--w:' + (i % 6) * 0.3 + 's">' + season.flake + '</i>';
  el.innerHTML = flakes +
    '<div class="app-loading-icon">' + (season ? season.icon : '<img src="assets/package-hub-mark.svg" width="72" height="72" alt="">') + '</div>' +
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

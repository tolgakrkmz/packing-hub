// Loading screen on a new browser session and when the app is reopened after being away for IDLE_MS.
// The look follows the season chosen in the admin panel (automatic by date by default); the choice
// is cached here and refreshed in the background.
(function () {
  if (window.hubLoadingScreen) return; // pages may carry the script twice (own tag plus server shell)
  window.hubLoadingScreen = true;
  var MODE_KEY = 'package-hub-season-mode', SEEN_KEY = 'package-hub-splash', LAST_KEY = 'package-hub-last-seen';
  var IDLE_MS = 30 * 60 * 1000;
  // Refresh for the next visit; offline demo mode has no endpoint and keeps the cached value.
  fetch('/api/appearance', {credentials: 'same-origin'}).then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
    if (data && HubSeasons.valid(data.mode)) try { localStorage.setItem(MODE_KEY, data.mode); } catch (e) { /* ignore */ }
  }).catch(function () { /* keep cached value */ });

  function lastSeen() { try { return Number(localStorage.getItem(LAST_KEY)) || 0; } catch (e) { return 0; } }
  function touch() { try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch (e) { /* ignore */ } }
  function away() { return Date.now() - lastSeen() > IDLE_MS; }

  function show(waitForLoad) {
    if (document.getElementById('app-loading')) return;
    var season = HubSeasons.active(HubSeasons.cachedMode());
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
    var start = Date.now(), closed = false;
    function close() {
      if (closed) return;
      closed = true;
      setTimeout(function () {
        el.classList.add('done');
        setTimeout(function () { el.remove(); }, 500);
      }, Math.max(0, 800 - (Date.now() - start)));
    }
    if (!waitForLoad || document.readyState === 'complete') close();
    else addEventListener('load', close);
    setTimeout(close, 8000); // never trap the user if a resource hangs
  }

  var newSession = true;
  try { newSession = !sessionStorage.getItem(SEEN_KEY); sessionStorage.setItem(SEEN_KEY, '1'); } catch (e) { /* storage blocked: show every time */ }
  if (newSession || away()) show(true);
  touch();

  // A page resumed from the background (installed app, restored tab) does not reload, so check on return.
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') touch();
    else if (away()) { show(false); touch(); }
  });
  addEventListener('pagehide', touch);
})();

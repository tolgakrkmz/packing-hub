// Snow or fireworks over the whole app while the active holiday is ambient (see js/seasons.js). Never blocks clicks.
(function () {
  var season = HubSeasons.active(HubSeasons.cachedMode());
  if (!season || !season.ambient || document.getElementById('season-ambient')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var el = document.createElement('div');
  el.id = 'season-ambient';
  el.setAttribute('aria-hidden', 'true');
  var html = season.effect === 'fireworks' ? HubSeasons.particles(season, 6) : '';
  if (season.effect !== 'fireworks') for (var i = 0; i < 18; i++) html += '<i style="--x:' + (i * 5.5 + 2) + '%;--s:' + (12 + i % 4 * 4) + 'px;--d:' + (9 + i % 5 * 2) + 's;--w:-' + (i * 0.9) + 's">' + season.flake + '</i>';
  el.innerHTML = html;
  document.documentElement.appendChild(el);
})();

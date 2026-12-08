/* Holiday looks of the app (loading screen and, where ambient, the whole app). Outside the holidays the standard look stays.
   To add a holiday, add one entry: range(year) gives its first and last day (inclusive); effect is 'snow' or 'fireworks'. */
((root, factory) => {
  const value = factory();
  if (typeof module === 'object' && module.exports) module.exports = value;
  else root.HubSeasons = value;
})(typeof globalThis === 'object' ? globalThis : this, () => {
  const months = ['януари', 'февруари', 'март', 'април', 'май', 'юни', 'юли', 'август', 'септември', 'октомври', 'ноември', 'декември'];
  // Orthodox Easter Sunday (Julian computus plus 13 days; correct for 1900-2099).
  function easter(year) {
    const d = (19 * (year % 19) + 15) % 30, e = (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7, n = d + e + 114;
    return new Date(year, Math.floor(n / 31) - 1, n % 31 + 1 + 13);
  }
  const shift = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  // ambient: the effect also covers the whole app, not only the loading screen.
  const list = [
    {id: 'christmas', name: 'Коледа', icon: '🎄', effect: 'snow', flake: '❄', ambient: true, range: year => [new Date(year, 11, 1), new Date(year + 1, 0, 6)]},
    {id: 'easter', name: 'Великден', icon: '🐣', effect: 'snow', flake: '🌷', range: year => [shift(easter(year), -7), shift(easter(year), 1)], hint: 'от Цветница до Великденски понеделник, смята се сама'},
    {id: 'metallurgist', name: 'Ден на металурга', icon: '🎆', effect: 'fireworks', ambient: true, range: year => [new Date(year, 10, 5), new Date(year, 10, 5)]}
  ];
  const startOfDay = date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
  // A range may begin in the previous year (Christmas reaches into January).
  const inRange = (holiday, date) => {
    const day = startOfDay(date);
    return [date.getFullYear() - 1, date.getFullYear()].some(year => { const [from, to] = holiday.range(year); return day >= from && day <= to; });
  };
  const valid = mode => mode === 'auto' || mode === 'standard' || list.some(holiday => holiday.id === mode);
  // null means the standard look. Unknown ids (retired holidays) follow the calendar.
  const active = (mode, date = new Date()) => {
    if (mode === 'standard') return null;
    if (!valid(mode)) mode = 'auto';
    return mode === 'auto' ? list.find(holiday => inRange(holiday, date)) || null : list.find(holiday => holiday.id === mode);
  };
  const label = date => date.getDate() + ' ' + months[date.getMonth()];
  // The coming (or running) dates of a holiday, as text.
  const dates = (holiday, today = new Date()) => {
    const day = startOfDay(today);
    let [from, to] = holiday.range(day.getFullYear());
    if (to < day) [from, to] = holiday.range(day.getFullYear() + 1);
    return from.getTime() === to.getTime() ? 'на ' + label(from) : 'от ' + label(from) + ' до ' + label(to);
  };
  // Browser only: the mode the admin chose, cached by the loading screen.
  const cachedMode = () => { try { return localStorage.getItem('package-hub-season-mode') || 'auto'; } catch { return 'auto'; } };
  // Markup of the moving pieces: n falling flakes, or n firework bursts of 12 sparks.
  const colors = ['#f5a623', '#e0765a', '#4f95c9', '#3fbfa0', '#c26b9e'];
  const particles = (holiday, n) => {
    let html = '';
    for (let i = 0; i < n; i++) {
      if (holiday.effect === 'fireworks') {
        let sparks = '';
        for (let a = 0; a < 12; a++) sparks += '<s style="--a:' + a * 30 + 'deg"></s>';
        html += '<b class="fw" style="--x:' + (10 + i * 37 % 80) + '%;--y:' + (12 + i * 23 % 45) + '%;--w:' + (i * 0.7).toFixed(1) + 's;--c:' + colors[i % colors.length] + '">' + sparks + '</b>';
      } else html += '<i style="--x:' + (i * 4 + 2) + '%;--d:' + (2 + i % 4) + 's;--w:' + (i % 6) * 0.3 + 's">' + holiday.flake + '</i>';
    }
    return html;
  };
  return {list, valid, active, dates, cachedMode, particles};
});

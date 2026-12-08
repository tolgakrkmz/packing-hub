/* Seasonal looks of the loading screen. To add a season, add one entry: dates are inclusive and may wrap the year end. */
((root, factory) => {
  const value = factory();
  if (typeof module === 'object' && module.exports) module.exports = value;
  else root.HubSeasons = value;
})(typeof globalThis === 'object' ? globalThis : this, () => {
  const months = ['януари', 'февруари', 'март', 'април', 'май', 'юни', 'юли', 'август', 'септември', 'октомври', 'ноември', 'декември'];
  // The list covers the whole year without gaps, so automatic mode always finds a season.
  // ambient: also let the flakes fall over the whole app, not only on the loading screen.
  const list = [
    {id: 'winter', name: 'Зима и Коледа', icon: '🎄', flake: '❄', ambient: true, start: [12, 1], end: [2, 29]},
    {id: 'spring', name: 'Пролет', icon: '🌷', flake: '🌸', start: [3, 1], end: [5, 31]},
    {id: 'summer', name: 'Лято', icon: '☀️', flake: '🌼', start: [6, 1], end: [8, 31]},
    {id: 'autumn', name: 'Есен', icon: '🍂', flake: '🍂', start: [9, 1], end: [11, 30]}
  ];
  const key = ([month, day]) => month * 100 + day;
  const inRange = (season, date) => {
    const now = key([date.getMonth() + 1, date.getDate()]), start = key(season.start), end = key(season.end);
    return start <= end ? now >= start && now <= end : now >= start || now <= end;
  };
  const valid = mode => mode === 'auto' || mode === 'standard' || list.some(season => season.id === mode);
  // null means the standard (non-seasonal) screen.
  const active = (mode, date = new Date()) => {
    if (mode === 'standard') return null;
    if (!valid(mode)) mode = 'auto'; // a retired season id falls back to the calendar
    return mode === 'auto' ? list.find(season => inRange(season, date)) || null : list.find(season => season.id === mode);
  };
  const day = ([month, d]) => month === 2 && d === 29 ? 'края на февруари' : d + ' ' + months[month - 1];
  const dates = season => 'от ' + day(season.start) + ' до ' + day(season.end);
  // Browser only: the mode the admin chose, cached by the loading screen.
  const cachedMode = () => { try { return localStorage.getItem('package-hub-season-mode') || 'auto'; } catch { return 'auto'; } };
  return {list, valid, active, dates, cachedMode};
});

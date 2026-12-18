/* Fixed questions over pair reports. Ranking comes from PairTargetsStatistics, so numbers match the statistics screen. */
const QuickQuestions = (() => {
  const MIN_REPORTS = 3;
  const PRESET_DAYS = {days7: 7, days30: 30, days60: 60, days90: 90};
  function period(preset, today, custom = {}) {
    if (PRESET_DAYS[preset]) return {from: ShiftSchedule.addDays(today, 1 - PRESET_DAYS[preset]), to: today};
    if (preset === 'thisMonth') return {from: today.slice(0, 8) + '01', to: today};
    if (preset === 'lastMonth') {
      const to = ShiftSchedule.addDays(today.slice(0, 8) + '01', -1);
      return {from: to.slice(0, 8) + '01', to};
    }
    if (preset === 'custom') {
      ShiftSchedule.parseDate(custom.from); ShiftSchedule.parseDate(custom.to);
      if (custom.from > custom.to) throw new Error('Началната дата е след крайната.');
      return {from: custom.from, to: custom.to};
    }
    throw new Error('Невалиден период.');
  }
  // subject: 'pairs' | 'people'. Rows with fewer than MIN_REPORTS reports are listed apart, not ranked.
  function weakest({entries, from, to, team = '', subject = 'pairs', limit = 5}) {
    const inRange = entries.filter(entry => entry.date >= from && entry.date <= to && (!team || entry.team === team));
    const ranked = PairTargetsStatistics.rankings(inRange, Infinity)[subject === 'people' ? 'worstPeople' : 'worstPairs'];
    return {from, to, reported: PairTargetsStatistics.summarize(inRange).reported,
      rows: ranked.filter(row => row.reported >= MIN_REPORTS).slice(0, limit),
      fewData: ranked.filter(row => row.reported < MIN_REPORTS)};
  }
  return {MIN_REPORTS, period, weakest};
})();

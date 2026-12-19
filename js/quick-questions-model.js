/* Fixed questions over production, downtime, pair and headcount data. Everything is computed here; pair ranking reuses PairTargetsStatistics so numbers match the statistics screen. */
const QuickQuestions = (() => {
  const MIN_REPORTS = 3;
  // Every user-facing text lives here so a test can prove each one has an English translation.
  const T = {
    gProduction: 'Производство', gDowntime: 'Аварии на линията', gPairs: 'Двойки и таргети', gCompare: 'Сравнение', gPeople: 'Хора', gShifts: 'Смени и дни',
    qProdTotal: 'Колко тонаж и брак има?', qProdByTeam: 'Тонаж по екипи', qBestDays: 'Най-силните дни по тонаж', qWeakDays: 'Най-слабите дни по тонаж',
    qScrapByTeam: 'Брак по екипи', qGoal: 'Как върви месечната цел?', qPackaging: 'Автоматична или ръчна опаковка', qMissing: 'Кои смени нямат отчет за тонаж?',
    qDownTotal: 'Колко е общият престой?', qDownReasons: 'Престои по причина', qDownTeams: 'Престои по екипи', qLongest: 'Най-дългите престои',
    qWorstPairs: 'Най-слабите двойки', qWorstPeople: 'Най-слабите хора в двойки', qBestPairs: 'Най-силните двойки', qBestPeople: 'Най-силните хора в двойки',
    qPairTeams: 'Успеваемост на двойките по екипи', qPairReasons: 'Защо не са постигнати целите на двойките?', qPairPending: 'Кои двойки са без отчет?',
    qLastDay: 'Как мина последният ден с отчети?', qForecast: 'Ще изпълним ли месечната цел?', qWeekday: 'Кои дни от седмицата са най-слаби?', qWorstShifts: 'Най-слабите смени по тонаж',
    qHighScrap: 'Смени с най-висок брак', qDownDays: 'Дни с най-много престой', qDownRepeat: 'Повтарящи се причини за престой по екип', qPairStreak: 'Двойки с поредни непостигнати цели',
    lastDay: 'Последен ден с отчети', dayAverage: 'Средно на ден за периода', difference: 'Спрямо средното', pairsResult: 'Двойки', downtimeShift: 'Престой', elapsedDays: 'Изминали дни', daysLeft: 'Оставащи дни',
    pace: 'Среден тонаж на ден до сега', projection: 'Прогноза за края на месеца', needPerDay: 'Нужни на ден до края', verdict: 'Оценка', onTrack: 'Целта е в обсега', offTrack: 'При това темпо целта не се изпълнява', goalDone: 'Целта е изпълнена', monthOver: 'Месецът е приключил',
    daysCounted: 'Дни с отчети', streak: 'Поредни непостигнати', lastReport: 'Последен отчет', noStreak: 'Няма двойки с две или повече поредни непостигнати цели.', noRepeat: 'Няма причина, повтаряна поне два пъти при един екип.',
    mon: 'Понеделник', tue: 'Вторник', wed: 'Сряда', thu: 'Четвъртък', fri: 'Петък', sat: 'Събота', sun: 'Неделя',
    qMood: 'Как се чувстват хората?', moodAnswered: 'Отговорили', moodSkipped: 'Пропуснали', moodScored: 'С оценка', moodAverage: 'Средно настроение', moodDays: 'Дни с отговори',
    moodHidden: 'Дни под 3 оценки (скрити)', mood1: 'Зле', mood2: 'Уморен', mood3: 'Нормално', mood4: 'Добре', mood5: 'Супер',
    qCompare: 'Как сме спрямо предходния период?', qHeadcount: 'Колко хора има по екипи?',
    totalOutput: 'Общ тонаж', scrap: 'Брак', reports: 'Получени отчети', avgReport: 'Среден тонаж на отчет', avgDay: 'Среден тонаж на ден', share: 'Дял',
    scrapRate: 'Процент брак', day: 'Ден', month: 'Месец', goal: 'Месечна цел', achieved: 'Постигнато', goalPct: 'Изпълнение на целта', remaining: 'Остава',
    autoLine: 'Автоматична опаковка', manualLine: 'Ръчна опаковка', crates: 'Каси', expectedShifts: 'Графикови смени', reportedShifts: 'Смени с отчет', coverage: 'Покритие',
    missingShifts: 'Смени без отчет', stops: 'Престои', totalDown: 'Общ престой', avgStop: 'Среден престой', longestStop: 'Най-дълъг престой',
    minutes: 'Продължителност', count: 'Брой', reason: 'Причина', noReason: 'Без посочена причина',
    pairsAchieved: 'Постигнати', pairsReportedPairs: 'Отчетени двойки', tonnageOfTarget: 'тонаж', ofTarget: 'от целта', pairsReports: 'отчета',
    pairsOfPending: 'Двойки без отчет', team: 'Екип', successRate: 'Успеваемост', missedGoals: 'Непостигнати цели',
    now: 'Сега', before: 'Преди', change: 'Промяна', period: 'Период', previousPeriod: 'Предходен период',
    activePeople: 'Активни хора', stickers: 'Стикери', auto: 'Автоматична', manual: 'Ръчна', inProduction: 'В производство',
    fewData: 'Малко данни', fewDataNote: 'Под 3 отчета — недостатъчно за класиране.',
    noReports: 'Няма отчети за този период.', noMissed: 'Няма непостигнати цели за този период.', noData: 'Няма данни за този въпрос.', noGoal: 'Няма зададена месечна цел.',
    badPeriod: 'Невалиден период.', reversed: 'Началната дата е след крайната.'
  };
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
      if (custom.from > custom.to) throw new Error(T.reversed);
      return {from: custom.from, to: custom.to};
    }
    throw new Error(T.badPeriod);
  }

  const nf = new Intl.NumberFormat('bg-BG', {maximumFractionDigits: 1}), n1 = nf, n0 = new Intl.NumberFormat('bg-BG', {maximumFractionDigits: 0});
  const tons = kg => nf.format(kg / 1000) + ' т';
  const pct = value => value === null || value === undefined ? '—' : n0.format(value) + '%';
  // Scrap is usually well under one percent, so it keeps one decimal.
  const pct1 = value => value === null || value === undefined ? '—' : n1.format(value) + '%';
  const mins = value => value >= 60 ? `${Math.floor(value / 60)}ч ${value % 60}мин` : `${value}мин`;
  const dayText = value => value.split('-').reverse().join('.');
  const sum = (rows, key) => rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);
  const share = (part, whole) => whole > 0 ? part / whole * 100 : null;
  const dayCount = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
  const inRange = (rows, {from, to, team}, teamKey) => rows.filter(row => row.date >= from && row.date <= to && (!team || row[teamKey] === team));
  const groupBy = (rows, key) => { const groups = new Map(); for (const row of rows) { const name = key(row); if (!groups.has(name)) groups.set(name, []); groups.get(name).push(row); } return groups; };
  const fact = (label, value) => [label, String(value)];
  const none = {empty: T.noReports};

  const production = input => inRange(input.production, input, 'shift');
  const downtime = input => inRange(input.downtime, input, 'shift');
  const pairs = input => inRange(input.pairs, input, 'team');

  function teamRows(rows, facts, order, limit = 20) {
    return {rows: [...groupBy(rows, row => row.shift).entries()].map(([name, group]) => ({name, key: order(group), facts: facts(group)}))
      .sort((a, b) => b.key - a.key).slice(0, limit)};
  }
  function dayRows(input, weakest) {
    const days = [...groupBy(production(input), row => row.date).entries()].map(([date, group]) => ({date, kg: sum(group, 'tonnage'), reports: group.length}));
    days.sort((a, b) => weakest ? a.kg - b.kg : b.kg - a.kg);
    return {rows: days.slice(0, 5).map(day => ({name: dayText(day.date), data: true, facts: [fact(T.totalOutput, tons(day.kg)), fact(T.reports, day.reports)]}))};
  }
  function scheduledShifts({from, to}) {
    const list = [];
    for (let date = from; date <= to; date = ShiftSchedule.addDays(date, 1)) for (const team of ShiftSchedule.TEAMS) {
      let interval = null; try { interval = ShiftSchedule.shiftInterval(team, date); } catch {}
      if (interval) list.push({date, team});
    }
    return list;
  }
  function pairRank(input, direction, subject) {
    // With no limit every pair or person is in worst (with a miss) or best (without), so "best" is a true ranking of all of them.
    const all = PairTargetsStatistics.rankings(pairs(input), Infinity), kind = subject === 'people' ? 'People' : 'Pairs';
    const ranked = direction === 'worst' ? all['worst' + kind]
      : [...all['worst' + kind], ...all['best' + kind]].sort((a, b) => b.successPct - a.successPct || b.kgPct - a.kgPct || b.reported - a.reported || a.name.localeCompare(b.name));
    const eligible = ranked.filter(row => row.reported >= MIN_REPORTS).slice(0, 5), few = direction === 'worst' ? ranked.filter(row => row.reported < MIN_REPORTS) : [];
    const toRow = row => ({name: row.name, data: true, facts: [fact(T.pairsAchieved, `${row.achieved} / ${row.reported} ${T.pairsReports} (${pct(row.successPct)})`), fact(T.tonnageOfTarget, `${pct(row.kgPct)} ${T.ofTarget}`)]});
    const reported = PairTargetsStatistics.summarize(pairs(input)).reported;
    if (!reported) return none;
    if (!eligible.length && !few.length) return {empty: direction === 'worst' ? T.noMissed : T.noData, lines: [fact(T.pairsReportedPairs, reported)]};
    return {lines: [fact(T.pairsReportedPairs, reported)], rows: eligible.map(toRow), few: few.map(toRow)};
  }
  function totals(rows, stops, from, to) {
    const kg = sum(rows, 'tonnage'), brak = sum(rows, 'brak');
    return {kg, brak, scrapPct: share(brak, kg), kgPerDay: kg / dayCount(from, to), downMin: sum(stops, 'durationMin')};
  }
  const change = (now, before) => before ? (now - before) / Math.abs(before) * 100 : null;
  const signed = value => value === null ? '—' : (value > 0 ? '+' : '') + n0.format(value) + '%';

  const catalog = [
    {id: 'prodTotal', group: 'gProduction', title: 'qProdTotal', needs: ['production-log'], team: true, run(input) {
      const rows = production(input); if (!rows.length) return none;
      const kg = sum(rows, 'tonnage'), brak = sum(rows, 'brak');
      return {lines: [fact(T.totalOutput, tons(kg)), fact(T.scrap, `${tons(brak)} (${pct1(share(brak, kg))})`), fact(T.reports, rows.length),
        fact(T.avgReport, tons(kg / rows.length)), fact(T.avgDay, tons(kg / dayCount(input.from, input.to)))]};
    }},
    {id: 'prodByTeam', group: 'gProduction', title: 'qProdByTeam', needs: ['production-log'], team: false, run(input) {
      const rows = production(input); if (!rows.length) return none; const kg = sum(rows, 'tonnage');
      return teamRows(rows, group => [fact(T.totalOutput, tons(sum(group, 'tonnage'))), fact(T.share, pct(share(sum(group, 'tonnage'), kg))), fact(T.reports, group.length)], group => sum(group, 'tonnage'));
    }},
    {id: 'bestDays', group: 'gProduction', title: 'qBestDays', needs: ['production-log'], team: true, run: input => production(input).length ? dayRows(input, false) : none},
    {id: 'weakDays', group: 'gProduction', title: 'qWeakDays', needs: ['production-log'], team: true, run: input => production(input).length ? dayRows(input, true) : none},
    {id: 'scrapByTeam', group: 'gProduction', title: 'qScrapByTeam', needs: ['production-log'], team: false, run(input) {
      const rows = production(input).filter(row => Number(row.tonnage) > 0); if (!rows.length) return none;
      return teamRows(rows, group => [fact(T.scrapRate, pct1(share(sum(group, 'brak'), sum(group, 'tonnage')))), fact(T.scrap, tons(sum(group, 'brak'))), fact(T.totalOutput, tons(sum(group, 'tonnage')))],
        group => share(sum(group, 'brak'), sum(group, 'tonnage')));
    }},
    {id: 'goal', group: 'gProduction', title: 'qGoal', needs: ['production-log'], team: false, run(input) {
      if (!input.goalTons) return {empty: T.noGoal};
      const month = input.to.slice(0, 7), kg = sum(input.production.filter(row => row.date.startsWith(month) && row.date <= input.to), 'tonnage'), goalKg = input.goalTons * 1000;
      return {lines: [fact(T.month, dayText(month + '-01').slice(3)), fact(T.goal, tons(goalKg)), fact(T.achieved, tons(kg)), fact(T.goalPct, pct(share(kg, goalKg))), fact(T.remaining, tons(Math.max(0, goalKg - kg)))]};
    }},
    {id: 'packaging', group: 'gProduction', title: 'qPackaging', needs: ['production-log'], team: true, run(input) {
      const rows = production(input).filter(row => row.breakdown); if (!rows.length) return none;
      const autoKg = sum(rows.map(row => row.breakdown), 'autoKg'), manKg = sum(rows.map(row => row.breakdown), 'manKg');
      return {rows: [{name: T.autoLine, facts: [fact(T.totalOutput, tons(autoKg)), fact(T.share, pct(share(autoKg, autoKg + manKg))), fact(T.crates, n0.format(sum(rows.map(row => row.breakdown), 'autoCrates')))]},
        {name: T.manualLine, facts: [fact(T.totalOutput, tons(manKg)), fact(T.share, pct(share(manKg, autoKg + manKg))), fact(T.crates, n0.format(sum(rows.map(row => row.breakdown), 'manCrates')))]}]};
    }},
    {id: 'missing', group: 'gProduction', title: 'qMissing', needs: ['production-log'], team: false, run(input) {
      const expected = scheduledShifts(input), reported = new Set(inRange(input.production, input).map(row => row.date + '|' + row.shift));
      const missing = expected.filter(shift => !reported.has(shift.date + '|' + shift.team));
      return {lines: [fact(T.expectedShifts, expected.length), fact(T.reportedShifts, expected.length - missing.length), fact(T.coverage, pct(share(expected.length - missing.length, expected.length)))],
        rows: missing.slice(-10).reverse().map(shift => ({name: `${dayText(shift.date)} · ${shift.team}`, data: true, facts: []}))};
    }},
    {id: 'downTotal', group: 'gDowntime', title: 'qDownTotal', needs: ['line-downtime'], team: true, run(input) {
      const rows = downtime(input); if (!rows.length) return {empty: T.noData};
      const total = sum(rows, 'durationMin'), longest = Math.max(...rows.map(row => Number(row.durationMin) || 0));
      return {lines: [fact(T.stops, rows.length), fact(T.totalDown, mins(total)), fact(T.avgStop, mins(Math.round(total / rows.length))), fact(T.longestStop, mins(longest))]};
    }},
    {id: 'downReasons', group: 'gDowntime', title: 'qDownReasons', needs: ['line-downtime'], team: true, run(input) {
      const rows = downtime(input); if (!rows.length) return {empty: T.noData}; const total = sum(rows, 'durationMin');
      return {rows: [...groupBy(rows, row => String(row.reason || '').trim() || T.noReason).entries()].map(([name, group]) => ({name, minutes: sum(group, 'durationMin'), count: group.length}))
        .sort((a, b) => b.minutes - a.minutes || b.count - a.count).map(row => ({name: row.name, facts: [fact(T.minutes, mins(row.minutes)), fact(T.share, pct(share(row.minutes, total))), fact(T.count, row.count)]}))};
    }},
    {id: 'downTeams', group: 'gDowntime', title: 'qDownTeams', needs: ['line-downtime'], team: false, run(input) {
      const rows = downtime(input); if (!rows.length) return {empty: T.noData}; const total = sum(rows, 'durationMin');
      return teamRows(rows, group => [fact(T.minutes, mins(sum(group, 'durationMin'))), fact(T.share, pct(share(sum(group, 'durationMin'), total))), fact(T.count, group.length)], group => sum(group, 'durationMin'));
    }},
    {id: 'longest', group: 'gDowntime', title: 'qLongest', needs: ['line-downtime'], team: true, run(input) {
      const rows = downtime(input); if (!rows.length) return {empty: T.noData};
      return {rows: rows.slice().sort((a, b) => (Number(b.durationMin) || 0) - (Number(a.durationMin) || 0)).slice(0, 5)
        .map(row => ({name: `${dayText(row.date)} · ${row.shift}`, data: true, facts: [fact(T.minutes, mins(Number(row.durationMin) || 0)), fact(T.reason, String(row.reason || '').trim() || T.noReason)]}))};
    }},
    {id: 'worstPairs', own: true, group: 'gPairs', title: 'qWorstPairs', needs: ['pair-targets'], team: true, run: input => pairRank(input, 'worst', 'pairs')},
    {id: 'worstPeople', own: true, group: 'gPairs', title: 'qWorstPeople', needs: ['pair-targets'], team: true, run: input => pairRank(input, 'worst', 'people')},
    {id: 'bestPairs', own: true, group: 'gPairs', title: 'qBestPairs', needs: ['pair-targets'], team: true, run: input => pairRank(input, 'best', 'pairs')},
    {id: 'bestPeople', own: true, group: 'gPairs', title: 'qBestPeople', needs: ['pair-targets'], team: true, run: input => pairRank(input, 'best', 'people')},
    {id: 'pairTeams', group: 'gPairs', title: 'qPairTeams', needs: ['pair-targets'], team: false, run(input) {
      const rows = PairTargets.TEAMS.map(team => ({team, ...PairTargetsStatistics.summarize(pairs(input).filter(entry => entry.team === team))})).filter(row => row.reported);
      if (!rows.length) return none;
      return {rows: rows.sort((a, b) => a.successPct - b.successPct).map(row => ({name: row.team, facts: [fact(T.pairsAchieved, `${row.achieved} / ${row.reported} ${T.pairsReports} (${pct(row.successPct)})`), fact(T.tonnageOfTarget, `${pct(row.kgPct)} ${T.ofTarget}`)]}))};
    }},
    {id: 'pairReasons', own: true, group: 'gPairs', title: 'qPairReasons', needs: ['pair-targets'], team: true, run(input) {
      const missed = pairs(input).filter(entry => PairTargets.status(entry) === 'missed'); if (!missed.length) return {empty: T.noMissed};
      const known = key => PairTargets.REASONS.some(item => item.key === key) ? key : 'other';
      return {lines: [fact(T.missedGoals, missed.length)], rows: PairTargets.REASONS.map(reason => ({name: reason.label, count: missed.filter(entry => known(entry.result.reasonKey) === reason.key).length}))
        .filter(row => row.count).sort((a, b) => b.count - a.count).map(row => ({name: row.name, facts: [fact(T.count, row.count), fact(T.share, pct(share(row.count, missed.length)))]}))};
    }},
    {id: 'pairPending', own: true, group: 'gPairs', title: 'qPairPending', needs: ['pair-targets'], team: true, run(input) {
      const pending = pairs(input).filter(entry => !entry.cancellation && PairTargets.status(entry) === 'pending'); if (!pending.length) return {empty: T.noData};
      return {lines: [fact(T.pairsOfPending, pending.length)], rows: pending.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10)
        .map(entry => ({name: entry.members.map(person => person.name).join(' + '), data: true, facts: [fact(T.day, dayText(entry.date)), fact(T.team, entry.team)]}))};
    }},
    {id: 'lastDay', group: 'gShifts', title: 'qLastDay', needs: ['production-log', 'line-downtime', 'pair-targets'], team: true, run(input) {
      const rows = production(input); if (!rows.length) return none;
      const date = rows.reduce((top, row) => row.date > top ? row.date : top, ''), day = rows.filter(row => row.date === date), kg = sum(day, 'tonnage');
      const days = new Set(rows.map(row => row.date)).size, average = sum(rows, 'tonnage') / days;
      return {lines: [fact(T.lastDay, dayText(date)), fact(T.totalOutput, tons(kg)), fact(T.dayAverage, tons(average)), fact(T.difference, signed(change(kg, average)))],
        rows: day.sort((a, b) => a.shift.localeCompare(b.shift, 'bg')).map(row => {
          const stops = sum(downtime(input).filter(stopRow => stopRow.date === date && stopRow.shift === row.shift), 'durationMin');
          const summary = PairTargetsStatistics.summarize(pairs(input).filter(entry => entry.date === date && entry.team === row.shift));
          return {name: row.shift, data: true, facts: [fact(T.totalOutput, tons(row.tonnage)), fact(T.scrapRate, pct1(share(row.brak, row.tonnage))), fact(T.downtimeShift, mins(stops)),
            fact(T.pairsResult, summary.reported ? `${summary.achieved} / ${summary.reported}` : '—')]};
        })};
    }},
    {id: 'forecast', group: 'gProduction', title: 'qForecast', needs: ['production-log'], team: false, run(input) {
      if (!input.goalTons) return {empty: T.noGoal};
      const month = input.to.slice(0, 7), total = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate(), elapsed = Number(input.to.slice(8)), left = total - elapsed;
      const kg = sum(input.production.filter(row => row.date.startsWith(month) && row.date <= input.to), 'tonnage'), goalKg = input.goalTons * 1000, pace = kg / elapsed, projected = pace * total;
      const verdict = kg >= goalKg ? T.goalDone : left <= 0 ? T.monthOver : projected >= goalKg ? T.onTrack : T.offTrack;
      return {lines: [fact(T.month, dayText(month + '-01').slice(3)), fact(T.goal, tons(goalKg)), fact(T.achieved, tons(kg)), fact(T.elapsedDays, elapsed), fact(T.daysLeft, left),
        fact(T.pace, tons(pace)), fact(T.projection, `${tons(projected)} (${pct(share(projected, goalKg))})`), ...(left > 0 && kg < goalKg ? [fact(T.needPerDay, tons((goalKg - kg) / left))] : []), fact(T.verdict, verdict)]};
    }},
    {id: 'weekday', group: 'gShifts', title: 'qWeekday', needs: ['production-log'], team: true, run(input) {
      const rows = production(input); if (!rows.length) return none;
      const names = [T.sun, T.mon, T.tue, T.wed, T.thu, T.fri, T.sat], days = groupBy(rows, row => row.date);
      const byWeekday = groupBy([...days.entries()].map(([date, group]) => ({weekday: new Date(date + 'T00:00:00Z').getUTCDay(), kg: sum(group, 'tonnage')})), row => row.weekday);
      return {rows: [...byWeekday.entries()].map(([weekday, group]) => ({name: names[weekday], average: sum(group, 'kg') / group.length, count: group.length}))
        .sort((a, b) => a.average - b.average).map(row => ({name: row.name, facts: [fact(T.dayAverage, tons(row.average)), fact(T.daysCounted, row.count)]}))};
    }},
    {id: 'worstShifts', group: 'gShifts', title: 'qWorstShifts', needs: ['production-log'], team: true, run(input) {
      const rows = production(input).filter(row => Number(row.tonnage) > 0); if (!rows.length) return none;
      return {rows: rows.slice().sort((a, b) => a.tonnage - b.tonnage).slice(0, 5).map(row => ({name: `${dayText(row.date)} · ${row.shift}`, data: true, facts: [fact(T.totalOutput, tons(row.tonnage)), fact(T.scrapRate, pct1(share(row.brak, row.tonnage)))]}))};
    }},
    {id: 'highScrap', group: 'gShifts', title: 'qHighScrap', needs: ['production-log'], team: true, run(input) {
      const rows = production(input).filter(row => Number(row.tonnage) > 0 && Number(row.brak) > 0); if (!rows.length) return none;
      return {rows: rows.slice().sort((a, b) => b.brak / b.tonnage - a.brak / a.tonnage).slice(0, 5).map(row => ({name: `${dayText(row.date)} · ${row.shift}`, data: true, facts: [fact(T.scrapRate, pct1(share(row.brak, row.tonnage))), fact(T.scrap, tons(row.brak)), fact(T.totalOutput, tons(row.tonnage))]}))};
    }},
    {id: 'downDays', group: 'gDowntime', title: 'qDownDays', needs: ['line-downtime'], team: true, run(input) {
      const rows = downtime(input); if (!rows.length) return {empty: T.noData};
      return {rows: [...groupBy(rows, row => row.date).entries()].map(([date, group]) => ({date, minutes: sum(group, 'durationMin'), count: group.length}))
        .sort((a, b) => b.minutes - a.minutes).slice(0, 5).map(row => ({name: dayText(row.date), data: true, facts: [fact(T.minutes, mins(row.minutes)), fact(T.count, row.count)]}))};
    }},
    {id: 'downRepeat', group: 'gDowntime', title: 'qDownRepeat', needs: ['line-downtime'], team: true, run(input) {
      const rows = downtime(input); if (!rows.length) return {empty: T.noData};
      const repeated = [...groupBy(rows, row => row.shift + '|' + (String(row.reason || '').trim() || T.noReason)).entries()].filter(([, group]) => group.length >= 2);
      if (!repeated.length) return {empty: T.noRepeat};
      return {rows: repeated.map(([key, group]) => ({name: key.split('|')[0], reason: key.split('|')[1], minutes: sum(group, 'durationMin'), count: group.length})).sort((a, b) => b.count - a.count || b.minutes - a.minutes).slice(0, 8)
        .map(row => ({name: row.name, data: true, facts: [fact(T.reason, row.reason), fact(T.count, row.count), fact(T.minutes, mins(row.minutes))]}))};
    }},
    {id: 'pairStreak', own: true, group: 'gPairs', title: 'qPairStreak', needs: ['pair-targets'], team: true, run(input) {
      const reports = pairs(input).filter(entry => ['achieved', 'missed'].includes(PairTargets.status(entry)));
      if (!reports.length) return none;
      const streaks = [...groupBy(reports, entry => entry.members.map(person => person.id).sort().join('+')).values()].map(group => {
        group.sort((a, b) => a.date.localeCompare(b.date) || a.shiftCode - b.shiftCode);
        let run = 0; for (let index = group.length - 1; index >= 0 && PairTargets.status(group[index]) === 'missed'; index--) run++;
        return {name: group[0].members.map(person => person.name).join(' + '), run, last: group[group.length - 1].date};
      }).filter(row => row.run >= 2).sort((a, b) => b.run - a.run || b.last.localeCompare(a.last)).slice(0, 8);
      if (!streaks.length) return {empty: T.noStreak};
      return {rows: streaks.map(row => ({name: row.name, data: true, facts: [fact(T.streak, row.run), fact(T.lastReport, dayText(row.last))]}))};
    }},
    {id: 'compare', group: 'gCompare', title: 'qCompare', needs: ['production-log', 'line-downtime'], team: true, run(input) {
      const length = dayCount(input.from, input.to), before = {from: ShiftSchedule.addDays(input.from, -length), to: ShiftSchedule.addDays(input.from, -1), team: input.team};
      const now = totals(production(input), downtime(input), input.from, input.to);
      const prev = totals(inRange(input.production, before, 'shift'), inRange(input.downtime, before, 'shift'), before.from, before.to);
      if (!now.kg && !prev.kg) return none;
      const metrics = [[T.totalOutput, 'kg', tons], [T.avgDay, 'kgPerDay', tons], [T.scrapRate, 'scrapPct', pct1], [T.totalDown, 'downMin', mins]];
      return {lines: [fact(T.period, `${dayText(input.from)} – ${dayText(input.to)}`), fact(T.previousPeriod, `${dayText(before.from)} – ${dayText(before.to)}`)],
        rows: metrics.map(([label, key, format]) => ({name: label, facts: [fact(T.now, now[key] === null ? '—' : format(now[key])), fact(T.before, prev[key] === null ? '—' : format(prev[key])), fact(T.change, signed(change(now[key], prev[key])))]}))};
    }},
    {id: 'headcount', group: 'gPeople', title: 'qHeadcount', needs: ['workforce'], team: false, run(input) {
      const counts = input.workforce; if (!counts) return {empty: T.noData};
      return {lines: [fact(T.activePeople, counts.totalActive), fact(T.stickers, counts.stickers)], rows: ['А', 'Б', 'В', 'Г'].map(team => ({name: team, facts: [fact(T.auto, counts.auto[team]), fact(T.manual, counts.manual[team]), fact(T.inProduction, counts.production[team])]}))};
    }},
    // Anonymous start-of-shift answers of shift leads, per finished day (server/mood.cjs): a day with too few scores counts only as answered.
    {id: 'mood', group: 'gPeople', title: 'qMood', needs: ['mood'], team: false, run(input) {
      const rows = inRange(input.mood, input); if (!rows.length) return {empty: T.noData};
      const shown = rows.filter(row => row.scores), split = [0, 1, 2, 3, 4].map(index => shown.reduce((total, row) => total + row.scores[index], 0));
      const counted = split.reduce((total, value) => total + value, 0), points = split.reduce((total, value, index) => total + value * (index + 1), 0);
      const answered = sum(rows, 'answers'), scored = sum(rows, 'scored');
      return {lines: [fact(T.moodAnswered, answered), fact(T.moodScored, scored), fact(T.moodSkipped, answered - scored), fact(T.moodDays, rows.length), fact(T.moodAverage, counted ? n1.format(points / counted) + ' / 5' : '—'), ...(rows.length > shown.length ? [fact(T.moodHidden, rows.length - shown.length)] : [])],
        rows: counted ? split.map((count, index) => ({name: T['mood' + (index + 1)], facts: [fact(T.count, count), fact(T.share, pct(share(count, counted)))]})).reverse() : []};
    }}
  ];
  const empty = {production: [], downtime: [], pairs: [], workforce: null, goalTons: 0, mood: []};
  const ask = (id, input) => catalog.find(question => question.id === id).run({...empty, ...input});
  return {MIN_REPORTS, T, catalog, period, ask};
})();

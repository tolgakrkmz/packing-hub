/* Server-only screen: one authenticated read of pair reports; the answer is computed from the same rankings as Statistics. */
(() => {
  const $ = id => document.getElementById(id), message = $('qqMessage'), result = $('qqResult');
  let sequence = 0;
  if (typeof HubServer === 'undefined') { message.textContent = 'Екранът изисква вход в сървъра.'; return; }
  const pct = new Intl.NumberFormat('bg-BG', {maximumFractionDigits: 0});
  const dayText = value => value.split('-').reverse().join('.');
  const teamSelect = $('qqTeam');
  teamSelect.replaceChildren(new Option('Всички екипи', ''), ...PairTargets.TEAMS.map(team => new Option(team, team)));
  $('qqPeriod').addEventListener('change', () => { $('qqFromLabel').hidden = $('qqToLabel').hidden = $('qqPeriod').value !== 'custom'; });
  function line(row) {
    const kg = row.kgPct === null ? '—' : pct.format(row.kgPct) + '%';
    return `Постигнати: ${row.achieved} / ${row.reported} отчета (${pct.format(row.successPct)}%) · тонаж ${kg} от целта`;
  }
  function item(row, ranked) {
    const li = document.createElement('li'), name = document.createElement(ranked ? 'strong' : 'span');
    name.translate = false; name.textContent = row.name;
    if (ranked) { const detail = document.createElement('span'); detail.textContent = line(row); li.append(name, detail); }
    else li.append(name, ' · ' + line(row));
    return li;
  }
  function render(answer) {
    result.hidden = false; result.dataset.stale = 'false';
    $('qqPeriodText').textContent = `Период: ${dayText(answer.from)} – ${dayText(answer.to)} · Отчетени двойки: ${answer.reported}`;
    $('qqRows').replaceChildren(...answer.rows.map(row => item(row, true)));
    message.textContent = answer.rows.length ? '' : answer.reported ? 'Няма непостигнати цели за този период.' : 'Няма отчети за този период.';
    $('qqFewWrap').hidden = !answer.fewData.length;
    $('qqFewNote').textContent = `Под ${QuickQuestions.MIN_REPORTS} отчета — недостатъчно за класиране.`;
    $('qqFew').replaceChildren(...answer.fewData.map(row => item(row, false)));
    $('qqLink').href = 'statistics.html';
  }
  $('qqForm').addEventListener('submit', async event => {
    event.preventDefault();
    const ticket = ++sequence;
    let range;
    try { range = QuickQuestions.period($('qqPeriod').value, ShiftSchedule.sofiaDate(), {from: $('qqFrom').value, to: $('qqTo').value}); }
    catch (error) { message.textContent = error.message; return; }
    message.textContent = 'Зареждане…'; if (!result.hidden) result.dataset.stale = 'true';
    try {
      const stored = await HubServer.json('/api/statistics/data/pair-targets');
      if (ticket !== sequence) return;
      const data = PairTargets.validateData(stored.data);
      render(QuickQuestions.weakest({entries: data.entries, ...range, team: teamSelect.value, subject: $('qqSubject').value}));
    } catch (error) {
      if (ticket !== sequence) return;
      message.textContent = 'Не могат да се заредят отчетите. Опитайте отново.';
    }
  });
})();

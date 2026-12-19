/* Paketko's shift-lead answers in the team ratings tab of Statistics, per month. Server version and canViewRatings only. */
(() => {
  const $ = id => document.getElementById(id);
  if (typeof HubServer === 'undefined' || !HubServer.can('canViewRatings') || !$('moodBody')) return;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const faces = {1: 'Зле', 2: 'Уморен', 3: 'Нормално', 4: 'Добре', 5: 'Супер'}, shifts = {1: '1-ва смяна', 2: '2-ра смяна', 3: 'Нощна смяна'};
  const tone = value => value === null ? 'neutral' : value >= 4 ? 'good' : value >= 3 ? 'warn' : 'bad';
  const number = value => value === null ? '—' : value.toLocaleString('bg-BG');
  const dayText = value => value.split('-').reverse().join('.');
  const now = new Date();
  for (let back = 0; back < 12; back++) {
    const date = new Date(now.getFullYear(), now.getMonth() - back, 1), value = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
    $('moodMonth').append(new Option(value.split('-').reverse().join('.'), value));
  }
  let sequence = 0;
  async function refresh() {
    const ticket = ++sequence;
    try {
      const value = await HubServer.json('/api/mood/month?month=' + $('moodMonth').value);
      if (ticket !== sequence) return;
      if (!value.entries.length && !value.teams.some(team => team.expected)) { $('moodBody').innerHTML = '<div class="empty">Още няма отговори за този месец.</div>'; return; }
      $('moodBody').innerHTML = `<div class="ps-content"><div class="wf-card"><div class="wf-card-title">По екипи</div><div class="wf-card-sub">Средно настроение, отговорени смени от започналите по график и ниски отговори.</div><div class="ps-teams">${value.teams.map(team => `<div class="ps-team" data-team="${escape(team.team)}">
        <div class="ps-team-head"><b><span>Екип</span> ${escape(team.team)}</b><span class="status-chip ${tone(team.average)}">${number(team.average)} / 5</span></div>
        <div class="ps-team-meta"><span>Отговорени смени:</span> ${team.answered} / ${team.expected} · <span>Ниски (Зле, Уморен):</span> ${team.low}</div></div>`).join('')}</div></div>
      <div class="wf-card"><div class="wf-card-title">Всички отговори</div>${value.entries.length ? `<div class="pair-stats-scroll"><table class="stats-table"><thead><tr><th>Дата</th><th>Смяна</th><th>Екип</th><th>Началник</th><th>Настроение</th><th>Коментар</th></tr></thead><tbody>${value.entries.map(entry => `<tr>
        <td>${dayText(entry.date)}</td><td>${shifts[entry.shiftCode] || ''}</td><td>${escape(entry.team)}</td><td><span translate="no">${escape(entry.name)}</span></td>
        <td><span class="status-chip ${tone(entry.score)}">${faces[entry.score]} · ${entry.score} / 5</span></td><td>${escape(entry.note || '')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="ps-empty">Още няма отговори за този месец.</div>'}</div></div>`;
    } catch (error) { if (ticket === sequence) $('moodBody').innerHTML = `<div class="empty">${escape(error.message || 'Справката не е заредена.')}</div>`; }
  }
  $('moodMonth').addEventListener('change', refresh);
  $('statsTabRatings').addEventListener('click', refresh);
  refresh();
})();

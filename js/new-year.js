/* New Year greeting: every year, once per account (the server keeps track), on the first page opened from 1 to 6 January. */
((root, factory) => {
  const value = factory();
  if (typeof module === 'object' && module.exports) module.exports = value;
  else root.HubNewYear = value;
})(typeof globalThis === 'object' ? globalThis : this, () => {
  // The year to greet, or null outside 1-6 January or when this browser already asked the server for it.
  const due = (date, seenYear) => date.getMonth() === 0 && date.getDate() <= 6 && String(date.getFullYear()) !== seenYear ? date.getFullYear() : null;
  const tons = value => Math.round(value).toLocaleString('bg-BG');
  function show(server, year) {
    const dialog = document.createElement('dialog');
    dialog.className = 'new-year';
    dialog.innerHTML = '<div class="new-year-sky" aria-hidden="true">' + HubSeasons.particles({effect: 'fireworks'}, 7) + '</div>' +
      '<div class="new-year-card">' +
      '<p class="new-year-eyebrow">Първа смяна за ' + year + '</p>' +
      '<h1>Честита ' + year + '!</h1>' +
      '<p class="new-year-total" hidden></p>' +
      '<p class="new-year-lead">Изминалата година я изкарахме заедно: смяна след смяна, тон след тон.</p>' +
      '<p>Нощите, в които линията спираше и пак я пускахме. Отчетите, попълнени уморени, но честно. Двойките, които стигнаха таргета, и онези, които догониха на следващия ден. Това не го прави приложението. Правите го вие.</p>' +
      '<p class="new-year-quote">Пожелавам ви здраве, спокойни смени и линия, която не спира. Да се прибирате цели при семействата си.</p>' +
      '<p class="new-year-sign">Честита нова година,<br><span>екипът на Package Hub</span></p>' +
      '<button type="button" class="new-year-go">Към приложението 🥂</button>' +
      '</div>';
    document.body.append(dialog);
    dialog.querySelector('.new-year-go').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => dialog.remove());
    dialog.showModal();
    // The past year's total appears only for accounts that may see statistics.
    if (server.canViewModule('statistics')) fetch('/api/statistics/period/production-log?month=' + (year - 1) + '-12', {credentials: 'same-origin'})
      .then(response => response.ok ? response.json() : null)
      .then(body => {
        const row = body?.data?.summary?.years?.find(item => item.key === String(year - 1));
        if (!row || !(row.tonnage > 0)) return;
        const total = dialog.querySelector('.new-year-total');
        total.textContent = 'През ' + (year - 1) + ' г. опаковахме ' + tons(row.tonnage) + ' тона. Браво на всички!';
        total.hidden = false;
      }).catch(() => {});
  }
  if (typeof document === 'object' && typeof HubServer === 'object') document.addEventListener('DOMContentLoaded', () => {
    const key = 'package-hub-new-year:' + HubServer.user.username;
    let seen = null;
    try { seen = localStorage.getItem(key); } catch {}
    const year = due(new Date(), seen);
    if (!year) return;
    HubServer.send('/api/new-year', 'POST', {year}).then(result => {
      try { localStorage.setItem(key, String(year)); } catch {}
      if (result?.show) show(HubServer, year);
    }).catch(() => {});
  });
  return {due};
});

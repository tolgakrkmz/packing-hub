/* Corner robot on every signed-in server screen. Answers are computed in the browser from one authenticated read. */
(() => {
  if (typeof HubServer === 'undefined' || !HubServer.can('canViewStatistics')) return;
  const dependencies = [[() => typeof ShiftSchedule, 'shift-schedule'], [() => typeof PairTargets, 'pair-targets-model'], [() => typeof PairTargetsStatistics, 'pair-targets-statistics-model'], [() => typeof QuickQuestions, 'quick-questions-model']];
  const load = name => new Promise((resolve, reject) => {
    const script = document.createElement('script'); script.src = '/js/' + name + '.js'; script.onload = resolve; script.onerror = reject; document.head.append(script);
  });
  let ready = null, sequence = 0, panel;
  // Pages such as Statistics already load some models; a second load would redeclare them.
  const loadModels = () => ready ||= (async () => { for (const [type, file] of dependencies) if (type() === 'undefined') await load(file); })().catch(error => { ready = null; throw error; });
  const pct = new Intl.NumberFormat('bg-BG', {maximumFractionDigits: 0});
  const dayText = value => value.split('-').reverse().join('.');
  const line = row => `Постигнати: ${row.achieved} / ${row.reported} отчета (${pct.format(row.successPct)}%) · тонаж ${row.kgPct === null ? '—' : pct.format(row.kgPct) + '%'} от целта`;
  function build() {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'qq-bot'; button.setAttribute('aria-label', 'Бързи въпроси'); button.setAttribute('aria-expanded', 'false'); button.textContent = '🤖';
    panel = document.createElement('section'); panel.className = 'qq-panel'; panel.hidden = true; panel.setAttribute('aria-label', 'Бързи въпроси');
    panel.innerHTML = `<h2>Бързи въпроси</h2>
<form class="qq-form">
<label>Кой е най-слаб<select name="subject"><option value="pairs">Двойки</option><option value="people">Хора в двойки</option></select></label>
<label>Период<select name="period"><option value="days7">Последните 7 дни</option><option value="days30">Последните 30 дни</option><option value="days60" selected>Последните 60 дни</option><option value="days90">Последните 90 дни</option><option value="thisMonth">Този месец</option><option value="lastMonth">Миналия месец</option><option value="custom">Избрани дати</option></select></label>
<label class="qq-custom" hidden>Начална дата<input name="from" type="date"></label>
<label class="qq-custom" hidden>Крайна дата<input name="to" type="date"></label>
<label>Екип<select name="team"></select></label>
<button type="submit">Покажи</button></form>
<p class="qq-message" role="status" aria-live="polite"></p>
<div class="qq-result" hidden><p class="qq-period"></p><ol class="qq-rows"></ol><div class="qq-few-wrap" hidden><h3>Малко данни</h3><p>Под 3 отчета — недостатъчно за класиране.</p><ul class="qq-few"></ul></div></div>`;
    document.body.append(button, panel);
    const form = panel.querySelector('form'), message = panel.querySelector('.qq-message'), result = panel.querySelector('.qq-result');
    form.period.addEventListener('change', () => panel.querySelectorAll('.qq-custom').forEach(label => { label.hidden = form.period.value !== 'custom'; }));
    const toggle = open => { panel.hidden = !open; button.setAttribute('aria-expanded', String(open)); if (open) form.subject.focus(); else button.focus(); };
    button.addEventListener('click', async () => {
      toggle(panel.hidden);
      if (panel.hidden || form.team.options.length) return;
      try { await loadModels(); form.team.replaceChildren(new Option('Всички екипи', ''), ...PairTargets.TEAMS.map(team => new Option(team, team))); }
      catch { message.textContent = 'Не могат да се заредят отчетите. Опитайте отново.'; }
    });
    panel.addEventListener('keydown', event => { if (event.key === 'Escape') toggle(false); });
    const item = (row, ranked) => {
      const li = document.createElement('li'), name = document.createElement(ranked ? 'strong' : 'span');
      name.translate = false; name.textContent = row.name;
      if (ranked) { const detail = document.createElement('span'); detail.textContent = line(row); li.append(name, detail); } else li.append(name, ' · ' + line(row));
      return li;
    };
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const ticket = ++sequence;
      message.textContent = 'Зареждане…'; result.dataset.stale = 'true';
      try {
        await loadModels();
        const range = QuickQuestions.period(form.period.value, ShiftSchedule.sofiaDate(), {from: form.from.value, to: form.to.value});
        const stored = await HubServer.json('/api/statistics/data/pair-targets');
        if (ticket !== sequence) return;
        const answer = QuickQuestions.weakest({entries: PairTargets.validateData(stored.data).entries, ...range, team: form.team.value, subject: form.subject.value});
        result.hidden = false; result.dataset.stale = 'false';
        panel.querySelector('.qq-period').textContent = `Период: ${dayText(answer.from)} – ${dayText(answer.to)} · Отчетени двойки: ${answer.reported}`;
        panel.querySelector('.qq-rows').replaceChildren(...answer.rows.map(row => item(row, true)));
        panel.querySelector('.qq-few-wrap').hidden = !answer.fewData.length;
        panel.querySelector('.qq-few').replaceChildren(...answer.fewData.map(row => item(row, false)));
        message.textContent = answer.rows.length ? '' : answer.reported ? 'Няма непостигнати цели за този период.' : 'Няма отчети за този период.';
      } catch (error) {
        if (ticket !== sequence) return;
        message.textContent = /дата|период/i.test(error.message) ? error.message : 'Не могат да се заредят отчетите. Опитайте отново.';
      }
    });
  }
  if (document.body) build(); else document.addEventListener('DOMContentLoaded', build);
})();

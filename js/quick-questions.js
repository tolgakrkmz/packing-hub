/* Quick questions behind the corner robot (js/robot.js). Answers are computed in the browser from one authenticated read. */
(() => {
  if (typeof HubServer === 'undefined') return;
  // A shift lead without the Statistics right gets only the people questions, for the own team.
  const everything = HubServer.can('canViewStatistics'), lead = !everything && HubServer.can('canViewPairs') && HubServer.user.taskSupervisor === true && !!HubServer.user.taskTeam;
  if (!everything && !lead || typeof HubRobot === 'undefined' || !HubRobot) return;
  HubRobot.questions = true;
  const dependencies = [[() => typeof ShiftSchedule, 'shift-schedule'], [() => typeof PairTargets, 'pair-targets-model'], [() => typeof PairTargetsStatistics, 'pair-targets-statistics-model'], [() => typeof QuickQuestions, 'quick-questions-model']];
  const load = name => new Promise((resolve, reject) => {
    const script = document.createElement('script'); script.src = '/js/' + name + '.js'; script.onload = resolve; script.onerror = reject; document.head.append(script);
  });
  let ready = null, sequence = 0, panel;
  // Pages such as Statistics already load some models; a second load would redeclare them.
  const loadModels = () => ready ||= (async () => { for (const [type, file] of dependencies) if (type() === 'undefined') await load(file); })().catch(error => { ready = null; throw error; });
  const dayText = value => value.split('-').reverse().join('.');
  // One authenticated read per data kind; personnel counts come from the roster endpoint.
  const read = async kind => lead ? (await HubServer.json('/api/quick-questions/team-pairs')).entries : kind === 'workforce' ? (await HubServer.json('/api/statistics/workforce')).data.counts : kind === 'mood' ? (await HubServer.json('/api/mood/summary')).shifts : (await HubServer.json('/api/statistics/data/' + kind)).data;
  function build() {
    // The robot button itself comes from js/robot.js.
    const button = HubRobot.button;
    button.setAttribute('aria-label', 'Бързи въпроси');
    panel = document.createElement('section'); panel.className = 'qq-panel'; panel.hidden = true; panel.setAttribute('aria-label', 'Бързи въпроси');
    panel.innerHTML = `<h2>Бързи въпроси</h2>
<form class="qq-form">
<label>Въпрос<select name="question"></select></label>
<label>Период<select name="period"><option value="days7">Последните 7 дни</option><option value="days30">Последните 30 дни</option><option value="days60" selected>Последните 60 дни</option><option value="days90">Последните 90 дни</option><option value="thisMonth">Този месец</option><option value="lastMonth">Миналия месец</option><option value="custom">Избрани дати</option></select></label>
<label class="qq-custom" hidden>Начална дата<input name="from" type="date"></label>
<label class="qq-custom" hidden>Крайна дата<input name="to" type="date"></label>
<label class="qq-team">Екип<select name="team"></select></label>
<button type="submit">Покажи</button></form>
<p class="qq-message" role="status" aria-live="polite"></p>
<div class="qq-result" hidden><p class="qq-period"></p><dl class="qq-lines"></dl><ol class="qq-rows"></ol><div class="qq-few-wrap" hidden><h3>Малко данни</h3><p>Под 3 отчета — недостатъчно за класиране.</p><ul class="qq-few"></ul></div></div>`;
    document.body.append(panel);
    const form = panel.querySelector('form'), message = panel.querySelector('.qq-message'), result = panel.querySelector('.qq-result');
    const current = () => QuickQuestions.catalog.find(question => question.id === form.question.value);
    const syncTeam = () => { form.querySelector('.qq-team').hidden = !current().team; };
    form.period.addEventListener('change', () => panel.querySelectorAll('.qq-custom').forEach(label => { label.hidden = form.period.value !== 'custom'; }));
    form.question.addEventListener('change', syncTeam);
    const toggle = open => { panel.hidden = !open; button.setAttribute('aria-expanded', String(open)); if (open) form.question.focus(); else button.focus(); };
    button.addEventListener('click', async () => {
      toggle(panel.hidden);
      if (panel.hidden || form.question.options.length) return;
      try {
        await loadModels();
        const T = QuickQuestions.T, groups = new Map();
        for (const question of QuickQuestions.catalog.filter(item => everything || item.own)) {
          if (!groups.has(question.group)) { const group = document.createElement('optgroup'); group.label = T[question.group]; groups.set(question.group, group); }
          groups.get(question.group).append(new Option(T[question.title], question.id));
        }
        form.question.replaceChildren(...groups.values());
        form.team.replaceChildren(...(lead ? [new Option(HubServer.user.taskTeam, HubServer.user.taskTeam)] : [new Option('Всички екипи', ''), ...PairTargets.TEAMS.map(team => new Option(team, team))]));
        syncTeam();
      } catch { message.textContent = 'Не могат да се заредят отчетите. Опитайте отново.'; }
    });
    panel.addEventListener('keydown', event => { if (event.key === 'Escape') toggle(false); });
    const row = data => {
      const li = document.createElement('li'), name = document.createElement('strong');
      name.textContent = data.name; if (data.data) name.translate = false;
      const detail = document.createElement('span'); detail.textContent = data.facts.map(([label, value]) => label + ': ' + value).join(' · ');
      li.append(name, detail); return li;
    };
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!form.question.value) return;
      const ticket = ++sequence, question = current();
      message.textContent = 'Зареждане…'; result.dataset.stale = 'true';
      try {
        await loadModels();
        const range = QuickQuestions.period(form.period.value, ShiftSchedule.sofiaDate(), {from: form.from.value, to: form.to.value});
        const loaded = await Promise.all(question.needs.map(read));
        if (ticket !== sequence) return;
        const input = {...range, team: question.team ? form.team.value : ''};
        question.needs.forEach((kind, index) => {
          const data = loaded[index];
          if (kind === 'production-log') { input.production = data.entries; input.goalTons = data.goalTons; }
          else if (kind === 'line-downtime') input.downtime = data.entries;
          else if (kind === 'pair-targets') input.pairs = lead ? data : PairTargets.validateData(data).entries;
          else if (kind === 'mood') input.mood = data;
          else input.workforce = data;
        });
        const answer = QuickQuestions.ask(question.id, input);
        result.hidden = false; result.dataset.stale = 'false';
        panel.querySelector('.qq-period').textContent = `Период: ${dayText(range.from)} – ${dayText(range.to)}`;
        panel.querySelector('.qq-lines').replaceChildren(...(answer.lines || []).flatMap(([label, value]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = label; dd.textContent = value; return [dt, dd]; }));
        panel.querySelector('.qq-rows').replaceChildren(...(answer.rows || []).map(item => row(item)));
        panel.querySelector('.qq-few-wrap').hidden = !(answer.few && answer.few.length);
        panel.querySelector('.qq-few').replaceChildren(...(answer.few || []).map(item => row(item)));
        message.textContent = answer.empty || '';
      } catch (error) {
        if (ticket !== sequence) return;
        message.textContent = /дата|период/i.test(error.message) ? error.message : 'Не могат да се заредят отчетите. Опитайте отново.';
      }
    });
  }
  if (document.body) build(); else document.addEventListener('DOMContentLoaded', build);
})();

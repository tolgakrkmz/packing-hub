/* Paketko, the corner robot of every signed-in server screen: the box from the logo with a face.
   It asks each shift lead "How do you feel today?" for their own shift and, in the last hour, "How did the shift go?"; the
   answers are confidential, seen by management in Statistics (server/mood.cjs). Until answered it comes back on every screen
   after "Later" in the last hour, and the shift closeout counts the question of the moment. Quick questions (js/quick-questions.js) reuse the same button for people with that right. */
const HubRobot = (() => {
  if (typeof HubServer === 'undefined') return null;
  const ns = 'http://www.w3.org/2000/svg', lead = HubServer.user.taskSupervisor === true && !!HubServer.user.taskTeam;
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'qq-bot'; button.setAttribute('aria-label', 'Пакетко'); button.setAttribute('aria-expanded', 'false');
  button.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><line x1="32" y1="18" x2="32" y2="6" stroke="#8a8d93" stroke-width="1.6"/><circle cx="32" cy="5" r="2.6" fill="#f5a623"/>
<path d="M12 38 6 44" stroke="#3fbfa0" stroke-width="3" stroke-linecap="round"/><path class="robot-wave" d="M52 33 58 26" stroke="#268c76" stroke-width="3" stroke-linecap="round"/>
<path d="M32 11 52 22.5 32 34 12 22.5Z" fill="#f5a623"/><path d="M12 26.5 30 37v19L12 45.5Z" fill="#3fbfa0"/><path d="M34 37 52 26.5v19L34 56Z" fill="#268c76"/><path d="m22 16.8 20 11.5" fill="none" stroke="#15171b" stroke-width="3" stroke-linecap="round"/>
<g class="robot-eyes"><ellipse cx="21" cy="37" rx="3" ry="3.5" fill="#edebe3"/><circle cx="21.8" cy="36.3" r="1.6" fill="#15171b"/><ellipse cx="43" cy="37" rx="3" ry="3.5" fill="#edebe3"/><circle cx="43.8" cy="36.3" r="1.6" fill="#15171b"/></g>
<g class="robot-joy" fill="none" stroke="#15171b" stroke-width="1.8" stroke-linecap="round"><path d="M18.5 38 21 35.5 23.5 38"/><path d="M40.5 38 43 35.5 45.5 38"/></g>
<path d="M22 44Q26.5 48.5 30 47.5M34 47.5Q37.5 48.5 42 44" fill="none" stroke="#15171b" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  const faces = [[1, 'Зле', 'M-9 12Q0 3 9 12'], [2, 'Уморен', 'M-8 10Q0 6 8 10'], [3, 'Нормално', 'M-8 9H8'], [4, 'Добре', 'M-8 7Q0 14 8 7'], [5, 'Супер', 'M-10 5Q0 18 10 5']];
  const greeting = {1: 'Добро утро!', 2: 'Добър ден!', 3: 'Добър вечер!'}, shiftName = {1: '1-ва смяна', 2: '2-ра смяна', 3: 'Нощна смяна'};
  const panel = document.createElement('section');
  panel.className = 'robot-mood'; panel.hidden = true; panel.setAttribute('aria-label', 'Как се чувстваш днес?');
  panel.innerHTML = `<p class="robot-mood-shift"></p><h2></h2><div class="robot-mood-faces"></div>
<textarea class="robot-mood-text" rows="2" maxlength="500" placeholder="По желание: искаш ли да добавиш нещо?" aria-label="Коментар по желание"></textarea>
<p class="robot-mood-note">Поверително · вижда се само от ръководството</p>
<div class="robot-mood-foot"><button type="button" class="robot-mood-later">По-късно</button><button type="button" class="robot-mood-send" disabled>Изпрати</button></div>
<p class="robot-mood-status" role="status" aria-live="polite"></p>`;
  const $ = selector => panel.querySelector(selector), facesBox = $('.robot-mood-faces');
  for (const [score, label, mouth] of faces) {
    const choice = document.createElement('button'), svg = document.createElementNS(ns, 'svg');
    choice.type = 'button'; choice.className = 'robot-mood-face'; choice.dataset.score = score; choice.setAttribute('aria-pressed', 'false');
    svg.setAttribute('viewBox', '-25 -25 50 50'); svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = `<circle r="23"/><circle cx="-7" cy="-5" r="2.4"/><circle cx="7" cy="-5" r="2.4"/><path d="${mouth}"/>`;
    const text = document.createElement('span'); text.textContent = label;
    choice.append(svg, text); facesBox.append(choice);
  }
  let state = null, closing = 0;
  // The first question is asked before the last hour of the shift, the second inside it.
  const phase = () => state.closing ? 'end' : 'start', done = () => phase() === 'end' ? state.endAnswered : state.answered;
  const questions = () => HubRobot && HubRobot.questions === true;
  const show = open => { clearTimeout(closing); panel.hidden = !open; if (!questions()) button.setAttribute('aria-expanded', String(open)); };
  // "Later" is remembered per shift in this browser; the last hour of the shift asks again anyway.
  const laterKey = () => 'hub-mood-later/' + state.scope.date + '/' + state.scope.team + '/' + state.scope.shiftCode + '/' + phase();
  const later = () => { try { return localStorage.getItem(laterKey()) === '1'; } catch { return false; } };
  function render(message = '') {
    const scope = state.scope;
    $('.robot-mood-shift').textContent = scope ? shiftName[scope.shiftCode] + ' · Екип ' + scope.team : '';
    const answered = !!scope && done();
    $('h2').textContent = !scope ? 'Сега нямаш смяна.' : answered ? 'Благодаря! Приятна смяна.' : phase() === 'end' ? 'Как мина смяната?' : greeting[scope.shiftCode] + ' Как се чувстваш днес?';
    facesBox.hidden = $('.robot-mood-text').hidden = $('.robot-mood-note').hidden = $('.robot-mood-later').hidden = $('.robot-mood-send').hidden = !scope || answered;
    facesBox.querySelectorAll('.robot-mood-face').forEach(face => face.setAttribute('aria-pressed', 'false')); $('.robot-mood-text').value = ''; $('.robot-mood-send').disabled = true;
    $('.robot-mood-status').textContent = message;
  }
  async function send(score) {
    panel.querySelectorAll('button').forEach(item => { item.disabled = true; });
    try {
      state = await HubServer.send('/api/mood', 'POST', {score, note: $('.robot-mood-text').value, phase: phase()}); render();
      if (score >= 4) { button.classList.add('robot-cheer'); setTimeout(() => button.classList.remove('robot-cheer'), 4000); }
      document.dispatchEvent(new CustomEvent('hub-mood-answered'));
      closing = setTimeout(() => show(false), 3500);
    } catch { $('.robot-mood-status').textContent = 'Отговорът не е записан. Опитайте отново.'; }
    finally { panel.querySelectorAll('button').forEach(item => { item.disabled = false; }); $('.robot-mood-send').disabled = !picked(); }
  }
  // A face only picks; Send saves it together with the optional comment.
  const picked = () => facesBox.querySelector('[aria-pressed="true"]');
  facesBox.addEventListener('click', event => {
    const choice = event.target.closest('.robot-mood-face'); if (!choice) return;
    facesBox.querySelectorAll('.robot-mood-face').forEach(face => face.setAttribute('aria-pressed', String(face === choice)));
    $('.robot-mood-send').disabled = false;
  });
  $('.robot-mood-send').addEventListener('click', () => { if (picked()) send(Number(picked().dataset.score)); });
  $('.robot-mood-later').addEventListener('click', () => { try { localStorage.setItem(laterKey(), '1'); } catch {} show(false); button.focus(); });
  panel.addEventListener('keydown', event => { if (event.key === 'Escape') { show(false); button.focus(); } });
  // An open mood bubble closes first; without quick questions the robot opens the bubble.
  button.addEventListener('click', event => {
    if (!panel.hidden) { show(false); event.stopImmediatePropagation(); return; }
    if (!questions() && state) { render(); show(true); }
  });
  // Opens the question on demand, as the shift closeout card does.
  async function ask() {
    if (!lead) return;
    try { state = await HubServer.json('/api/mood'); } catch { return; }
    render(); show(true); facesBox.querySelector('button')?.focus();
  }
  // The robot shows for shift leads (the mood question) and for people with quick questions; for anyone else it would do nothing.
  async function start() {
    if (!lead && !questions()) return;
    document.body.append(button, panel);
    if (!lead) return;
    try { state = await HubServer.json('/api/mood'); } catch { return; }
    // Another dialog (new year, team ratings) goes first; the question waits for the next screen.
    if (state.scope && !done() && (!later() || state.closing) && !document.querySelector('dialog[open]')) { render(); show(true); }
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  return {button, ask, questions: false};
})();

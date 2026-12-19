/* Paketko, the corner robot of every signed-in server screen: the box from the logo with a face.
   At the first screen of a shift it asks shift leads once "How do you feel today?"; the answer is anonymous (server/mood.cjs).
   Quick questions (js/quick-questions.js) reuse the same button for people with that right. */
const HubRobot = (() => {
  if (typeof HubServer === 'undefined') return null;
  const ns = 'http://www.w3.org/2000/svg', lead = HubServer.user.taskSupervisor === true;
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'qq-bot'; button.setAttribute('aria-label', 'Пакетко'); button.setAttribute('aria-expanded', 'false');
  button.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><line x1="32" y1="18" x2="32" y2="6" stroke="#8a8d93" stroke-width="1.6"/><circle cx="32" cy="5" r="2.6" fill="#f5a623"/>
<path d="M12 38 6 44" stroke="#3fbfa0" stroke-width="3" stroke-linecap="round"/><path class="robot-wave" d="M52 33 58 26" stroke="#268c76" stroke-width="3" stroke-linecap="round"/>
<path d="M32 11 52 22.5 32 34 12 22.5Z" fill="#f5a623"/><path d="M12 26.5 30 37v19L12 45.5Z" fill="#3fbfa0"/><path d="M34 37 52 26.5v19L34 56Z" fill="#268c76"/><path d="m22 16.8 20 11.5" fill="none" stroke="#15171b" stroke-width="3" stroke-linecap="round"/>
<g class="robot-eyes"><ellipse cx="21" cy="37" rx="3" ry="3.5" fill="#edebe3"/><circle cx="21.8" cy="36.3" r="1.6" fill="#15171b"/><ellipse cx="43" cy="37" rx="3" ry="3.5" fill="#edebe3"/><circle cx="43.8" cy="36.3" r="1.6" fill="#15171b"/></g>
<g class="robot-joy" fill="none" stroke="#15171b" stroke-width="1.8" stroke-linecap="round"><path d="M18.5 38 21 35.5 23.5 38"/><path d="M40.5 38 43 35.5 45.5 38"/></g>
<path d="M22 44Q26.5 48.5 30 47.5M34 47.5Q37.5 48.5 42 44" fill="none" stroke="#15171b" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  const faces = [[1, 'Зле', 'M-9 12Q0 3 9 12'], [2, 'Уморен', 'M-8 10Q0 6 8 10'], [3, 'Нормално', 'M-8 9H8'], [4, 'Добре', 'M-8 7Q0 14 8 7'], [5, 'Супер', 'M-10 5Q0 18 10 5']];
  const greeting = {1: 'Добро утро!', 2: 'Добър ден!', 3: 'Добър вечер!'};
  const panel = document.createElement('section');
  panel.className = 'robot-mood'; panel.hidden = true; panel.setAttribute('aria-label', 'Как се чувстваш днес?');
  panel.innerHTML = `<p class="robot-mood-shift"></p><h2></h2><div class="robot-mood-faces"></div>
<p class="robot-mood-note">Анонимно · 1 клик · веднъж на смяна</p>
<div class="robot-mood-foot"><button type="button" class="robot-mood-skip">Пропусни днес</button><span class="robot-mood-previous"></span></div>
<p class="robot-mood-status" role="status" aria-live="polite"></p>`;
  const $ = selector => panel.querySelector(selector), facesBox = $('.robot-mood-faces');
  for (const [score, label, mouth] of faces) {
    const choice = document.createElement('button'), svg = document.createElementNS(ns, 'svg');
    choice.type = 'button'; choice.className = 'robot-mood-face'; choice.dataset.score = score;
    svg.setAttribute('viewBox', '-25 -25 50 50'); svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = `<circle r="23"/><circle cx="-7" cy="-5" r="2.4"/><circle cx="7" cy="-5" r="2.4"/><path d="${mouth}"/>`;
    const text = document.createElement('span'); text.textContent = label;
    choice.append(svg, text); facesBox.append(choice);
  }
  let state = null, closing = 0;
  const show = open => { clearTimeout(closing); panel.hidden = !open; if (!questions()) button.setAttribute('aria-expanded', String(open)); };
  const questions = () => HubRobot && HubRobot.questions === true;
  function render(message = '') {
    $('.robot-mood-shift').textContent = 'Начало на смяната';
    $('h2').textContent = state.answered ? 'Благодаря! Приятна смяна.' : greeting[state.shiftCode] + ' Как се чувстваш днес?';
    facesBox.hidden = $('.robot-mood-note').hidden = $('.robot-mood-skip').hidden = state.answered;
    $('.robot-mood-previous').textContent = state.week ? 'Последните 7 дни: ' + state.week.average.toLocaleString('bg-BG') + ' / 5' : '';
    $('.robot-mood-status').textContent = message;
  }
  async function send(body) {
    panel.querySelectorAll('button').forEach(item => { item.disabled = true; });
    try {
      state = await HubServer.send('/api/mood', 'POST', body); render();
      if (body.score >= 4) { button.classList.add('robot-cheer'); setTimeout(() => button.classList.remove('robot-cheer'), 4000); }
      closing = setTimeout(() => show(false), body.skip ? 0 : 3500);
    } catch { $('.robot-mood-status').textContent = 'Отговорът не е записан. Опитайте отново.'; }
    finally { panel.querySelectorAll('button').forEach(item => { item.disabled = false; }); }
  }
  facesBox.addEventListener('click', event => { const choice = event.target.closest('.robot-mood-face'); if (choice) send({score: Number(choice.dataset.score)}); });
  $('.robot-mood-skip').addEventListener('click', () => send({skip: true}));
  panel.addEventListener('keydown', event => { if (event.key === 'Escape') { show(false); button.focus(); } });
  // An open mood bubble closes first; without quick questions the robot opens the bubble.
  button.addEventListener('click', event => {
    if (!panel.hidden) { show(false); event.stopImmediatePropagation(); return; }
    if (!questions() && state) { render(); show(true); }
  });
  // The robot shows for shift leads (the mood question) and for people with quick questions; for anyone else it would do nothing.
  async function start() {
    if (!lead && !questions()) return;
    document.body.append(button, panel);
    if (!lead) return;
    try { state = await HubServer.json('/api/mood'); } catch { return; }
    // Another dialog (new year, team ratings) goes first; the question waits for the next screen.
    if (!state.answered && !document.querySelector('dialog[open]')) { render(); show(true); }
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  return {button, questions: false};
})();

const test = require('node:test');
const assert = require('node:assert/strict');
const {createHubServer} = require('../../server/server.cjs');
const {keys} = require('../../server/permissions.cjs');
const password = 'Fictional-mood-question-123';
const rights = overrides => ({...Object.fromEntries(keys.map(key => [key, false])), ...overrides});
test('only shift leads are asked; answers are anonymous, once per shift and summarized per finished day', async t => {
  let clock = new Date(2026, 10, 2, 7, 0).getTime();
  const hub = createHubServer({filename: ':memory:', publicOrigin: 'http://127.0.0.1:0', allowHttp: true, taskNow: () => clock});
  const admin = await hub.auth.create('demo-manager', password, 'admin');
  await new Promise(resolve => hub.server.listen(0, '127.0.0.1', resolve)); t.after(() => hub.close());
  const base = 'http://127.0.0.1:' + hub.server.address().port, sessions = {};
  const call = async (name, route, method = 'GET', body) => {
    sessions[name] ||= await hub.auth.login(name, password);
    const response = await fetch(base + route, {method, headers: {Origin: base, Cookie: 'hub-local-session=' + sessions[name].token, 'X-CSRF-Token': sessions[name].csrf, 'Content-Type': 'application/json'}, body: body && JSON.stringify(body)});
    return {status: response.status, body: await response.json()};
  };
  for (const [index, team] of ['А', 'Б', 'В', 'Г'].entries()) await hub.auth.create('demo-lead-' + (index + 1), password, 'operator', admin, rights({}), () => {}, {taskSupervisor: true, taskTeam: team});
  await hub.auth.create('demo-packer', password, 'operator', admin, rights({}));
  // People who are not shift leads are never asked, and the server refuses them, not only the screen.
  assert.equal((await call('demo-packer', '/api/mood')).status, 403);
  assert.equal((await call('demo-packer', '/api/mood', 'POST', {score: 5})).status, 403);
  assert.equal((await call('demo-manager', '/api/mood', 'POST', {score: 5})).status, 403);
  assert.deepEqual((await call('demo-lead-1', '/api/mood')).body, {date: '2026-11-02', shiftCode: 1, answered: false, week: null});
  assert.equal((await call('demo-lead-1', '/api/mood', 'POST', {score: 6})).status, 400);
  assert.equal((await call('demo-lead-1', '/api/mood', 'POST', {score: 5, name: 'x'})).status, 400);
  assert.equal((await call('demo-lead-1', '/api/mood', 'POST', {score: 5})).body.answered, true);
  // A second answer in the same shift changes nothing.
  await call('demo-lead-1', '/api/mood', 'POST', {score: 1});
  clock = new Date(2026, 10, 2, 15, 0).getTime();
  await call('demo-lead-2', '/api/mood', 'POST', {score: 4});
  clock = new Date(2026, 10, 2, 23, 0).getTime();
  await call('demo-lead-3', '/api/mood', 'POST', {skip: true});
  await call('demo-lead-4', '/api/mood', 'POST', {score: 3});
  assert.equal((await call('demo-packer', '/api/mood/summary')).status, 403);
  // The running day stays out of the summary, so polling it cannot reveal each new answer.
  assert.deepEqual((await call('demo-manager', '/api/mood/summary')).body.days, []);
  // Who answered and what was answered cannot be joined: scores carry neither a person nor a shift.
  const columns = table => hub.store.db.prepare(`SELECT name FROM pragma_table_info('${table}')`).all().map(row => row.name);
  assert.deepEqual(columns('mood_answers'), ['user_id', 'date', 'shift_code']);
  assert.deepEqual(columns('mood_counts'), ['date', 'score', 'count']);
  clock = new Date(2026, 10, 3, 7, 0).getTime();
  assert.deepEqual((await call('demo-manager', '/api/mood/summary')).body.days, [{date: '2026-11-02', answers: 4, scored: 3, scores: [0, 0, 1, 1, 1]}]);
  // The next shift asks again and shows only the average of the finished days of the last week.
  assert.deepEqual((await call('demo-lead-1', '/api/mood')).body, {date: '2026-11-03', shiftCode: 1, answered: false, week: {count: 3, average: 4}});
});
test('a day with fewer than three scores keeps its split and weekly average hidden', async t => {
  let clock = new Date(2026, 10, 2, 7, 0).getTime();
  const hub = createHubServer({filename: ':memory:', publicOrigin: 'http://127.0.0.1:0', allowHttp: true, taskNow: () => clock});
  const admin = await hub.auth.create('demo-manager', password, 'admin');
  await hub.auth.create('demo-lead-1', password, 'operator', admin, rights({}), () => {}, {taskSupervisor: true, taskTeam: 'А'});
  const lead = (await hub.auth.login('demo-lead-1', password)).user;
  const {createMood} = require('../../server/mood.cjs'), mood = createMood(hub.store, {now: () => clock});
  mood.answer({score: 2}, lead);
  clock = new Date(2026, 10, 3, 7, 0).getTime();
  assert.deepEqual(mood.summary(admin).days, [{date: '2026-11-02', answers: 1, scored: 1, scores: null}]);
  assert.equal(mood.status(lead).week, null);
  hub.close();
});

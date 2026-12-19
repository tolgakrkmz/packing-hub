const test = require('node:test');
const assert = require('node:assert/strict');
const {createHubServer} = require('../../server/server.cjs');
const {keys} = require('../../server/permissions.cjs');
const password = 'Fictional-mood-question-123';
const rights = overrides => ({...Object.fromEntries(keys.map(key => [key, false])), ...overrides});
test('the shift mood question is anonymous, answered once and summarized only for statistics readers', async t => {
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
  for (const name of ['demo-packer-1', 'demo-packer-2', 'demo-packer-3', 'demo-packer-4']) await hub.auth.create(name, password, 'operator', admin, rights({}));
  assert.deepEqual((await call('demo-packer-1', '/api/mood')).body, {date: '2026-11-02', shiftCode: 1, answered: false, previous: null});
  assert.equal((await call('demo-packer-1', '/api/mood', 'POST', {score: 6})).status, 400);
  assert.equal((await call('demo-packer-1', '/api/mood', 'POST', {score: 5, name: 'x'})).status, 400);
  assert.equal((await call('demo-packer-1', '/api/mood', 'POST', {score: 5})).body.answered, true);
  // A second answer in the same shift changes nothing.
  await call('demo-packer-1', '/api/mood', 'POST', {score: 1});
  await call('demo-packer-2', '/api/mood', 'POST', {score: 4});
  await call('demo-packer-3', '/api/mood', 'POST', {skip: true});
  assert.equal((await call('demo-packer-4', '/api/mood/summary')).status, 403);
  // The running shift stays out of the summary, so polling it cannot reveal each new answer.
  assert.deepEqual((await call('demo-manager', '/api/mood/summary')).body.shifts, []);
  await call('demo-packer-4', '/api/mood', 'POST', {score: 3});
  clock = new Date(2026, 10, 2, 15, 0).getTime();
  assert.deepEqual((await call('demo-manager', '/api/mood/summary')).body.shifts, [{date: '2026-11-02', shiftCode: 1, answers: 4, scored: 3, scores: [0, 0, 1, 1, 1]}]);
  // Who answered and what was answered cannot be joined: no table holds both.
  const columns = table => hub.store.db.prepare(`SELECT name FROM pragma_table_info('${table}')`).all().map(row => row.name);
  assert.deepEqual(columns('mood_answers'), ['user_id', 'date', 'shift_code']);
  assert.ok(!columns('mood_counts').includes('user_id'));
  // The next shift asks again and shows the finished shift's average only.
  assert.deepEqual((await call('demo-packer-1', '/api/mood')).body, {date: '2026-11-02', shiftCode: 2, answered: false, previous: {count: 3, average: 4}});
});

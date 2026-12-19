const test = require('node:test');
const assert = require('node:assert/strict');
const {createHubServer} = require('../../server/server.cjs');
const {keys} = require('../../server/permissions.cjs');
const {shiftSchedule} = require('../../server/store.cjs');
const password = 'Fictional-mood-question-123';
const rights = overrides => ({...Object.fromEntries(keys.map(key => [key, false])), ...overrides});
// The first day in December 2026 on which the team works the given shift, and an instant inside that shift.
const shiftOf = (team, code) => {
  for (let day = 1; day <= 31; day++) { const date = '2026-12-' + String(day).padStart(2, '0'), interval = shiftSchedule.shiftInterval(team, date); if (interval && interval.code === code) return {date, interval}; }
};
test('Paketko asks a shift lead once per own shift, counts at closeout and reports per shift to ratings readers', async t => {
  const morning = shiftOf('А', 1);
  let clock = morning.interval.start + 3600000;
  const hub = createHubServer({filename: ':memory:', publicOrigin: 'http://127.0.0.1:0', allowHttp: true, taskNow: () => clock});
  const admin = await hub.auth.create('demo-manager', password, 'admin');
  await new Promise(resolve => hub.server.listen(0, '127.0.0.1', resolve)); t.after(() => hub.close());
  const base = 'http://127.0.0.1:' + hub.server.address().port, sessions = {};
  const call = async (name, route, method = 'GET', body) => {
    sessions[name] ||= await hub.auth.login(name, password);
    const response = await fetch(base + route, {method, headers: {Origin: base, Cookie: 'hub-local-session=' + sessions[name].token, 'X-CSRF-Token': sessions[name].csrf, 'Content-Type': 'application/json'}, body: body && JSON.stringify(body)});
    return {status: response.status, body: await response.json()};
  };
  await hub.auth.create('demo-lead-a', password, 'operator', admin, rights({canViewShiftCloseout: true}), () => {}, {taskSupervisor: true, taskTeam: 'А'});
  await hub.auth.create('demo-lead-b', password, 'operator', admin, rights({}), () => {}, {taskSupervisor: true, taskTeam: 'Б'});
  await hub.auth.create('demo-packer', password, 'operator', admin, rights({canViewRatings: false}));
  // Only shift leads are asked, and the server refuses everyone else, not only the screen.
  assert.equal((await call('demo-packer', '/api/mood')).status, 403);
  assert.equal((await call('demo-manager', '/api/mood', 'POST', {score: 5})).status, 403);
  const scope = {date: morning.date, team: 'А', shiftCode: 1};
  assert.deepEqual((await call('demo-lead-a', '/api/mood')).body, {scope, answered: false, endAnswered: false, closing: false});
  // A lead whose team is not working has no shift to answer for.
  if (!shiftSchedule.shiftInterval('Б', morning.date) || shiftSchedule.shiftInterval('Б', morning.date).code !== 1) {
    assert.equal((await call('demo-lead-b', '/api/mood')).body.scope, null);
    assert.equal((await call('demo-lead-b', '/api/mood', 'POST', {score: 3})).status, 409);
  }
  const closeout = async () => (await call('demo-lead-a', '/api/shift-closeout')).body.mood;
  assert.deepEqual(await closeout(), {state: 'missing', phase: 'start'});
  assert.equal((await call('demo-lead-a', '/api/mood', 'POST', {score: 6})).status, 400);
  assert.equal((await call('demo-lead-a', '/api/mood', 'POST', {skip: true})).status, 400);
  assert.equal((await call('demo-lead-a', '/api/mood', 'POST', {score: 2, note: 'x'.repeat(501)})).status, 400);
  assert.equal((await call('demo-lead-a', '/api/mood', 'POST', {score: 2, note: 7})).status, 400);
  // "How did the shift go?" is refused before the last hour and stays separate from the first answer.
  assert.equal((await call('demo-lead-a', '/api/mood', 'POST', {score: 4, phase: 'end'})).status, 409);
  assert.equal((await call('demo-lead-a', '/api/mood', 'POST', {score: 4, phase: 'later'})).status, 400);
  assert.equal((await call('demo-lead-a', '/api/mood', 'POST', {score: 2, note: '  Fictional note: the line was slow.  '})).body.answered, true);
  // The first answer of the shift is kept.
  await call('demo-lead-a', '/api/mood', 'POST', {score: 5});
  assert.deepEqual(await closeout(), {state: 'answered', score: 2, phase: 'start'});
  // In the last hour the closeout asks the second question instead.
  clock = morning.interval.end - 1800000;
  assert.deepEqual((await call('demo-lead-a', '/api/mood')).body, {scope, answered: true, endAnswered: false, closing: true});
  assert.deepEqual(await closeout(), {state: 'missing', phase: 'end'});
  assert.equal((await call('demo-lead-a', '/api/mood', 'POST', {score: 4, phase: 'end', note: 'Fictional note: it got better.'})).body.endAnswered, true);
  await call('demo-lead-a', '/api/mood', 'POST', {score: 1, phase: 'end'});
  assert.deepEqual(await closeout(), {state: 'answered', score: 4, phase: 'end'});
  assert.equal((await call('demo-packer', '/api/mood/month?month=2026-12')).status, 403);
  assert.equal((await call('demo-manager', '/api/mood/month?month=2026-13')).status, 400);
  const month = (await call('demo-manager', '/api/mood/month?month=2026-12')).body;
  assert.deepEqual(month.entries, [{date: morning.date, shiftCode: 1, team: 'А', score: 2, note: 'Fictional note: the line was slow.', endScore: 4, endNote: 'Fictional note: it got better.', name: 'demo-lead-a'}]);
  const teamA = month.teams.find(row => row.team === 'А');
  assert.equal(teamA.answered, 1); assert.equal(teamA.average, 2); assert.equal(teamA.low, 1);
  assert.equal(teamA.endAnswered, 1); assert.equal(teamA.endAverage, 4); assert.equal(teamA.endLow, 0);
  assert.ok(teamA.expected >= 1, 'started shifts of the month are expected');
  // Two hours after the end the question closes; the next shift asks again.
  clock = morning.interval.end + 3 * 3600000;
  const next = (await call('demo-lead-a', '/api/mood')).body;
  assert.ok(next.scope === null || next.scope.date !== morning.date || next.scope.shiftCode !== 1);
  // A deleted lead's answers are deleted with the account.
  hub.auth.remove((await hub.auth.login('demo-lead-a', password)).user.id, admin);
  assert.deepEqual((await call('demo-manager', '/api/mood/month?month=2026-12')).body.entries, []);
});

test('a database from before the comment gets the note column and keeps its answers', () => {
  const {DatabaseSync} = require('node:sqlite');
  const {createMood} = require('../../server/mood.cjs');
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE shift_moods(user_id INTEGER NOT NULL, date TEXT NOT NULL, team TEXT NOT NULL, shift_code INTEGER NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(user_id,date,team,shift_code))');
  db.prepare('INSERT INTO shift_moods VALUES(1,?,?,1,4,0)').run('2026-12-01', 'А');
  createMood({db, productionAccess: {interval: () => null}});
  assert.ok(db.prepare('PRAGMA table_info(shift_moods)').all().some(column => column.name === 'note'));
  assert.deepEqual({...db.prepare('SELECT score, note FROM shift_moods').get()}, {score: 4, note: null});
});

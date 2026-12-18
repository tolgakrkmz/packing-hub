const test = require('node:test');
const assert = require('node:assert/strict');
const {createHubServer} = require('../../server/server.cjs');
const {keys} = require('../../server/permissions.cjs');
const password = 'Fictional-quick-questions-123';
const rights = overrides => ({...Object.fromEntries(keys.map(key => [key, false])), ...overrides});
test('the quick questions page and its data follow the statistics permission', async t => {
  const hub = createHubServer({filename: ':memory:', publicOrigin: 'http://127.0.0.1:0', allowHttp: true});
  const admin = await hub.auth.create('demo-manager', password, 'admin');
  await new Promise(resolve => hub.server.listen(0, '127.0.0.1', resolve)); t.after(() => hub.close());
  const base = 'http://127.0.0.1:' + hub.server.address().port;
  const ask = async (name, route) => {
    const session = await hub.auth.login(name, password);
    return fetch(base + route, {redirect: 'manual', headers: {Origin: base, Cookie: 'hub-local-session=' + session.token}});
  };
  await hub.auth.create('demo-allowed', password, 'observer', admin, rights({canViewStatistics: true}));
  await hub.auth.create('demo-denied', password, 'observer', admin, rights({canViewPairs: true, canViewStatistics: false}));
  assert.equal((await fetch(base + '/quick-questions', {redirect: 'manual'})).status, 302);
  assert.equal((await ask('demo-allowed', '/quick-questions')).status, 200);
  assert.equal((await ask('demo-denied', '/quick-questions')).status, 403);
  assert.equal((await ask('demo-denied', '/api/statistics/data/pair-targets')).status, 403);
  assert.equal((await ask('demo-allowed', '/api/statistics/data/pair-targets')).status, 200);
});

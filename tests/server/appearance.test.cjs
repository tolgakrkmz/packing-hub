const test = require('node:test');
const assert = require('node:assert/strict');
const {createHubServer} = require('../../server/server.cjs');
const password = 'Fictional-password-123';
test('appearance is public to read, admin-only to change and validated', async t => {
  const hub = createHubServer({filename: ':memory:', publicOrigin: 'http://127.0.0.1:0', allowHttp: true});
  for (const role of ['admin', 'operator']) await hub.auth.create('demo-' + role, password, role, null, {}, () => {}, {taskTeam: 'В'});
  await new Promise(resolve => hub.server.listen(0, '127.0.0.1', resolve));
  t.after(() => hub.close());
  const base = 'http://127.0.0.1:' + hub.server.address().port;
  const call = (user, method, data) => fetch(base + '/api/appearance', {method, headers: {Origin: base, 'Content-Type': 'application/json', ...(user ? {Cookie: user.cookie, 'X-CSRF-Token': user.csrf} : {})}, body: data === undefined ? undefined : JSON.stringify(data)});
  const login = async role => {
    const response = await fetch(base + '/api/login', {method: 'POST', headers: {Origin: base, 'Content-Type': 'application/json'}, body: JSON.stringify({username: 'demo-' + role, password})});
    return {...await response.json(), cookie: response.headers.get('set-cookie').split(';')[0]};
  };
  assert.deepEqual(await (await call(null, 'GET')).json(), {mode: 'auto'});
  assert.equal((await call(null, 'PUT', {mode: 'easter'})).status, 401);
  assert.equal((await call(await login('operator'), 'PUT', {mode: 'easter'})).status, 403);
  const admin = await login('admin');
  for (const bad of [{mode: 'nope'}, {mode: 'easter', extra: 1}, {}]) assert.equal((await call(admin, 'PUT', bad)).status, 400);
  assert.deepEqual(await (await call(admin, 'PUT', {mode: 'easter'})).json(), {mode: 'easter'});
  assert.deepEqual(await (await call(null, 'GET')).json(), {mode: 'easter'});
});

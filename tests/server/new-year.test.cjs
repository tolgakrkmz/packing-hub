const test = require('node:test');
const assert = require('node:assert/strict');
const {createHubServer} = require('../../server/server.cjs');
const password = 'Fictional-password-123';
test('the New Year greeting is claimed once per account and year', async t => {
  const hub = createHubServer({filename: ':memory:', publicOrigin: 'http://127.0.0.1:0', allowHttp: true});
  for (const name of ['demo-one', 'demo-two']) await hub.auth.create(name, password, 'operator', null, {}, () => {}, {taskTeam: 'В'});
  await new Promise(resolve => hub.server.listen(0, '127.0.0.1', resolve));
  t.after(() => hub.close());
  const base = 'http://127.0.0.1:' + hub.server.address().port;
  const login = async username => {
    const response = await fetch(base + '/api/login', {method: 'POST', headers: {Origin: base, 'Content-Type': 'application/json'}, body: JSON.stringify({username, password})});
    return {...await response.json(), cookie: response.headers.get('set-cookie').split(';')[0]};
  };
  const claim = (user, data) => fetch(base + '/api/new-year', {method: 'POST', headers: {Origin: base, 'Content-Type': 'application/json', ...(user ? {Cookie: user.cookie, 'X-CSRF-Token': user.csrf} : {})}, body: JSON.stringify(data)});
  const year = new Date().getFullYear();
  assert.equal((await claim(null, {year})).status, 401);
  const one = await login('demo-one'), oneAgain = await login('demo-one'), two = await login('demo-two');
  for (const bad of [{year: year + 2}, {year: '2027'}, {year, extra: 1}, {}]) assert.equal((await claim(one, bad)).status, 400);
  assert.deepEqual(await (await claim(one, {year})).json(), {show: true});
  assert.deepEqual(await (await claim(oneAgain, {year})).json(), {show: false}); // another device of the same account
  assert.deepEqual(await (await claim(two, {year})).json(), {show: true});
  assert.deepEqual(await (await claim(one, {year: year + 1})).json(), {show: true}); // next year it comes again
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const sandbox = vm.createContext({Date, Infinity});
for (const file of ['shift-schedule', 'pair-targets-model', 'pair-targets-statistics-model', 'quick-questions-model']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'js', file + '.js'), 'utf8'), sandbox);
}
const model = vm.runInContext('QuickQuestions', sandbox);
const plain = value => JSON.parse(JSON.stringify(value));
let next = 0;
function entry(pair, date, achieved, overrides = {}) {
  const [a, b] = pair;
  return {id: 'e' + (++next), date, shiftCode: 1, team: 'А', members: [{id: a, name: 'Демо ' + a}, {id: b, name: 'Демо ' + b}],
    areas: ['auto'], targetKg: 100, targetCrates: 10, result: {kg: achieved ? 100 : 50, crates: achieved ? 10 : 5, reasonKey: achieved ? '' : 'other', reasonText: ''}, ...overrides};
}
const repeat = (pair, date, achievedFlags, overrides) => achievedFlags.map(flag => entry(pair, date, flag, overrides));

test('presets cover whole days up to today and the previous calendar month', () => {
  assert.deepEqual(plain(model.period('days60', '2026-12-18')), {from: '2026-10-20', to: '2026-12-18'});
  assert.deepEqual(plain(model.period('days7', '2026-03-03')), {from: '2026-02-25', to: '2026-03-03'});
  assert.deepEqual(plain(model.period('thisMonth', '2026-12-18')), {from: '2026-12-01', to: '2026-12-18'});
  assert.deepEqual(plain(model.period('lastMonth', '2026-01-10')), {from: '2025-12-01', to: '2025-12-31'});
});
test('custom periods reject invalid, reversed and unknown input', () => {
  assert.deepEqual(plain(model.period('custom', '2026-12-18', {from: '2026-11-01', to: '2026-11-30'})), {from: '2026-11-01', to: '2026-11-30'});
  assert.throws(() => model.period('custom', '2026-12-18', {from: '2026-11-30', to: '2026-11-01'}));
  assert.throws(() => model.period('custom', '2026-12-18', {from: '2026-02-31', to: '2026-03-01'}));
  assert.throws(() => model.period('custom', '2026-12-18', {}));
  assert.throws(() => model.period('nonsense', '2026-12-18'));
});
test('weakest pair is ranked by success, limited to the period and team, and small samples are separate', () => {
  const entries = [
    ...repeat(['a1', 'a2'], '2026-11-02', [true, false, false]),   // 33 %
    ...repeat(['b1', 'b2'], '2026-11-03', [true, true, false]),    // 67 %
    ...repeat(['c1', 'c2'], '2026-11-04', [false]),                // one report: too few
    ...repeat(['d1', 'd2'], '2026-11-05', [true, true, true]),     // never missed: not listed
    ...repeat(['a1', 'a2'], '2026-01-02', [false, false, false]),  // outside the period
    ...repeat(['e1', 'e2'], '2026-11-06', [false, false, false], {team: 'Б'})
  ];
  const all = model.weakest({entries, from: '2026-10-20', to: '2026-12-18'});
  assert.deepEqual(plain(all.rows.map(row => [row.name, row.achieved, row.reported])),
    [['Демо e1 + Демо e2', 0, 3], ['Демо a1 + Демо a2', 1, 3], ['Демо b1 + Демо b2', 2, 3]]);
  assert.deepEqual(plain(all.fewData.map(row => row.name)), ['Демо c1 + Демо c2']);
  assert.equal(all.reported, 13);
  const teamA = model.weakest({entries, from: '2026-10-20', to: '2026-12-18', team: 'А'});
  assert.equal(teamA.rows[0].name, 'Демо a1 + Демо a2');
  assert.equal(teamA.reported, 10);
});
test('pending and cancelled plans are not reports, and an empty period is explicit', () => {
  const pending = entry(['p1', 'p2'], '2026-11-02', true, {result: null});
  const cancelled = entry(['q1', 'q2'], '2026-11-02', true, {result: null, cancellation: {reasonKey: 'cleaning', reasonText: '', cancelledAt: '2026-11-02T07:00:00Z'}});
  const answer = model.weakest({entries: [pending, cancelled], from: '2026-11-01', to: '2026-11-30'});
  assert.equal(answer.reported, 0);
  assert.deepEqual(plain(answer.rows), []);
  assert.deepEqual(plain(answer.fewData), []);
});
test('people ranking follows the same period and threshold rules', () => {
  const entries = repeat(['x1', 'x2'], '2026-11-02', [false, false, true]);
  const people = model.weakest({entries, from: '2026-11-01', to: '2026-11-30', subject: 'people'});
  assert.deepEqual(plain(people.rows.map(row => row.name)).sort(), ['Демо x1', 'Демо x2']);
  assert.equal(people.rows[0].reported, 3);
});

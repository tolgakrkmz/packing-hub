const test = require('node:test');
const assert = require('node:assert/strict');
const {due} = require('../js/new-year.js');
const at = iso => new Date(iso + 'T12:00:00');
test('the New Year greeting is due from 1 to 6 January, once per year', () => {
  for (const day of ['2027-01-01', '2027-01-06']) assert.equal(due(at(day), null), 2027, day);
  for (const day of ['2026-12-31', '2027-01-07', '2027-06-01']) assert.equal(due(at(day), null), null, day);
  assert.equal(due(at('2027-01-03'), '2027'), null);
  assert.equal(due(at('2027-01-03'), '2026'), 2027);
});

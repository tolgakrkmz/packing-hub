const test = require('node:test');
const assert = require('node:assert/strict');
const Seasons = require('../js/seasons.js');
const on = (mode, iso) => Seasons.active(mode, new Date(iso + 'T12:00:00'))?.id ?? null;
test('Christmas runs from 1 Dec to 6 Jan and nothing is shown around it', () => {
  for (const day of ['2026-12-01', '2026-12-25', '2027-01-01', '2027-01-06']) assert.equal(on('auto', day), 'christmas', day);
  for (const day of ['2026-11-30', '2027-01-07']) assert.equal(on('auto', day), null, day);
  assert.equal(Seasons.active('christmas').ambient, true);
});
test('Orthodox Easter is computed: Palm Sunday to Easter Monday', () => {
  // Easter Sunday: 12 Apr 2026, 2 May 2027, 16 Apr 2028.
  for (const [easter, from, to] of [['2026-04-12', '2026-04-05', '2026-04-13'], ['2027-05-02', '2027-04-25', '2027-05-03'], ['2028-04-16', '2028-04-09', '2028-04-17']]) {
    assert.equal(on('auto', easter), 'easter', easter);
    assert.equal(on('auto', from), 'easter', from);
    assert.equal(on('auto', to), 'easter', to);
  }
  assert.equal(on('auto', '2026-04-04'), null);
  assert.equal(on('auto', '2026-04-14'), null);
});
test('the metallurgist day is 5 November only and has fireworks', () => {
  assert.equal(on('auto', '2026-11-05'), 'metallurgist');
  assert.equal(on('auto', '2026-11-04'), null);
  assert.equal(on('auto', '2026-11-06'), null);
  assert.equal(Seasons.active('metallurgist').effect, 'fireworks');
  assert.match(Seasons.particles(Seasons.active('metallurgist'), 2), /class="fw"/);
});
test('fixed, standard and retired modes', () => {
  assert.equal(on('easter', '2026-08-01'), 'easter');
  assert.equal(on('standard', '2026-12-08'), null);
  assert.equal(on('summer', '2026-12-08'), 'christmas'); // retired season ids follow the calendar
  assert.equal(on('summer', '2026-08-01'), null);
  assert.equal(Seasons.valid('auto') && Seasons.valid('standard') && !Seasons.valid('summer'), true);
});
test('dates are written for the coming or running holiday', () => {
  const at = iso => new Date(iso + 'T12:00:00');
  const [christmas, easter, metallurgist] = Seasons.list;
  assert.equal(Seasons.dates(christmas, at('2026-12-08')), 'от 1 декември до 6 януари');
  assert.equal(Seasons.dates(metallurgist, at('2026-12-08')), 'на 5 ноември');
  assert.equal(Seasons.dates(easter, at('2026-12-08')), 'от 25 април до 3 май'); // 2026 has passed: next year
  assert.equal(Seasons.dates(easter, at('2026-01-10')), 'от 5 април до 13 април');
});

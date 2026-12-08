const test = require('node:test');
const assert = require('node:assert/strict');
const Seasons = require('../js/seasons.js');
const on = (mode, iso) => Seasons.active(mode, new Date(iso + 'T12:00:00'))?.id ?? null;
test('automatic mode switches Christmas on 1 Dec and off after 6 Jan', () => {
  assert.equal(on('auto', '2026-11-30'), 'autumn');
  assert.equal(on('auto', '2026-12-01'), 'christmas');
  assert.equal(on('auto', '2027-01-06'), 'christmas');
  assert.equal(on('auto', '2027-01-07'), 'winter');
});
test('every day of a leap year has exactly one season', () => {
  for (let day = new Date(2028, 0, 1); day.getFullYear() === 2028; day.setDate(day.getDate() + 1)) {
    const hits = Seasons.list.filter(season => Seasons.active(season.id, day) && Seasons.active('auto', day) === season);
    assert.equal(hits.length, 1, day.toDateString());
  }
});
test('fixed, standard and unknown modes', () => {
  assert.equal(on('summer', '2026-12-08'), 'summer');
  assert.equal(on('standard', '2026-12-08'), null);
  assert.equal(on('nonsense', '2026-12-08'), null);
  assert.equal(Seasons.valid('auto') && Seasons.valid('standard') && !Seasons.valid('x'), true);
  assert.equal(Seasons.dates(Seasons.list[0]), 'от 1 декември до 6 януари');
});

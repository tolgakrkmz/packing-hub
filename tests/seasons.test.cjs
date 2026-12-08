const test = require('node:test');
const assert = require('node:assert/strict');
const Seasons = require('../js/seasons.js');
const on = (mode, iso) => Seasons.active(mode, new Date(iso + 'T12:00:00'))?.id ?? null;
test('winter and Christmas are one season from 1 Dec to the end of February', () => {
  assert.equal(on('auto', '2026-11-30'), 'autumn');
  for (const day of ['2026-12-01', '2026-12-25', '2027-01-07', '2027-02-28', '2028-02-29']) assert.equal(on('auto', day), 'winter', day);
  assert.equal(on('auto', '2027-03-01'), 'spring');
  assert.equal(Seasons.active('winter').ambient, true);
  assert.equal(on('christmas', '2026-12-08'), 'winter');
  assert.equal(Seasons.dates(Seasons.list[0]), 'от 1 декември до края на февруари');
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
  assert.equal(on('nonsense', '2026-12-08'), 'winter'); // unknown ids follow the calendar
  assert.equal(Seasons.valid('auto') && Seasons.valid('standard') && !Seasons.valid('x'), true);
});

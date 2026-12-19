const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const sandbox = vm.createContext({Date, Infinity, Intl});
for (const file of ['i18n-en', 'shift-schedule', 'pair-targets-model', 'pair-targets-statistics-model', 'quick-questions-model']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'js', file + '.js'), 'utf8'), sandbox);
}
const model = vm.runInContext('QuickQuestions', sandbox), english = vm.runInContext('HUB_EN_MESSAGES', sandbox);
const plain = value => JSON.parse(JSON.stringify(value));
const demo = name => JSON.parse(fs.readFileSync(path.join(root, 'data', name + '.json'), 'utf8'));
const ask = (id, input) => plain(model.ask(id, input));
const range = {from: '2026-11-01', to: '2026-11-30'};
let next = 0;
const pairEntry = (pair, date, achieved, overrides = {}) => ({id: 'e' + (++next), date, shiftCode: 1, team: 'А', areas: ['auto'], targetKg: 100, targetCrates: 10,
  members: pair.map(id => ({id, name: 'Демо ' + id})), result: {kg: achieved ? 100 : 50, crates: achieved ? 10 : 5, reasonKey: achieved ? '' : 'other', reasonText: ''}, ...overrides});
const repeat = (pair, date, flags, overrides) => flags.map(flag => pairEntry(pair, date, flag, overrides));
const prod = (date, shift, tonnage, brak = 0, breakdown) => ({id: 'p' + (++next), date, shift, tonnage, brak, ...(breakdown ? {breakdown} : {})});
const stop = (date, shift, durationMin, reason) => ({id: 's' + (++next), date, shift, durationMin, reason});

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
test('every text of every question has an English translation', () => {
  for (const [key, text] of Object.entries(plain(model.T))) assert.ok(english[text], key + ': ' + text);
  for (const question of model.catalog) assert.ok(model.T[question.title] && model.T[question.group], question.id);
});
test('every question runs on empty data and on the fictional demo data without throwing', () => {
  const input = {production: demo('production-log').entries, goalTons: demo('production-log').goalTons, downtime: demo('line-downtime').entries, pairs: demo('pair-targets').entries,
    workforce: {totalActive: 4, stickers: 1, auto: {А: 1, Б: 1, В: 1, Г: 1}, manual: {А: 0, Б: 0, В: 0, Г: 0}, production: {А: 1, Б: 1, В: 1, Г: 1}},
    mood: [{date: '2026-10-01', shiftCode: 1, answers: 4, scored: 3, scores: [0, 0, 1, 1, 1]}]};
  for (const question of model.catalog) {
    const blank = ask(question.id, range), filled = ask(question.id, {...input, from: '2026-09-01', to: '2026-10-31'});
    assert.ok(blank.empty || blank.rows || blank.lines, question.id);
    // The demo pairs have no run of consecutive misses, so an honest empty answer is right there.
    if (question.id === 'pairStreak') assert.equal(filled.empty, model.T.noStreak);
    else assert.ok(!filled.empty && (filled.rows?.length || filled.lines?.length), question.id + ' on demo data');
  }
});
test('weakest pair is ranked by success, limited to period and team, and small samples are separate', () => {
  const entries = [...repeat(['a1', 'a2'], '2026-11-02', [true, false, false]), ...repeat(['b1', 'b2'], '2026-11-03', [true, true, false]),
    ...repeat(['c1', 'c2'], '2026-11-04', [false]), ...repeat(['d1', 'd2'], '2026-11-05', [true, true, true]),
    ...repeat(['a1', 'a2'], '2026-01-02', [false, false, false]), ...repeat(['e1', 'e2'], '2026-11-06', [false, false, false], {team: 'Б'})];
  const all = ask('worstPairs', {pairs: entries, from: '2026-10-20', to: '2026-12-18'});
  assert.deepEqual(all.rows.map(row => row.name), ['Демо e1 + Демо e2', 'Демо a1 + Демо a2', 'Демо b1 + Демо b2']);
  assert.deepEqual(all.few.map(row => row.name), ['Демо c1 + Демо c2']);
  assert.match(all.lines[0][1], /^13$/);
  assert.equal(ask('worstPairs', {pairs: entries, from: '2026-10-20', to: '2026-12-18', team: 'А'}).rows[0].name, 'Демо a1 + Демо a2');
  assert.deepEqual(ask('worstPeople', {pairs: repeat(['x1', 'x2'], '2026-11-02', [false, false, true]), ...range}).rows.map(row => row.name).sort(), ['Демо x1', 'Демо x2']);
});
test('strongest pairs need three reports and pending or cancelled plans are not reports', () => {
  const entries = [...repeat(['g1', 'g2'], '2026-11-02', [true, true, true]), ...repeat(['h1', 'h2'], '2026-11-02', [true, true, false, false]), ...repeat(['i1', 'i2'], '2026-11-02', [true])];
  const best = ask('bestPairs', {pairs: entries, ...range});
  assert.equal(best.rows[0].name, 'Демо g1 + Демо g2');
  assert.ok(!best.rows.some(row => row.name.includes('i1')));
  const pending = pairEntry(['p1', 'p2'], '2026-11-02', true, {result: null});
  const cancelled = pairEntry(['q1', 'q2'], '2026-11-02', true, {result: null, cancellation: {reasonKey: 'cleaning', reasonText: '', cancelledAt: '2026-11-02T07:00:00Z'}});
  assert.equal(ask('worstPairs', {pairs: [pending, cancelled], ...range}).empty, model.T.noReports);
  const open = ask('pairPending', {pairs: [pending, cancelled], ...range});
  assert.equal(open.rows.length, 1);
  assert.equal(open.rows[0].name, 'Демо p1 + Демо p2');
});
test('pair teams and missed-goal reasons are counted from reports only', () => {
  const entries = [...repeat(['a1', 'a2'], '2026-11-02', [true, false]), ...repeat(['b1', 'b2'], '2026-11-03', [true, true], {team: 'Б'})];
  const teams = ask('pairTeams', {pairs: entries, ...range});
  assert.deepEqual(teams.rows.map(row => row.name), ['А', 'Б']);
  const reasons = ask('pairReasons', {pairs: entries, ...range});
  assert.equal(reasons.lines[0][1], '1');
  assert.equal(reasons.rows.length, 1);
});
test('production questions sum tonnage and scrap, rank days and teams, and check the monthly goal', () => {
  const rows = [prod('2026-11-02', 'А', 2000, 20, {autoKg: 1500, manKg: 500, autoCrates: 60, manCrates: 20}), prod('2026-11-02', 'Б', 500, 50), prod('2026-11-03', 'А', 3000, 30, {autoKg: 2000, manKg: 1000, autoCrates: 80, manCrates: 40}), prod('2026-10-01', 'А', 9999)];
  const total = ask('prodTotal', {production: rows, ...range});
  assert.deepEqual(total.lines.slice(0, 3), [[model.T.totalOutput, '5,5 т'], [model.T.scrap, '0,1 т (1,8%)'], [model.T.reports, '3']]);
  assert.equal(ask('prodTotal', {production: rows, ...range, team: 'Б'}).lines[0][1], '0,5 т');
  assert.deepEqual(ask('prodByTeam', {production: rows, ...range}).rows.map(row => row.name), ['А', 'Б']);
  assert.deepEqual(ask('scrapByTeam', {production: rows, ...range}).rows.map(row => row.name), ['Б', 'А']);
  assert.deepEqual(ask('bestDays', {production: rows, ...range}).rows.map(row => row.name), ['03.11.2026', '02.11.2026']);
  assert.deepEqual(ask('weakDays', {production: rows, ...range}).rows.map(row => row.name), ['02.11.2026', '03.11.2026']);
  const goal = ask('goal', {production: rows, goalTons: 12, from: '2026-11-01', to: '2026-11-30'});
  assert.deepEqual(goal.lines.map(line => line[1]), ['11.2026', '12 т', '5,5 т', '46%', '6,5 т']);
  assert.equal(ask('goal', {production: rows, ...range}).empty, model.T.noGoal);
  const packaging = ask('packaging', {production: rows, ...range});
  assert.equal(packaging.rows[0].facts[1][1], '70%');
  assert.equal(packaging.rows[1].facts[1][1], '30%');
});
test('missing reports list scheduled shifts without a tonnage report', () => {
  const result = ask('missing', {production: [prod('2026-11-02', 'А', 1000)], from: '2026-11-02', to: '2026-11-03'});
  const expected = Number(result.lines[0][1]), reported = Number(result.lines[1][1]);
  assert.ok(expected >= 2 && reported <= 1 && reported < expected);
  assert.equal(result.rows.length, Math.min(10, expected - reported));
});
test('downtime questions group by reason and team and respect the team filter', () => {
  const stops = [stop('2026-11-02', 'А', 90, 'Липса на материал'), stop('2026-11-03', 'Б', 30, 'Липса на материал'), stop('2026-11-04', 'А', 60, ''), stop('2026-12-01', 'А', 500, 'Друго')];
  assert.deepEqual(ask('downTotal', {downtime: stops, ...range}).lines.map(line => line[1]), ['3', '3ч 0мин', '1ч 0мин', '1ч 30мин']);
  assert.deepEqual(ask('downReasons', {downtime: stops, ...range}).rows.map(row => row.name), ['Липса на материал', model.T.noReason]);
  assert.deepEqual(ask('downTeams', {downtime: stops, ...range}).rows.map(row => row.name), ['А', 'Б']);
  assert.equal(ask('longest', {downtime: stops, ...range}).rows[0].facts[0][1], '1ч 30мин');
  assert.equal(ask('downTotal', {downtime: stops, ...range, team: 'Б'}).lines[0][1], '1');
});
test('the comparison uses the equally long period before the chosen one', () => {
  const rows = [prod('2026-11-05', 'А', 2000, 20), prod('2026-10-25', 'А', 1000, 10)];
  const result = ask('compare', {production: rows, downtime: [stop('2026-11-05', 'А', 60, 'Друго')], from: '2026-11-01', to: '2026-11-10'});
  assert.equal(result.lines[1][1], '22.10.2026 – 31.10.2026');
  assert.deepEqual(result.rows[0].facts.map(item => item[1]), ['2 т', '1 т', '+100%']);
  assert.equal(result.rows[3].facts[1][1], '0мин');
  assert.equal(result.rows[3].facts[2][1], '—');
});
test('headcount is shown only when the personnel counts exist', () => {
  assert.equal(ask('headcount', range).empty, model.T.noData);
  const counts = {totalActive: 9, stickers: 1, auto: {А: 1, Б: 2, В: 0, Г: 1}, manual: {А: 1, Б: 0, В: 2, Г: 1}, production: {А: 2, Б: 2, В: 2, Г: 2}};
  assert.equal(ask('headcount', {workforce: counts, ...range}).rows[1].facts[0][1], '2');
});
test('the last reported day lists each shift against the period average', () => {
  const rows = [prod('2026-11-02', 'А', 1000, 10), prod('2026-11-03', 'А', 4000, 40), prod('2026-11-03', 'Б', 2000, 0)];
  const result = ask('lastDay', {production: rows, downtime: [stop('2026-11-03', 'А', 45, 'Друго'), stop('2026-11-02', 'А', 99, 'Друго')],
    pairs: [pairEntry(['a', 'b'], '2026-11-03', true), pairEntry(['c', 'd'], '2026-11-03', false)], ...range});
  assert.deepEqual(result.lines.map(line => line[1]), ['03.11.2026', '6 т', '3,5 т', '+71%']);
  assert.deepEqual(result.rows.map(row => row.name), ['А', 'Б']);
  assert.deepEqual(result.rows[0].facts.map(item => item[1]), ['4 т', '1%', '45мин', '1 / 2']);
  assert.equal(result.rows[1].facts[3][1], '—');
});
test('the forecast projects the month from the pace so far and names the daily need', () => {
  const rows = [prod('2026-11-05', 'А', 100000)];
  const behind = ask('forecast', {production: rows, goalTons: 1000, from: '2026-11-01', to: '2026-11-10'});
  const get = (answer, label) => answer.lines.find(line => line[0] === label)[1];
  assert.equal(get(behind, model.T.pace), '10 т');
  assert.equal(get(behind, model.T.projection), '300 т (30%)');
  assert.equal(get(behind, model.T.needPerDay), '45 т');
  assert.equal(get(behind, model.T.verdict), model.T.offTrack);
  assert.equal(get(ask('forecast', {production: rows, goalTons: 50, from: '2026-11-01', to: '2026-11-10'}), model.T.verdict), model.T.goalDone);
  assert.equal(ask('forecast', {production: rows, from: '2026-11-01', to: '2026-11-10'}).empty, model.T.noGoal);
});
test('weekday, weakest shift and scrap questions rank what the data shows', () => {
  const rows = [prod('2026-11-02', 'А', 1000, 0), prod('2026-11-03', 'А', 3000, 300), prod('2026-11-09', 'А', 2000, 20)];
  assert.deepEqual(ask('weekday', {production: rows, ...range}).rows.map(row => row.name), ['Понеделник', 'Вторник']);
  assert.deepEqual(ask('worstShifts', {production: rows, ...range}).rows.map(row => row.name), ['02.11.2026 · А', '09.11.2026 · А', '03.11.2026 · А']);
  assert.deepEqual(ask('highScrap', {production: rows, ...range}).rows.map(row => row.name), ['03.11.2026 · А', '09.11.2026 · А']);
});
test('downtime days and repeated reasons need real repetition', () => {
  const stops = [stop('2026-11-02', 'А', 30, 'Липса на материал'), stop('2026-11-02', 'А', 20, 'Липса на материал'), stop('2026-11-03', 'Б', 90, 'Друго')];
  assert.deepEqual(ask('downDays', {downtime: stops, ...range}).rows.map(row => row.name), ['03.11.2026', '02.11.2026']);
  const repeat = ask('downRepeat', {downtime: stops, ...range});
  assert.equal(repeat.rows.length, 1);
  assert.deepEqual(repeat.rows[0].facts.map(item => item[1]), ['Липса на материал', '2', '50мин']);
  assert.equal(ask('downRepeat', {downtime: [stops[0], stops[2]], ...range}).empty, model.T.noRepeat);
});
test('a streak counts only the misses at the end of a pair history', () => {
  const entries = [...repeat(['s1', 's2'], '2026-11-01', [false, true]), ...repeat(['s1', 's2'], '2026-11-05', [false, false, false]), ...repeat(['t1', 't2'], '2026-11-02', [false, true, false])];
  const result = ask('pairStreak', {pairs: entries, ...range});
  assert.deepEqual(result.rows.map(row => [row.name, row.facts[0][1]]), [['Демо s1 + Демо s2', '3']]);
  assert.equal(ask('pairStreak', {pairs: repeat(['u1', 'u2'], '2026-11-02', [false, true]), ...range}).empty, model.T.noStreak);
});
test('mood answers sum every shift but split scores only where a shift has enough of them', () => {
  const mood = [{date: '2026-11-02', shiftCode: 1, answers: 5, scored: 4, scores: [0, 1, 0, 1, 2]}, {date: '2026-11-02', shiftCode: 2, answers: 2, scored: 1, scores: null}, {date: '2026-10-30', shiftCode: 1, answers: 3, scored: 3, scores: [3, 0, 0, 0, 0]}];
  const answer = ask('mood', {mood, ...range});
  assert.deepEqual(answer.lines.map(line => line[1]), ['7', '5', '2', '2', '4 / 5', '1']);
  assert.deepEqual(answer.rows.map(row => [row.name, row.facts[0][1]]), [['Супер', '2'], ['Добре', '1'], ['Нормално', '0'], ['Уморен', '1'], ['Зле', '0']]);
  assert.equal(ask('mood', range).empty, model.T.noData);
});

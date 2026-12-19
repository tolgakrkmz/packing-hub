/* The robot's start-of-shift question "How do you feel today?". Anonymous: who answered and the scores are kept in separate tables
   without times or insertion order, so a score never leads back to a person. */
const {problem, shiftSchedule} = require('./store.cjs');
const {can} = require('./permissions.cjs');
const SCORES = [1, 2, 3, 4, 5];
// Only the previous, finished shift's average is shown, and only from this many answers: a live average would reveal each new score.
const MIN_ANSWERS = 3;
function createMood(store, {now = Date.now} = {}) {
  const {db} = store;
  db.exec(`CREATE TABLE IF NOT EXISTS mood_answers(user_id INTEGER NOT NULL, date TEXT NOT NULL, shift_code INTEGER NOT NULL, PRIMARY KEY(user_id,date,shift_code)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS mood_counts(date TEXT NOT NULL, shift_code INTEGER NOT NULL, score INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(date,shift_code,score)) WITHOUT ROWID;`);
  const shift = () => { const {date, shiftCode} = shiftSchedule.current(new Date(now())); return {date, shiftCode}; };
  // Shifts run 1 (06–14), 2 (14–22), 3 (22–06, dated by its start), so the shift before 1 is the previous day's 3.
  const previous = ({date, shiftCode}) => shiftCode === 1 ? {date: shiftSchedule.addDays(date, -1), shiftCode: 3} : {date, shiftCode: shiftCode - 1};
  function status(user) {
    const {date, shiftCode} = shift(), before = previous({date, shiftCode});
    const answered = !!db.prepare('SELECT 1 FROM mood_answers WHERE user_id=? AND date=? AND shift_code=?').get(user.id, date, shiftCode);
    const {count, total} = db.prepare('SELECT coalesce(sum(count),0) AS count, coalesce(sum(score*count),0) AS total FROM mood_counts WHERE date=? AND shift_code=?').get(before.date, before.shiftCode);
    return {date, shiftCode, answered, previous: count >= MIN_ANSWERS ? {count, average: Math.round(total / count * 10) / 10} : null};
  }
  // One answer per person and shift; "skip" closes the question without a score. A repeated request keeps the first answer.
  function answer(input, user) {
    if (!input || typeof input !== 'object' || Object.keys(input).length !== 1 || !(SCORES.includes(input.score) || input.skip === true)) throw problem(400, 'INVALID_MOOD');
    const {date, shiftCode} = shift();
    store.transaction(() => {
      const fresh = db.prepare('INSERT OR IGNORE INTO mood_answers(user_id,date,shift_code) VALUES(?,?,?)').run(user.id, date, shiftCode).changes;
      if (fresh && input.score) db.prepare('INSERT INTO mood_counts(date,shift_code,score,count) VALUES(?,?,?,1) ON CONFLICT(date,shift_code,score) DO UPDATE SET count=count+1').run(date, shiftCode, input.score);
    });
    return status(user);
  }
  // Statistics readers see per-shift totals of finished shifts only (a running shift would reveal each new answer by polling):
  // how many answered and skipped, and the score split only from MIN_ANSWERS scores.
  function summary(user) {
    if (!can(user, 'canViewStatistics')) throw problem(403, 'FORBIDDEN');
    const shifts = new Map(), key = row => row.date + '/' + row.shift_code, current = shift();
    for (const row of db.prepare('SELECT date,shift_code,count(*) AS answers FROM mood_answers WHERE date<? OR date=? AND shift_code<? GROUP BY date,shift_code').all(current.date, current.date, current.shiftCode)) shifts.set(key(row), {date: row.date, shiftCode: row.shift_code, answers: row.answers, scored: 0, scores: [0, 0, 0, 0, 0]});
    for (const row of db.prepare('SELECT date,shift_code,score,count FROM mood_counts').all()) { const found = shifts.get(key(row)); if (found) { found.scored += row.count; found.scores[row.score - 1] = row.count; } }
    for (const found of shifts.values()) if (found.scored < MIN_ANSWERS) found.scores = null;
    return {minAnswers: MIN_ANSWERS, shifts: [...shifts.values()].sort((a, b) => a.date.localeCompare(b.date) || a.shiftCode - b.shiftCode)};
  }
  return {status, answer, summary};
}
module.exports = {createMood, MIN_ANSWERS};

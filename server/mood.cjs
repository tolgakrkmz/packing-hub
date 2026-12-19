/* The robot's start-of-shift question "How do you feel today?", asked to shift leads only. Anonymous: who answered and the scores
   are kept in separate tables without times or insertion order, and scores are counted per day, never per shift: a shift usually
   has one lead, so a per-shift score would be that person's score. */
const {problem, shiftSchedule} = require('./store.cjs');
const {can} = require('./permissions.cjs');
const SCORES = [1, 2, 3, 4, 5];
// A score split or average is shown only from this many scores, and only for finished days: a running day would reveal each new score.
const MIN_ANSWERS = 3, WEEK = 7;
const isLead = user => user.taskSupervisor === true;
function createMood(store, {now = Date.now} = {}) {
  const {db} = store;
  db.exec(`CREATE TABLE IF NOT EXISTS mood_answers(user_id INTEGER NOT NULL, date TEXT NOT NULL, shift_code INTEGER NOT NULL, PRIMARY KEY(user_id,date,shift_code)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS mood_counts(date TEXT NOT NULL, score INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(date,score)) WITHOUT ROWID;`);
  const shift = () => { const {date, shiftCode} = shiftSchedule.current(new Date(now())); return {date, shiftCode}; };
  const lead = user => { if (!isLead(user)) throw problem(403, 'FORBIDDEN'); };
  function status(user) {
    lead(user);
    const {date, shiftCode} = shift();
    const answered = !!db.prepare('SELECT 1 FROM mood_answers WHERE user_id=? AND date=? AND shift_code=?').get(user.id, date, shiftCode);
    const {count, total} = db.prepare('SELECT coalesce(sum(count),0) AS count, coalesce(sum(score*count),0) AS total FROM mood_counts WHERE date>=? AND date<?').get(shiftSchedule.addDays(date, -WEEK), date);
    return {date, shiftCode, answered, week: count >= MIN_ANSWERS ? {count, average: Math.round(total / count * 10) / 10} : null};
  }
  // One answer per lead and shift; "skip" closes the question without a score. A repeated request keeps the first answer.
  function answer(input, user) {
    lead(user);
    if (!input || typeof input !== 'object' || Object.keys(input).length !== 1 || !(SCORES.includes(input.score) || input.skip === true)) throw problem(400, 'INVALID_MOOD');
    const {date, shiftCode} = shift();
    store.transaction(() => {
      const fresh = db.prepare('INSERT OR IGNORE INTO mood_answers(user_id,date,shift_code) VALUES(?,?,?)').run(user.id, date, shiftCode).changes;
      if (fresh && input.score) db.prepare('INSERT INTO mood_counts(date,score,count) VALUES(?,?,1) ON CONFLICT(date,score) DO UPDATE SET count=count+1').run(date, input.score);
    });
    return status(user);
  }
  // Statistics readers see finished days: how many answered and skipped, and the score split only from MIN_ANSWERS scores.
  function summary(user) {
    if (!can(user, 'canViewStatistics')) throw problem(403, 'FORBIDDEN');
    const days = new Map(), today = shift().date;
    for (const row of db.prepare('SELECT date,count(*) AS answers FROM mood_answers WHERE date<? GROUP BY date').all(today)) days.set(row.date, {date: row.date, answers: row.answers, scored: 0, scores: [0, 0, 0, 0, 0]});
    for (const row of db.prepare('SELECT date,score,count FROM mood_counts').all()) { const found = days.get(row.date); if (found) { found.scored += row.count; found.scores[row.score - 1] = row.count; } }
    for (const found of days.values()) if (found.scored < MIN_ANSWERS) found.scores = null;
    return {minAnswers: MIN_ANSWERS, days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date))};
  }
  return {status, answer, summary};
}
module.exports = {createMood, MIN_ANSWERS};

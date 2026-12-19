/* Paketko asks each shift lead "How do you feel today?" for their own team's shift. Confidential, not anonymous: the lead is told
   that management sees the answer, and readers of team ratings get it per shift in Statistics. One answer per lead and shift. */
const {problem, shiftSchedule} = require('./store.cjs');
const {can} = require('./permissions.cjs');
const SCORES = [1, 2, 3, 4, 5], TEAMS = [...shiftSchedule.TEAMS, 'СТИКЕРИ'], HOUR = 3600000, NOTE_MAX = 500;
// The question stays open after the end of the shift for the reports that come later.
const GRACE = 2 * HOUR;
const isLead = user => user.taskSupervisor === true && TEAMS.includes(user.taskTeam);
const same = (a, b) => !!a && !!b && a.date === b.date && a.team === b.team && Number(a.shiftCode) === Number(b.shiftCode);
function createMood(store, {now = Date.now} = {}) {
  const {db} = store;
  db.exec(`CREATE TABLE IF NOT EXISTS shift_moods(user_id INTEGER NOT NULL, date TEXT NOT NULL, team TEXT NOT NULL, shift_code INTEGER NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(user_id,date,team,shift_code));
    CREATE INDEX IF NOT EXISTS shift_moods_date ON shift_moods(date);`);
  // The optional comment came after the first release; older databases get the column here.
  if (!db.prepare('PRAGMA table_info(shift_moods)').all().some(column => column.name === 'note')) db.exec('ALTER TABLE shift_moods ADD COLUMN note TEXT');
  const intervalFor = (team, date) => store.productionAccess.interval(date, team);
  // The lead's own team's shift that is running, or ended less than GRACE ago; the latest one wins.
  function scopeFor(user) {
    if (!isLead(user)) return null;
    const at = now(), today = shiftSchedule.sofiaDate(new Date(at));
    let found = null;
    for (const date of [shiftSchedule.addDays(today, -1), today]) {
      const interval = intervalFor(user.taskTeam, date);
      if (interval && at >= interval.start && at < interval.end + GRACE) found = {date, team: user.taskTeam, shiftCode: interval.code, interval};
    }
    return found;
  }
  const answerFor = (user, scope) => db.prepare('SELECT score FROM shift_moods WHERE user_id=? AND date=? AND team=? AND shift_code=?').get(user.id, scope.date, scope.team, scope.shiftCode);
  function status(user) {
    if (!isLead(user)) throw problem(403, 'FORBIDDEN');
    const found = scopeFor(user);
    if (!found) return {scope: null, answered: false, closing: false};
    const {interval, ...scope} = found;
    return {scope, answered: !!answerFor(user, scope), closing: now() >= interval.end - HOUR};
  }
  // The first answer of a shift is kept; a repeated request changes nothing.
  function answer(input, user) {
    if (!isLead(user)) throw problem(403, 'FORBIDDEN');
    if (!input || typeof input !== 'object' || Object.keys(input).some(key => key !== 'score' && key !== 'note') || !SCORES.includes(input.score)) throw problem(400, 'INVALID_MOOD');
    if (input.note !== undefined && (typeof input.note !== 'string' || input.note.trim().length > NOTE_MAX)) throw problem(400, 'INVALID_MOOD');
    const note = input.note?.trim() || null;
    const found = scopeFor(user);
    if (!found) throw problem(409, 'NO_SHIFT');
    db.prepare('INSERT OR IGNORE INTO shift_moods(user_id,date,team,shift_code,score,at,note) VALUES(?,?,?,?,?,?,?)').run(user.id, found.date, found.team, found.shiftCode, input.score, now(), note);
    return status(user);
  }
  // The shift closeout counts an unanswered question as one more obligation, for the lead's own current shift only.
  function closeoutState(scope, user) {
    const found = scopeFor(user);
    if (!found || !same(found, scope)) return null;
    const row = answerFor(user, found);
    return row ? {state: 'answered', score: row.score} : {state: 'missing'};
  }
  function month(value, user) {
    if (!can(user, 'canViewRatings')) throw problem(403, 'FORBIDDEN');
    if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw problem(400, 'INVALID_MONTH');
    const first = value + '-01', next = shiftSchedule.addDays(first, 31).slice(0, 8) + '01', at = now();
    const entries = db.prepare('SELECT m.date,m.shift_code AS shiftCode,m.team,m.score,m.note,u.username AS name FROM shift_moods m LEFT JOIN users u ON u.id=m.user_id WHERE m.date>=? AND m.date<? ORDER BY m.date,m.shift_code,m.team').all(first, next).map(row => ({...row}));
    // Teams without an active shift lead are left out; their answers, if any, still show.
    const led = new Set(db.prepare('SELECT DISTINCT task_team AS team FROM users WHERE task_supervisor=1 AND active=1 AND deleted_at IS NULL').all().map(row => row.team));
    const teams = TEAMS.map(team => {
      let expected = 0;
      for (let date = first; date < next; date = shiftSchedule.addDays(date, 1)) { const interval = intervalFor(team, date); if (interval && interval.start <= at) expected++; }
      const own = entries.filter(entry => entry.team === team), shifts = new Set(own.map(entry => entry.date + '/' + entry.shiftCode));
      return {team, expected, answered: shifts.size, average: own.length ? Math.round(own.reduce((sum, entry) => sum + entry.score, 0) / own.length * 10) / 10 : null, low: own.filter(entry => entry.score <= 2).length};
    }).filter(row => led.has(row.team) || row.answered);
    return {month: value, teams, entries};
  }
  return {status, answer, closeoutState, month};
}
module.exports = {createMood};

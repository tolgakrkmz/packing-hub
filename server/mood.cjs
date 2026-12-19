/* Paketko asks each shift lead "How do you feel today?" for their own team's shift. Confidential, not anonymous: the lead is told
   that management sees the answer, and readers of team ratings get it per shift in Statistics. One answer per lead and shift.
   The same question is asked twice: at the start of the shift ("start") and in its last hour ("end", "How did the shift go?"),
   so Statistics can show whether the shift got better or worse. */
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
    CREATE INDEX IF NOT EXISTS shift_moods_date ON shift_moods(date);
    CREATE TABLE IF NOT EXISTS shift_mood_ends(user_id INTEGER NOT NULL, date TEXT NOT NULL, team TEXT NOT NULL, shift_code INTEGER NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, note TEXT, PRIMARY KEY(user_id,date,team,shift_code));
    CREATE INDEX IF NOT EXISTS shift_mood_ends_date ON shift_mood_ends(date);`);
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
  const table = phase => phase === 'end' ? 'shift_mood_ends' : 'shift_moods';
  const answerFor = (user, scope, phase = 'start') => db.prepare(`SELECT score FROM ${table(phase)} WHERE user_id=? AND date=? AND team=? AND shift_code=?`).get(user.id, scope.date, scope.team, scope.shiftCode);
  const isClosing = interval => now() >= interval.end - HOUR;
  // The start question is asked before the last hour, the end question inside it.
  function status(user) {
    if (!isLead(user)) throw problem(403, 'FORBIDDEN');
    const found = scopeFor(user);
    if (!found) return {scope: null, answered: false, endAnswered: false, closing: false};
    const {interval, ...scope} = found;
    return {scope, answered: !!answerFor(user, scope), endAnswered: !!answerFor(user, scope, 'end'), closing: isClosing(interval)};
  }
  // The first answer of a shift and phase is kept; a repeated request changes nothing.
  function answer(input, user) {
    if (!isLead(user)) throw problem(403, 'FORBIDDEN');
    if (!input || typeof input !== 'object' || Object.keys(input).some(key => !['score', 'note', 'phase'].includes(key)) || !SCORES.includes(input.score) || (input.phase !== undefined && input.phase !== 'start' && input.phase !== 'end')) throw problem(400, 'INVALID_MOOD');
    if (input.note !== undefined && (typeof input.note !== 'string' || input.note.trim().length > NOTE_MAX)) throw problem(400, 'INVALID_MOOD');
    const note = input.note?.trim() || null;
    const found = scopeFor(user);
    if (!found) throw problem(409, 'NO_SHIFT');
    // "How did the shift go?" only makes sense once the shift is nearly over.
    if (input.phase === 'end' && !isClosing(found.interval)) throw problem(409, 'TOO_EARLY');
    db.prepare(`INSERT OR IGNORE INTO ${table(input.phase)}(user_id,date,team,shift_code,score,at,note) VALUES(?,?,?,?,?,?,?)`).run(user.id, found.date, found.team, found.shiftCode, input.score, now(), note);
    return status(user);
  }
  // The shift closeout counts the question of the current phase (start, then end in the last hour) as one more obligation, for the lead's own current shift only.
  function closeoutState(scope, user) {
    const found = scopeFor(user);
    if (!found || !same(found, scope)) return null;
    const phase = isClosing(found.interval) ? 'end' : 'start', row = answerFor(user, found, phase);
    return row ? {state: 'answered', score: row.score, phase} : {state: 'missing', phase};
  }
  function month(value, user) {
    if (!can(user, 'canViewRatings')) throw problem(403, 'FORBIDDEN');
    if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw problem(400, 'INVALID_MONTH');
    const first = value + '-01', next = shiftSchedule.addDays(first, 31).slice(0, 8) + '01', at = now();
    // One row per lead and shift with the start and the end answer side by side; either may be missing.
    const rows = phase => db.prepare(`SELECT user_id AS id,date,shift_code AS shiftCode,team,score,note FROM ${table(phase)} WHERE date>=? AND date<?`).all(first, next);
    const merged = new Map();
    for (const [phase, list] of [['start', rows('start')], ['end', rows('end')]]) for (const row of list) {
      const key = [row.id, row.date, row.team, row.shiftCode].join('/');
      const entry = merged.get(key) || {date: row.date, shiftCode: row.shiftCode, team: row.team, score: null, note: null, endScore: null, endNote: null, id: row.id};
      if (phase === 'start') { entry.score = row.score; entry.note = row.note; } else { entry.endScore = row.score; entry.endNote = row.note; }
      merged.set(key, entry);
    }
    const names = new Map(db.prepare('SELECT id,username FROM users').all().map(row => [row.id, row.username]));
    const entries = [...merged.values()].sort((a, b) => a.date.localeCompare(b.date) || a.shiftCode - b.shiftCode || a.team.localeCompare(b.team))
      .map(({id, ...entry}) => ({...entry, name: names.get(id) ?? null}));
    // Teams without an active shift lead are left out; their answers, if any, still show.
    const led = new Set(db.prepare('SELECT DISTINCT task_team AS team FROM users WHERE task_supervisor=1 AND active=1 AND deleted_at IS NULL').all().map(row => row.team));
    const teams = TEAMS.map(team => {
      let expected = 0;
      for (let date = first; date < next; date = shiftSchedule.addDays(date, 1)) { const interval = intervalFor(team, date); if (interval && interval.start <= at) expected++; }
      const own = entries.filter(entry => entry.team === team), starts = own.filter(entry => entry.score !== null), ends = own.filter(entry => entry.endScore !== null);
      const mean = (list, key) => list.length ? Math.round(list.reduce((sum, entry) => sum + entry[key], 0) / list.length * 10) / 10 : null;
      return {team, expected, answered: starts.length, average: mean(starts, 'score'), low: starts.filter(entry => entry.score <= 2).length,
        endAnswered: ends.length, endAverage: mean(ends, 'endScore'), endLow: ends.filter(entry => entry.endScore <= 2).length};
    }).filter(row => led.has(row.team) || row.answered || row.endAnswered);
    return {month: value, teams, entries};
  }
  return {status, answer, closeoutState, month};
}
module.exports = {createMood};

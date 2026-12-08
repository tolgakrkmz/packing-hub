/* The New Year greeting is shown once per account and year; the claim is atomic, so a second device sees nothing. */
const {problem} = require('./store.cjs');
function createNewYear(store, {now = Date.now} = {}) {
  const {db} = store;
  db.exec('CREATE TABLE IF NOT EXISTS new_year_seen(user_id INTEGER NOT NULL, year INTEGER NOT NULL, PRIMARY KEY(user_id,year))');
  function claim(input, user) {
    const year = input?.year, current = new Date(now()).getFullYear();
    // The browser picks the year by its own clock; around midnight it may differ from the server's by one.
    if (!input || Object.keys(input).length !== 1 || !Number.isInteger(year) || Math.abs(year - current) > 1) throw problem(400, 'INVALID_DATA');
    return {show: db.prepare('INSERT OR IGNORE INTO new_year_seen(user_id,year) VALUES(?,?)').run(user.id, year).changes === 1};
  }
  return {claim};
}
module.exports = {createNewYear};

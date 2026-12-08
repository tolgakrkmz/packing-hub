/* One shared look setting for the whole app (loading screen season). */
const {problem} = require('./store.cjs');
const seasons = require('../js/seasons.js');
function createAppearance(store) {
  const {db} = store;
  db.exec('CREATE TABLE IF NOT EXISTS app_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);');
  const get = () => {
    const stored = db.prepare("SELECT value FROM app_settings WHERE key='season-mode'").get()?.value;
    return {mode: seasons.valid(stored) ? stored : 'auto'};
  };
  function set(input, user) {
    if (user?.role !== 'admin') throw problem(403, 'FORBIDDEN');
    if (Object.keys(input).length !== 1 || !seasons.valid(input.mode)) throw problem(400, 'INVALID_DATA');
    db.prepare("INSERT INTO app_settings(key,value) VALUES('season-mode',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(input.mode);
    store.audit(user, 'write', 'appearance');
    return get();
  }
  return {get, set};
}
module.exports = {createAppearance};

// Thin wrapper over Node's built-in SQLite (no native compile needed). Requires Node >= 22.13.
const { DatabaseSync } = require('node:sqlite');
function openDb(p) {
  const d = new DatabaseSync(p);
  return {
    pragma: s => d.exec('PRAGMA ' + s),
    exec: s => d.exec(s),
    prepare: s => d.prepare(s),
    transaction: fn => (...a) => { d.exec('BEGIN IMMEDIATE'); try { const r = fn(...a); d.exec('COMMIT'); return r; } catch (e) { d.exec('ROLLBACK'); throw e; } },
    close: () => d.close(),
  };
}
module.exports = { openDb };

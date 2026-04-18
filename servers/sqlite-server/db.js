const Database = require("better-sqlite3");

const db = new Database("logs.db");

db.exec(`
  CREATE TABLE IF NOT EXISTS logs (
    id INTEGER PRIMARY KEY,
    tool TEXT,
    input TEXT,
    output TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

const insertLogStmt = db.prepare(`
  INSERT INTO logs (tool, input, output)
  VALUES (@tool, @input, @output)
`);

const getLogsStmt = db.prepare(`
  SELECT id, tool, input, output, timestamp
  FROM logs
  ORDER BY id DESC
  LIMIT @limit
`);

function logEvent({ tool, input, output }) {
  const result = insertLogStmt.run({
    tool: tool || "",
    input: JSON.stringify(input || {}),
    output: JSON.stringify(output || {})
  });
  return { id: result.lastInsertRowid };
}

function getLogs(limit = 20) {
  return getLogsStmt.all({ limit: Number(limit) || 20 });
}

module.exports = {
  logEvent,
  getLogs
};

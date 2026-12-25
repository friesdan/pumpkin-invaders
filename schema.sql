-- The live tables already exist. This copy is for local tests:
--   wrangler d1 execute ... --local --file schema.sql
CREATE TABLE IF NOT EXISTS scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game TEXT NOT NULL, -- which games there are is decided in functions/api/scores.js
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 20),
  score INTEGER NOT NULL CHECK (score > 0),
  run_id TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS scores_board ON scores (game, score DESC, created_at);
CREATE TABLE IF NOT EXISTS post_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
-- One row per game and device. visitor is a random id made on the device, nothing else.
CREATE TABLE IF NOT EXISTS plays (
  game TEXT NOT NULL,
  visitor TEXT NOT NULL CHECK (length(visitor) BETWEEN 8 AND 64),
  plays INTEGER NOT NULL DEFAULT 0,
  seconds INTEGER NOT NULL DEFAULT 0,
  first_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (game, visitor)
);

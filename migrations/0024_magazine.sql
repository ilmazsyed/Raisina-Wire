-- Raisina Wire, the daily magazine (src/magazine.js): one issue a day in English, Hindi and Bengali.
CREATE TABLE IF NOT EXISTS magazine_issues (
  id TEXT PRIMARY KEY,                     -- the day, YYYY-MM-DD (India time)
  number INTEGER NOT NULL DEFAULT 1,       -- issue number
  status TEXT NOT NULL DEFAULT 'draft',    -- draft | approved | published
  touched INTEGER NOT NULL DEFAULT 0,      -- an editor changed it (no more automatic rebuilds)
  lead TEXT NOT NULL DEFAULT '',           -- the cover story (article id)
  items TEXT NOT NULL DEFAULT '[]',        -- [{id, section}]
  removed TEXT NOT NULL DEFAULT '[]',      -- stories an editor took out
  cover TEXT,                              -- {en|hi|bn: {kicker, line, sub, teasers[]}}
  built_at TEXT, approved_by TEXT, approved_at TEXT, published_at TEXT, updated_at TEXT
);
CREATE INDEX IF NOT EXISTS magazine_issues_status ON magazine_issues (status, id);

-- The Producer Agent, step 1 (src/agent.js, rashtrix/AGENT-BRIEF.md).
-- Each AVO story the agent chooses carries its tier: lead (reruns about every hour for twelve
-- hours) or major (six hours, four airings). NULL: chosen the old way, or by the desk.
ALTER TABLE avo_stories ADD COLUMN tier TEXT;

-- What the followed channels (ABP Ananda and News18 Bangla only) are running: their newest
-- YouTube uploads and lives, and their websites' feeds. Kept for a day; used only to rank our own
-- stories, never shown or copied.
CREATE TABLE IF NOT EXISTS trend_items (
  id TEXT PRIMARY KEY,                       -- channel key + video id or link
  channel TEXT NOT NULL,                     -- abp, n18
  kind TEXT NOT NULL DEFAULT 'yt',           -- yt, live, rss
  title TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL,                          -- when they published it
  live INTEGER NOT NULL DEFAULT 0,           -- on their live air now
  vec TEXT,                                  -- JSON: the title's meaning (Workers AI embedding)
  seen_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS trend_items_at ON trend_items (at);

-- The meaning of our own stories' headlines, for matching them with the channels'.
CREATE TABLE IF NOT EXISTS story_vecs (
  article_id TEXT PRIMARY KEY,
  vec TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- What the agent did and why (kept for 30 days).
CREATE TABLE IF NOT EXISTS agent_log (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  kind TEXT NOT NULL,                        -- tier, hold, sheet, trend, gap
  ref TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS agent_log_at ON agent_log (at);

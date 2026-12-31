-- The Producer Agent (src/agent.js): trends, story vectors, log, owner questions, file photos.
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

-- The Producer Agent, steps 2 to 5 (src/agent.js, src/agentai.js, rashtrix/AGENT-BRIEF.md).

-- The owner's approval queue: what the agent will not decide alone (legal risk, communal
-- violence, unconfirmed news, outside the charter, raising a limit). The story is held, not
-- aired, until the owner answers; with no answer it stays held.
CREATE TABLE IF NOT EXISTS agent_asks (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  kind TEXT NOT NULL,                        -- legal, communal, unconfirmed, charter, claim, election, doubt, caps, lead
  ref TEXT NOT NULL DEFAULT '',              -- the story (article id), or '' for a limit
  title TEXT NOT NULL DEFAULT '',
  why TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'rules',      -- rules, mistral, haiku
  status TEXT NOT NULL DEFAULT 'open',       -- open, yes, no
  answered_at TEXT, answered_by TEXT NOT NULL DEFAULT '',
  alerted_at TEXT, alerts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS agent_asks_status ON agent_asks (status, at);
CREATE UNIQUE INDEX IF NOT EXISTS agent_asks_one ON agent_asks (kind, ref);

-- The file-photo library: Rashtrix's own or licensed photos of the regular faces and places
-- (the CM, Nabanna, Calcutta HC...). The agent adds them to a story with too few pictures when
-- one of the names is in the story.
CREATE TABLE IF NOT EXISTS agent_photos (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL,                         -- /media/<id>.<ext> (uploaded with /api/admin/images)
  names TEXT NOT NULL DEFAULT '',            -- comma-separated, Bengali and English
  credit TEXT NOT NULL DEFAULT '',
  added_by TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- The Producer Agent: breaking news that waits for the owner's approval keeps what the desk wrote
-- (the lines, the picture or video, the channels) with its question, to go out on a yes.
ALTER TABLE agent_asks ADD COLUMN data TEXT NOT NULL DEFAULT '{}';

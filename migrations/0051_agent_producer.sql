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

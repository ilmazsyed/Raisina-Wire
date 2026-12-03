-- The Newsprint desk (newsprint.html, src/newsprintdesk.js) makes the magazine: stories the desks
-- send to it ("Send to newsprint" on the Stories, Wire, AVO and Breaking desks) go in the next issue first.
CREATE TABLE IF NOT EXISTS magazine_pool (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL,
  sent_by TEXT NOT NULL DEFAULT '',
  sent_from TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS magazine_pool_time ON magazine_pool (created_at);

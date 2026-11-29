-- The Raisina Wire desk (src/wiredesk.js): approved outlets, a blocklist, every item read from
-- them (kept internally as the record of what each report was written from; never shown to
-- readers), one job per story, corrections, the Gemini free-tier use per day, and where a story
-- came from.
ALTER TABLE articles ADD COLUMN origin TEXT NOT NULL DEFAULT 'desk';   -- 'desk' (written by an editor) or 'wire'
ALTER TABLE articles ADD COLUMN origin_ref TEXT NOT NULL DEFAULT '';   -- the wire job id
ALTER TABLE articles ADD COLUMN corrected_at TEXT;
ALTER TABLE articles ADD COLUMN correction_note TEXT NOT NULL DEFAULT '';
ALTER TABLE articles ADD COLUMN pulled_at TEXT;
CREATE INDEX IF NOT EXISTS idx_articles_origin ON articles(origin, origin_ref);

CREATE TABLE IF NOT EXISTS wire_sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  feed_url TEXT NOT NULL UNIQUE,
  lang TEXT NOT NULL DEFAULT 'en',          -- language the outlet writes in: en, hi or bn
  active INTEGER NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  desk TEXT NOT NULL DEFAULT '',
  last_fetch_at TEXT, last_ok INTEGER, last_error TEXT NOT NULL DEFAULT '', last_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS wire_blocklist (
  id TEXT PRIMARY KEY,
  pattern TEXT NOT NULL UNIQUE,             -- a domain (example.com) or a word or phrase
  kind TEXT NOT NULL DEFAULT 'word',        -- 'domain' or 'word'
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS wire_items (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  source_name TEXT NOT NULL,
  lang TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  published_at TEXT,
  fetched_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  job_id TEXT,
  status TEXT NOT NULL DEFAULT 'new'        -- new, grouped, blocked
);
CREATE INDEX IF NOT EXISTS idx_wire_items_status ON wire_items(status, fetched_at);
CREATE INDEX IF NOT EXISTS idx_wire_items_job ON wire_items(job_id);
CREATE TABLE IF NOT EXISTS wire_jobs (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,                       -- 'rewrite' (English sources) or 'brief' (Hindi or Bengali sources)
  status TEXT NOT NULL DEFAULT 'waiting',   -- waiting (for a 2nd outlet), queued, working, done, failed, skipped
  title TEXT NOT NULL,
  keys TEXT NOT NULL DEFAULT '',
  sources INTEGER NOT NULL DEFAULT 1,
  attempts INTEGER NOT NULL DEFAULT 0,
  error TEXT NOT NULL DEFAULT '',
  article_id TEXT,
  not_before TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_wire_jobs_status ON wire_jobs(status, created_at);
CREATE TABLE IF NOT EXISTS corrections (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL,
  action TEXT NOT NULL,                     -- pull, restore, correct
  note TEXT NOT NULL DEFAULT '',
  public INTEGER NOT NULL DEFAULT 1,
  before_title TEXT NOT NULL DEFAULT '',
  before_body TEXT NOT NULL DEFAULT '',
  actor_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_corrections_article ON corrections(article_id, created_at DESC);
CREATE TABLE IF NOT EXISTS ai_usage (day TEXT PRIMARY KEY, calls INTEGER NOT NULL DEFAULT 0, blocked_until TEXT);

-- The outlets the desk starts with (the publishers the live wire already reads).
INSERT OR IGNORE INTO wire_sources (id,name,feed_url,lang) VALUES
  ('starter-hindu-national','The Hindu (National)','https://www.thehindu.com/news/national/feeder/default.rss','en'),
  ('starter-hindu-intl','The Hindu (International)','https://www.thehindu.com/news/international/feeder/default.rss','en'),
  ('starter-ie-india','Indian Express (India)','https://indianexpress.com/section/india/feed/','en'),
  ('starter-ndtv-world','NDTV (World)','https://feeds.feedburner.com/ndtvnews-world-news','en'),
  ('starter-mint-markets','Mint (Markets)','https://www.livemint.com/rss/markets','en'),
  ('starter-bbc-asia','BBC News (Asia)','https://feeds.bbci.co.uk/news/world/asia/rss.xml','en'),
  ('starter-bbc-world','BBC News (World)','https://feeds.bbci.co.uk/news/world/rss.xml','en'),
  ('starter-aljazeera','Al Jazeera','https://www.aljazeera.com/xml/rss/all.xml','en'),
  ('starter-diplomat','The Diplomat','https://thediplomat.com/feed/','en');

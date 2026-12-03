-- Pictures for the cover story and the magazine's stories (src/storyphotos.js): the lead photo of
-- the reports a story was written from, checked and credited, as Rashtrix sources its pictures.
CREATE TABLE IF NOT EXISTS story_photos (
  article_id TEXT PRIMARY KEY,
  url TEXT NOT NULL DEFAULT '',
  credit TEXT NOT NULL DEFAULT '',
  page TEXT NOT NULL DEFAULT '',
  checked_at TEXT NOT NULL
);

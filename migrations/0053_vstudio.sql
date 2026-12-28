-- The Video Studio (src/vstudio.js): cut-paper explainers and interviews made from an uploaded
-- voiceover, its script and photographs.
CREATE TABLE IF NOT EXISTS vstudio (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  template TEXT NOT NULL DEFAULT 'explainer',   -- explainer, interview
  lang TEXT NOT NULL DEFAULT 'bn',              -- bn, hi, en
  status TEXT NOT NULL DEFAULT 'draft',         -- draft, approved (an editor checked the facts and the rights), made
  data TEXT NOT NULL DEFAULT '{}',              -- JSON: audio, script, photos, speakers, lines, scenes
  secs REAL NOT NULL DEFAULT 0,
  film TEXT NOT NULL DEFAULT '',                -- the finished film in the clip store, when it was saved there
  film_wide TEXT NOT NULL DEFAULT '',            -- the same film in 16:9
  approved_by TEXT NOT NULL DEFAULT '',
  approved_at TEXT,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_vstudio_updated ON vstudio(updated_at DESC);

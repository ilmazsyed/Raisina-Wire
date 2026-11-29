-- The Explainer Desk (src/explainers.js): explainers made in the app, from the editor's inputs to a
-- film on Raisina TV with the chosen anchor's intro.
CREATE TABLE IF NOT EXISTS explainers (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',   -- draft, storyboard, queued, rendering, published, failed
  input TEXT NOT NULL DEFAULT '{}',       -- {script, text, verbatim, links[], pictures[{url,caption}], videos[], minutes}
  anchors TEXT NOT NULL DEFAULT '{}',     -- {intro, mode: cam|voice, narrator}: the editor's choices, each time
  board TEXT NOT NULL DEFAULT '{}',       -- {title, dek, scenes[], intro {cam, vo, out}}
  video_url TEXT NOT NULL DEFAULT '',
  poster_url TEXT NOT NULL DEFAULT '',
  vo_pics TEXT NOT NULL DEFAULT '[]',     -- pictures under the intro's voice-over
  media_id TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  rendered_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_explainers_status ON explainers(status, updated_at);

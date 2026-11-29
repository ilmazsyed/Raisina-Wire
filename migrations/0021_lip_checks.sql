-- Raisina TV lip sync: the SyncNet check of every anchor clip (video/lips/action.py). A clip is
-- stored only when it passed (tts_audio key "lipv2:<id>"); a line that couldn't pass is kept here
-- as "failed" and not rendered again until the control room asks for it.
CREATE TABLE IF NOT EXISTS lip_checks (
  id TEXT PRIMARY KEY,
  anchor TEXT NOT NULL,
  status TEXT NOT NULL,
  offset_frames INTEGER,
  conf REAL,
  dist REAL,
  shift_frames INTEGER,
  video_s REAL,
  audio_s REAL,
  detail TEXT NOT NULL DEFAULT '',
  checked_at TEXT NOT NULL
);

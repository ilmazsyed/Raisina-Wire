-- A real person's voice sample for their AI anchor voice (anchors/REAL-ANCHOR.md). It can copy the
-- person's voice, so it is kept here, apart from tts_audio (which /api/tv/voice serves to anyone),
-- and only the voice Actions fetch it, with the publish token (GET /api/admin/tv/anchor-ref/<key>).
CREATE TABLE IF NOT EXISTS anchor_refs (
  anchor TEXT PRIMARY KEY,
  data BLOB NOT NULL,
  updated_at TEXT NOT NULL
);

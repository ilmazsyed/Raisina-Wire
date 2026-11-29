-- Raisina TV lip sync, third version (mouth-only clips on the seamless resting loop): how far the
-- sound was moved to meet the mouth (ms) and how many frames the picture is held at the start, so
-- the player can hand back to the resting loop exactly where the clip leaves it.
ALTER TABLE lip_checks ADD COLUMN shift_ms INTEGER;
ALTER TABLE lip_checks ADD COLUMN hold_frames INTEGER NOT NULL DEFAULT 0;

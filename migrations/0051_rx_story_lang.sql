-- Stories carry the language they were written in (English here; Hindi and Bengali are versions).
ALTER TABLE articles ADD COLUMN lang TEXT NOT NULL DEFAULT 'en';

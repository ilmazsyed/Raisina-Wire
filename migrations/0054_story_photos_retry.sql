-- The magazine now falls back to free-licence photographs (src/storyphotos.js): look again for
-- every story that found none.
DELETE FROM story_photos WHERE url='';

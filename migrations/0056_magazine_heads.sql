-- The magazine's own headlines (src/magazine.js): a short headline and a standfirst for each story
-- in an issue, in each language, written for the page: {en|hi|bn: {id: [headline, standfirst]}, _at}.
ALTER TABLE magazine_issues ADD COLUMN heads TEXT;

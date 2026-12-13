-- The Shorts engine (src/shorts.js): a short is an explainer in the "short" format (under 60 s,
-- for phones held upright), made from a published story; published_at: in the app's Shorts.
ALTER TABLE xpl_explainers ADD COLUMN format TEXT NOT NULL DEFAULT 'explainer';
ALTER TABLE xpl_explainers ADD COLUMN story_id TEXT NOT NULL DEFAULT '';
ALTER TABLE xpl_explainers ADD COLUMN published_at TEXT;
CREATE INDEX IF NOT EXISTS xpl_explainers_format ON xpl_explainers (format, published_at);

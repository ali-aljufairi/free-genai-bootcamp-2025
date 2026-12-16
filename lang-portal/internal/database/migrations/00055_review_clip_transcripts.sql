-- +goose Up
ALTER TABLE media_clips
    ADD COLUMN reviewed_japanese TEXT CHECK (length(reviewed_japanese) BETWEEN 1 AND 300),
    ADD COLUMN reviewed_english TEXT CHECK (length(reviewed_english) BETWEEN 1 AND 500);

-- Keep the synced source intact. A reviewer may deliberately clear the English
-- subtitle if it doesn't match the audio.
CREATE VIEW quiz_clips AS
SELECT id, user_id, source, transcribed, series_title, item_title, season_number,
       episode_number, start_ms, end_ms, media_url,
       CASE WHEN transcribed THEN reviewed_japanese ELSE japanese_text END AS japanese_text,
       CASE WHEN transcribed THEN reviewed_english ELSE english_text END AS english_text
FROM media_clips
WHERE NOT transcribed OR reviewed_japanese IS NOT NULL;

-- +goose Down
DROP VIEW quiz_clips;
ALTER TABLE media_clips DROP COLUMN reviewed_japanese, DROP COLUMN reviewed_english;

-- +goose Up
-- Short clips cut from a learner's own media library (for example Jellyfin on
-- a home server). Sorami stores only the subtitle text, timing and a link to
-- the clip file, which stays on the learner's server. Each clip belongs to one
-- learner and is quizzed through the shared quiz engine as a clip_question.
CREATE TABLE IF NOT EXISTS media_clips (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    source TEXT NOT NULL CHECK (source IN ('jellyfin')),
    external_id TEXT NOT NULL CHECK (external_id ~ '^[a-f0-9]{16,64}$'),
    source_item_id TEXT NOT NULL CHECK (length(source_item_id) BETWEEN 1 AND 64),
    series_title TEXT NOT NULL CHECK (length(series_title) BETWEEN 1 AND 200),
    item_title TEXT NOT NULL CHECK (length(item_title) BETWEEN 1 AND 200),
    season_number INT CHECK (season_number >= 0),
    episode_number INT CHECK (episode_number >= 0),
    start_ms INT NOT NULL CHECK (start_ms >= 0),
    end_ms INT NOT NULL CHECK (end_ms > start_ms AND end_ms - start_ms <= 30000),
    japanese_text TEXT NOT NULL CHECK (length(japanese_text) BETWEEN 1 AND 300),
    english_text TEXT CHECK (length(english_text) BETWEEN 1 AND 500),
    media_url TEXT NOT NULL CHECK (media_url LIKE 'https://%' AND length(media_url) <= 2048),
    poster_url TEXT CHECK (poster_url LIKE 'https://%' AND length(poster_url) <= 2048),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, source, external_id)
);

CREATE INDEX IF NOT EXISTS idx_media_clips_user_series ON media_clips (user_id, series_title);

ALTER TYPE review_item_enum ADD VALUE IF NOT EXISTS 'clip_question';

-- +goose Down
-- Keep learner clips and progress. Older services ignore this table and the
-- extra enum value.
SELECT 1;

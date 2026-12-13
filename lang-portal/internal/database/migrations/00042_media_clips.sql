-- +goose Up
-- Short clips for listening quizzes. Jellyfin clips are cut from a learner's
-- own media library by the Sorami plugin for Jellyfin: each learner links one or
-- more media servers, a server signs in with its own link token, and Sorami
-- stores only the subtitle text, timing and links to the clip files, which stay
-- on that server. YouTube moments are lines a learner saves by hand; they play
-- in YouTube's own embedded player between the saved times. Clips are quizzed
-- through the shared quiz engine as clip_question items.
CREATE TABLE IF NOT EXISTS media_links (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    source TEXT NOT NULL DEFAULT 'jellyfin' CHECK (source IN ('jellyfin')),
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    token_hash BYTEA NOT NULL UNIQUE CHECK (length(token_hash) = 32),
    media_origin TEXT CHECK (media_origin LIKE 'https://%' AND length(media_origin) <= 255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_sync_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_media_links_user ON media_links (user_id);

CREATE TABLE IF NOT EXISTS media_clips (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    link_id INT REFERENCES media_links (id) ON DELETE CASCADE,
    source TEXT NOT NULL CHECK (source IN ('jellyfin', 'youtube')),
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
    UNIQUE (link_id, external_id),
    -- Jellyfin clips belong to a linked server; YouTube moments belong to the learner alone.
    CHECK ((source = 'jellyfin') = (link_id IS NOT NULL)),
    CHECK (source <> 'youtube' OR (
        source_item_id ~ '^[A-Za-z0-9_-]{11}$'
        AND media_url = 'https://www.youtube-nocookie.com/embed/' || source_item_id
    ))
);

CREATE INDEX IF NOT EXISTS idx_media_clips_user_series ON media_clips (user_id, series_title);
CREATE UNIQUE INDEX IF NOT EXISTS idx_media_clips_moments ON media_clips (user_id, external_id) WHERE link_id IS NULL;

ALTER TYPE review_item_enum ADD VALUE IF NOT EXISTS 'clip_question';

-- +goose Down
-- Keep learner clips and progress. Older services ignore this table and the
-- extra enum value.
SELECT 1;

-- +goose Up
ALTER TABLE media_links ADD COLUMN cloud_transcription BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE media_clips ADD COLUMN transcribed BOOLEAN NOT NULL DEFAULT FALSE;

-- At most one counter per learner across all links. No audio or transcripts.
CREATE TABLE media_transcription_usage (
    user_id BIGINT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    usage_day DATE NOT NULL,
    requests INTEGER NOT NULL CHECK (requests > 0)
);

-- +goose Down
DROP TABLE media_transcription_usage;
ALTER TABLE media_clips DROP COLUMN transcribed;
ALTER TABLE media_links DROP COLUMN cloud_transcription;

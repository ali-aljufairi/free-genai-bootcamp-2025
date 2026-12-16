-- +goose Up
CREATE TABLE IF NOT EXISTS mochi_purchases (
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL,
    points INTEGER NOT NULL CHECK (points > 0),
    purchased_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, item_id)
);

ALTER TABLE mochi_outfits
    DROP CONSTRAINT mochi_outfits_headwear_check,
    DROP CONSTRAINT mochi_outfits_neckwear_check,
    ADD CONSTRAINT mochi_outfits_headwear_check CHECK (headwear IN (
        'none', 'sakura', 'captain', 'crown', 'sprout', 'riceball', 'beret', 'chef', 'frog', 'straw', 'wizard', 'fox'
    )),
    ADD CONSTRAINT mochi_outfits_neckwear_check CHECK (neckwear IN (
        'none', 'bow', 'scarf', 'headphones', 'bandana', 'sailor', 'camera', 'lucky', 'cape', 'wings'
    )),
    ADD COLUMN IF NOT EXISTS friend TEXT NOT NULL DEFAULT 'none'
        CHECK (friend IN ('none', 'chick', 'teru', 'fish', 'bunny', 'firefly', 'dragon'));

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION record_mochi_reward() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    earned INTEGER;
BEGIN
    IF TG_ARGV[0] = 'study' THEN
        IF NEW.notes -> 'result' IS NULL THEN
            RETURN NULL;
        END IF;
        earned := NEW.total_correct;
    ELSE
        earned := NEW.correct_count;
    END IF;
    IF earned > 0 THEN
        INSERT INTO mochi_rewards (user_id, source, session_id, points)
        SELECT user_id, source, session_id, earned
        FROM mochi_completed_results
        WHERE source = TG_ARGV[0] AND session_id = NEW.id AND user_id = NEW.user_id
        ON CONFLICT (source, session_id) DO NOTHING;
    END IF;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION record_mochi_reward() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO mochi_rewards (user_id, source, session_id, points)
    SELECT user_id, source, session_id, points
    FROM mochi_completed_results
    WHERE source = TG_ARGV[0] AND session_id = NEW.id AND user_id = NEW.user_id
    ON CONFLICT (source, session_id) DO NOTHING;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd

-- +goose Up
CREATE TABLE IF NOT EXISTS mochi_outfits (
    user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    headwear TEXT NOT NULL CHECK (headwear IN ('none', 'sakura', 'captain', 'crown')),
    neckwear TEXT NOT NULL CHECK (neckwear IN ('none', 'bow', 'scarf', 'headphones'))
);

CREATE TABLE IF NOT EXISTS mochi_rewards (
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source TEXT NOT NULL CHECK (source IN ('study', 'word_builder')),
    session_id BIGINT NOT NULL,
    points INTEGER NOT NULL CHECK (points > 0),
    PRIMARY KEY (source, session_id)
);

CREATE INDEX IF NOT EXISTS mochi_rewards_by_user ON mochi_rewards (user_id) INCLUDE (points);

CREATE VIEW mochi_completed_results (user_id, source, session_id, points) AS
SELECT user_id, 'study', id, 2 * total_correct + total_incorrect
FROM enhanced_study_sessions
WHERE user_id IS NOT NULL AND ended_at IS NOT NULL
    AND total_correct BETWEEN 0 AND 100 AND total_incorrect BETWEEN 0 AND 100
    AND total_correct::bigint + total_incorrect BETWEEN 1 AND 100
    AND CASE
        WHEN (session_type = 'vocabulary_review' AND notes #>> '{flashcard_config,flashcard_type}' = 'word')
            OR (session_type = 'kanji_study' AND notes #>> '{flashcard_config,flashcard_type}' = 'kanji')
        THEN notes -> 'card_count'
        WHEN session_type IN ('jlpt_practice', 'vocabulary_review') AND (
            jsonb_typeof(notes -> 'grammar_config') = 'object'
            OR jsonb_typeof(notes -> 'reading_config') = 'object'
        ) THEN notes -> 'question_count'
    END = to_jsonb(total_correct::bigint + total_incorrect)
    AND (
        (notes -> 'result' @> jsonb_build_object(
            'session_id', id, 'correct_count', total_correct,
            'wrong_count', total_incorrect, 'total', total_correct::bigint + total_incorrect
        ) AND CASE WHEN jsonb_typeof(notes #> '{result,results}') = 'array' THEN (
            SELECT COUNT(*) = total_correct::bigint + total_incorrect
                AND COUNT(DISTINCT answer ->> 'item_id') = COUNT(*)
                AND COUNT(*) FILTER (WHERE answer -> 'is_correct' = 'true'::jsonb) = total_correct
                AND COUNT(*) FILTER (WHERE answer -> 'is_correct' = 'false'::jsonb) = total_incorrect
            FROM jsonb_array_elements(notes #> '{result,results}') AS answer
        ) END)
        OR (session_type IN ('vocabulary_review', 'kanji_study')
            AND notes -> 'result' IS NULL AND jsonb_typeof(notes -> 'seed') = 'number')
    )
UNION ALL
SELECT user_id, 'word_builder', id, 2 * correct_count
FROM learning_activities
WHERE activity_type = 'word_builder' AND content_type = 'kanji' AND completed_at IS NOT NULL
    AND correct_count BETWEEN 1 AND item_count
    AND jsonb_typeof(config -> 'playable_words') = 'array'
    AND config -> 'playable_words' @> (config -> 'formed_words')
    AND CASE WHEN jsonb_typeof(config -> 'formed_words') = 'array' THEN
        jsonb_array_length(config -> 'formed_words') = correct_count
        AND (SELECT COUNT(DISTINCT word) FROM jsonb_array_elements(config -> 'formed_words') AS word
             WHERE jsonb_typeof(word) = 'string' AND word <> '""'::jsonb) = correct_count
    END;

-- +goose StatementBegin
CREATE FUNCTION record_mochi_reward() RETURNS TRIGGER LANGUAGE plpgsql AS $$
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

CREATE TRIGGER mochi_study_completed
AFTER UPDATE OF ended_at ON enhanced_study_sessions
FOR EACH ROW WHEN (OLD.ended_at IS NULL AND NEW.ended_at IS NOT NULL)
EXECUTE FUNCTION record_mochi_reward('study');

CREATE TRIGGER mochi_word_builder_completed
AFTER UPDATE OF completed_at ON learning_activities
FOR EACH ROW WHEN (OLD.completed_at IS NULL AND NEW.completed_at IS NOT NULL)
EXECUTE FUNCTION record_mochi_reward('word_builder');

INSERT INTO mochi_rewards (user_id, source, session_id, points)
SELECT user_id, source, session_id, points FROM mochi_completed_results
ON CONFLICT (source, session_id) DO NOTHING;

-- +goose Down
DROP TRIGGER IF EXISTS mochi_study_completed ON enhanced_study_sessions;
DROP TRIGGER IF EXISTS mochi_word_builder_completed ON learning_activities;
DROP FUNCTION IF EXISTS record_mochi_reward();
DROP VIEW IF EXISTS mochi_completed_results;

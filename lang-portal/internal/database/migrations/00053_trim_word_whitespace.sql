-- +goose Up
UPDATE words
SET kanji = btrim(regexp_replace(kanji, '[[:space:]　]+', ' ', 'g'))
WHERE kanji IS DISTINCT FROM btrim(regexp_replace(kanji, '[[:space:]　]+', ' ', 'g'));

UPDATE words
SET english = btrim(regexp_replace(english, '[[:space:]　]+', ' ', 'g'))
WHERE english IS DISTINCT FROM btrim(regexp_replace(english, '[[:space:]　]+', ' ', 'g'));

-- +goose Down
-- No-op: restoring the original whitespace would reintroduce malformed content.
SELECT 1;

-- +goose Up
-- The only unique index on words is the primary key, which these updates do not
-- change. The reviewed normalized values have no unique-column collision.
WITH normalized AS (
    SELECT id, kanji,
           btrim(regexp_replace(
               regexp_replace(kanji,
                   '([぀-ヿ㐀-鿿豈-﫿＀-￯々〆ー、。「」（）～⇔])[ \t\r\n]+(?=[぀-ヿ㐀-鿿豈-﫿＀-￯々〆ー、。「」（）～⇔])',
                   '\1', 'g'),
               ' {2,}', ' ', 'g'), E' \t\r\n') AS value
    FROM words
)
UPDATE words AS w
SET kanji = normalized.value
FROM normalized
WHERE w.id = normalized.id
  AND w.kanji IS DISTINCT FROM normalized.value;

WITH normalized AS (
    SELECT id, english,
           btrim(regexp_replace(
               regexp_replace(
                   regexp_replace(english,
                       '([぀-ヿ㐀-鿿豈-﫿＀-￯々〆ー、。「」（）～⇔])[ \t\r\n]*[\r\n][ \t\r\n]*(?=[぀-ヿ㐀-鿿豈-﫿＀-￯々〆ー、。「」（）～⇔])',
                       '\1', 'g'),
                   '[ \t]*[\r\n][ \t]*', E'\n', 'g'),
               '[ \t]{2,}', ' ', 'g'), E' \t\r\n') AS value
    FROM words
)
UPDATE words AS w
SET english = normalized.value
FROM normalized
WHERE w.id = normalized.id
  AND w.english IS DISTINCT FROM normalized.value;

-- +goose Down
-- No-op: restoring the original whitespace would reintroduce malformed content.
SELECT 1;

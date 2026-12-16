-- Read-only curriculum content audit. Run against a migrated curriculum database.
BEGIN READ ONLY;

WITH normalized AS (
    SELECT id, kanji, english,
           btrim(regexp_replace(
               regexp_replace(kanji,
                   '([぀-ヿ㐀-鿿豈-﫿＀-￯々〆ー、。「」（）～⇔])[ \t\r\n]+(?=[぀-ヿ㐀-鿿豈-﫿＀-￯々〆ー、。「」（）～⇔])',
                   '\1', 'g'),
               ' {2,}', ' ', 'g'), E' \t\r\n') AS normalized_kanji,
           btrim(regexp_replace(
               regexp_replace(
                   regexp_replace(english,
                       '([぀-ヿ㐀-鿿豈-﫿＀-￯々〆ー、。「」（）～⇔])[ \t\r\n]*[\r\n][ \t\r\n]*(?=[぀-ヿ㐀-鿿豈-﫿＀-￯々〆ー、。「」（）～⇔])',
                       '\1', 'g'),
                   '[ \t]*[\r\n][ \t]*', E'\n', 'g'),
               '[ \t]{2,}', ' ', 'g'), E' \t\r\n') AS normalized_english
    FROM words
)
SELECT 'kanji' AS column_name,
       COUNT(*) FILTER (WHERE kanji IS DISTINCT FROM normalized_kanji) AS flagged,
       COUNT(*) AS total
FROM normalized
UNION ALL
SELECT 'english',
       COUNT(*) FILTER (WHERE english IS DISTINCT FROM normalized_english),
       COUNT(*)
FROM normalized
ORDER BY column_name;

WITH quiz_rows AS (
    SELECT question_id, answers, correct_answer_index FROM jlpt_grammar_questions
    UNION ALL
    SELECT question_id, answers, correct_answer_index FROM jlpt_reading_questions
), issues AS (
    SELECT question_id
    FROM quiz_rows
    WHERE correct_answer_index < 0
       OR correct_answer_index >= jsonb_array_length(answers)
       OR EXISTS (
           SELECT 1 FROM jsonb_array_elements_text(answers) AS choice(value)
           WHERE btrim(choice.value) = ''
       )
       OR EXISTS (
           SELECT 1
           FROM jsonb_array_elements_text(answers) AS choice(value)
           GROUP BY choice.value
           HAVING COUNT(*) > 1
       )
)
SELECT question_id
FROM issues
ORDER BY question_id;

COMMIT;

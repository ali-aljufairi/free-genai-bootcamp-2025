-- Read-only curriculum content audit. Run against a migrated curriculum database.
BEGIN READ ONLY;

SELECT 'kana' AS column_name,
       COUNT(*) FILTER (WHERE kana IS DISTINCT FROM btrim(regexp_replace(kana, '[[:space:]　]+', ' ', 'g'))) AS flagged,
       COUNT(*) AS total
FROM words
UNION ALL
SELECT 'kanji',
       COUNT(*) FILTER (WHERE kanji IS DISTINCT FROM btrim(regexp_replace(kanji, '[[:space:]　]+', ' ', 'g'))),
       COUNT(*)
FROM words
UNION ALL
SELECT 'romaji',
       COUNT(*) FILTER (WHERE romaji IS DISTINCT FROM btrim(regexp_replace(romaji, '[[:space:]　]+', ' ', 'g'))),
       COUNT(*)
FROM words
UNION ALL
SELECT 'english',
       COUNT(*) FILTER (WHERE english IS DISTINCT FROM btrim(regexp_replace(english, '[[:space:]　]+', ' ', 'g'))),
       COUNT(*)
FROM words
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

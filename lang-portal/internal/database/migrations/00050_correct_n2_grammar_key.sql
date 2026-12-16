-- +goose Up
WITH corrected AS (
    UPDATE jlpt_grammar_questions AS q
    SET correct_answer_index = 3
    FROM jlpt_questions AS j
    WHERE q.question_id = j.id
      AND j.original_id = 6945 AND j.level = 2 AND j.tag = 'grammar'
      AND trim(q.question_text) = 'どれも同じ品質だというなら ＿ にこしたことはない。'
      AND q.answers = '["価格", "安全性", "大きさ", "安い"]'::jsonb
      AND q.correct_answer_index = 1
    RETURNING q.question_id
)
UPDATE jlpt_questions AS j
SET correct_answers = ARRAY[3]
FROM corrected
WHERE j.id = corrected.question_id AND j.correct_answers = ARRAY[1];

-- +goose Down
-- Keep the corrected answer key when rolling the application back.
SELECT 1;

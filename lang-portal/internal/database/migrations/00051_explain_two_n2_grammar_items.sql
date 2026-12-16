-- +goose Up
WITH edits(original_id, question_text, answers, correct_index, grammar_point, feedback) AS (
    VALUES
        (6584, '早く帰れと言わんばかりの顔をされては、 ＿ 。',
         '["帰らないようだ", "帰ることはない", "帰るまでもない", "帰らざるをえない"]'::jsonb, 3, 'ざるを得ない',
         $feedback$Translation: When someone looks at me as if to say “Go home already,” I have no choice but to leave.
Explanation: 言わんばかり describes an expression that speaks for itself. Here it makes leaving feel unavoidable, so 帰らざるをえない fits. 帰らないようだ expresses an impression, while 帰ることはない and 帰るまでもない say there is no need to leave.
Structure: 帰る → 帰ら + ざるをえない (“have no choice but to leave”).$feedback$),
        (6644, 'どんな学生生活を送るかはじっくり ＿ に足る問題だ。',
         '["考える", "考えて", "考えた", "考えよう"]'::jsonb, 0, 'に足る',
         $feedback$Translation: What kind of student life to lead is a question worth thinking carefully about.
Explanation: に足る describes something as worthy of the action expressed by the verb. Use the dictionary form 考える here. 考えて is the て-form, 考えた is the past form, and 考えよう is the volitional form.
Structure: Verb (dictionary form) + に足る + noun. 考えるに足る問題 means “a question worth thinking about.”$feedback$)
)
UPDATE jlpt_grammar_questions AS q
SET explanations = COALESCE(q.explanations, '{}'::jsonb)
    || jsonb_build_object('en', edits.feedback, 'grammar_point', edits.grammar_point)
FROM jlpt_questions AS j, edits
WHERE q.question_id = j.id
  AND j.original_id = edits.original_id AND j.level = 2 AND j.tag = 'grammar'
  AND trim(q.question_text) = edits.question_text
  AND q.answers = edits.answers AND q.correct_answer_index = edits.correct_index
  AND NULLIF(trim(q.explanations->>'en'), '') IS NULL
  AND NULLIF(trim(q.explanation), '') IS NULL;

-- +goose Down
-- Keep the added explanations when rolling the application back.
SELECT 1;

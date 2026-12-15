-- +goose Up
WITH edits(original_id, old_question, old_answers, old_index, passage_start, passage, question, answers, feedback) AS (
    VALUES
        (16397, '「①植物のかおりを楽しんできました」とあるが、その楽しみかたはどれか。',
         '["料理のやくみとして使う", "おかしのあじつけに使う", "香水の成分にする", "ネギやシソの料理のやくみとして使う"]'::jsonb, 0,
         '<p>わたしたちは、むかしから、①植物(しょくぶつ)のかおりを楽しんできました。',
         NULL,
         '本文によると、ネギやシソなどの葉は、料理にかおりを加えるためにどのように使われるか。',
         '["やくみとして使う", "料理の甘さを強くするために使う", "食べ物に虫をよせつけないために使う", "食べ物の色を変えるために使う"]'::jsonb,
         $feedback$Translation: According to the passage, how are leaves such as green onion and shiso used to add aroma to food?
1. They are used as aromatic garnishes.
2. They are used to make food sweeter.
3. They are used to keep insects away from food.
4. They are used to change the color of food.
Explanation: The first paragraph calls these leaves やくみ, aromatic ingredients added to food. Perfume is a separate use of plants, and the insect-repelling effect in the second paragraph is attributed to camphor wood.$feedback$),
        (16364, 'このメールからわかることは何か。',
         '["ベトナムの旧正月の始まりと終わり。", "VIETJTOの営業時間。", "旧正月の時に返信方法のお知らせ。", "VIETJTOは日越の会社だ。"]'::jsonb, 2,
         '<p>旧正月（テト)のVIETJOベトナムニュース休業日のお知らせ',
         -- Dates and reply timing adapted from https://www.viet-jo.com/home/announcement_detail.php?id=89
         $passage$<p>VIETJOベトナムニュースからのお知らせ（2018年2月5日）</p>
<p>旧正月（テト）のため、2月14日（水）から2月20日（火）まで休業します。2月21日（水）に営業を再開します。休業中に受け付けたお問い合わせには、営業再開日以降に返信します。</p>$passage$,
         '休業中にVIETJOに問い合わせた場合、いつから返信が来るか。',
         '["2月21日（水）から", "2月5日（月）から", "2月14日（水）から", "2月20日（火）から"]'::jsonb,
         $feedback$Translation: If you contact VIETJO during the closure, when can you first expect a reply?
1. From Wednesday, February 21.
2. From Monday, February 5.
3. From Wednesday, February 14.
4. From Tuesday, February 20.
Explanation: 営業再開日以降 means “on or after the day business resumes.” VIETJO reopens on February 21. February 5 is the notice date, and February 14 and 20 are both within the closure.$feedback$)
), replacements AS (
    SELECT j.id, edits.*,
        COALESCE(edits.passage, replace(j.raw_data->'general'->>'txt_read',
            'たとえば、ネギやシソなどかおりの強い葉を、料理のやくみとして使います。',
            '料理にかおりを加えるために、ネギやシソなどの葉をやくみとして使います。')) AS new_passage
    FROM jlpt_questions AS j
    JOIN edits ON edits.original_id = j.original_id
    WHERE j.level = 3 AND j.tag = 'read'
      AND starts_with(j.raw_data->'general'->>'txt_read', edits.passage_start)
      AND (edits.passage IS NOT NULL OR strpos(j.raw_data->'general'->>'txt_read',
          'たとえば、ネギやシソなどかおりの強い葉を、料理のやくみとして使います。') > 0)
), corrected AS (
    UPDATE jlpt_reading_questions AS q
    SET passage = edits.new_passage,
        question_text = edits.question,
        question_html = edits.question,
        answers = edits.answers,
        correct_answer_index = 0,
        explanation = NULL,
        explanations = jsonb_build_object('en', edits.feedback)
    FROM replacements AS edits
    WHERE q.question_id = edits.id
      AND q.question_text = edits.old_question
      AND q.answers = edits.old_answers AND q.correct_answer_index = edits.old_index
    RETURNING q.question_id, edits.new_passage, edits.old_index
)
UPDATE jlpt_questions AS j
SET raw_data = jsonb_set(j.raw_data, '{general,txt_read}', to_jsonb(corrected.new_passage)),
    correct_answers = CASE WHEN j.correct_answers = ARRAY[corrected.old_index] THEN ARRAY[0]
                           ELSE j.correct_answers END
FROM corrected
WHERE j.id = corrected.question_id;

-- +goose Down
-- Keep the editorial corrections when rolling the application back.
SELECT 1;

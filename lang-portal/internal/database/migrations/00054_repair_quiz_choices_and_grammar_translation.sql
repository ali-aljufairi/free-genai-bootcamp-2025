-- +goose Up
-- +goose StatementBegin
-- The seeder calls this after import. Keep IDs and answer keys stable for learner progress.
CREATE OR REPLACE FUNCTION repair_quiz_choices_and_grammar_translation() RETURNS void
LANGUAGE sql AS $$
    WITH edits(question_id, old_question, old_answers, correct_index, answers, question) AS (
    VALUES
        (11199, ' 子供の頃、死については ＿ だに恐ろしかった。',
         '["考え", "考えた", "考えた", "考える"]'::jsonb, 3,
         '["考え", "考えた", "考えて", "考える"]'::jsonb,
         NULL::text),
        (13263, '  これは日本のおかしです。 ＿ 、食べなくてもいいですよ。',
         '["好きなかったら", "好きじゃなかったら", "好きじゃないたら", "好きじゃなかったら"]'::jsonb, 3,
         '["好きなかったら", "好きじゃなくたら", "好きじゃないたら", "好きじゃなかったら"]'::jsonb,
         NULL::text),
        (13629, '            A      「このレポート、よくできていますね。」            B    「やまささんが ＿ から。  ',
         '["てつだってくれません", "てつだってくれません", "てつだってくれませんでした", "てつだってくれました"]'::jsonb, 3,
         '["てつだってくれません", "てつだいませんでした", "てつだってくれませんでした", "てつだってくれました"]'::jsonb,
         '            A      「このレポート、よくできていますね。」            B    「やまささんが ＿ から。」  '),
        (13679, '（教室で） A「後ろの人、読めますか。」 B「すみません、小さくてよく ＿ 。」',
         '["見ます", "見えます", "見えません", "見えません"]'::jsonb, 2,
         '["見ます", "見えます", "見えません", "見ません"]'::jsonb,
         NULL::text),
        (13770, '  朝は早く ＿ と言われるので、早く ＿ と思うのですが、なかなか起きられません。',
         '["起きろ、起きよう", "起きよう、起きられよう", "起きる、起きよう", "起きる、起きよう"]'::jsonb, 0,
         '["起きろ、起きよう", "起きよう、起きられよう", "起きる、起きよう", "起きよう、起きた"]'::jsonb,
         NULL::text),
        (13884, '  銀行は午前９時から午後３時 ＿ です。３時 ＿ 行かないと閉まってしまいますよ。',
         '["までに、まで", "まで　、までで", "までに、まで", "まで、までに"]'::jsonb, 3,
         '["までに、まで", "まで、までで", "までに、までに", "まで、までに"]'::jsonb,
         NULL::text),
        (13885, '  月曜日 ＿ 金曜日 ＿ を平日といいます。',
         '["に、と", "から、まで", "に、まで", "に、まで"]'::jsonb, 1,
         '["に、と", "から、まで", "に、まで", "から、までに"]'::jsonb,
         NULL::text),
        (13941, '  私は日本へ来てからもう１年になりますが、 ＿ がまだへたです。',
         '["はしを使う", "はしの使いかた", "はしの使い", "はしの使いかた"]'::jsonb, 1,
         '["はしを使う", "はしの使いかた", "はしの使い", "はしを使って"]'::jsonb,
         NULL::text),
        (14004, '  「すみません。 ＿ ください。」',
         '["ビールを２本", "ビールを２本", "２本のビールが", "ヒール２本を"]'::jsonb, 0,
         '["ビールを２本", "ビールが２本", "２本のビールが", "ヒール２本を"]'::jsonb,
         NULL::text),
        (14154, '  来年から、銀行に勤める ＿ 。',
         '["ことがあります", "ことです", "ことがあります", "ことになりました"]'::jsonb, 3,
         '["ことがあります", "ことです", "ことがありました", "ことになりました"]'::jsonb,
         NULL::text),
        (14166, '  電気をつけた。 ＿ 部屋はまだ暗い。',
         '["それに", "それに", "それでも", "それじゃ"]'::jsonb, 2,
         '["それに", "だから", "それでも", "それじゃ"]'::jsonb,
         NULL::text),
        (14333, 'あの人はりょうり ＿ とてもじょうずです。',
         '["の", "を", "が", "の"]'::jsonb, 2,
         '["の", "を", "が", "に"]'::jsonb,
         NULL::text)
    )
    UPDATE jlpt_grammar_questions AS q
    SET answers = edits.answers,
        question_text = COALESCE(edits.question, q.question_text),
        question_html = CASE WHEN edits.question_id = 13629
            THEN replace(q.question_html, '「やまささんが ＿ から。</span>', '「やまささんが ＿ から。」</span>')
            ELSE q.question_html END
    FROM edits
    WHERE q.question_id = edits.question_id
      AND q.question_text = edits.old_question
      AND q.answers = edits.old_answers AND q.correct_answer_index = edits.correct_index;

    WITH edits(question_id, old_question, old_answers, correct_index, answers, question) AS (
    VALUES
        (82, 'タンさんは日本語がぜんぜんわからない。日本語能力試験に受けようと思っている。タンさんは何をしなければならないか。',
         '["電話で日本語能力試験対策コースに申し込んで、1週間内に6000円を振り込む。", "電話で日本語能力試験対策コースに申し込んで、1週間内に6000円を振り込む。", "メールで日本語能力試験対策コースに申し込んで、1週間内に6000円を振り込む。", "メールで日本語総合コースに申し込んで、1週間内に6000円を振り込む。"]'::jsonb, 2,
         '["電話で日本語能力試験対策コースに申し込んで、1週間内に6000円を振り込む。", "メールで日本語能力試験対策コースに申し込んで、1週間内に7000円を振り込む。", "メールで日本語能力試験対策コースに申し込んで、1週間内に6000円を振り込む。", "メールで日本語総合コースに申し込んで、1週間内に6000円を振り込む。"]'::jsonb,
         'タンさんは日本語がぜんぜんわからない。日本語能力試験を受けようと思っている。タンさんは何をしなければならないか。')
    )
    UPDATE jlpt_reading_questions AS q
    SET answers = edits.answers,
        question_text = edits.question,
        question_html = edits.question
    FROM edits
    WHERE q.question_id = edits.question_id
      AND q.question_text = edits.old_question AND q.question_html = edits.old_question
      AND q.answers = edits.old_answers AND q.correct_answer_index = edits.correct_index;

    UPDATE grammar_examples
    SET english = 'How far will you go?'
    WHERE id = 790 AND grammar_id = 96
      AND japanese = 'どこまで行く？' AND english = 'How far will you go? Until';
$$;
-- +goose StatementEnd

SELECT repair_quiz_choices_and_grammar_translation();

-- +goose Down
-- Keep the editorial corrections when rolling the application back.
DROP FUNCTION IF EXISTS repair_quiz_choices_and_grammar_translation();

-- +goose Up
-- +goose StatementBegin
CREATE FUNCTION seed_n5_starter() RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    course_name CONSTANT text := 'Sorami Starter';
    summary CONSTANT text := 'Everyday words for your first Japanese conversations.';
    titles CONSTANT text[] := ARRAY['Nature and weather', 'At school', 'Food and drinks', 'Around town'];
    starter_id integer;
    lesson_id integer;
    lesson_path ltree;
    lesson record;
BEGIN
    LOCK TABLE courses, units IN SHARE ROW EXCLUSIVE MODE;
    SELECT id INTO starter_id FROM courses
    WHERE name = course_name AND level = '5' AND description = summary
    ORDER BY id LIMIT 1;
    IF starter_id IS NULL AND EXISTS (SELECT 1 FROM courses WHERE name = course_name AND level = '5') THEN
        RETURN;
    END IF;

    FOR lesson IN
        WITH syllabus (chapter, position, spelling, reading, meaning) AS (
            VALUES
                (1, 1, '雨', 'あめ', 'rain'),
                (1, 2, '池', 'いけ', 'pond'),
                (1, 3, '花', 'はな', 'flower'),
                (1, 4, '猫', 'ねこ', 'cat'),
                (1, 5, '鳥', 'とり', 'bird'),
                (1, 6, '動物', 'どうぶつ', 'animal'),
                (1, 7, '天気', 'てんき', 'weather'),
                (1, 8, '晴れ', 'はれ', 'clear weather'),
                (1, 9, '曇り', 'くもり', 'cloudiness'),
                (1, 10, '冬', 'ふゆ', 'winter'),
                (2, 1, '学校', 'がっこう', 'school'),
                (2, 2, '生徒', 'せいと', 'pupil'),
                (2, 3, '友達', 'ともだち', 'friend'),
                (2, 4, '机', 'つくえ', 'desk'),
                (2, 5, '椅子', 'いす', 'chair'),
                (2, 6, '鉛筆', 'えんぴつ', 'pencil'),
                (2, 7, '辞書', 'じしょ', 'dictionary'),
                (2, 8, '宿題', 'しゅくだい', 'homework'),
                (2, 9, '質問', 'しつもん', 'question'),
                (2, 10, '授業', 'じゅぎょう', 'lesson'),
                (3, 1, '朝ご飯', 'あさごはん', 'breakfast'),
                (3, 2, '昼ご飯', 'ひるごはん', 'lunch'),
                (3, 3, 'ご飯', 'ごはん', 'cooked rice'),
                (3, 4, 'お茶', 'おちゃ', 'tea'),
                (3, 5, '牛乳', 'ぎゅうにゅう', 'milk'),
                (3, 6, '牛肉', 'ぎゅうにく', 'beef'),
                (3, 7, '卵', 'たまご', 'eggs'),
                (3, 8, '砂糖', 'さとう', 'sugar'),
                (3, 9, '野菜', 'やさい', 'vegetable'),
                (3, 10, '紅茶', 'こうちゃ', 'black tea'),
                (4, 1, '町', 'まち', 'town'),
                (4, 2, '電車', 'でんしゃ', 'train'),
                (4, 3, '地下鉄', 'ちかてつ', 'underground train'),
                (4, 4, '飛行機', 'ひこうき', 'aeroplane'),
                (4, 5, '切符', 'きっぷ', 'ticket'),
                (4, 6, '出口', 'でぐち', 'exit'),
                (4, 7, '地図', 'ちず', 'map'),
                (4, 8, '銀行', 'ぎんこう', 'bank'),
                (4, 9, '病院', 'びょういん', 'hospital'),
                (4, 10, '郵便局', 'ゆうびんきょく', 'post office')
        ), matches AS (
            SELECT chapter, position, min(w.id) AS word_id
            FROM syllabus s JOIN words w ON w.jlpt = 5 AND w.kanji = s.spelling AND w.kana = s.reading
                AND lower(trim(split_part(w.english, ',', 1))) = s.meaning
            GROUP BY chapter, position
        )
        SELECT chapter, array_agg(word_id ORDER BY position) AS ids, array_agg(position ORDER BY position) AS positions
        FROM matches GROUP BY chapter HAVING count(*) >= 4 ORDER BY chapter
    LOOP
        IF starter_id IS NULL THEN
            PERFORM setval('courses_id_seq', max(id)) FROM courses
                HAVING max(id) > coalesce(pg_sequence_last_value('courses_id_seq'), 0);
            INSERT INTO courses (name, description, level, total_words, version)
            VALUES (course_name, summary, '5', 0, 1) RETURNING id INTO starter_id;
        END IF;
        lesson_path := ('sorami_n5.' || lesson.chapter)::ltree;
        SELECT id INTO lesson_id FROM units WHERE course_id = starter_id AND path = lesson_path ORDER BY id LIMIT 1;
        IF lesson_id IS NULL THEN
            PERFORM setval('units_id_seq', max(id)) FROM units
                HAVING max(id) > coalesce(pg_sequence_last_value('units_id_seq'), 0);
            INSERT INTO units (course_id, path, title, total_words)
            VALUES (starter_id, lesson_path, titles[lesson.chapter], 0) RETURNING id INTO lesson_id;
        END IF;
        INSERT INTO unit_items (unit_id, item_type, item_id, position)
        SELECT lesson_id, 'word', item, slot FROM unnest(lesson.ids, lesson.positions) AS selected(item, slot)
        WHERE NOT EXISTS (SELECT 1 FROM unit_items WHERE unit_id = lesson_id AND item_type = 'word' AND position = slot)
        ON CONFLICT DO NOTHING;
        UPDATE units SET total_words = (SELECT count(*) FROM unit_items WHERE unit_id = lesson_id AND item_type = 'word')
        WHERE id = lesson_id;
    END LOOP;
    UPDATE courses SET total_words = (SELECT sum(total_words) FROM units WHERE course_id = starter_id)
    WHERE id = starter_id;
END;
$$;
-- +goose StatementEnd

SELECT seed_n5_starter();

-- +goose Down
DROP FUNCTION seed_n5_starter();

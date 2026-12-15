-- +goose Up
-- +goose StatementBegin
CREATE FUNCTION normalize_word_whitespace(value TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT NULLIF(BTRIM(REGEXP_REPLACE(value, '[[:space:]　]+', ' ', 'g')), '');
$$;

CREATE FUNCTION course_word_reading(reading TEXT, headword TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT CASE
        WHEN REPLACE(reading, ' ', '') = REPLACE(katakana_to_hiragana(headword), ' ', '')
        THEN REPLACE(reading, ' ', '')
        ELSE reading
    END;
$$;

CREATE OR REPLACE FUNCTION normalize_words_fields() RETURNS trigger AS $$
DECLARE
    source_reading TEXT;
    joined_reading TEXT;
BEGIN
    NEW.kana := normalize_word_whitespace(NEW.kana);
    NEW.romaji := normalize_word_whitespace(NEW.romaji);

    -- Course imports sometimes insert whitespace inside a kana headword.
    -- Only join segments when the source headword verifies the joined reading.
    source_reading := normalize_word_whitespace(NEW.raw_data ->> 'phonetic');
    IF NEW.raw_data -> 'mean' = 'null'::jsonb AND NEW.kana = source_reading THEN
        joined_reading := course_word_reading(source_reading, normalize_word_whitespace(NEW.raw_data ->> 'word'));
        IF joined_reading IS DISTINCT FROM source_reading AND joined_reading IS NOT NULL THEN
            NEW.kana := joined_reading;
            IF NEW.romaji = hiragana_to_romaji(source_reading) THEN
                NEW.romaji := hiragana_to_romaji(joined_reading);
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- The old index treats homophones as duplicate words and can block restorations
-- when a course word already has a matching dictionary entry.
DROP INDEX IF EXISTS idx_words_kana_romaji_unique;

-- Source meanings on these course records are null. Dictionary records with
-- structured meanings can list alternative readings, so leave them for review.
WITH source AS (
    SELECT id, normalize_word_whitespace(raw_data ->> 'phonetic') AS kana
    FROM words
    WHERE raw_data -> 'mean' = 'null'::jsonb
      AND EXISTS (SELECT 1 FROM unit_items WHERE item_type = 'word' AND item_id = words.id)
)
UPDATE words AS word
SET kana = source.kana,
    romaji = CASE
        WHEN word.romaji = split_part(hiragana_to_romaji(source.kana), ' ', 1)
          OR word.romaji = hiragana_to_romaji(source.kana)
        THEN hiragana_to_romaji(source.kana)
        ELSE word.romaji
    END
FROM source
WHERE word.id = source.id AND source.kana LIKE '% %'
  AND word.kana IN (split_part(source.kana, ' ', 1), source.kana);

CREATE FUNCTION repair_course_word_spellings() RETURNS void LANGUAGE sql AS $$
    WITH candidates AS (
        SELECT word.id, min(dictionary.kanji) AS spelling
        FROM words AS word
        JOIN words AS dictionary ON dictionary.kana = word.kana
            AND dictionary.kanji ~ '[一-龯々]'
            AND dictionary.part_of_speech = word.part_of_speech
            AND dictionary.raw_data -> 'mean' <> 'null'::jsonb
            AND COALESCE(normalize_word_whitespace(dictionary.raw_data ->> 'phonetic'), dictionary.kana) = word.kana
            AND (dictionary.raw_data -> 'short_mean') ? word.english
        WHERE word.kanji ~ '^[ぁ-ゖァ-ヺー]+$'
          AND word.raw_data -> 'mean' = 'null'::jsonb
          AND EXISTS (SELECT 1 FROM unit_items WHERE item_type = 'word' AND item_id = word.id)
        GROUP BY word.id
        HAVING count(DISTINCT dictionary.kanji) = 1
    ), cited(id, reading, spelling) AS (
        -- Needs Japanese reviewer. These spellings are corroborated by
        -- dictionary records, including entries with different glosses or POS.
        VALUES (11808, 'とじまり', '戸締まり'), (11809, 'ずぶぬれ', 'ずぶ濡れ'),
               (11842, 'こくもつ', '穀物'), (11858, 'ぶんれつ', '分裂'),
               (11861, 'じゅんかん', '循環')
    ), spellings AS (
        SELECT id, spelling FROM candidates WHERE id NOT IN (SELECT id FROM cited)
        UNION ALL
        SELECT word.id, cited.spelling
        FROM cited JOIN words AS word ON word.id = cited.id
        WHERE word.kana = cited.reading AND word.kanji = cited.reading
    )
    UPDATE words AS word SET kanji = spellings.spelling
    FROM spellings WHERE word.id = spellings.id;
$$;

SELECT repair_course_word_spellings();
REFRESH MATERIALIZED VIEW kanji_adjacency_map;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
-- Keep the corrected content and the ability to store homophones when rolling back.
DROP FUNCTION repair_course_word_spellings();

CREATE OR REPLACE FUNCTION normalize_words_fields() RETURNS trigger AS $$
BEGIN
    NEW.kana := NULLIF(split_part(BTRIM(REGEXP_REPLACE(NEW.kana, '\s+', ' ', 'g')), ' ', 1), '');
    NEW.romaji := NULLIF(split_part(BTRIM(REGEXP_REPLACE(NEW.romaji, '\s+', ' ', 'g')), ' ', 1), '');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP FUNCTION course_word_reading(TEXT, TEXT);
DROP FUNCTION normalize_word_whitespace(TEXT);
-- +goose StatementEnd

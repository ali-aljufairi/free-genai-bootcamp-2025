-- +goose Up
-- +goose StatementBegin
-- Needs Japanese reviewer. These two N5 entries share the same spelling,
-- reading, senses and audio. Keep both IDs for saved words and study history.
CREATE VIEW vocabulary_library_equivalents AS
SELECT canonical.id AS canonical_id, duplicate.id AS duplicate_id
FROM words AS canonical
JOIN words AS duplicate ON duplicate.id = 8134
WHERE canonical.id = 6112 AND canonical.kanji = '太い'
  AND (canonical.kanji, canonical.kana, canonical.romaji, canonical.english,
       canonical.part_of_speech, canonical.jlpt, canonical.level, canonical.audio_path)
      IS NOT DISTINCT FROM
      (duplicate.kanji, duplicate.kana, duplicate.romaji, duplicate.english,
       duplicate.part_of_speech, duplicate.jlpt, duplicate.level, duplicate.audio_path);

CREATE FUNCTION correct_course_phrase_metadata() RETURNS trigger AS $$
BEGIN
    NEW.kana := 'わいしゃつ に あいろん を かける';
    NEW.romaji := 'waishatsu ni airon wo kakeru';
    NEW.part_of_speech := 'expression';
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_words_phrase_metadata
BEFORE INSERT OR UPDATE OF kanji, kana, romaji, part_of_speech ON words
FOR EACH ROW WHEN (
    NEW.id = 16659 AND NEW.kanji = 'ワイシャツにアイロンをかける'
    AND NEW.part_of_speech = 'noun'
    AND NEW.kana IN ('わいしゃつ', 'わいしゃつにあいろんをかける', 'わいしゃつ に あいろん を かける')
)
EXECUTE FUNCTION correct_course_phrase_metadata();

UPDATE words SET kana = kana
WHERE id = 16659 AND kanji = 'ワイシャツにアイロンをかける';
-- +goose StatementEnd

-- +goose Down
DROP TRIGGER trg_words_phrase_metadata ON words;
DROP FUNCTION correct_course_phrase_metadata();
DROP VIEW vocabulary_library_equivalents;

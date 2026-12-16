-- +goose Up
CREATE TABLE word_practice_senses (
    headword TEXT NOT NULL,
    preference INTEGER NOT NULL CHECK (preference > 0),
    kana TEXT NOT NULL,
    romaji TEXT NOT NULL,
    english TEXT NOT NULL,
    part_of_speech pos_enum NOT NULL,
    PRIMARY KEY (headword, preference),
    UNIQUE (headword, kana)
);

-- Needs Japanese reviewer. The first entry is the default for prompts where
-- the selected display fields do not disambiguate multiple readings.
INSERT INTO word_practice_senses (headword, preference, kana, romaji, english, part_of_speech) VALUES
    ('真面目', 1, 'まじめ', 'majime', 'diligent', 'adjective'),
    ('真面目', 2, 'しんめんもく', 'shinmenmoku', 'true character', 'noun'),
    ('真面目', 3, 'しんめんぼく', 'shinmenboku', 'true character', 'noun'),
    ('方々', 1, 'かたがた', 'katagata', 'people', 'noun'),
    ('方々', 2, 'ほうぼう', 'houbou', 'here and there', 'adverb');

-- +goose Down
DROP TABLE word_practice_senses;

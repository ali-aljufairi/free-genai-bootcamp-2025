package flashcard

import (
	"crypto/rand"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"

	"lang-portal/internal/repositories"
	"lang-portal/internal/testdb"

	"gorm.io/gorm"
)

func applyContentMigration(t *testing.T, db *gorm.DB, name string) {
	t.Helper()
	body := contentMigration(t, name)
	up, _, _ := strings.Cut(body, "-- +goose Down")
	execFixture(t, db, up)
}

func contentMigration(t *testing.T, name string) string {
	t.Helper()
	body, err := os.ReadFile(filepath.Join("..", "..", "database", "migrations", name+".sql"))
	if err != nil {
		t.Fatal(err)
	}
	return string(body)
}

func TestFlashcardContentPostgres(t *testing.T) {
	db := testdb.Open(t, "")
	if err := db.Transaction(func(tx *gorm.DB) error {
		tx = tx.Session(&gorm.Session{NewDB: true})
		schema := "fixture_" + strings.ToLower(rand.Text())
		execFixture(t, tx, "CREATE SCHEMA "+schema+"; SET LOCAL search_path = "+schema+", pg_catalog")
		testMigratedContent(t, tx)
		return gorm.ErrInvalidTransaction // Roll back the disposable fixture schema.
	}); err != gorm.ErrInvalidTransaction {
		t.Fatal(err)
	}
}

func testMigratedContent(t *testing.T, db *gorm.DB) {
	t.Helper()
	applyContentMigration(t, db, "00002_enums")
	execFixture(t, db, `
		CREATE TABLE words (
		    id INT PRIMARY KEY, kana TEXT, kanji TEXT, romaji TEXT, english TEXT,
		    part_of_speech pos_enum DEFAULT 'noun', jlpt INT, level INT, audio_path TEXT, raw_data JSONB
		);
		CREATE TABLE word_groups (word_id INT, group_id INT);
		CREATE TABLE groups (id INT PRIMARY KEY, user_id INT);
		CREATE TABLE progress (user_id INT, item_type TEXT, item_id INT, correct_cnt INT);
		CREATE TABLE word_tags (word_id INT);
		CREATE TABLE study_group_words (word_id INT);
		CREATE TABLE vocabulary_learning_progress (word_id INT);
		CREATE TABLE units (id INT PRIMARY KEY, course_id INT);
		CREATE TABLE unit_items (unit_id INT, item_type TEXT, item_id INT);
		CREATE TABLE kanji (
		    id INT PRIMARY KEY, character TEXT, meanings JSONB, heisig_en TEXT,
		    detail TEXT, onyomi TEXT, kunyomi TEXT, jlpt INT, audio_path TEXT
		);
		CREATE MATERIALIZED VIEW kanji_adjacency_map AS SELECT id FROM words;
		INSERT INTO units VALUES (1, 1);
	`)
	for _, fn := range []struct{ migration, name string }{
		{"00008_core_functions", "hiragana_to_romaji"},
		{"00013_text_processing", "katakana_to_hiragana"},
	} {
		pattern := regexp.MustCompile("(?s)CREATE OR REPLACE FUNCTION " + fn.name + "\\(.*?\\$\\$ LANGUAGE plpgsql[^;]*;")
		definition := pattern.FindString(contentMigration(t, fn.migration))
		if definition == "" {
			t.Fatalf("missing function %s", fn.name)
		}
		execFixture(t, db, definition)
	}

	applyContentMigration(t, db, "00028_normalize_words")
	execFixture(t, db, `
		INSERT INTO words (id, kana, kanji, romaji, english, raw_data) VALUES
		    (11808, 'とじ まり', 'とじまり', 'toji mari', 'lock up', '{"word":"とじまり","phonetic":"とじ まり","mean":null}'),
		    (11809, 'ずぶ ぬれ', 'ずぶぬれ', 'zubu nure', 'soaking wet', '{"word":"ずぶぬれ","phonetic":"ずぶ ぬれ","mean":null}'),
		    (11842, 'こく もつ', 'こくもつ', 'koku motsu', 'cereal', '{"word":"こくもつ","phonetic":"こく もつ","mean":null}'),
		    (11858, 'ぶん れつ', 'ぶんれつ', 'bun retsu', 'split', '{"word":"ぶんれつ","phonetic":"ぶん れつ","mean":null}'),
		    (11861, 'じゅんか ん', 'じゅんかん', 'junka n', 'circulation', '{"word":"じゅんかん","phonetic":"じゅんか ん","mean":null}'),
		    (16659, 'わいしゃつ に あいろん を かける', 'ワイシャツにアイロンをかける', 'waishatsu ni airon wo kakeru',
		     'iron a dress shirt', '{"word":"ワイシャツにアイロンをかける","phonetic":"わいしゃつ に あいろん を かける","mean":null}'),
		    (91, 'こくもつ', '穀物', 'kokumotsu', 'grain, cereal', '{"mean":[{}],"short_mean":["grain","cereal"]}'),
		    (92, 'ぶんれつ', '分裂', 'bunretsu', 'split, division', '{"mean":[{}],"short_mean":["split","division"]}'),
		    (93, 'じゅんかん', '循環', 'junkan', 'circulation, rotation', '{"mean":[{}],"short_mean":["circulation","rotation"]}');
		INSERT INTO unit_items SELECT 1, 'word', id FROM words WHERE id > 10000;
	`)
	checkCount(t, db, "SELECT count(*) FROM words WHERE id = 11861 AND kana = 'じゅんか' AND romaji = 'junka'", 1)
	applyContentMigration(t, db, "00047_restore_course_word_readings")
	applyContentMigration(t, db, "00048_word_practice_senses")

	execFixture(t, db, `
		INSERT INTO words (id,kana,kanji,romaji,english,part_of_speech,jlpt,level) VALUES
		    (6112, 'ふとい', '太い', 'futoi', 'fat, thick', 'adjective', 5, 5),
		    (8134, 'ふとい', '太い', 'futoi', 'fat, thick', 'adjective', 5, 5),
		    (6641, 'しんめんもく', '真面目', 'shinmenmoku', 'diligent, serious', 'adjective', 3, 3),
		    (236, 'ほうぼう', '方々', 'houbou', 'they, gentlemen', 'noun', 3, 3);
		INSERT INTO words (id,kana,romaji,english) VALUES (94, E'  いえ　\tで ', E' ie\t de ', 'at home');
		INSERT INTO groups VALUES (1, 1);
		INSERT INTO word_groups VALUES (8134, 1);
		INSERT INTO kanji (id, character, meanings, heisig_en, detail) VALUES
		    (750, '懸', '["consult","depend","hang"]', 'suspend', 'state of suspension, hang, consult'),
		    (1, '猫', '["cat"]', NULL, 'cat, feline'),
		    (2, '犬', '["dog"]', NULL, NULL);
	`)
	applyContentMigration(t, db, "00049_vocabulary_library_content")
	checkCount(t, db, "SELECT count(*) FROM words WHERE id = 94 AND kana = 'いえ で' AND romaji = 'ie de'", 1)
	checkCount(t, db, "SELECT count(*) FROM words WHERE id = 16659 AND kana = 'わいしゃつ に あいろん を かける' AND romaji = 'waishatsu ni airon wo kakeru' AND part_of_speech = 'expression'", 1)

	h := NewFlashcardHandler(db)
	course, unit := 1, 1
	courseConfig := &FlashcardConfig{
		FlashcardType: FlashcardTypeWord, ContentSource: ContentSourceUnit, CardCount: 10,
		CourseID: &course, UnitID: &unit, ShuffleOptions: true,
		WordOptions: &WordPracticeOptions{ShowKana: true, ShowKanji: true, ShowRomaji: true, AskForEnglish: true},
	}
	cards, err := h.generateFlashcards(1, courseConfig)
	if err != nil {
		t.Fatal(err)
	}
	want := map[int64]string{
		11808: "とじまり/戸締まり/tojimari",
		11809: "ずぶぬれ/ずぶ濡れ/zubunure",
		11842: "こくもつ/穀物/kokumotsu",
		11858: "ぶんれつ/分裂/bunretsu",
		11861: "じゅんかん/循環/junkan",
	}
	for _, card := range cards {
		expected, ok := want[card.ItemID]
		if !ok {
			continue
		}
		if card.Question.Kana == nil || card.Question.Kanji == nil || card.Question.Romaji == nil {
			t.Fatalf("incomplete course card for %d: %+v", card.ItemID, card.Question)
		}
		if actual := strings.Join([]string{*card.Question.Kana, *card.Question.Kanji, *card.Question.Romaji}, "/"); actual != expected {
			t.Fatalf("course card %d = %s, want %s", card.ItemID, actual, expected)
		}
		delete(want, card.ItemID)
	}
	if len(want) != 0 {
		t.Fatalf("missing course cards: %v", want)
	}

	courseConfig.WordOptions = &WordPracticeOptions{ShowKana: true, AskForEnglish: true}
	var rows []flashcardCandidate
	err = catalogQuery(db, courseConfig, true).Where("item.id IN ?", []int{6641, 236}).Find(&rows).Error
	if err != nil {
		t.Fatal(err)
	}
	senses := map[string]string{
		"まじめ": "diligent", "しんめんもく": "true character", "しんめんぼく": "true character",
		"かたがた": "people", "ほうぼう": "here and there",
	}
	for _, item := range rows {
		if want := senses[*item.Question.Kana]; want == "" || want != *item.Answer.English {
			t.Fatalf("unexpected reading–sense pair: %s / %s", *item.Question.Kana, *item.Answer.English)
		}
		delete(senses, *item.Question.Kana)
	}
	if len(senses) != 0 {
		t.Fatalf("missing reading–sense pairs: %v", senses)
	}
	config := &FlashcardConfig{
		FlashcardType: FlashcardTypeKanji, ContentSource: ContentSourceJLPT, CardCount: 5, ShuffleOptions: true,
		KanjiOptions: &KanjiPracticeOptions{ShowCharacter: true, AskForEnglish: true},
	}
	cards, err = h.generateFlashcards(1, config)
	if err != nil || len(cards) != 3 {
		t.Fatalf("generate kanji cards: %d cards, %v", len(cards), err)
	}
	for _, card := range cards {
		if card.ItemID == 750 && (card.Answer.Meanings == nil || *card.Answer.Meanings != "suspend" ||
			card.Options[card.CorrectIndex].displayKey() != "suspend") {
			t.Fatalf("incorrect key for 懸: %+v", card)
		}
	}
	checkCount(t, db, `SELECT count(*) FROM kanji WHERE id = 750 AND meanings @> '["consult","hang"]'`, 1)

	store := repositories.NewWordsStore(db)
	query := "太い"
	for user, expected := range map[int64]int64{1: 8134, 2: 6112} {
		results, total, err := store.Search(repositories.SearchWordsParams{Query: &query, UserID: user})
		if err != nil || total != 1 || len(results) != 1 || results[0].ID != expected {
			t.Fatalf("library equivalent for learner %d = %+v, %d, %v", user, results, total, err)
		}
	}
}

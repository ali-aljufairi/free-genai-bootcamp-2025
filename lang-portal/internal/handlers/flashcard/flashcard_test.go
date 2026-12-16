//go:build cgo

package flashcard

import (
	"context"
	"database/sql/driver"
	"encoding/json"
	"fmt"
	"io"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v2"
	"github.com/mattn/go-sqlite3"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func newTestHandler(t *testing.T) *FlashcardHandler {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	pool, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	pool.SetMaxOpenConns(1)
	t.Cleanup(func() { pool.Close() })
	conn, err := pool.Conn(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	err = conn.Raw(func(raw any) error {
		sqliteConn := raw.(*sqlite3.SQLiteConn)
		if err := sqliteConn.RegisterFunc("split_part", func(value any, sep string, index int) string {
			text, _ := value.(string)
			return strings.Split(text, sep)[index-1]
		}, true); err != nil {
			return err
		}
		return sqliteConn.RegisterFunc("update_srs_progress", func(userID int64, kind string, id, correct int64) (int, error) {
			_, err := sqliteConn.Exec(`
				INSERT INTO progress (user_id, item_type, item_id, seen_cnt, correct_cnt, next_due)
				VALUES (?, ?, ?, 1, ?, '2099-01-01')
				ON CONFLICT (user_id, item_type, item_id) DO UPDATE SET
					seen_cnt = seen_cnt + 1, correct_cnt = correct_cnt + excluded.correct_cnt,
					next_due = excluded.next_due`, []driver.Value{userID, kind, id, correct})
			return 1, err
		}, false)
	})
	conn.Close()
	if err != nil {
		t.Fatal(err)
	}
	execFixture(t, db, `
		CREATE TABLE enhanced_study_sessions (
			id INTEGER PRIMARY KEY, user_id INTEGER, session_type TEXT, notes TEXT,
			started_at DATETIME, ended_at DATETIME, duration_minutes INTEGER,
			total_correct INTEGER DEFAULT 0, total_incorrect INTEGER DEFAULT 0,
			vocabulary_reviewed INTEGER DEFAULT 0, kanji_reviewed INTEGER DEFAULT 0);
		CREATE TABLE words (
			id INTEGER PRIMARY KEY, kana TEXT, kanji TEXT, romaji TEXT, english TEXT,
			part_of_speech TEXT, jlpt INTEGER, level INTEGER, audio_path TEXT);
		CREATE TABLE kanji (
			id INTEGER PRIMARY KEY, character TEXT, onyomi TEXT, kunyomi TEXT,
			meanings TEXT, jlpt INTEGER, audio_path TEXT);
		CREATE TABLE progress (
			user_id INTEGER, item_type TEXT, item_id INTEGER, next_due TEXT,
			seen_cnt INTEGER DEFAULT 0, correct_cnt INTEGER DEFAULT 0,
			PRIMARY KEY(user_id, item_type, item_id));
		CREATE TABLE units (id INTEGER PRIMARY KEY, course_id INTEGER, title TEXT, path TEXT);
		CREATE TABLE unit_items (unit_id INTEGER, item_type TEXT, item_id INTEGER);
		INSERT INTO words (id, kana, kanji, english, jlpt, part_of_speech) VALUES
			(417, 'ねこ', '猫', ' cat , feline', 5, 'noun'),
			(932, 'いぬ', '犬', 'dog', 5, 'noun'),
			(23, 'さる', '猿', 'monkey', 4, 'noun'),
			(54, 'とり', '鳥', 'bird', 5, 'noun');
		INSERT INTO kanji (id, character, meanings, jlpt) VALUES
			(417, '猫', '["cat","feline"]', 5), (932, '犬', '["dog"]', 5),
			(23, '猿', '["monkey"]', 4), (54, '鳥', '["bird"]', 5);
	`)
	return NewFlashcardHandler(db)
}

func execFixture(t *testing.T, db *gorm.DB, sql string, args ...any) {
	t.Helper()
	if err := db.Exec(sql, args...).Error; err != nil {
		t.Fatal(err)
	}
}

func TestN5WordsUseConsistentPromptsAnswersAndFilters(t *testing.T) {
	h := newTestHandler(t)
	execFixture(t, h.db, `
		INSERT INTO words(id,kanji,kana,romaji,english,jlpt,part_of_speech,audio_path) VALUES
			(5831,'学生','がくしょう','gakushou','student',5,'noun','original.mp3'),
			(3325,'門','もん','mon','branch of learning based on the teachings of a single master, division, counter for cannons, gate',5,'counter','original.mp3'),
			(3326,'門','かど','kado','entrance',5,'noun','other.mp3');
	`)
	config := &FlashcardConfig{
		FlashcardType: FlashcardTypeWord, ContentSource: ContentSourceJLPT, CardCount: 10,
		WordOptions:    &WordPracticeOptions{ShowKana: true, AskForEnglish: true},
		Filters:        ContentFilters{PartsOfSpeech: []string{"noun"}, JLPTLevels: []int{5}},
		ShuffleOptions: true,
	}
	cards, err := h.generateFlashcards(1, config)
	if err != nil {
		t.Fatal(err)
	}
	want := map[int64]string{5831: "がくせい → student", 3325: "「もん」が あいています。 → gate", 3326: "かど → entrance"}
	got := map[int64]string{}
	for _, card := range cards {
		if _, ok := want[card.ItemID]; !ok {
			continue
		}
		got[card.ItemID] = *card.Question.Kana + " → " + *card.Options[card.CorrectIndex].English
		if (card.AudioPath != nil) != (card.ItemID == 3326) {
			t.Fatalf("wrong audio for %d", card.ItemID)
		}
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	config.WordOptions = &WordPracticeOptions{ShowKanji: true, AskForKana: true, AskForRomaji: true, AskForPartOfSpeech: true}
	var rows []flashcardCandidate
	if err := catalogQuery(h.db, config, false).Where("item.id IN (3325,5831)").Order("item.id").Find(&rows).Error; err != nil {
		t.Fatal(err)
	}
	if len(rows) != 2 || rows[0].Answer.displayKey() != "もん · mon · noun" || rows[1].Answer.displayKey() != "がくせい · gakusei · noun" {
		t.Fatalf("wrong answer options: %+v", rows)
	}
	checkCount(t, h.db, "SELECT count(*) FROM words WHERE (id=3325 AND part_of_speech='counter') OR (id=5831 AND kana='がくしょう')", 2)
}

func checkCount(t *testing.T, db *gorm.DB, query string, want int) {
	t.Helper()
	var count int
	if err := db.Raw(query).Scan(&count).Error; err != nil || count != want {
		t.Fatalf("%s = %d, want %d (err=%v)", query, count, want, err)
	}
}

func testRequest(t *testing.T, h *FlashcardHandler, userID int64, path, body string, status int) string {
	t.Helper()
	app := fiber.New()
	app.Use(func(c *fiber.Ctx) error {
		c.Locals("user_id", userID)
		return c.Next()
	})
	app.Post("/start", h.StartFlashcardSession)
	app.Post("/submit", h.SubmitFlashcardSession)
	app.Get("/courses", h.GetAvailableCourses)
	app.Get("/courses/:courseId/units", h.GetCourseUnits)
	method := "POST"
	if body == "" {
		method = "GET"
	}
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	response, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	data, err := io.ReadAll(response.Body)
	if err != nil || response.StatusCode != status {
		t.Fatalf("%s %s returned %d, want %d (%v): %s", path, body, response.StatusCode, status, err, data)
	}
	return string(data)
}

const wordReview = `{"flashcard_type":"word","content_source":"srs","card_count":2,
	"word_options":{"show_kana":true,"ask_for_english":true},"filters":{"jlpt_levels":[5]}}`

func startReview(t *testing.T, h *FlashcardHandler) FlashcardSession {
	t.Helper()
	execFixture(t, h.db, `
		INSERT INTO progress(user_id,item_type,item_id,next_due) VALUES
			(7,'word',932,'2020-01-01'),(7,'word',417,'2020-01-01'),
			(7,'word',54,'2099-01-01'),(7,'word',23,'2019-01-01'),
			(7,'word',666,'2019-01-01'),(8,'word',54,'2019-01-01');
		WITH RECURSIVE ids(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM ids WHERE n<1000)
		INSERT INTO progress(user_id,item_type,item_id,next_due) SELECT 7,'kanji',n,'2018-01-01' FROM ids;
	`)
	var s FlashcardSession
	data := testRequest(t, h, 7, "/start", wordReview, 201)
	if err := json.Unmarshal([]byte(data), &s); err != nil {
		t.Fatal(err)
	}
	if s.ID != 1 || s.Total != 2 || len(s.Cards) != 2 || s.Cards[0].ItemID != 417 || s.Cards[1].ItemID != 932 {
		t.Fatalf("wrong due cards or order: %s", data)
	}
	for i, card := range s.Cards {
		if card.ID != int64(i+1) || len(card.Options) != 4 || card.CorrectIndex != 3 {
			t.Fatalf("unexpected card: %+v", card)
		}
	}
	if *s.Cards[0].Answer.English != "cat" {
		t.Fatalf("incorrect meaning: %+v", s.Cards[0].Answer)
	}
	return s
}

const submission = `{"session_id":1,"answers":[{"question_id":2,"answer":0},{"question_id":1,"answer":3}]}`

func TestReviewSnapshotAndRetry(t *testing.T) {
	h := newTestHandler(t)
	session := startReview(t, h)
	_, snapshot, err := getFlashcardSession(h.db, 1, 7)
	if err != nil || !reflect.DeepEqual(snapshot.Cards, session.Cards) {
		t.Fatalf("saved cards differ from issued cards: %v", err)
	}
	execFixture(t, h.db, "DELETE FROM words")
	first := testRequest(t, h, 7, "/submit", submission, 200)
	var result FlashcardResult
	if err := json.Unmarshal([]byte(first), &result); err != nil {
		t.Fatal(err)
	}
	if result.Score != 1 || result.WrongCount != 1 || result.Total != 2 || result.Percentage != 50 ||
		len(result.Results) != 2 || result.Results[0].ItemID != 417 || !result.Results[0].IsCorrect ||
		result.Results[1].ItemID != 932 || result.Results[1].IsCorrect || result.Results[1].UserAnswer != 0 {
		t.Fatalf("wrong grading: %s", first)
	}
	retry := testRequest(t, h, 7, "/submit", `{"session_id":1,"answers":[{"card_id":1,"answer":3},{"card_id":2,"answer":0}]}`, 200)
	if first != retry {
		t.Fatalf("replayed result changed: %s vs %s", first, retry)
	}
	testRequest(t, h, 7, "/submit", strings.Replace(submission, `"answer":0`, `"answer":1`, 1), 409)
	checkCount(t, h.db, "SELECT SUM(seen_cnt) FROM progress", 2)
	checkCount(t, h.db, "SELECT COUNT(*) FROM progress WHERE user_id=7 AND item_type='word' AND item_id=417 AND seen_cnt=1 AND correct_cnt=1", 1)
	checkCount(t, h.db, "SELECT COUNT(*) FROM progress WHERE user_id=7 AND item_type='word' AND item_id=932 AND seen_cnt=1 AND correct_cnt=0", 1)
	checkCount(t, h.db, "SELECT COUNT(*) FROM enhanced_study_sessions WHERE ended_at IS NOT NULL AND total_correct=1 AND total_incorrect=1 AND vocabulary_reviewed=2", 1)
}

func TestInvalidSubmissionAndSessionScope(t *testing.T) {
	h := newTestHandler(t)
	startReview(t, h)
	testRequest(t, h, 0, "/submit", submission, 401)
	testRequest(t, h, 8, "/submit", submission, 404)
	for _, answers := range []string{
		`[]`, `[{"question_id":1,"answer":0}]`,
		`[{"question_id":1,"answer":0},{"card_id":1,"answer":0}]`,
		`[{"question_id":1,"answer":0},{"question_id":932,"answer":0}]`,
		`[{"question_id":1,"answer":-1},{"question_id":2,"answer":0}]`,
		`[{"question_id":1,"answer":4},{"question_id":2,"answer":0}]`,
		`[{"question_id":1,"answer":null},{"question_id":2,"answer":0}]`,
		`[{"question_id":1},{"question_id":2,"answer":0}]`,
		`[{"question_id":1,"card_id":2,"answer":0},{"question_id":2,"answer":0}]`,
	} {
		testRequest(t, h, 7, "/submit", `{"session_id":1,"answers":`+answers+`}`, 400)
	}
	execFixture(t, h.db, `
		INSERT INTO enhanced_study_sessions (user_id,session_type,notes) VALUES
		(7,'vocabulary_review','{"grammar_config":{}}'),
		(7,'vocabulary_review','{"reading_config":{}}'),
		(7,'kanji_study','{"flashcard_config":{"flashcard_type":"word"}}'),
		(7,'vocabulary_review','{"flashcard_config":{"flashcard_type":"word"},"seed":42}');`)
	for id := 2; id <= 5; id++ {
		code := 404
		if id == 5 {
			code = 409
		}
		testRequest(t, h, 7, "/submit", strings.Replace(submission, `"session_id":1`, fmt.Sprintf(`"session_id":%d`, id), 1), code)
	}
	history, total, err := h.getFlashcardHistory(7, 10, 0)
	if err != nil || total != 2 || len(history) != 2 {
		t.Fatalf("history contains other kinds: %d items, %+v (%v)", total, history, err)
	}
	checkCount(t, h.db, "SELECT SUM(seen_cnt) FROM progress", 0)
	checkCount(t, h.db, "SELECT COUNT(*) FROM enhanced_study_sessions WHERE ended_at IS NOT NULL", 0)
}

func TestSubmissionRollsBack(t *testing.T) {
	for _, trigger := range []string{
		"BEFORE UPDATE ON progress WHEN NEW.item_id=932",
		"BEFORE UPDATE ON enhanced_study_sessions",
	} {
		t.Run(trigger, func(t *testing.T) {
			h := newTestHandler(t)
			startReview(t, h)
			execFixture(t, h.db, "CREATE TRIGGER inject "+trigger+" BEGIN SELECT RAISE(ABORT, 'simulated failure'); END")
			testRequest(t, h, 7, "/submit", submission, 500)
			checkCount(t, h.db, "SELECT SUM(seen_cnt) FROM progress", 0)
			checkCount(t, h.db, "SELECT COUNT(*) FROM enhanced_study_sessions WHERE ended_at IS NULL AND notes -> 'result' IS NULL", 1)
			execFixture(t, h.db, "DROP TRIGGER inject")
			testRequest(t, h, 7, "/submit", submission, 200)
			checkCount(t, h.db, "SELECT SUM(seen_cnt) FROM progress", 2)
		})
	}
}

func TestConcurrentRetry(t *testing.T) {
	h := newTestHandler(t)
	startReview(t, h)
	var input FlashcardSubmission
	if err := json.Unmarshal([]byte(submission), &input); err != nil {
		t.Fatal(err)
	}
	start := make(chan struct{})
	results := make(chan string, 2)
	for range 2 {
		go func() {
			<-start
			r, err := h.submitFlashcardSession(7, input)
			if err != nil {
				results <- err.Error()
				return
			}
			data, _ := json.Marshal(r)
			results <- string(data)
		}()
	}
	close(start)
	if a, b := <-results, <-results; a != b || !strings.Contains(a, `"score":1`) {
		t.Fatalf("retries differed or failed: %s, %s", a, b)
	}
	checkCount(t, h.db, "SELECT SUM(seen_cnt) FROM progress", 2)
}

func TestEmptyReview(t *testing.T) {
	h := newTestHandler(t)
	data := testRequest(t, h, 7, "/start", wordReview, 201)
	if !strings.Contains(data, `"cards":[]`) {
		t.Fatalf("unexpected empty result: %s", data)
	}
	checkCount(t, h.db, "SELECT COUNT(*) FROM enhanced_study_sessions", 0)
}

func TestWordAndKanjiGeneration(t *testing.T) {
	h := newTestHandler(t)
	execFixture(t, h.db, `
		INSERT INTO words (id,kana,english) VALUES
			(1,'   ','invisible'), (2,'から',' , other'), (3,' ねこ ', 'kitten'),
			(4,'こねこ',' CAT, house cat'), (5,'あ','  '), (6,'　','empty');
		INSERT INTO kanji (id,character,meanings) VALUES
			(1,'東','[]'), (2,'西','["   "]'), (3,'南','[" CAT ", "house cat"]'),
			(4,' ','["empty"]'), (5,'猫','["kitten"]');
	`)
	for kind, options := range map[string]string{
		"word":  `"word_options":{"show_kana":true,"show_english":true,"ask_for_english":true}`,
		"kanji": `"kanji_options":{"show_character":true,"show_english":true,"ask_for_english":true}`,
	} {
		t.Run(kind, func(t *testing.T) {
			body := fmt.Sprintf(`{"flashcard_type":"%s","content_source":"jlpt","card_count":20,"shuffle_options":true,%s}`, kind, options)
			data := testRequest(t, h, 7, "/start", body, 201)
			var s FlashcardSession
			if err := json.Unmarshal([]byte(data), &s); err != nil || len(s.Cards) != 5 {
				t.Fatalf("expected five distinct prompts, got %s (%v)", data, err)
			}
			prompts := map[string]bool{"": true}
			input := FlashcardSubmission{SessionID: s.ID}
			for _, card := range s.Cards {
				prompt := card.Question.displayKey()
				if prompts[prompt] || card.Question.English != nil || card.Question.Meanings != nil {
					t.Fatalf("invalid or repeated prompt: %+v", card)
				}
				prompts[prompt] = true
				if len(card.Options) != 4 || card.CorrectIndex < 0 || card.CorrectIndex >= len(card.Options) ||
					!reflect.DeepEqual(card.Options[card.CorrectIndex], card.Answer) {
					t.Fatalf("bad option count or shuffled key: %+v", card)
				}
				seen := map[string]bool{"": true}
				for _, option := range card.Options {
					key := option.displayKey()
					if seen[key] {
						t.Fatalf("empty or repeated choice: %q in %s", key, data)
					}
					seen[key] = true
				}
				input.Answers = append(input.Answers, FlashcardAnswer{QuestionID: card.ID, Answer: &card.CorrectIndex})
			}
			encoded, err := json.Marshal(input)
			if err != nil {
				t.Fatal(err)
			}
			result := testRequest(t, h, 7, "/submit", string(encoded), 200)
			if !strings.Contains(result, `"score":5`) {
				t.Fatalf("unexpected result: %s", result)
			}
			checkCount(t, h.db, "SELECT COUNT(*) FROM progress WHERE correct_cnt = 1 AND item_type='"+kind+"'", 5)
		})
	}
}

func TestUnitReviewAndCompletion(t *testing.T) {
	h := newTestHandler(t)
	execFixture(t, h.db, `
		INSERT INTO units VALUES (1,3,'Pets','1'),(2,3,'Other','2');
		INSERT INTO unit_items VALUES (1,'word',417),(1,'kanji',932),(2,'word',417),(2,'word',932);
	`)
	body := `{"flashcard_type":"word","content_source":"unit","course_id":3,"unit_id":1,
		"word_options":{"show_kana":true,"ask_for_english":true},"card_count":5,"required_correct_count":1}`
	data := testRequest(t, h, 7, "/start", body, 201)
	var s FlashcardSession
	if err := json.Unmarshal([]byte(data), &s); err != nil || len(s.Cards) != 1 || s.Cards[0].ItemID != 417 {
		t.Fatalf("invalid unit deck: %s (%v)", data, err)
	}
	assertUnits := func(userID int64, completed bool) {
		t.Helper()
		data := testRequest(t, h, userID, "/courses/3/units", "", 200)
		var units []struct {
			ID        int
			Completed bool
		}
		if err := json.Unmarshal([]byte(data), &units); err != nil || len(units) != 2 ||
			units[0].ID != 1 || units[0].Completed != completed || units[1].Completed {
			t.Fatalf("unexpected units for %d: %s (%v)", userID, data, err)
		}
	}
	assertUnits(7, false)
	testRequest(t, h, 7, "/submit", `{"session_id":1,"answers":[{"card_id":1,"answer":3}]}`, 200)
	assertUnits(7, true)
	assertUnits(8, false)
}

func TestGroupOwnershipAndKanjiReview(t *testing.T) {
	h := newTestHandler(t)
	execFixture(t, h.db, `
		CREATE TABLE groups (id INTEGER PRIMARY KEY, user_id INTEGER);
		CREATE TABLE kanji_groups (kanji_id INTEGER, group_id INTEGER);
		INSERT INTO groups VALUES (1,7),(2,NULL);
		INSERT INTO kanji_groups VALUES (417,1),(54,2);
		INSERT INTO progress (user_id,item_type,item_id,next_due) VALUES
			(7,'word',417,'2000-01-01'),(7,'kanji',54,'2099-01-01'),
			(7,'kanji',23,NULL),(8,'kanji',417,'2000-01-01'),(7,'kanji',932,'2000-01-01');
	`)
	for _, tc := range []struct {
		userID int64
		source string
		wantID int64
	}{
		{7, `"content_source":"group","group_id":1`, 417},
		{8, `"content_source":"group","group_id":1`, 0},
		{8, `"content_source":"group","group_id":2`, 54},
		{7, `"content_source":"srs"`, 932},
	} {
		body := `{"flashcard_type":"kanji","card_count":4,"kanji_options":{"show_character":true,"ask_for_english":true},` + tc.source + `}`
		data := testRequest(t, h, tc.userID, "/start", body, 201)
		var s FlashcardSession
		if err := json.Unmarshal([]byte(data), &s); err != nil {
			t.Fatal(err)
		}
		if tc.wantID == 0 && len(s.Cards) != 0 || tc.wantID != 0 && (len(s.Cards) != 1 || s.Cards[0].ItemID != tc.wantID) {
			t.Fatalf("wrong cards for %+v: %s", tc, data)
		}
	}
}

func TestLegacyDeckAndMissingAnswerKey(t *testing.T) {
	h := newTestHandler(t)
	startReview(t, h)
	_, saved, err := getFlashcardSession(h.db, 1, 7)
	if err != nil {
		t.Fatal(err)
	}
	save := func() {
		t.Helper()
		notes, err := json.Marshal(saved)
		if err != nil {
			t.Fatal(err)
		}
		execFixture(t, h.db, "UPDATE enhanced_study_sessions SET notes=? WHERE id=1", string(notes))
	}
	saved.Seed = 42
	saved.Cards[0].ID = 0
	save()
	testRequest(t, h, 7, "/submit", submission, 409)
	saved.Cards[1].ID = 0
	saved.Cards[0].CorrectIndex = 12
	save()
	testRequest(t, h, 7, "/submit", submission, 409)
	checkCount(t, h.db, "SELECT SUM(seen_cnt) FROM progress", 0)
	saved.Cards[0].CorrectIndex = 3
	save()
	testRequest(t, h, 7, "/submit", submission, 200)
	checkCount(t, h.db, "SELECT SUM(seen_cnt) FROM progress", 2)
}

func TestPartOfSpeechPractice(t *testing.T) {
	h := newTestHandler(t)
	execFixture(t, h.db, `
		INSERT INTO words (id,kana,english,jlpt,part_of_speech) VALUES
			(1,'たべる','eat',5,'verb'), (2,'あかい','red',5,'adjective'), (3,'は','topic',5,'particle');
	`)
	const prefix = `{"flashcard_type":"word","content_source":"jlpt","card_count":4,"filters":{"parts_of_speech":["noun"]},"word_options":`
	for _, opts := range []string{
		`{"show_part_of_speech":true}`,
		`{"ask_for_part_of_speech":true}`,
		`{"show_part_of_speech":true,"ask_for_part_of_speech":true}`,
	} {
		testRequest(t, h, 7, "/start", prefix+opts+`}`, 400)
	}

	data := testRequest(t, h, 7, "/start", prefix+`{"show_part_of_speech":true,"ask_for_kana":true}}`, 201)
	var s FlashcardSession
	if err := json.Unmarshal([]byte(data), &s); err != nil || len(s.Cards) != 1 || s.Cards[0].Question.displayKey() != "noun" ||
		s.Cards[0].Answer.Kana == nil || !s.Config.WordOptions.ShowPartOfSpeech {
		t.Fatalf("invalid part of speech prompt: %s (%v)", data, err)
	}

	data = testRequest(t, h, 7, "/start", prefix+`{"show_part_of_speech":true,"show_kana":true,"ask_for_part_of_speech":true}}`, 201)
	var deck FlashcardSession
	if err := json.Unmarshal([]byte(data), &deck); err != nil || len(deck.Cards) != 4 || !deck.Config.WordOptions.AskForPartOfSpeech {
		t.Fatalf("invalid part of speech deck: %s (%v)", data, err)
	}
	for _, card := range deck.Cards {
		if card.Question.PartOfSpeech != nil || card.Question.Kana == nil || card.Answer.displayKey() != "noun" || len(card.Options) != 4 {
			t.Fatalf("invalid prompt or answer: %+v", card)
		}
		seen := map[string]bool{}
		for _, option := range card.Options {
			key := option.displayKey()
			if option.PartOfSpeech == nil || key == "" || seen[key] {
				t.Fatalf("invalid part of speech choices: %s", data)
			}
			seen[key] = true
		}
	}
	testRequest(t, h, 7, "/submit", `{"session_id":2,"answers":[{"card_id":1,"answer":3},{"card_id":2,"answer":3},{"card_id":3,"answer":3},{"card_id":4,"answer":3}]}`, 200)
	checkCount(t, h.db, "SELECT COUNT(*) FROM progress WHERE correct_cnt=1", 4)
}

func TestAvailableCoursesStartWithBeginnerVocabulary(t *testing.T) {
	h := newTestHandler(t)
	if err := h.db.Exec(`CREATE TABLE courses (id INTEGER PRIMARY KEY, name TEXT, level INTEGER);
 INSERT INTO courses VALUES (1,'Advanced',1), (2,'Intermediate',3), (3,'Words',5), (4,'Everyday',5)`).Error; err != nil {
		t.Fatal(err)
	}
	body := testRequest(t, h, 1, "/courses", "", 200)
	var courses []struct{ ID int }
	if err := json.Unmarshal([]byte(body), &courses); err != nil {
		t.Fatal(err)
	}
	ids := make([]int, len(courses))
	for i, c := range courses {
		ids[i] = c.ID
	}
	if !reflect.DeepEqual(ids, []int{4, 3, 2, 1}) {
		t.Fatalf("unexpected course order %s", body)
	}
}

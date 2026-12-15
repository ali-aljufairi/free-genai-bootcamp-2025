package repositories_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"

	"lang-portal/internal/handlers/kanji"
	"lang-portal/internal/handlers/words"
	"lang-portal/internal/repositories"

	"github.com/gofiber/fiber/v2"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

func libraryFixture(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	conn, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	conn.SetMaxOpenConns(1)
	t.Cleanup(func() { conn.Close() })

	err = db.Exec(`
		CREATE TABLE vocabulary_library_equivalents(canonical_id INT, duplicate_id INT);
		CREATE TABLE words (id INTEGER PRIMARY KEY, kana TEXT, kanji TEXT, romaji TEXT,
			english TEXT, part_of_speech TEXT, jlpt INT, level INT, audio_path TEXT, correct_count INT,
			embedding BLOB, raw_data TEXT);
		INSERT INTO words (id, part_of_speech, correct_count) VALUES
			(1, 'noun', 91), (2, 'verb', 92), (3, 'adverb', 93), (4, 'noun', 94);
		CREATE TABLE progress (user_id INT, item_type TEXT, item_id INT, correct_cnt INT,
			PRIMARY KEY (user_id, item_type, item_id));
		INSERT INTO progress VALUES (7, 'word', 1, 3), (7, 'word', 2, 0), (7, 'word', 3, 1),
			(8, 'word', 1, 2), (8, 'word', 2, NULL), (8, 'word', 4, 5), (7, 'kanji', 4, 8);

		CREATE TABLE kanji (id INTEGER PRIMARY KEY, heisig_en TEXT, frequency INT, character TEXT,
			meanings TEXT, detail TEXT, unicode TEXT, onyomi TEXT, kunyomi TEXT, jlpt INT,
			components TEXT, stroke_count INT, strokes_svg TEXT, audio_path TEXT);
		INSERT INTO kanji (id, heisig_en, frequency) VALUES
			(1, 'one', NULL), (2, 'two', 10), (3, 'three', 1), (4, 'four', 10);
		CREATE TABLE groups (id INTEGER PRIMARY KEY, user_id INT);
		INSERT INTO groups VALUES (10, 7), (11, 7), (12, 8), (13, NULL);
		CREATE TABLE word_groups (word_id INT, group_id INT, PRIMARY KEY (word_id, group_id));
		INSERT INTO word_groups VALUES (1, 10), (2, 10), (3, 10), (2, 11), (3, 11), (4, 11),
			(2, 12), (4, 12), (3, 13), (4, 13);
		CREATE TABLE kanji_groups (kanji_id INT, group_id INT, PRIMARY KEY (kanji_id, group_id));
		INSERT INTO kanji_groups SELECT word_id, group_id FROM word_groups;

		CREATE TABLE user_settings (user_id INTEGER PRIMARY KEY, current_jlpt_level INT);
		INSERT INTO user_settings VALUES (1, 1), (2, 2), (3, 3), (4, 4), (5, 5), (6, NULL), (7, 0);
	`).Error
	if err != nil {
		t.Fatal(err)
	}
	return db
}

func libraryApp(db *gorm.DB, userID int64) *fiber.App {
	app := fiber.New()
	if userID > 0 {
		app.Use(func(c *fiber.Ctx) error {
			c.Locals("user_id", userID)
			return c.Next()
		})
	}
	wh := words.NewWordsHandler(repositories.NewWordsStore(db))
	app.Get("/words", wh.GetWords)
	app.Get("/words/search", wh.SearchWords)
	app.Get("/kanji", kanji.NewKanjiHandler(repositories.NewKanjiStore(db)).SearchKanji)
	return app
}

func checkLibraryPage(t *testing.T, app *fiber.App, path string, total int, ids, counts []int) {
	t.Helper()
	resp, err := app.Test(httptest.NewRequest(http.MethodGet, path, nil))
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("%s returned %d", path, resp.StatusCode)
	}
	var page struct {
		Total int `json:"total"`
		Items []struct {
			ID           int `json:"id"`
			CorrectCount int `json:"correct_count"`
		} `json:"items"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&page); err != nil {
		t.Fatal(err)
	}
	var gotIDs, gotCounts []int
	for _, item := range page.Items {
		gotIDs = append(gotIDs, item.ID)
		gotCounts = append(gotCounts, item.CorrectCount)
	}
	if page.Total != total || !slices.Equal(gotIDs, ids) || page.Items == nil {
		t.Errorf("%s got total %d and IDs %v, want %d and %v", path, page.Total, gotIDs, total, ids)
	}
	if counts != nil && !slices.Equal(gotCounts, counts) {
		t.Errorf("%s got correct counts %v, want %v", path, gotCounts, counts)
	}
}

func TestLibraryGroupMembership(t *testing.T) {
	db := libraryFixture(t)
	first, second := libraryApp(db, 7), libraryApp(db, 8)
	for _, path := range []string{"/words/search", "/kanji"} {
		t.Run(path[1:], func(t *testing.T) {
			checkLibraryPage(t, first, path+"?group_id=10", 3, []int{1, 2, 3}, nil)
			checkLibraryPage(t, first, path+"?group_id=10,%2011,10", 2, []int{2, 3}, nil)
			checkLibraryPage(t, first, path+"?group_id=10,11&offset=1&limit=1", 2, []int{3}, nil)
			checkLibraryPage(t, first, path+"?group_id=13", 2, []int{3, 4}, nil)
			checkLibraryPage(t, first, path+"?group_id=10,13", 1, []int{3}, nil)
			checkLibraryPage(t, first, path+"?group_id=12&user_id=8", 0, nil, nil)
			checkLibraryPage(t, first, path+"?group_id=10,12", 0, nil, nil)
			checkLibraryPage(t, first, path+"?group_id=12,13", 0, nil, nil)
			checkLibraryPage(t, first, path+"?group_id=10,99", 0, nil, nil)
			checkLibraryPage(t, second, path+"?group_id=12", 2, []int{2, 4}, nil)
		})
	}
}

func TestLibraryMembershipQueryPerPage(t *testing.T) {
	db := libraryFixture(t)
	app := libraryApp(db, 7)
	queries := 0
	err := db.Callback().Query().Before("gorm:query").Register("count_memberships", func(tx *gorm.DB) {
		if tx.Statement.Table == "word_groups" || tx.Statement.Table == "kanji_groups" {
			queries++
		}
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{"/words/search", "/kanji"} {
		queries = 0
		checkLibraryPage(t, app, path, 4, []int{1, 2, 3, 4}, nil)
		if queries != 1 {
			t.Errorf("%s made %d membership queries for four items, want one", path, queries)
		}
		queries = 0
		checkLibraryPage(t, app, path+"?offset=4", 4, nil, nil)
		if queries != 0 {
			t.Errorf("%s made %d membership queries for an empty page", path, queries)
		}
	}
}

func TestWordProgressAndPartsOfSpeech(t *testing.T) {
	db := libraryFixture(t)
	app := libraryApp(db, 7)
	checkLibraryPage(t, app, "/words", 4, []int{1, 2, 3, 4}, []int{3, 0, 1, 0})
	checkLibraryPage(t, app, "/words/search?correct_count=0", 2, []int{2, 4}, []int{0, 0})
	checkLibraryPage(t, app, "/words/search?correct_count=1", 2, []int{1, 3}, []int{3, 1})
	checkLibraryPage(t, app, "/words/search?part_of_speech=noun,%20verb&limit=2", 3, []int{1, 2}, []int{3, 0})
	checkLibraryPage(t, app, "/words/search?part_of_speech=noun", 2, []int{1, 4}, []int{3, 0})
	checkLibraryPage(t, app, "/words/search?part_of_speech=verb,adverb&group_id=10,11&correct_count=0", 1, []int{2}, []int{0})
	second := libraryApp(db, 8)
	checkLibraryPage(t, second, "/words/search?correct_count=1&user_id=7", 2, []int{1, 4}, []int{2, 5})
	checkLibraryPage(t, second, "/words/search?correct_count=0", 2, []int{2, 3}, []int{0, 0})
}

func TestKanjiFrequencyOrder(t *testing.T) {
	app := libraryApp(libraryFixture(t), 7)
	checkLibraryPage(t, app, "/kanji?sort_by=frequency&pageSize=2&page=1", 4, []int{3, 2}, nil)
	checkLibraryPage(t, app, "/kanji?sort_by=frequency&pageSize=2&page=2", 4, []int{4, 1}, nil)
	checkLibraryPage(t, app, "/kanji?sort_by=frequency&group_id=10,11&limit=1", 2, []int{3}, nil)
	checkLibraryPage(t, app, "/kanji?sort_by=frequency&page=2", 4, nil, nil)
	checkLibraryPage(t, app, "/kanji?sort_by=default", 4, []int{1, 2, 3, 4}, nil)
}

func TestLibraryInvalidRequests(t *testing.T) {
	db := libraryFixture(t)
	app, anonymous := libraryApp(db, 7), libraryApp(db, 0)
	check := func(app *fiber.App, path string, want int) {
		t.Helper()
		resp, err := app.Test(httptest.NewRequest(http.MethodGet, path, nil))
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		if resp.StatusCode != want {
			t.Errorf("%s got %d, want %d", path, resp.StatusCode, want)
		}
	}
	for _, path := range []string{"/words/search", "/kanji"} {
		check(anonymous, path+"?group_id=10&user_id=7", http.StatusUnauthorized)
		for _, ids := range []string{"", "10,abc", "0", "-1", "10,", "2147483648"} {
			check(app, path+"?group_id="+ids, http.StatusBadRequest)
		}
	}
	check(anonymous, "/words", http.StatusUnauthorized)
	check(app, "/words/search?correct_count=", http.StatusBadRequest)
	check(app, "/words/search?correct_count=2", http.StatusBadRequest)
	check(app, "/words/search?correct_count=abc", http.StatusBadRequest)
	check(app, "/words/search?part_of_speech=noun,unknown", http.StatusBadRequest)
	check(app, "/kanji?sort_by=frequency%20DESC", http.StatusBadRequest)
}

func TestGetGrammarLevelsForUser(t *testing.T) {
	store := repositories.NewGrammarStore(libraryFixture(t))
	for userID, want := range map[int64][]string{
		1: {"N5", "N4", "N3", "N2", "N1"},
		2: {"N5", "N4", "N3", "N2"},
		3: {"N5", "N4", "N3"},
		4: {"N5", "N4"},
		5: {"N5"},
		6: {"N5"},
		7: {"N5"},
		8: {"N5"},
	} {
		got, err := store.GetGrammarLevelsForUser(userID)
		if err != nil || !slices.Equal(got, want) {
			t.Errorf("user %d got %v, %v, want %v", userID, got, err, want)
		}
	}
}

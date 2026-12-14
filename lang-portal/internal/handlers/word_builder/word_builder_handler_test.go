package word_builder

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http/httptest"
	"testing"

	"lang-portal/internal/testdb"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

func TestBoardUsesCompletePairsInSparseLevels(t *testing.T) {
	neighbors := map[int64][]int64{1: {2}, 2: {1, 3}, 3: {2}, 4: {5}, 5: {4}, 6: {7}, 7: {6}}
	if _, err := connectedBoard([]int64{1, 4}, neighbors); !errors.Is(err, errNoBoard) {
		t.Fatalf("wanted no board from five tiles, got %v", err)
	}
	ids, err := connectedBoard([]int64{1, 4, 6}, neighbors)
	if err != nil || len(ids) != 6 {
		t.Fatalf("board %v: %v", ids, err)
	}
	tiles := map[int64]bool{}
	for _, id := range ids {
		tiles[id] = true
	}
	if len(tiles) != 6 || !tiles[2] || !tiles[4] || !tiles[5] || !tiles[6] || !tiles[7] {
		t.Fatalf("incomplete pairs: %v", ids)
	}
}

const sessionTable = `
	CREATE TEMP TABLE learning_activities (
		id bigserial PRIMARY KEY, user_id bigint NOT NULL, activity_type text NOT NULL, content_type text NOT NULL,
		jlpt_level integer, item_ids bigint[], item_count integer NOT NULL, correct_count integer NOT NULL,
		total_time_seconds integer NOT NULL, started_at timestamptz NOT NULL, completed_at timestamptz, config jsonb
	);
`

func TestWordBuilderSession(t *testing.T) {
	db := testdb.Open(t, sessionTable+`
		CREATE TEMP TABLE kanji(id integer PRIMARY KEY, character text, jlpt integer, onyomi text, kunyomi text, meanings jsonb, detail text, heisig_en text);
		INSERT INTO kanji(id,character,jlpt) SELECT i,substr('天気空青海山学校生大人年',i,1),5 FROM generate_series(1,12) i;
		CREATE TEMP TABLE words(id integer PRIMARY KEY, kanji text, kana text, english text, jlpt integer);
		INSERT INTO words VALUES
			(1,'天気','てんき','weather',5),(2,'空気','くうき','air',5),(3,'青空','あおぞら','blue sky',5),
			(4,'青山','あおやま','green mountain',5),(5,'青海','おうみ','blue sea',4),
			(6,'学校','がっこう','school',5),(7,'学生','がくせい','student',5),(8,'大学','だいがく','university',5),
			(9,'大人','おとな','adult',5),(10,'学年','がくねん','school year',4),(11,'大学生','だいがくせい','college student',4),
			(12,'山','やま','mountain',5),(13,'大気','たいき','atmosphere',1);
		CREATE TEMP TABLE item_relations AS
			SELECT w.id AS from_id, 'word'::text AS from_type, 'USES_KANJI'::text AS rel_type, k.id AS to_id, 'kanji'::text AS to_type
			FROM words w JOIN kanji k ON strpos(w.kanji,k.character)>0;
		CREATE TEMP TABLE kanji_adjacency_map AS
			SELECT DISTINCT ir.from_id AS word_id,k.id AS kanji_id,k.jlpt AS kanji_jlpt
			FROM item_relations ir JOIN kanji k ON k.id=ir.to_id JOIN words w ON w.id=ir.from_id
			WHERE length(w.kanji) BETWEEN 2 AND 4;
	`)
	testSession(t, db, 5)
}

func testSession(t *testing.T, db *gorm.DB, level int) {
	t.Helper()
	handler := NewWordBuilderHandler(db)
	app := fiber.New()
	learner := int64(11)
	app.Use(func(c *fiber.Ctx) error { c.Locals("user_id", learner); return c.Next() })
	app.Post("/start", handler.StartSession)
	app.Post("/refresh", handler.RefreshKanji)
	app.Post("/submit", handler.SubmitResults)
	post := func(path string, body any, want int, result any) {
		t.Helper()
		data, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest("POST", path, bytes.NewReader(data))
		req.Header.Set("Content-Type", "application/json")
		response, err := app.Test(req, 5000)
		if err != nil {
			t.Fatal(err)
		}
		defer response.Body.Close()
		if response.StatusCode != want {
			body, _ := io.ReadAll(response.Body)
			t.Fatalf("%s returned %d, want %d: %s", path, response.StatusCode, want, body)
		}
		if result != nil {
			if err := json.NewDecoder(response.Body).Decode(result); err != nil {
				t.Fatal(err)
			}
		}
	}
	seen := map[int64]bool{}
	check := func(tiles []KanjiData, words []ValidWord) {
		t.Helper()
		if len(tiles) != boardSize || len(words) < 3 {
			t.Fatalf("incomplete board: %+v, %+v", tiles, words)
		}
		used := map[int64]bool{}
		for _, word := range words {
			if len([]rune(word.Kanji)) < 2 || len([]rune(word.Kanji)) > 4 {
				t.Fatalf("not playable: %+v", word)
			}
			for _, id := range word.KanjiIDs {
				used[id] = true
			}
		}
		for _, tile := range tiles {
			if seen[tile.ID] || !used[tile.ID] {
				t.Fatalf("repeated or unused tile: %+v", tile)
			}
			seen[tile.ID] = true
		}
	}
	var first StartSessionResponse
	post("/start", StartSessionRequest{JLPTLevel: level, TimeLimit: 180}, 200, &first)
	check(first.Kanji, first.ValidWords)
	refresh := RefreshRequest{SessionID: first.SessionID, JLPTLevel: level}
	learner = 12
	post("/refresh", refresh, 404, nil)
	learner = 11
	var next RefreshResponse
	post("/refresh", refresh, 200, &next)
	check(next.Kanji, next.ValidWords)
	save := SubmitRequest{SessionID: first.SessionID, TotalAttempts: 4, TimeSpent: 90, RefreshCount: 1, FormedWords: []string{"invalid"}}
	post("/submit", save, 400, nil)
	save.FormedWords = []string{first.ValidWords[0].Kanji, first.ValidWords[0].Kanji}
	post("/submit", save, 400, nil)
	save.FormedWords[1] = next.ValidWords[0].Kanji
	learner = 12
	post("/submit", save, 404, nil)
	learner = 11
	var score SubmitResponse
	post("/submit", save, 200, &score)
	if score.WordsFormed != 2 || score.Accuracy != 50 {
		t.Fatalf("bad score: %+v", score)
	}
	post("/submit", save, 200, &score)
	save.TotalAttempts++
	post("/submit", save, 409, nil)
	post("/refresh", refresh, 409, nil)
	post("/start", StartSessionRequest{JLPTLevel: level, TimeLimit: 180}, 200, &first)
	refresh.SessionID = first.SessionID
	post("/refresh", refresh, 200, nil)
	stale := SubmitRequest{SessionID: first.SessionID, TotalAttempts: 1, FormedWords: []string{first.ValidWords[0].Kanji}, TimeSpent: 75}
	post("/submit", stale, 200, &score)
	post("/submit", stale, 200, &score)
	var saved LearningActivity
	if err := db.First(&saved, first.SessionID).Error; err != nil || saved.Config.RefreshCount != 1 || saved.CorrectCount != 1 {
		t.Fatalf("bad persisted save after a lost refresh response: %+v, %v", saved, err)
	}
}

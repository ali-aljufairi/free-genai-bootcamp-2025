package server

import (
	"crypto/rand"
	"encoding/json"
	"os"
	"strings"
	"testing"

	"lang-portal/internal/testdb"

	"github.com/golang-jwt/jwt/v5"
	"github.com/pressly/goose/v3"
)

func TestMochiRewards(t *testing.T) {
	schema := "mochi_" + strings.ToLower(rand.Text())
	db := testdb.Open(t, "CREATE SCHEMA "+schema+"; SET search_path = "+schema+", pg_catalog;")
	t.Cleanup(func() {
		if err := db.Exec("DROP SCHEMA " + schema + " CASCADE").Error; err != nil {
			t.Error(err)
		}
	})
	exec := func(query string) {
		t.Helper()
		if err := db.Exec(query).Error; err != nil {
			t.Fatal(err)
		}
	}
	exec(`
		CREATE TABLE users(id BIGINT PRIMARY KEY, clerk_id TEXT UNIQUE);
		INSERT INTO users VALUES (11,'user_one'), (22,'user_two');
		CREATE TABLE enhanced_study_sessions (
			id BIGSERIAL PRIMARY KEY, user_id BIGINT, session_type TEXT, notes JSONB,
			started_at TIMESTAMPTZ DEFAULT now(), ended_at TIMESTAMPTZ, duration_minutes INT,
			total_correct INT DEFAULT 0, total_incorrect INT DEFAULT 0,
			vocabulary_reviewed INT, kanji_reviewed INT, jlpt_questions_attempted INT
		);
		CREATE TABLE learning_activities (
			id BIGINT PRIMARY KEY, user_id BIGINT, activity_type TEXT DEFAULT 'word_builder', content_type TEXT DEFAULT 'kanji',
			item_ids BIGINT[] DEFAULT '{1,2,3,4}', item_count INT, correct_count INT, total_time_seconds INT,
			completed_at TIMESTAMPTZ, config JSONB
		);
		CREATE TABLE progress (user_id BIGINT, item_type TEXT, item_id INT, correct BOOLEAN);
		CREATE FUNCTION update_srs_progress(BIGINT,TEXT,INT,BOOLEAN) RETURNS VOID LANGUAGE sql AS
			$$ INSERT INTO progress VALUES ($1,$2,$3,$4) $$;
		CREATE TABLE units (id INT PRIMARY KEY, course_id INT);
		INSERT INTO units VALUES(1,3);
		CREATE TABLE unit_items (unit_id INT, item_type TEXT, item_id INT);
		INSERT INTO unit_items SELECT 1,'word',id FROM generate_series(1,4) AS id;
		CREATE TABLE word_practice_senses (headword TEXT, preference INT, kana TEXT, romaji TEXT, english TEXT, part_of_speech TEXT);
		CREATE TABLE words (id INT PRIMARY KEY, kana TEXT, kanji TEXT, romaji TEXT, english TEXT, part_of_speech TEXT, jlpt INT, audio_path TEXT);
		INSERT INTO words(id,kana,english) VALUES(1,'ねこ','cat'),(2,'いぬ','dog'),(3,'とり','bird'),(4,'そら','sky');
		INSERT INTO enhanced_study_sessions (user_id,session_type,ended_at,total_correct,total_incorrect,notes)
		SELECT 22,'vocabulary_review',now(),1,0,
			jsonb_build_object('seed',n,'card_count',1,'flashcard_config','{"flashcard_type":"word"}'::jsonb)
		FROM generate_series(1,46) n;
		INSERT INTO enhanced_study_sessions (user_id,session_type,ended_at,total_correct,total_incorrect,notes) VALUES
			(22,'vocabulary_review',now(),1,0,'{"seed":1,"grammar_config":{},"question_count":1}'),
			(22,'vocabulary_review',now(),0,1,'{"seed":2,"reading_config":{},"question_count":1}'),
			(22,'kanji_study',now(),0,1,'{"seed":3,"flashcard_config":{"flashcard_type":"kanji"},"card_count":1}'),
			(11,'speech',now(),99,0,'{"seed":7,"question_count":99,"grammar_config":{}}'),
			(11,'mixed',now(),100,0,'{"points":99999}'),
			(11,'vocabulary_review',NULL,99,0,'{"seed":4,"question_count":99,"grammar_config":{}}'),
			(11,'vocabulary_review',now(),100,0,'{"seed":8,"question_count":1,"grammar_config":{}}'),
			(11,'jlpt_practice',now(),1,0,'{"question_count":1,"reading_config":{},"result":{"session_id":400,"total":1,"correct_count":1,"wrong_count":0,"results":[{}]}}');
		INSERT INTO enhanced_study_sessions (id,user_id,session_type,ended_at,total_correct,total_incorrect,notes) VALUES
			(101,11,'jlpt_practice',now(),2,0,'{"question_count":2,"grammar_config":{},"result":{
				"session_id":101,"total":2,"correct_count":2,"wrong_count":0,
				"results":[{"item_id":34,"is_correct":true},{"item_id":34,"is_correct":true}]}}'),
			(102,11,'jlpt_practice',now(),1,0,'{"question_count":1,"grammar_config":{},"result":{
				"session_id":102,"total":1,"correct_count":1,"wrong_count":0,"results":[{"item_id":34,"is_correct":false}]}}');
		INSERT INTO learning_activities (id,user_id,completed_at,item_count,correct_count,config) VALUES
			(1,22,now(),1,1,'{"playable_words":["日本"],"formed_words":["日本"]}'),
			(2,11,now(),2,2,'{"playable_words":["日本"],"formed_words":["日本","日本"]}'),
			(3,11,now(),1,1,'{"playable_words":["日本"],"formed_words":["空港"]}'),
			(4,11,now(),100,100,'{"formed_words":["日本"]}'),
			(5,22,NULL,0,0,'{"time_limit":60,"playable_words":["日本","空港"]}');
	`)
	pool, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	provider, err := goose.NewProvider(goose.DialectPostgres, pool, os.DirFS("../database/migrations"))
	if err != nil {
		t.Fatal(err)
	}
	migrate := func(up bool) {
		t.Helper()
		if _, err := provider.ApplyVersion(t.Context(), 40, up); err != nil {
			t.Fatal(err)
		}
	}
	migrate(true)
	f := signedAccessFixture(t, db)
	free := f.bearer(t, "user_one", jwt.MapClaims{"pla": "u:free"})
	paid := f.bearer(t, "user_two", jwt.MapClaims{"pla": "u:pro"})
	const path = "/mochi"
	check := func(token, method string, points int, head, neck string) {
		t.Helper()
		body := ""
		if method == "PUT" {
			body = `{"headwear":"` + head + `","neckwear":"` + neck + `"}`
		}
		reply := f.request(t, token, method, path, body, 200)
		var data struct {
			Points             int
			Headwear, Neckwear string
			Items              []struct {
				ID, Slot string
				Points   int
			}
		}
		if err := json.Unmarshal(reply, &data); err != nil || data.Points != points || data.Headwear != head || data.Neckwear != neck {
			t.Fatalf("wanted %d %s %s, got %s (%v)", points, head, neck, reply, err)
		}
		want := map[string]int{"headwear/sakura": 0, "headwear/captain": 20, "headwear/crown": 100, "neckwear/bow": 5, "neckwear/scarf": 40, "neckwear/headphones": 70}
		for _, item := range data.Items {
			key := item.Slot + "/" + item.ID
			if n, exists := want[key]; !exists || n != item.Points {
				t.Fatalf("unexpected catalog: %s", reply)
			}
			delete(want, key)
		}
		if len(want) > 0 {
			t.Fatalf("missing items: %v", want)
		}
	}
	for _, method := range []string{"GET", "PUT"} {
		f.request(t, "", method, path, "", 401)
	}
	check(free, "GET", 0, "none", "none")
	check(paid, "GET", 98, "none", "none")
	check(free, "PUT", 0, "sakura", "none")
	for _, body := range []string{`{}`, `{"headwear":"captain"}`, `{"headwear":"bow","neckwear":"none"}`, `{"headwear":"none","neckwear":"unknown"}`,
		`{"headwear":"sakura","neckwear":"none","points":100}`, `{"headwear":"none","neckwear":"none","user_id":22}`, `{"headwear":"none","neckwear":"none"} {}`} {
		f.request(t, free, "PUT", path, body, 400)
	}
	f.request(t, free, "PUT", path, `{"headwear":"none","neckwear":"bow"}`, 403)
	check(free, "GET", 0, "sakura", "none")
	check(paid, "PUT", 98, "captain", "headphones")
	f.request(t, paid, "PUT", path, `{"headwear":"crown","neckwear":"scarf"}`, 403)
	check(paid, "GET", 98, "captain", "headphones")

	course := f.request(t, free, "POST", "/flashcards/start", `{"flashcard_type":"word","content_source":"unit","course_id":3,"unit_id":1,
		"word_options":{"show_kana":true,"ask_for_english":true},"card_count":3,"points":1000}`, 201)
	var deck struct{ ID int64 }
	if err := json.Unmarshal(course, &deck); err != nil || deck.ID == 0 {
		t.Fatalf("invalid deck: %s", course)
	}
	check(free, "GET", 0, "sakura", "none")
	answers, err := json.Marshal(map[string]any{"session_id": deck.ID, "user_id": 22, "total_correct": 100, "score": 100, "answers": []map[string]int{
		{"card_id": 1, "answer": 3}, {"card_id": 2, "answer": 3}, {"card_id": 3, "answer": 0},
	}})
	if err != nil {
		t.Fatal(err)
	}
	f.request(t, paid, "POST", "/flashcards/submit", string(answers), 404)
	for range 2 {
		f.request(t, free, "POST", "/flashcards/submit", string(answers), 200)
		check(free, "PUT", 5, "sakura", "bow")
	}
	f.request(t, free, "POST", "/flashcards/submit", strings.Replace(string(answers), `"answer":0`, `"answer":3`, 1), 409)
	check(free, "GET", 5, "sakura", "bow")
	exec(`
		INSERT INTO enhanced_study_sessions(id,user_id,session_type,notes) VALUES
			(201,22,'jlpt_practice','{"kind":"grammar","grammar_config":{},"question_count":1,
				"questions":[{"id":44,"answers":["a","b"],"correct_index":1}]}'),
			(202,22,'jlpt_practice','{"kind":"reading","reading_config":{},"question_count":1,
				"questions":[{"id":44,"answers":["a","b"],"correct_index":0}]}');
	`)
	for range 2 {
		f.request(t, paid, "POST", "/grammar/submit", `{"session_id":201,"answers":[{"question_id":44,"answer":1}]}`, 200)
	}
	check(paid, "PUT", 100, "crown", "scarf")
	f.request(t, paid, "POST", "/reading/submit", `{"session_id":202,"answers":[{"question_id":44,"answer":1}],"total_correct":999}`, 200)
	check(paid, "GET", 101, "crown", "scarf")
	f.request(t, paid, "POST", "/word-builder/submit", `{"session_id":5,"formed_words":["日本","日本"],"total_attempts":2}`, 400)
	for range 2 {
		f.request(t, paid, "POST", "/word-builder/submit", `{"session_id":5,"formed_words":["日本","空港"],"total_attempts":999,"points":999}`, 200)
	}
	check(paid, "GET", 105, "crown", "scarf")
	migrate(false)
	migrate(true)
	check(paid, "GET", 105, "crown", "scarf")
	exec(`DELETE FROM progress; DELETE FROM enhanced_study_sessions; DELETE FROM learning_activities;`)
	check(free, "GET", 5, "sakura", "bow")
	check(paid, "GET", 105, "crown", "scarf")
	check(paid, "PUT", 105, "none", "none")
}

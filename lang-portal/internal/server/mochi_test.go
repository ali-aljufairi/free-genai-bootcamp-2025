package server

import (
	"crypto/rand"
	"encoding/json"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"testing"

	"lang-portal/internal/testdb"

	"github.com/golang-jwt/jwt/v5"
	"github.com/pressly/goose/v3"
	"gorm.io/gorm"
)

type mochiFixture struct {
	db      *gorm.DB
	schema  string
	migrate func(int64, bool)
	exec    func(string)
}

func newMochiFixture(t *testing.T) mochiFixture {
	t.Helper()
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
	migrate := func(version int64, up bool) {
		t.Helper()
		if _, err := provider.ApplyVersion(t.Context(), version, up); err != nil {
			t.Fatal(err)
		}
	}
	migrate(40, true)
	exec(`INSERT INTO mochi_outfits(user_id,headwear,neckwear) VALUES(22,'captain','headphones')`)
	migrate(42, true)
	migrate(44, true)
	return mochiFixture{db, schema, migrate, exec}
}

func verifyMochi(t *testing.T, reply []byte, points, lifetime int, head, neck, friend string, purchased ...string) {
	t.Helper()
	var data struct {
		Points                     int
		Lifetime                   int `json:"lifetime_points"`
		Headwear, Neckwear, Friend string
		Items                      []struct {
			ID, Slot, Kind string
			Points         int
			Owned          *bool
		}
	}
	if err := json.Unmarshal(reply, &data); err != nil || data.Points != points || data.Lifetime != lifetime ||
		data.Headwear != head || data.Neckwear != neck || data.Friend != friend {
		t.Fatalf("wanted %d of %d points and %s %s %s, got %s (%v)", points, lifetime, head, neck, friend, reply, err)
	}
	want := map[string]int{
		"milestone/headwear/sakura": 0, "milestone/headwear/captain": 20, "milestone/headwear/crown": 100,
		"milestone/neckwear/bow": 5, "milestone/neckwear/scarf": 40, "milestone/neckwear/headphones": 70,
		"shop/headwear/sprout": 12, "shop/headwear/riceball": 25, "shop/headwear/beret": 45, "shop/headwear/chef": 60,
		"shop/headwear/frog": 85, "shop/headwear/straw": 110, "shop/headwear/wizard": 180, "shop/headwear/fox": 250,
		"shop/neckwear/bandana": 15, "shop/neckwear/sailor": 35, "shop/neckwear/camera": 65,
		"shop/neckwear/lucky": 95, "shop/neckwear/cape": 145, "shop/neckwear/wings": 220,
		"shop/friend/chick": 30, "shop/friend/teru": 55, "shop/friend/fish": 80,
		"shop/friend/bunny": 125, "shop/friend/firefly": 170, "shop/friend/dragon": 320,
		"shop/scene/fuji": 25, "shop/scene/sakura_river": 55, "shop/scene/bamboo": 80,
		"shop/scene/lanterns": 115, "shop/scene/seaside": 155, "shop/scene/star_festival": 220,
	}
	for _, item := range data.Items {
		key := item.Kind + "/" + item.Slot + "/" + item.ID
		owned := slices.Contains(purchased, item.ID) || item.Kind == "milestone" && lifetime >= item.Points
		if price, ok := want[key]; !ok || price != item.Points || item.Owned == nil || *item.Owned != owned {
			t.Fatalf("unexpected %s, expected price %d and ownership %v, got %s", key, price, owned, reply)
		}
		delete(want, key)
	}
	if len(want) > 0 {
		t.Fatalf("missing items: %v", want)
	}
}

func TestMochiRewards(t *testing.T) {
	store := newMochiFixture(t)
	f := signedAccessFixture(t, store.db)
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
		verifyMochi(t, reply, points, points, head, neck, "none")
	}
	for _, method := range []string{"GET", "PUT"} {
		f.request(t, "", method, path, "", 401)
	}
	check(free, "GET", 0, "none", "none")
	check(paid, "GET", 98, "captain", "headphones")
	t.Log("Migration retained 98 historical points, the existing outfit and all unlocked milestones")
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
		check(free, "GET", 2, "sakura", "none")
	}
	f.request(t, free, "POST", "/flashcards/submit", strings.Replace(string(answers), `"answer":0`, `"answer":3`, 1), 409)
	check(free, "GET", 2, "sakura", "none")
	t.Log("Two correct flashcards and one miss earned 2 points, including after a retry")
	store.exec(`
		INSERT INTO enhanced_study_sessions(id,user_id,session_type,notes) VALUES
			(201,22,'jlpt_practice','{"kind":"grammar","grammar_config":{},"question_count":1,
				"questions":[{"id":44,"answers":["a","b"],"correct_index":1}]}'),
			(202,22,'jlpt_practice','{"kind":"reading","reading_config":{},"question_count":1,
				"questions":[{"id":44,"answers":["a","b"],"correct_index":0}]}');
	`)
	for range 2 {
		f.request(t, paid, "POST", "/grammar/submit", `{"session_id":201,"answers":[{"question_id":44,"answer":1}]}`, 200)
	}
	check(paid, "GET", 99, "captain", "headphones")
	f.request(t, paid, "POST", "/reading/submit", `{"session_id":202,"answers":[{"question_id":44,"answer":1}],"total_correct":999}`, 200)
	check(paid, "GET", 99, "captain", "headphones")
	t.Log("One correct grammar answer earned 1 point and a wrong reading answer earned zero")
	f.request(t, paid, "POST", "/word-builder/submit", `{"session_id":5,"formed_words":["日本","日本"],"total_attempts":2}`, 400)
	for range 2 {
		f.request(t, paid, "POST", "/word-builder/submit", `{"session_id":5,"formed_words":["日本","空港"],"total_attempts":999,"points":999}`, 200)
	}
	check(paid, "PUT", 101, "crown", "scarf")
	t.Log("Two valid Word Builder words earned 2 points once and unlocked the crown")
	store.exec(`DELETE FROM progress; DELETE FROM enhanced_study_sessions; DELETE FROM learning_activities;`)
	check(free, "GET", 2, "sakura", "none")
	check(paid, "GET", 101, "crown", "scarf")
	check(paid, "PUT", 101, "none", "none")
}

func TestMochiShop(t *testing.T) {
	store := newMochiFixture(t)
	f := signedAccessFixture(t, store.db)
	free := f.bearer(t, "user_one", jwt.MapClaims{"pla": "u:free"})
	other := f.bearer(t, "user_two", jwt.MapClaims{"pla": "u:free"})
	const path = "/mochi/purchase"
	f.request(t, "", "POST", path, `{"item_id":"chick"}`, 401)
	for _, body := range []string{`{}`, `{"item_id":"none"}`, `{"item_id":"crown"}`, `{"item_id":"fake"}`,
		`{"item_id":"chick","user_id":22}`, `{"item_id":"chick","points":0}`, `{"item_id":"chick"} {}`} {
		f.request(t, free, "POST", path, body, 400)
	}
	f.request(t, free, "POST", path, `{"item_id":"chick"}`, 409)
	f.request(t, other, "PUT", "/mochi", `{"headwear":"none","neckwear":"none","friend":"chick"}`, 403)
	f.request(t, other, "PUT", "/mochi", `{"headwear":"none","neckwear":"none","friend":"sakura"}`, 400)
	verifyMochi(t, f.request(t, other, "POST", path, `{"item_id":"chick"}`, 200), 68, 98, "captain", "headphones", "none", "chick")
	verifyMochi(t, f.request(t, other, "POST", path, `{"item_id":"camera"}`, 200), 3, 98, "captain", "headphones", "none", "chick", "camera")
	verifyMochi(t, f.request(t, other, "POST", path, `{"item_id":"chick"}`, 200), 3, 98, "captain", "headphones", "none", "chick", "camera")
	f.request(t, other, "POST", path, `{"item_id":"sprout"}`, 409)
	verifyMochi(t, f.request(t, other, "PUT", "/mochi", `{"headwear":"captain","neckwear":"camera","friend":"chick"}`, 200), 3, 98, "captain", "camera", "chick", "chick", "camera")
	verifyMochi(t, f.request(t, other, "PUT", "/mochi", `{"headwear":"captain","neckwear":"headphones"}`, 200), 3, 98, "captain", "headphones", "chick", "chick", "camera")
	f.request(t, free, "PUT", "/mochi", `{"headwear":"none","neckwear":"camera","friend":"chick"}`, 403)
	verifyMochi(t, f.request(t, free, "GET", "/mochi", "", 200), 0, 0, "none", "none", "none")
	t.Log("A free learner bought two items for 95 points, retained all milestones at 3 points, and could equip them separately. The other account owned neither.")
	store.migrate(42, false)
	store.migrate(42, true)
	verifyMochi(t, f.request(t, other, "GET", "/mochi", "", 200), 3, 98, "captain", "headphones", "chick", "chick", "camera")
	verifyMochi(t, f.request(t, other, "PUT", "/mochi", `{"headwear":"none","neckwear":"none","friend":"none"}`, 200), 3, 98, "none", "none", "none", "chick", "camera")
	t.Log("Migration rollback and reapplication preserved both purchases, the outfit and the balance")
}

func verifyScene(t *testing.T, reply []byte, expected string) {
	t.Helper()
	var data struct{ Scene string }
	if err := json.Unmarshal(reply, &data); err != nil || data.Scene != expected {
		t.Fatalf("expected scene %q, got %q (%v)", expected, data.Scene, err)
	}
}

func TestMochiScenes(t *testing.T) {
	store := newMochiFixture(t)
	f := signedAccessFixture(t, store.db)
	owner := f.bearer(t, "user_two", nil)
	other := f.bearer(t, "user_one", nil)
	const outfit = `{"headwear":"captain","neckwear":"headphones","friend":"chick","scene":"fuji"}`
	const purchase = "/mochi/purchase"
	verifyScene(t, f.request(t, owner, "GET", "/mochi", "", 200), "none")
	f.request(t, owner, "PUT", "/mochi", `{"headwear":"none","neckwear":"none","scene":"chick"}`, 400)
	f.request(t, owner, "PUT", "/mochi", `{"headwear":"none","neckwear":"none","scene":"fuji"}`, 403)
	f.request(t, owner, "POST", purchase, `{"item_id":"chick"}`, 200)
	for range 2 {
		reply := f.request(t, owner, "POST", purchase, `{"item_id":"fuji"}`, 200)
		verifyMochi(t, reply, 43, 98, "captain", "headphones", "none", "chick", "fuji")
		verifyScene(t, reply, "none")
	}
	verifyScene(t, f.request(t, owner, "PUT", "/mochi", outfit, 200), "fuji")
	verifyScene(t, f.request(t, owner, "PUT", "/mochi", `{"headwear":"captain","neckwear":"headphones"}`, 200), "fuji")
	reply := f.request(t, owner, "GET", "/mochi", "", 200)
	verifyMochi(t, reply, 43, 98, "captain", "headphones", "chick", "chick", "fuji")
	verifyScene(t, reply, "fuji")
	f.request(t, other, "PUT", "/mochi", `{"headwear":"none","neckwear":"none","scene":"fuji"}`, 403)
	verifyScene(t, f.request(t, other, "GET", "/mochi", "", 200), "none")
	verifyScene(t, f.request(t, owner, "PUT", "/mochi", `{"headwear":"captain","neckwear":"headphones","scene":"none"}`, 200), "none")
	store.migrate(44, false)
	store.migrate(44, true)
	verifyMochi(t, f.request(t, owner, "GET", "/mochi", "", 200), 43, 98, "captain", "headphones", "chick", "chick", "fuji")
	verifyScene(t, f.request(t, owner, "PUT", "/mochi", outfit, 200), "fuji")
}

func TestMochiConcurrentPurchases(t *testing.T) {
	store := newMochiFixture(t)
	peer := testdb.Open(t, "SET search_path = "+store.schema+", pg_catalog;")
	clients := []accessFixture{signedAccessFixture(t, store.db), signedAccessFixture(t, peer)}
	tokens := []string{clients[0].bearer(t, "user_two", nil), clients[1].bearer(t, "user_two", nil)}
	race := func(first, second string) []int {
		t.Helper()
		start := make(chan struct{})
		status := make(chan int, 2)
		for i, item := range []string{first, second} {
			go func() {
				req := httptest.NewRequest("POST", "/api/langportal/mochi/purchase", strings.NewReader(`{"item_id":"`+item+`"}`))
				req.Header.Set("Content-Type", "application/json")
				req.Header.Set("Authorization", tokens[i])
				<-start
				resp, err := clients[i].app.Test(req, 5000)
				if err != nil {
					t.Error(err)
					status <- 0
					return
				}
				resp.Body.Close()
				status <- resp.StatusCode
			}()
		}
		close(start)
		got := []int{<-status, <-status}
		slices.Sort(got)
		return got
	}
	if got := race("sprout", "sprout"); !slices.Equal(got, []int{200, 200}) {
		t.Fatalf("duplicate purchases returned %v", got)
	}
	check := func() []byte { return clients[0].request(t, tokens[0], "GET", "/mochi", "", 200) }
	verifyMochi(t, check(), 86, 98, "captain", "headphones", "none", "sprout")
	t.Log("Two simultaneous sprout orders succeeded and deducted only 12 points")
	if got := race("chef", "camera"); !slices.Equal(got, []int{200, 409}) {
		t.Fatalf("conflicting purchases returned %v", got)
	}
	var winner string
	if err := store.db.Raw("SELECT item_id FROM mochi_purchases WHERE user_id=22 AND item_id <> 'sprout'").Row().Scan(&winner); err != nil {
		t.Fatal(err)
	}
	cost := map[string]int{"chef": 60, "camera": 65}[winner]
	verifyMochi(t, check(), 86-cost, 98, "captain", "headphones", "none", "sprout", winner)
	t.Logf("Two simultaneous orders costing 125 points against a balance of 86 gave one 200 and one 409. Remaining balance %d", 86-cost)
}

func TestMochiRewardsRequireValidResults(t *testing.T) {
	store := newMochiFixture(t)
	store.exec(`
		INSERT INTO enhanced_study_sessions (id,user_id,session_type,total_correct,total_incorrect,notes) VALUES
			(200,11,'kanji_study',1,0,'{"seed":1,"card_count":1,"flashcard_config":{"flashcard_type":"kanji"}}'),
			(201,11,'kanji_study',2,0,'{"card_count":2,"flashcard_config":{"flashcard_type":"kanji"},"result":{
				"session_id":201,"total":2,"correct_count":2,"wrong_count":0,
				"results":[{"item_id":1,"is_correct":true},{"item_id":1,"is_correct":true}]}}'),
			(202,11,'jlpt_practice',1,0,'{"question_count":1,"grammar_config":{},"result":{
				"session_id":202,"total":1,"correct_count":1,"wrong_count":0,"results":[{"item_id":1,"is_correct":false}]}}'),
			(203,11,'jlpt_practice',1,0,'{"question_count":1,"reading_config":{},"result":{
				"session_id":202,"total":1,"correct_count":1,"wrong_count":0,"results":[{"item_id":1,"is_correct":true}]}}');
		UPDATE enhanced_study_sessions SET ended_at=now() WHERE id BETWEEN 200 AND 203;
		INSERT INTO learning_activities (id,user_id,item_count,correct_count,config) VALUES
			(101,11,2,2,'{"playable_words":["日本"],"formed_words":["日本","日本"]}'),
			(102,11,1,1,'{"playable_words":["日本"],"formed_words":["空港"]}'),
			(103,11,1,0,'{"playable_words":["日本"],"formed_words":[]}');
		UPDATE learning_activities SET completed_at=now() WHERE id BETWEEN 101 AND 103;
	`)
	f := signedAccessFixture(t, store.db)
	token := f.bearer(t, "user_one", nil)
	verifyMochi(t, f.request(t, token, "GET", "/mochi", "", 200), 0, 0, "none", "none", "none")
	t.Log("No new points from ungraded, duplicate or mismatched study results, invalid words or misses")
}

func TestMochiFullCollection(t *testing.T) {
	store := newMochiFixture(t)
	store.exec(`
		INSERT INTO enhanced_study_sessions (id,user_id,session_type,total_correct,notes)
		SELECT id,11,'kanji_study',size,jsonb_build_object(
			'flashcard_config', '{"flashcard_type":"kanji"}'::jsonb, 'card_count',size,
			'result',jsonb_build_object('session_id',id,'total',size,'correct_count',size,'wrong_count',0,
				'results',(SELECT jsonb_agg(jsonb_build_object('item_id',n,'is_correct',true)) FROM generate_series(1,size) n)))
		FROM (SELECT id, CASE WHEN id=328 THEN 72 ELSE 100 END AS size FROM generate_series(301,328) id) sessions;
		UPDATE enhanced_study_sessions SET ended_at=now() WHERE id BETWEEN 301 AND 328;
		UPDATE enhanced_study_sessions SET ended_at=NULL WHERE id BETWEEN 301 AND 328;
		UPDATE enhanced_study_sessions SET ended_at=now() WHERE id BETWEEN 301 AND 328;
	`)
	f := signedAccessFixture(t, store.db)
	token := f.bearer(t, "user_one", nil)
	reply := f.request(t, token, "GET", "/mochi", "", 200)
	const lifetime = 2772
	verifyMochi(t, reply, lifetime, lifetime, "none", "none", "none")
	var data struct {
		Items []struct {
			ID, Slot, Kind string
			Points         int
		}
	}
	if err := json.Unmarshal(reply, &data); err != nil {
		t.Fatal(err)
	}
	var owned []string
	outfit := map[string]string{"headwear": "none", "neckwear": "none", "friend": "none", "scene": "none"}
	balance := lifetime
	for _, item := range data.Items {
		if item.Kind != "shop" {
			continue
		}
		reply = f.request(t, token, "POST", "/mochi/purchase", `{"item_id":"`+item.ID+`"}`, 200)
		owned = append(owned, item.ID)
		balance -= item.Points
		verifyMochi(t, reply, balance, lifetime, outfit["headwear"], outfit["neckwear"], outfit["friend"], owned...)
		outfit[item.Slot] = item.ID
		body, err := json.Marshal(outfit)
		if err != nil {
			t.Fatal(err)
		}
		reply = f.request(t, token, "PUT", "/mochi", string(body), 200)
		verifyScene(t, reply, outfit["scene"])
		verifyMochi(t, reply, balance, lifetime, outfit["headwear"], outfit["neckwear"], outfit["friend"], owned...)
	}
	if balance != 0 || len(owned) != 26 {
		t.Fatalf("expected all 26 items and zero points remaining, got %d items and %d points", len(owned), balance)
	}
	verifyMochi(t, f.request(t, token, "GET", "/mochi", "", 200), 0, lifetime, outfit["headwear"], outfit["neckwear"], outfit["friend"], owned...)
	t.Log("All 26 items purchased and equipped with exactly 2,772 earned points. At zero balance all 32 items remained owned after a fresh GET.")
}

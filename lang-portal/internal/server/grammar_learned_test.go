package server

import (
	"crypto/rand"
	"encoding/json"
	"strings"
	"testing"

	"lang-portal/internal/repositories"
	"lang-portal/internal/testdb"

	"github.com/golang-jwt/jwt/v5"
)

func TestGrammarLearnedIsPersonalAndIdempotent(t *testing.T) {
	schema := "grammar_" + strings.ToLower(rand.Text())
	path := "SET search_path = " + schema + ", pg_catalog; SET lock_timeout = '5s';"
	db := testdb.Open(t, "CREATE SCHEMA "+schema+"; "+path)
	t.Cleanup(func() {
		if err := db.Exec("DROP SCHEMA " + schema + " CASCADE").Error; err != nil {
			t.Error(err)
		}
	})
	peer := testdb.Open(t, path)
	if err := db.Exec(`
		CREATE TABLE users(id BIGINT PRIMARY KEY, clerk_id TEXT UNIQUE);
		INSERT INTO users VALUES (11,'user_one'), (22,'user_two');
		CREATE TABLE user_settings(user_id BIGINT PRIMARY KEY, current_jlpt_level INT);
		INSERT INTO user_settings VALUES (11,5), (22,5);
		CREATE TABLE grammar_points(id INT PRIMARY KEY, key TEXT, base_form TEXT, level TEXT, structure TEXT);
		INSERT INTO grammar_points VALUES (71,'です','です','N5',NULL), (72,'ます','ます','N5',NULL);
		CREATE TYPE review_item_enum AS ENUM ('grammar', 'grammar_question');
		CREATE TABLE progress(
			user_id BIGINT REFERENCES users(id), item_type review_item_enum, item_id INT,
			seen_cnt INT DEFAULT 0, correct_cnt INT DEFAULT 0, last_seen TIMESTAMPTZ, next_due TIMESTAMPTZ,
			PRIMARY KEY(user_id,item_type,item_id)
		);
		INSERT INTO progress VALUES
			(11,'grammar_question',71,3,2,'2025-02-01','2025-02-04'),
			(11,'grammar',72,4,3,'2025-02-02','2025-02-06');
	`).Error; err != nil {
		t.Fatal(err)
	}
	f := signedAccessFixture(t, db)
	first := f.bearer(t, "user_one", jwt.MapClaims{"pla": "u:basic"})
	second := f.bearer(t, "user_two", jwt.MapClaims{"pla": "u:pro"})
	const mark = "/grammar/71/learned"
	f.request(t, "", "POST", mark, "", 401)
	f.request(t, f.bearer(t, "user_two", jwt.MapClaims{"pla": "u:free"}), "POST", mark, "", 403)
	for _, id := range []string{"bad", "0", "-71", "2147483648"} {
		f.request(t, first, "POST", "/grammar/"+id+"/learned", "", 400)
	}
	f.request(t, first, "POST", "/grammar/999/learned", "", 404)

	snapshot := func() string {
		t.Helper()
		var rows string
		if err := db.Raw("SELECT jsonb_agg(p ORDER BY user_id,item_type,item_id)::text FROM progress p").Scan(&rows).Error; err != nil {
			t.Fatal(err)
		}
		return rows
	}
	before := snapshot()
	f.request(t, first, "POST", "/grammar/72/learned", "", 200)
	if before != snapshot() {
		t.Fatal("saving a learned pattern changed historical progress")
	}

	start, done := make(chan struct{}), make(chan error, 2)
	for _, store := range []*repositories.GrammarStore{repositories.NewGrammarStore(db), repositories.NewGrammarStore(peer)} {
		go func() {
			<-start
			done <- store.MarkGrammarAsLearned(11, 71)
		}()
	}
	close(start)
	for range 2 {
		if err := <-done; err != nil {
			t.Error(err)
		}
	}
	var valid bool
	if err := db.Raw(`SELECT COUNT(*) = 3 AND
		COUNT(*) FILTER (WHERE user_id=11 AND item_type='grammar' AND item_id=71 AND last_seen IS NOT NULL
			AND next_due IS NULL AND correct_cnt=0 AND seen_cnt=0) = 1 AND
		COUNT(*) FILTER (WHERE user_id=11 AND item_type='grammar_question' AND item_id=71 AND seen_cnt=3
			AND correct_cnt=2 AND last_seen='2025-02-01' AND next_due='2025-02-04') = 1
		FROM progress`).Scan(&valid).Error; err != nil || !valid {
		t.Fatalf("invalid progress after concurrent saves: %v, %s", err, snapshot())
	}
	saved := snapshot()
	f.request(t, first, "POST", mark+"?user_id=22", `{"user_id":22}`, 200)
	if saved != snapshot() {
		t.Fatal("retry changed progress")
	}

	check := func(token string, learned bool) {
		t.Helper()
		var points []repositories.GrammarPointWithStatus
		if err := json.Unmarshal(f.request(t, token, "GET", "/grammar", "", 200), &points); err != nil {
			t.Fatal(err)
		}
		if len(points) != 2 || points[0].ID != 71 || points[0].IsLearned != learned {
			t.Fatalf("unexpected grammar list: %+v", points)
		}
		var recent []repositories.RecentGrammarProgress
		if err := json.Unmarshal(f.request(t, token, "GET", "/grammar/recent?limit=1", "", 200), &recent); err != nil {
			t.Fatal(err)
		}
		if learned && (len(recent) != 1 || recent[0].ID != 71 || recent[0].LastSeen == "" || recent[0].SeenCnt != 0 || recent[0].CorrectCnt != 0) ||
			!learned && len(recent) != 0 {
			t.Fatalf("unexpected recent grammar: %+v", recent)
		}
	}
	check(first, true)
	check(second, false)
	f.request(t, second, "POST", mark, "", 200)
	check(second, true)
	check(first, true)
}

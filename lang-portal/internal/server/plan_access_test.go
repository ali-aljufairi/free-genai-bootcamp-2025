package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func TestPlanChecksUseOnlyVerifiedPersonalSubscriptions(t *testing.T) {
	f := newAccessFixture(t)
	const endpoint = "/subscription/plan"
	f.request(t, "", "GET", endpoint, "", 401)
	for _, tc := range []struct{ claims, want string }{
		{"u:basic", "basic"}, {"u:pro", "pro"}, {"u:basic,o:pro", "basic"},
		{"u:free,uo:basic", "basic"}, {"ou:pro, u:basic", "pro"}, {"u:free", "free"},
	} {
		token := f.bearer(t, "user_one", jwt.MapClaims{"pla": tc.claims})
		got := f.request(t, token, "GET", endpoint, "", 200)
		if string(got) != fmt.Sprintf(`{"plan":"%s"}`, tc.want) {
			t.Errorf("plan for %q: %s", tc.claims, got)
		}
	}
	for _, claim := range []any{nil, "o:pro", "u:profile", "u:pro:free", "invalid:pro", []string{"u:pro"}} {
		token := f.bearer(t, "user_one", jwt.MapClaims{"pla": claim, "subscription_plan": "pro"})
		for _, path := range []string{endpoint, "/subscription/check-limit", "/grammar", "/words/search?plan=pro"} {
			f.request(t, token, "GET", path, "", 503)
		}
		f.request(t, token, "POST", "/companion-study/save", `{"plan":"pro"}`, 503)
	}
}

func TestPaidRoutesAndCourseException(t *testing.T) {
	f := newAccessFixture(t)
	free := f.bearer(t, "user_one", jwt.MapClaims{"pla": "u:free,o:pro"})
	for _, path := range []string{"/kanji", "/kanji/random", "/words", "/words/random", "/words/search", "/vocabulary/search", "/grammar", "/grammar/5"} {
		f.request(t, free, "GET", path, "", 403)
	}
	for _, path := range []string{"/grammar/start", "/grammar/12/learned", "/reading/start", "/word-builder/start", "/word-builder/refresh", "/companion-study/save"} {
		f.request(t, free, "POST", path, `{"plan":"pro"}`, 403)
	}
	for _, config := range []string{
		`{"flashcard_type":"word","content_source":"jlpt","course_id":1}`,
		`{"flashcard_type":"word","content_source":"group","group_id":1}`,
		`{"flashcard_type":"kanji","content_source":"unit","course_id":1}`,
		`{"flashcard_type":"word","content_source":"unit","course_id":0}`,
		`{"flashcard_type":"word","content_source":"srs","course_id":1}`,
	} {
		f.request(t, free, "POST", "/flashcards/start", config, 403)
	}
	course := `{"flashcard_type":"word","content_source":"unit","course_id":1}`
	f.request(t, free, "POST", "/flashcards/start", course, 400)
	f.request(t, free, "POST", "/flashcards/submit", "{}", 400)
	for _, plan := range []string{"u:basic", "u:pro"} {
		token := f.bearer(t, "user_one", jwt.MapClaims{"pla": plan})
		f.request(t, token, "POST", "/flashcards/start", `{"flashcard_type":"word","content_source":"jlpt"}`, 400)
	}
	if err := f.db.Exec("CREATE TABLE courses(id INTEGER, name TEXT, level INTEGER)").Error; err != nil {
		t.Fatal(err)
	}
	f.request(t, free, "GET", "/flashcards/courses", "", 200)
	f.request(t, free, "GET", "/users/me", "", 200)
	f.request(t, free, "GET", "/users/me/settings", "", 200)
}

func TestFreeGroupExceptionIsPersonalAndScoped(t *testing.T) {
	f := newAccessFixture(t)
	if err := f.db.Exec(`
		CREATE TABLE groups(id INTEGER PRIMARY KEY, user_id INTEGER);
		CREATE TABLE words(id INTEGER PRIMARY KEY, kana TEXT, kanji TEXT, romaji TEXT, english TEXT, part_of_speech TEXT, jlpt INTEGER, level INTEGER, audio_path TEXT);
		CREATE TABLE word_groups(word_id INTEGER,group_id INTEGER);
		CREATE TABLE progress(user_id INTEGER,item_type TEXT,item_id INTEGER,correct_cnt INTEGER);
		INSERT INTO groups VALUES (1,11),(2,22),(3,NULL);
		INSERT INTO words(id,english) VALUES (1,'sky'),(2,'cloud');
		INSERT INTO word_groups VALUES (1,1),(2,2),(2,3);
	`).Error; err != nil {
		t.Fatal(err)
	}
	free := f.bearer(t, "user_one", jwt.MapClaims{"pla": "u:free"})
	for _, path := range []string{"/kanji", "/words/search"} {
		for _, id := range []string{"", "2", "3", "1,2", "0", "4", "invalid"} {
			f.request(t, free, "GET", path+"?group_id="+id, "", 403)
		}
	}
	got := string(f.request(t, free, "GET", "/words/search?group_id=1", "", 200))
	if !strings.Contains(got, "sky") || strings.Contains(got, "cloud") {
		t.Fatalf("unexpected personal group: %s", got)
	}
	paid := f.bearer(t, "user_one", jwt.MapClaims{"pla": "u:basic"})
	f.request(t, paid, "GET", "/words/search", "", 200)
	f.request(t, paid, "GET", "/words/search?group_id=3", "", 200)
}

func TestCompanionSubscriptionAndAtomicMonthlyLimit(t *testing.T) {
	f := newAccessFixture(t)
	basic := f.bearer(t, "user_one", jwt.MapClaims{"pla": "u:basic"})
	pro := f.bearer(t, "user_two", jwt.MapClaims{"pla": "u:pro"})
	free := f.bearer(t, "user_one", jwt.MapClaims{"pla": "u:free"})
	const save = "/companion-study/save"
	const call = `{"session_id":"companion-interview","assistant_id":"interview","user_transcript":"こんにちは"}`
	const nextCall = `{"session_id":"companion-casual","assistant_id":"casual","user_transcript":"週末、何してた？"}`
	const check = "/subscription/check-limit"
	const usage = "/subscription/usage"
	f.request(t, basic, "GET", check, "", 503)
	if err := f.db.Exec(`CREATE TABLE companion_study_usage(user_id INTEGER, month_year TEXT, session_count INTEGER, updated_at TIMESTAMP, PRIMARY KEY (user_id, month_year));
		INSERT INTO companion_study_usage VALUES (11,?,9,CURRENT_TIMESTAMP),(22,?,10,CURRENT_TIMESTAMP)`,
		time.Now().UTC().Format("2006-01"), time.Now().UTC().Format("2006-01")).Error; err != nil {
		t.Fatal(err)
	}
	f.request(t, basic, "POST", save, call, 503)
	if err := f.db.Exec(`CREATE TABLE enhanced_study_sessions(id INTEGER PRIMARY KEY,user_id INTEGER,session_type TEXT,notes TEXT,started_at TIMESTAMP,ended_at TIMESTAMP,duration_minutes INTEGER,created_at TIMESTAMP)`).Error; err != nil {
		t.Fatal(err)
	}
	assertJSON := func(token, path string, field string, expected any) {
		t.Helper()
		var data map[string]any
		response := f.request(t, token, http.MethodGet, path, "", 200)
		if err := json.Unmarshal(response, &data); err != nil || data[field] != expected {
			t.Fatalf("%s: %s want %v, got %s", path, field, expected, response)
		}
	}
	assertJSON(free, check, "can_start", false)
	assertJSON(basic, usage, "remaining", float64(1))
	assertJSON(basic, check, "can_start", true)
	f.request(t, basic, "POST", save, "{}", 400)
	first := f.request(t, basic, "POST", save, call, 201)
	if retry := f.request(t, basic, "POST", save, call, 201); string(first) != string(retry) {
		t.Fatal("Retry at the monthly limit returned another entry")
	}
	f.request(t, basic, "POST", save, nextCall, 403)
	assertJSON(basic, usage, "remaining", float64(0))
	assertJSON(basic, check, "can_start", false)
	assertJSON(pro, check, "can_start", true)
	f.request(t, pro, "POST", save, call, 201)
	assertJSON(pro, usage, "session_count", float64(11))
	assertJSON(pro, usage, "remaining", float64(-1))
}

func TestTrialPlanFollowsLearnerAndExpiresWithoutCache(t *testing.T) {
	f := newAccessFixture(t)
	first := f.bearer(t, "user_one", jwt.MapClaims{"pla": "u:free"})
	second := f.bearer(t, "user_two", jwt.MapClaims{"pla": "u:free"})
	const plan = "/subscription/plan"
	if err := f.db.Exec("INSERT INTO trial_codes(user_id, expires_at) VALUES(11,?)", time.Now().UTC().Add(time.Hour)).Error; err != nil {
		t.Fatal(err)
	}
	raw := f.request(t, first, "GET", plan, "", 200)
	var details struct {
		Plan string    `json:"plan"`
		End  time.Time `json:"trial_ends_at"`
	}
	if err := json.Unmarshal(raw, &details); err != nil || details.Plan != "pro" || !details.End.After(time.Now()) {
		t.Fatalf("active trial: %s", raw)
	}
	f.request(t, first, "GET", "/subscription/check-limit", "", 200)
	if got := string(f.request(t, second, "GET", plan, "", 200)); got != `{"plan":"free"}` {
		t.Fatal(got)
	}
	f.request(t, second, "GET", "/grammar", "", 403)
	if err := f.db.Exec("UPDATE trial_codes SET expires_at = ? WHERE user_id = 11", time.Now().UTC().Add(-time.Hour)).Error; err != nil {
		t.Fatal(err)
	}
	if got := string(f.request(t, first, "GET", plan, "", 200)); got != `{"plan":"free","trial_used":true}` {
		t.Fatal(got)
	}
	f.request(t, first, "GET", "/grammar", "", 403)
	paid := f.bearer(t, "user_one", jwt.MapClaims{"pla": "u:basic"})
	if got := string(f.request(t, paid, "GET", plan, "", 200)); got != `{"plan":"basic","trial_used":true}` {
		t.Fatal(got)
	}
}

func TestTrialRedemptionRequiresLoginAndLimitsEachLearner(t *testing.T) {
	f := newAccessFixture(t)
	const path = "/subscription/trial/redeem"
	f.request(t, "", "POST", path, "{}", 401)
	first := f.bearer(t, "user_one", jwt.MapClaims{"pla": "u:free"})
	second := f.bearer(t, "user_two", jwt.MapClaims{"pla": "u:free"})
	for range 10 {
		f.request(t, first, "POST", path, "{}", 400)
	}
	f.request(t, first, "POST", path, "{}", 429)
	f.request(t, second, "POST", path, "{}", 400)
}

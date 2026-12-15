package server

import (
	"crypto/rand"
	"crypto/rsa"
	"encoding/json"
	"fmt"
	"io"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"lang-portal/internal/database/models"

	"github.com/MicahParks/keyfunc/v2"
	"github.com/gofiber/fiber/v2"
	"github.com/golang-jwt/jwt/v5"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

const testIssuer = "https://auth.example.invalid"
const testOrigin = "https://study.example.invalid"

type accessFixture struct {
	app *fiber.App
	db  *gorm.DB
	key *rsa.PrivateKey
}

func newAccessFixture(t *testing.T) accessFixture {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	conn, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	conn.SetMaxOpenConns(1)
	t.Cleanup(func() { conn.Close() })
	if err := db.AutoMigrate(&models.User{}, &models.UserSettings{}, &models.Role{}, &models.UserRole{}); err != nil {
		t.Fatal(err)
	}
	if err := db.Exec(`
		INSERT INTO roles(id, role_name) VALUES(3,'student');
		INSERT INTO users(id, clerk_id, email) VALUES (11,'user_one','a@example.invalid'),(22,'user_two','b@example.invalid');
		INSERT INTO user_settings(user_id, daily_review_target) VALUES(11,15),(22,30);
	`).Error; err != nil {
		t.Fatal(err)
	}
	return signedAccessFixture(t, db)
}

func signedAccessFixture(t *testing.T, db *gorm.DB) accessFixture {
	t.Helper()
	if err := db.Exec("CREATE TABLE IF NOT EXISTS trial_codes (user_id BIGINT UNIQUE, expires_at TIMESTAMP)").Error; err != nil {
		t.Fatal(err)
	}
	t.Setenv("CLERK_SECRET_KEY", "")
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	auth := &clerkAuth{
		jwks: keyfunc.NewGiven(map[string]keyfunc.GivenKey{"fixture": keyfunc.NewGivenRSA(&key.PublicKey, keyfunc.GivenKeyOptions{})}),
		db:   db, issuer: testIssuer, audience: "sorami",
		authorizedParties: map[string]bool{testOrigin: true},
		cache:             map[string]cachedUser{}, cacheTTL: time.Minute,
	}
	s := FiberServer{App: fiber.New(), postgresDB: db}
	s.registerFiberRoutes(auth)
	return accessFixture{s.App, db, key}
}

func (f accessFixture) bearer(t *testing.T, subject string, change jwt.MapClaims) string {
	t.Helper()
	claims := jwt.MapClaims{
		"iss": testIssuer, "sub": subject, "aud": []string{"sorami", "test"}, "azp": testOrigin,
		"exp": time.Now().Add(time.Minute).Unix(),
	}
	for k, v := range change {
		if v == nil {
			delete(claims, k)
		} else {
			claims[k] = v
		}
	}
	token := jwt.NewWithClaims(jwt.SigningMethodRS256, claims)
	token.Header["kid"] = "fixture"
	raw, err := token.SignedString(f.key)
	if err != nil {
		t.Fatal(err)
	}
	return "Bearer " + raw
}

func (f accessFixture) request(t *testing.T, auth, method, path, body string, status int) []byte {
	t.Helper()
	req := httptest.NewRequest(method, "/api/langportal"+path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if auth != "" {
		req.Header.Set("Authorization", auth)
	}
	resp, err := f.app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != status {
		t.Fatalf("%s %s returned %d, wanted %d: %s", method, path, resp.StatusCode, status, data)
	}
	return data
}

func TestClerkConfigurationRequired(t *testing.T) {
	t.Setenv("CLERK_ISSUER", "")
	t.Setenv("CLERK_JWKS_URL", "")
	t.Setenv("ALLOW_DEV_FALLBACK_USER", "1")
	for _, env := range []string{"", "dev", "prod", "production"} {
		t.Setenv("APP_ENV", env)
		if server, err := NewFiberServer(&gorm.DB{}); err == nil || server != nil {
			t.Fatalf("server started without Clerk in %q", env)
		}
	}
	t.Setenv("CLERK_JWKS_URL", testIssuer+"/.well-known/jwks.json")
	if issuer, _, err := clerkEndpoints(); err != nil || issuer != testIssuer {
		t.Fatalf("issuer derivation: got %q, err %v", issuer, err)
	}
	t.Setenv("CLERK_JWKS_URL", "http://auth.example.invalid/.well-known/jwks.json")
	if _, _, err := clerkEndpoints(); err == nil {
		t.Fatal("accepted plaintext JWKS URL")
	}
}

func TestRequireValidMappedAccount(t *testing.T) {
	f := newAccessFixture(t)
	for _, auth := range []string{"", "Basic xyz", "Bearer invalid"} {
		f.request(t, auth, "GET", "/users/me", "", 401)
	}
	for _, change := range []jwt.MapClaims{
		{"exp": time.Now().Add(-time.Minute).Unix()}, {"exp": nil}, {"sub": nil},
		{"iss": "https://wrong.example.invalid"}, {"aud": "other"}, {"azp": "https://other.example.invalid"},
		{"azp": nil}, {"sts": "pending"}, {"nbf": time.Now().Add(time.Hour).Unix()},
	} {
		f.request(t, f.bearer(t, "user_one", change), "GET", "/users/me", "", 401)
	}

	if err := f.db.Exec("DELETE FROM roles").Error; err != nil {
		t.Fatal(err)
	}
	token := f.bearer(t, "user_new", nil)
	f.request(t, token, "GET", "/users/me", "", 503)
	var n int64
	if err := f.db.Model(&models.User{}).Where("clerk_id = ?", "user_new").Count(&n).Error; err != nil || n != 0 {
		t.Fatalf("unmapped account persisted (%d): %v", n, err)
	}
	if err := f.db.Exec("INSERT INTO roles(id,role_name) VALUES(3,'student')").Error; err != nil {
		t.Fatal(err)
	}
	data := f.request(t, token, "GET", "/users/me", "", 200)
	var profile models.UserProfile
	if err := json.Unmarshal(data, &profile); err != nil || profile.User.ClerkID != "user_new" || profile.Settings.UserID != profile.User.ID || profile.Settings.DailyReviewTarget != 20 || len(profile.Roles) != 1 {
		t.Fatalf("missing new account defaults: %s, err: %v", data, err)
	}
}

func TestDashboardProfileProjection(t *testing.T) {
	f := newAccessFixture(t)
	const path = "/users/me?view=dashboard&user_id=22"
	f.request(t, "", "GET", path, "", 401)
	for _, tc := range []struct {
		subject string
		id      int64
		goal    int
	}{{"user_one", 11, 15}, {"user_two", 22, 30}} {
		token := f.bearer(t, tc.subject, nil)
		data := f.request(t, token, "GET", path, "", 200)
		var result struct {
			User     map[string]any      `json:"user"`
			Settings models.UserSettings `json:"settings"`
		}
		if err := json.Unmarshal(data, &result); err != nil {
			t.Fatal(err)
		}
		if _, ok := result.User["display_name"]; !ok || len(result.User) != 1 ||
			result.Settings.UserID != tc.id || result.Settings.DailyReviewTarget != tc.goal ||
			strings.Contains(string(data), `"roles"`) || strings.Contains(string(data), `"subscription"`) {
			t.Fatal("unexpected dashboard profile or owner")
		}
	}
}

func TestProfileAndSettingsOwnership(t *testing.T) {
	f := newAccessFixture(t)
	a, b := f.bearer(t, "user_one", nil), f.bearer(t, "user_two", nil)
	f.request(t, "", "PUT", "/users/me", `{"display_name":"A"}`, 401)
	f.request(t, a, "PUT", "/users/me", `{"display_name":"  "}`, 400)
	f.request(t, a, "PUT", "/users/me", `{"display_name":"`+strings.Repeat("空", 101)+`"}`, 400)
	data := f.request(t, a, "PUT", "/users/me", `{"display_name":"  もち  ","user_id":22,"email":"changed","stripe_customer_id":"changed"}`, 200)
	var user models.User
	if err := json.Unmarshal(data, &user); err != nil || user.ID != 11 || user.DisplayName == nil || *user.DisplayName != "もち" || user.Email != "a@example.invalid" || user.StripeCustomerID != nil {
		t.Fatalf("incorrect profile update: %s", data)
	}
	f.request(t, a, "GET", "/users/22/settings", "", 403)
	f.request(t, a, "PUT", "/users/22/settings", `{"daily_review_target":1}`, 403)
	f.request(t, a, "PUT", "/users/me/settings", `{"daily_review_target":0}`, 400)
	f.request(t, a, "PUT", "/users/11/settings", `{"daily_review_target":10,"user_id":22}`, 200)
	f.request(t, a, "PUT", "/users/me/settings", `{"current_jlpt_level":4,"timezone":"Asia/Tokyo","ui_language":"ja","hide_english":true}`, 200)
	for _, patch := range []string{`{"timezone":"Local"}`, `{"timezone":""}`, `{"timezone":"Asia/Unknown"}`, `{"ui_language":"bad","current_jlpt_level":2}`} {
		f.request(t, a, "PUT", "/users/me/settings", patch, 400)
	}
	for _, tc := range []struct {
		token       string
		id          int64
		goal, level int
	}{
		{a, 11, 10, 4}, {b, 22, 30, 5},
	} {
		var prefs models.UserSettings
		data = f.request(t, tc.token, "GET", "/users/me/settings", "", 200)
		if err := json.Unmarshal(data, &prefs); err != nil || prefs.UserID != tc.id || prefs.DailyReviewTarget != tc.goal || prefs.CurrentJLPTLevel != tc.level {
			t.Fatalf("incorrect settings for %d: %s", tc.id, data)
		}
		if tc.id == 11 && (!prefs.HideEnglish || prefs.UILanguage != "ja" || prefs.Timezone != "Asia/Tokyo") {
			t.Fatalf("lost preferences for learner 11: %s", data)
		}
		if tc.id == 22 && (prefs.HideEnglish || prefs.UILanguage != "en" || prefs.Timezone != "UTC") {
			t.Fatalf("changed preferences for learner 22: %s", data)
		}
	}
}

func newStudyFixture(t *testing.T) accessFixture {
	t.Helper()
	f := newAccessFixture(t)
	if err := f.db.Exec(`
		CREATE TABLE study_sessions(id INTEGER PRIMARY KEY,user_id INTEGER,activity_id INTEGER,unit_id INTEGER,group_id INTEGER,created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
		CREATE TABLE review_items(session_id INTEGER,item_type TEXT,item_id INTEGER,correct BOOLEAN,created_at DATETIME DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (session_id,item_type,item_id));
		CREATE TABLE study_activities(id INTEGER PRIMARY KEY,activity_type TEXT,name TEXT,description TEXT,is_active BOOLEAN,created_at DATETIME);
		CREATE TABLE groups(id INTEGER PRIMARY KEY,user_id INTEGER);
		CREATE TABLE word_groups(group_id INTEGER,word_id INTEGER);
		INSERT INTO study_activities VALUES(5,'flashcard','Cards','Study group',TRUE,CURRENT_TIMESTAMP),(6,'grammar_quiz','Quiz','Inactive',FALSE,CURRENT_TIMESTAMP);
		INSERT INTO groups VALUES(1,11),(2,22),(3,NULL);
		INSERT INTO word_groups VALUES(1,1),(2,2),(3,1);
		CREATE TABLE words(id INTEGER PRIMARY KEY,kana TEXT,kanji TEXT,romaji TEXT,english TEXT,part_of_speech TEXT,jlpt INTEGER,level INTEGER,audio_path TEXT);
		CREATE TABLE grammar_points(id INTEGER PRIMARY KEY,key TEXT,base_form TEXT,level INTEGER,structure TEXT);
		CREATE TABLE progress(user_id INTEGER,item_id INTEGER,item_type TEXT,last_seen TEXT,correct_cnt INTEGER,seen_cnt INTEGER);
		INSERT INTO study_sessions VALUES(101,11,5,8,NULL,CURRENT_TIMESTAMP),(102,22,5,NULL,2,CURRENT_TIMESTAMP),(103,NULL,5,NULL,NULL,CURRENT_TIMESTAMP);
		INSERT INTO review_items VALUES(101,'word',1,TRUE,CURRENT_TIMESTAMP),(102,'word',2,FALSE,CURRENT_TIMESTAMP),(101,'kanji',2,TRUE,CURRENT_TIMESTAMP);
		INSERT INTO words(id,english) VALUES(1,'sky'),(2,'cloud');
		INSERT INTO grammar_points(id,key) VALUES(1,'own'),(2,'other');
		INSERT INTO progress VALUES(11,1,'grammar','2025-01-01',1,2),(22,2,'grammar','2025-01-01',1,2);
	`).Error; err != nil {
		t.Fatal(err)
	}
	return f
}

func TestSessionOwnershipAndRecentGrammar(t *testing.T) {
	f := newStudyFixture(t)
	a, b := f.bearer(t, "user_one", nil), f.bearer(t, "user_two", nil)
	for _, path := range []string{"/study_sessions", "/study_activities/5/sessions"} {
		body := f.request(t, a, "GET", path, "", 200)
		var data struct {
			Items []struct{ ID int64 }
			Total int64
		}
		if err := json.Unmarshal(body, &data); err != nil || len(data.Items) != 1 || data.Items[0].ID != 101 || strings.Contains(path, "activities") && data.Total != 1 {
			t.Fatalf("session listing %s: %s", path, body)
		}
	}
	f.request(t, a, "GET", "/study_sessions/101", "", 200)
	f.request(t, b, "GET", "/study_sessions/101", "", 404)
	f.request(t, b, "GET", "/study_sessions/101/words", "", 404)
	f.request(t, a, "GET", "/study_sessions/103", "", 404)
	body := string(f.request(t, a, "GET", "/study_sessions/101/words", "", 200))
	if !strings.Contains(body, "sky") || strings.Contains(body, "cloud") {
		t.Fatal(body)
	}
	f.request(t, a, "POST", "/study_sessions/101/words/1/review", `{"correct":true}`, 404)
	body = string(f.request(t, a, "GET", "/grammar/recent", "", 200))
	if !strings.Contains(body, "own") || strings.Contains(body, "other") {
		t.Fatal(body)
	}
}

func TestLegacySessionWriteOwnership(t *testing.T) {
	f := newStudyFixture(t)
	a, b := f.bearer(t, "user_one", nil), f.bearer(t, "user_two", nil)
	const create = `{"group_id":1,"activity_type":"flashcards","user_id":22,"name":"Override"}`
	f.request(t, "", "POST", "/study_sessions", create, 401)
	f.request(t, b, "POST", "/study_sessions", create, 404)
	f.request(t, a, "POST", "/study_sessions", `{"group_id":1,"activity_type":"grammar_quiz"}`, 400)
	f.request(t, a, "POST", "/study_sessions", `{"group_id":1,"activity_type":"unknown"}`, 400)
	f.request(t, b, "POST", "/study_sessions", `{"group_id":3,"activity_type":"flashcard"}`, 200)
	data := f.request(t, a, "POST", "/study_sessions", create, 200)
	var created struct {
		ID         int64  `json:"id"`
		GroupID    int64  `json:"group_id"`
		ActivityID int64  `json:"activity_id"`
		Name       string `json:"name"`
	}
	if err := json.Unmarshal(data, &created); err != nil || created.ID <= 0 || created.GroupID != 1 || created.ActivityID != 5 || created.Name != "Cards" {
		t.Fatalf("unexpected study session: %s", data)
	}
	path := fmt.Sprintf("/study_sessions/%d", created.ID)
	review := path + "/words/1/review"
	f.request(t, a, "GET", path, "", 200)
	f.request(t, b, "GET", path, "", 404)
	f.request(t, b, "POST", review, `{"correct":true}`, 404)
	f.request(t, a, "POST", path+"/words/2/review", `{"correct":false}`, 404)
	f.request(t, a, "POST", review, `{}`, 400)
	for range 2 {
		f.request(t, a, "POST", review, `{"correct":false,"user_id":22}`, 200)
	}
	var reviews []struct{ Correct bool }
	if err := f.db.Table("review_items").Where("session_id = ?", created.ID).Find(&reviews).Error; err != nil || len(reviews) != 1 || reviews[0].Correct {
		t.Fatalf("unexpected reviews (%v): %v", err, reviews)
	}
	if err := f.db.Exec("UPDATE groups SET user_id = 22 WHERE id = 1").Error; err != nil {
		t.Fatal(err)
	}
	f.request(t, a, "POST", review, `{"correct":true}`, 404)
}

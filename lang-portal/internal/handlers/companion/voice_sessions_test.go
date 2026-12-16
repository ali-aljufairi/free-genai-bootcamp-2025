package companion_test

import (
	"crypto/rand"
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"

	"lang-portal/internal/handlers/companion"
	"lang-portal/internal/handlers/speech"
	"lang-portal/internal/testdb"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

func voiceApp(db *gorm.DB, learner int64) *fiber.App {
	app := fiber.New()
	app.Use(func(c *fiber.Ctx) error {
		c.Locals("user_id", learner)
		c.Locals("subscription_plan", "basic")
		return c.Next()
	})
	app.Post("/speech", speech.NewSpeechHandler(db).SaveSpeechStudySession)
	app.Post("/conversation", companion.NewCompanionHandler(db).SaveCompanionStudySession)
	return app
}

type saveResult struct {
	ID        int64
	SessionID string `json:"session_id"`
	Success   bool
	Code      string
	status    int
	err       error
}

func save(app *fiber.App, path, body string) saveResult {
	req := httptest.NewRequest("POST", path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	res, err := app.Test(req, 5000)
	if err != nil {
		return saveResult{err: err}
	}
	defer res.Body.Close()
	result := saveResult{status: res.StatusCode}
	result.err = json.NewDecoder(res.Body).Decode(&result)
	return result
}

func TestVoiceSavesAreScopedAndIdempotent(t *testing.T) {
	schema := "voice_" + strings.ToLower(rand.Text())
	path := "SET search_path = " + schema + ", pg_catalog; SET lock_timeout = '4s';"
	db := testdb.Open(t, "CREATE SCHEMA "+schema+"; "+path)
	t.Cleanup(func() {
		if err := db.Exec("DROP SCHEMA " + schema + " CASCADE").Error; err != nil {
			t.Error(err)
		}
	})
	other := testdb.Open(t, path)
	if err := db.Exec(`
		CREATE TABLE users(id BIGINT PRIMARY KEY);
		INSERT INTO users VALUES (11),(22);
		CREATE TABLE companion_study_usage(
			user_id BIGINT REFERENCES users, month_year TEXT, session_count INT, updated_at TIMESTAMPTZ,
			PRIMARY KEY(user_id, month_year)
		);
		CREATE TABLE enhanced_study_sessions(
			id BIGSERIAL PRIMARY KEY, user_id BIGINT REFERENCES users, session_type TEXT, notes JSONB,
			started_at TIMESTAMPTZ, ended_at TIMESTAMPTZ, duration_minutes INT, created_at TIMESTAMPTZ
		);
	`).Error; err != nil {
		t.Fatal(err)
	}

	primary, peer, second := voiceApp(db, 11), voiceApp(other, 11), voiceApp(db, 22)
	for _, tc := range []struct{ route, body string }{
		{"/speech", `{"session_id":"attempt","transcription":"猫です。","model_used":"fixture"}`},
		{"/conversation", `{"session_id":"attempt","assistant_id":"interview","user_transcript":"猫です。"}`},
	} {
		t.Run(tc.route[1:], func(t *testing.T) {
			if got := save(primary, tc.route, `{"session_id":" "}`); got.status != 400 {
				t.Fatalf("blank ID: %+v", got)
			}
			start := make(chan struct{})
			done := make(chan saveResult, 2)
			for _, app := range []*fiber.App{primary, peer} {
				go func() {
					<-start
					done <- save(app, tc.route, tc.body)
				}()
			}
			close(start)
			first, retry := <-done, <-done
			if first.err != nil || first.status != 201 || !first.Success || first.ID <= 0 || first.SessionID != "attempt" || first != retry {
				t.Fatalf("concurrent submissions: %+v / %+v", first, retry)
			}
			changed := strings.Replace(tc.body, "猫", "空", 1)
			if got := save(primary, tc.route, changed); got.err != nil || got.status != 409 || got.Code != "SESSION_CONFLICT" || got.ID != 0 {
				t.Fatalf("changed submission: %+v", got)
			}
			if got := save(second, tc.route, changed); got.err != nil || got.status != 201 || !got.Success || got.ID == first.ID {
				t.Fatalf("second learner: %+v", got)
			}
			if got := save(primary, tc.route, tc.body); got != first {
				t.Fatalf("original changed after conflict: %+v", got)
			}
		})
	}
	if err := db.Exec(`ALTER TABLE enhanced_study_sessions ADD CONSTRAINT fail_insert CHECK (notes ->> 'session_id' <> 'rejected')`).Error; err != nil {
		t.Fatal(err)
	}
	if got := save(primary, "/conversation", `{"session_id":"rejected","assistant_id":"interview"}`); got.status != 503 {
		t.Fatalf("failed insert: %+v", got)
	}
	for _, user := range []int64{11, 22} {
		var sessions, usage int
		if err := db.Raw(`
			SELECT COUNT(*), (SELECT SUM(session_count) FROM companion_study_usage WHERE user_id = ?)
			FROM enhanced_study_sessions WHERE user_id = ?
		`, user, user).Row().Scan(&sessions, &usage); err != nil {
			t.Fatal(err)
		}
		if sessions != 2 || usage != 1 {
			t.Fatalf("learner %d has %d sessions and %d calls", user, sessions, usage)
		}
	}
}

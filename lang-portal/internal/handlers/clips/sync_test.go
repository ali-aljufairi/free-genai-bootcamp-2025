package clips

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"io"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"lang-portal/internal/testdb"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

const secret = "a-very-long-shared-secret-for-tests-only"

func database(t *testing.T) *gorm.DB {
	t.Helper()
	schema := "clips_" + strings.ToLower(rand.Text())
	db := testdb.Open(t, "CREATE SCHEMA "+schema+"; SET search_path = "+schema+", pg_catalog;")
	t.Cleanup(func() {
		if err := db.Exec("DROP SCHEMA " + schema + " CASCADE").Error; err != nil {
			t.Error(err)
		}
	})
	migration, err := os.ReadFile("../../database/migrations/00042_media_clips.sql")
	if err != nil {
		t.Fatal(err)
	}
	up, _, _ := strings.Cut(string(migration), "-- +goose Down")
	err = db.Exec(`CREATE TABLE users(id BIGINT PRIMARY KEY, clerk_id TEXT NOT NULL UNIQUE);
        INSERT INTO users VALUES (11,'learner1'),(22,'learner2');
        CREATE TYPE review_item_enum AS ENUM ('word');
        CREATE TABLE progress(user_id BIGINT, item_type review_item_enum, item_id INT, next_due TIMESTAMPTZ,
            PRIMARY KEY (user_id, item_type, item_id));` + up).Error
	if err != nil {
		t.Fatal(err)
	}
	return db
}

func app(db *gorm.DB, owner string) *fiber.App {
	h := New(db, &Settings{token: sha256.Sum256([]byte(secret)), owner: owner, origin: origin})
	a := fiber.New()
	a.Post("/sync", h.RequireToken, h.Sync)
	a.Get("/library", func(c *fiber.Ctx) error {
		if c.Get("Account") == "second" {
			c.Locals("user_id", int64(22))
		} else {
			c.Locals("user_id", int64(11))
		}
		return h.Library(c)
	})
	return a
}

func call(t *testing.T, a *fiber.App, method, path, token, body string, headers ...string) (int, map[string]any) {
	t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	for i := 0; i+1 < len(headers); i += 2 {
		req.Header.Set(headers[i], headers[i+1])
	}
	res, err := a.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	raw, _ := io.ReadAll(res.Body)
	out := map[string]any{}
	_ = json.Unmarshal(raw, &out)
	return res.StatusCode, out
}

func payload(t *testing.T, complete bool, clips ...Clip) string {
	t.Helper()
	raw, err := json.Marshal(Sync{Source: "jellyfin", Complete: complete, Clips: clips})
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

func TestSyncAndLibrary(t *testing.T) {
	db := database(t)
	a := app(db, "learner1")
	first, second := good(), good()
	second.ExternalID = "fedcba9876543210"
	second.Series = "Frieren"
	second.Japanese = "魔法はイメージの世界だ。"
	body := payload(t, true, first, second)

	if status, _ := call(t, a, "POST", "/sync", "", body); status != 401 {
		t.Fatalf("missing token: %d", status)
	}
	if status, _ := call(t, a, "POST", "/sync", "wrong-token", body); status != 401 {
		t.Fatalf("wrong token: %d", status)
	}
	if status, _ := call(t, a, "POST", "/sync", secret, body, "Origin", "https://evil.example.test"); status != 403 {
		t.Fatalf("browser request: %d", status)
	}
	if status, _ := call(t, app(db, "nobody"), "POST", "/sync", secret, body); status != 409 {
		t.Fatalf("missing owner: %d", status)
	}
	if status, _ := call(t, New(db, nil).app(), "POST", "/sync", secret, body); status != 404 {
		t.Fatalf("sync without settings: %d", status)
	}

	status, out := call(t, a, "POST", "/sync", secret, body)
	if status != 200 || out["saved"] != float64(2) || out["removed"] != float64(0) {
		t.Fatalf("first sync: %d %v", status, out)
	}
	second.Japanese = "エルフの寿命は長い。"
	status, out = call(t, a, "POST", "/sync", secret, payload(t, false, second))
	if status != 200 || out["saved"] != float64(1) {
		t.Fatalf("update: %d %v", status, out)
	}
	var line string
	db.Raw("SELECT japanese_text FROM media_clips WHERE external_id = ?", second.ExternalID).Scan(&line)
	if line != "エルフの寿命は長い。" {
		t.Fatalf("update not saved: %q", line)
	}

	status, out = call(t, a, "GET", "/library", "", "")
	if status != 200 || out["total"] != float64(2) {
		t.Fatalf("library: %d %v", status, out)
	}
	status, out = call(t, a, "GET", "/library", "", "", "Account", "second")
	if status != 200 || out["total"] != float64(0) {
		t.Fatalf("another learner sees clips: %d %v", status, out)
	}

	status, out = call(t, a, "POST", "/sync", secret, payload(t, true, second))
	if status != 200 || out["removed"] != float64(1) {
		t.Fatalf("complete sync should remove the missing clip: %d %v", status, out)
	}
	_, out = call(t, a, "GET", "/library", "", "")
	series, _ := out["series"].([]any)
	if out["total"] != float64(1) || len(series) != 1 || series[0].(map[string]any)["title"] != "Frieren" {
		t.Fatalf("library after removal: %v", out)
	}
}

func (h *Handler) app() *fiber.App {
	a := fiber.New()
	a.Post("/sync", h.RequireToken, h.Sync)
	return a
}

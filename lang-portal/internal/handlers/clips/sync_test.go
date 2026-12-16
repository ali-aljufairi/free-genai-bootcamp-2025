package clips

import (
	"crypto/rand"
	"encoding/json"
	"io"
	"net/http/httptest"
	"os"
	"strconv"
	"strings"
	"testing"

	"lang-portal/internal/testdb"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

func database(t *testing.T) *gorm.DB {
	t.Helper()
	schema := "clips_" + strings.ToLower(rand.Text())
	db := testdb.Open(t, "CREATE SCHEMA "+schema+"; SET search_path = "+schema+", pg_catalog;")
	t.Cleanup(func() {
		if err := db.Exec("DROP SCHEMA " + schema + " CASCADE").Error; err != nil {
			t.Error(err)
		}
	})
	migration, err := os.ReadFile("../../database/migrations/00045_media_clips.sql")
	if err != nil {
		t.Fatal(err)
	}
	up, _, _ := strings.Cut(string(migration), "-- +goose Down")
	transcription, err := os.ReadFile("../../database/migrations/00046_clip_transcription.sql")
	if err != nil {
		t.Fatal(err)
	}
	extra, _, _ := strings.Cut(string(transcription), "-- +goose Down")
	up += extra
	review, err := os.ReadFile("../../database/migrations/00055_review_clip_transcripts.sql")
	if err != nil {
		t.Fatal(err)
	}
	extra, _, _ = strings.Cut(string(review), "-- +goose Down")
	up += extra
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

func app(db *gorm.DB) *fiber.App {
	h := New(db)
	a := fiber.New()
	a.Post("/sync", h.RequireToken, h.Sync)
	signedIn := func(c *fiber.Ctx) error {
		if c.Get("Account") == "second" {
			c.Locals("user_id", int64(22))
		} else {
			c.Locals("user_id", int64(11))
		}
		return c.Next()
	}
	a.Get("/library", signedIn, h.Library)
	a.Get("/transcripts", signedIn, h.PendingTranscript)
	a.Put("/transcripts/:id", signedIn, h.ReviewTranscript)
	a.Get("/clips/:id/playback", signedIn, h.Playback)
	a.Get("/links", signedIn, h.Links)
	a.Post("/links", signedIn, h.CreateLink)
	a.Delete("/links/:id", signedIn, h.DeleteLink)
	a.Get("/moments", signedIn, h.Moments)
	a.Post("/moments", signedIn, h.CreateMoment)
	a.Delete("/moments/:id", signedIn, h.DeleteMoment)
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
	raw, err := json.Marshal(Sync{Source: "jellyfin", Complete: complete, MediaOrigin: origin, Clips: clips})
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

// link makes a media link as the first learner and returns its id and token.
func link(t *testing.T, a *fiber.App, name string) (float64, string) {
	t.Helper()
	status, out := call(t, a, "POST", "/links", "", `{"name":"`+name+`"}`)
	token, _ := out["token"].(string)
	made, _ := out["link"].(map[string]any)
	if status != 201 || token == "" || made["name"] != name || made["source"] != "jellyfin" {
		t.Fatalf("create link returned incomplete metadata, status %d", status)
	}
	return made["id"].(float64), token
}

func TestSyncAndLibrary(t *testing.T) {
	db := database(t)
	a := app(db)
	_, token := link(t, a, "Living room Jellyfin")
	ready := func() {
		// Each link may sync once every few seconds; tests skip the wait.
		if err := db.Exec("UPDATE media_links SET last_sync_at = NULL").Error; err != nil {
			t.Fatal(err)
		}
	}
	first, second := good(), good()
	second.ExternalID = "fedcba9876543210"
	second.MediaURL = origin + "/Sorami/Clips/" + second.ExternalID + ".mp4"
	second.Series = "Frieren"
	second.Japanese = "魔法はイメージの世界だ。"
	body := payload(t, true, first, second)

	if status, _ := call(t, a, "POST", "/sync", "", body); status != 401 {
		t.Fatalf("missing token: %d", status)
	}
	if status, _ := call(t, a, "POST", "/sync", "smc_"+strings.Repeat("A", 43), body); status != 401 {
		t.Fatalf("unknown token: %d", status)
	}
	if status, _ := call(t, a, "POST", "/sync", token, body, "Origin", "https://evil.example.test"); status != 403 {
		t.Fatalf("browser request: %d", status)
	}
	elsewhere := good()
	elsewhere.MediaURL = "https://evil.example.test/a.mp4"
	if status, _ := call(t, a, "POST", "/sync", token, payload(t, false, elsewhere)); status != 400 {
		t.Fatalf("clip on another origin: %d", status)
	}

	status, out := call(t, a, "POST", "/sync", token, body)
	if status != 200 || out["saved"] != float64(2) || out["removed"] != float64(0) {
		t.Fatalf("first sync: %d %v", status, out)
	}
	if status, _ := call(t, a, "POST", "/sync", token, body); status != 429 {
		t.Fatalf("second sync straight away: %d", status)
	}
	ready()
	second.Japanese = "エルフの寿命は長い。"
	status, out = call(t, a, "POST", "/sync", token, payload(t, false, second))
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
	status, out = call(t, a, "GET", "/links", "", "")
	links, _ := out["links"].([]any)
	if status != 200 || len(links) != 1 {
		t.Fatalf("links: %d %v", status, out)
	}
	listed := links[0].(map[string]any)
	if listed["clips"] != float64(2) || listed["media_origin"] != origin || listed["token"] != nil {
		t.Fatalf("listed link: %v", listed)
	}

	ready()
	status, out = call(t, a, "POST", "/sync", token, payload(t, true, second))
	if status != 200 || out["removed"] != float64(1) {
		t.Fatalf("complete sync should remove the missing clip: %d %v", status, out)
	}
	_, out = call(t, a, "GET", "/library", "", "")
	series, _ := out["series"].([]any)
	if out["total"] != float64(1) || len(series) != 1 || series[0].(map[string]any)["title"] != "Frieren" {
		t.Fatalf("library after removal: %v", out)
	}
}

func TestLinks(t *testing.T) {
	db := database(t)
	a := app(db)
	id, token := link(t, a, "Main server")
	if status, _ := call(t, a, "POST", "/links", "", `{"name":"<b>bad</b>"}`); status != 400 {
		t.Fatalf("markup in name: %d", status)
	}
	for i := 1; i < MaxLinksPerUser; i++ {
		link(t, a, "Server")
	}
	if status, _ := call(t, a, "POST", "/links", "", `{"name":"One too many"}`); status != 409 {
		t.Fatalf("link limit: %d", status)
	}
	if status, _ := call(t, a, "POST", "/links", "", `{"name":"Theirs"}`, "Account", "second"); status != 201 {
		t.Fatalf("second learner has their own limit: %d", status)
	}
	if status, out := call(t, a, "POST", "/sync", token, payload(t, true, good())); status != 200 {
		t.Fatalf("sync: %d %v", status, out)
	}
	path := "/links/" + strconv.Itoa(int(id))
	if status, _ := call(t, a, "DELETE", path, "", "", "Account", "second"); status != 404 {
		t.Fatalf("another learner removed the link: %d", status)
	}
	if status, _ := call(t, a, "DELETE", path, "", ""); status != 200 {
		t.Fatalf("remove link: %d", status)
	}
	var left int64
	db.Raw("SELECT COUNT(*) FROM media_clips").Scan(&left)
	if left != 0 {
		t.Fatalf("clips kept after unlinking: %d", left)
	}
	if status, _ := call(t, a, "POST", "/sync", token, payload(t, true, good())); status != 401 {
		t.Fatalf("removed link still syncs: %d", status)
	}
}

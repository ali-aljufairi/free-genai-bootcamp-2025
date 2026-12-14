package clips

import (
	"fmt"
	"strconv"
	"testing"

	"github.com/gofiber/fiber/v2"
)

// Simulates Clerk and billing. Link tokens, owner lookup, migration, consent
// changes and quota enforcement use the production handlers and PostgreSQL.
func TestCloudConsentAndBudget(t *testing.T) {
	db := database(t)
	a := app(db)
	h := New(db)
	account := func(c *fiber.Ctx) error {
		id := int64(11)
		if c.Get("Account") == "second" {
			id = 22
		}
		c.Locals("user_id", id)
		return c.Next()
	}
	paid := func(c *fiber.Ctx) error {
		if c.Get("Plan") == "free" {
			return c.SendStatus(403)
		}
		return c.Next()
	}
	a.Put("/links/:id/transcription", account, paid, h.CloudConsent)
	a.Delete("/links/:id/transcription", account, h.CloudConsent)
	checkOwner := func(c *fiber.Ctx) error {
		if learner(c) != 11 || c.Locals("clerk_user_id") != "learner1" {
			return c.SendStatus(500)
		}
		return c.Next()
	}
	for _, method := range []string{"GET", "POST"} {
		a.Add(method, "/access", h.RequireToken, h.CloudOwner, checkOwner, paid, h.TranscriptionAccess)
	}
	id, token := link(t, a, "Home")
	path := "/links/" + strconv.Itoa(int(id)) + "/transcription"
	check := func(want int, method, path, token string, headers ...string) {
		t.Helper()
		got, _ := call(t, a, method, path, token, "", headers...)
		if got != want {
			t.Fatalf("%s %s: got %d, want %d", method, path, got, want)
		}
	}
	check(401, "POST", "/access", "")
	check(403, "GET", "/access", token)
	check(403, "POST", "/access", token)
	check(404, "PUT", path, "", "Account", "second")
	check(403, "PUT", path, "", "Plan", "free")
	check(200, "PUT", path, "")
	check(404, "DELETE", path, "", "Account", "second")
	check(403, "POST", "/access", token, "Origin", "https://study.example")
	check(403, "POST", "/access", token, "Plan", "free")
	check(204, "GET", "/access", token)
	var count int64
	if err := db.Table("media_transcription_usage").Count(&count).Error; err != nil || count != 0 {
		t.Fatal("preflight or denied request consumed quota")
	}
	check(204, "POST", "/access", token)
	id2, second := link(t, a, "Second server")
	check(403, "POST", "/access", second)
	check(200, "PUT", fmt.Sprintf("/links/%.0f/transcription", id2), "")
	if err := db.Exec("UPDATE media_transcription_usage SET requests = ? WHERE user_id=11", dailyTranscriptionRequests-1).Error; err != nil {
		t.Fatal(err)
	}
	check(204, "POST", "/access", second)
	check(429, "GET", "/access", token)
	check(429, "POST", "/access", token)
	if err := db.Exec("UPDATE media_transcription_usage SET usage_day = usage_day - 1 WHERE user_id=11").Error; err != nil {
		t.Fatal(err)
	}
	check(204, "POST", "/access", token)
	check(200, "DELETE", path, "", "Plan", "free")
	check(403, "POST", "/access", token)
	check(200, "DELETE", fmt.Sprintf("/links/%.0f", id2), "")
	check(401, "POST", "/access", second)
}

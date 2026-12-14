package trial

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"io"
	"net/http/httptest"
	"os"
	"regexp"
	"strings"
	"testing"
	"time"

	"lang-portal/internal/services"
	"lang-portal/internal/testdb"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

func TestCodes(t *testing.T) {
	format := regexp.MustCompile(`^([2-9A-HJ-NP-Z]{4}-){7}[2-9A-HJ-NP-Z]{4}$`)
	for range 32 {
		code := GenerateCode()
		if !format.MatchString(code) {
			t.Fatal("unexpected invitation format")
		}
		raw := strings.ReplaceAll(code, "-", "")
		want := sha256.Sum256([]byte(raw))
		for _, input := range []string{code, raw, strings.ToLower(raw), " " + strings.ToLower(code) + "\n"} {
			hash, err := CodeHash(input)
			if err != nil || !bytes.Equal(hash, want[:]) {
				t.Fatal("code did not normalize to the expected hash")
			}
		}
		for _, input := range []string{"", code[1:], raw + "A", "0" + raw[1:], "I" + raw[1:], "-" + code[1:], raw[:30] + "\nA"} {
			if _, err := CodeHash(input); err == nil {
				t.Fatal("accepted an invalid code")
			}
		}
	}
}

func database(t *testing.T) (*gorm.DB, *gorm.DB) {
	t.Helper()
	schema := "trial_" + strings.ToLower(rand.Text())
	path := "SET search_path = " + schema + ", pg_catalog; SET lock_timeout = '5s'; SET TIME ZONE 'America/New_York';"
	db := testdb.Open(t, "CREATE SCHEMA "+schema+"; "+path)
	t.Cleanup(func() {
		if err := db.Exec("DROP SCHEMA " + schema + " CASCADE").Error; err != nil {
			t.Error(err)
		}
	})
	peer := testdb.Open(t, path)
	sql, err := os.ReadFile("../../database/migrations/00041_trial_codes.sql")
	if err != nil {
		t.Fatal(err)
	}
	up, _, _ := strings.Cut(string(sql), "-- +goose Down")
	if err := db.Exec(`CREATE TABLE users(id BIGINT PRIMARY KEY, clerk_id TEXT NOT NULL UNIQUE);
		INSERT INTO users VALUES (11,'learner1'),(22,'learner2');` + up).Error; err != nil {
		t.Fatal(err)
	}
	return db, peer
}

func issue(t *testing.T, db *gorm.DB, deadline *time.Time) (string, []byte) {
	t.Helper()
	code := GenerateCode()
	hash, err := CodeHash(code)
	if err != nil {
		t.Fatal(err)
	}
	if err := db.Exec("INSERT INTO trial_codes(redeem_by,code_hash) VALUES (?,?)", deadline, hash).Error; err != nil {
		t.Fatal(err)
	}
	return code, hash
}

func TestRedeem(t *testing.T) {
	db, _ := database(t)
	plan, calls := "free", 0
	resolve := func(_ context.Context, subject, plans string) (string, error) {
		calls++
		if (subject != "learner1" && subject != "learner2") || plans != "u:free" {
			t.Error("missing verified billing identity")
		}
		if plan == "outage" {
			return "", errors.New("private billing error")
		}
		return plan, nil
	}
	h := New(db, resolve)
	app := fiber.New()
	app.Post("/redeem", func(c *fiber.Ctx) error {
		switch c.Get("Account") {
		case "first":
			c.Locals("user_id", int64(11))
			c.Locals("clerk_user_id", "learner1")
		case "second":
			c.Locals("user_id", int64(22))
			c.Locals("clerk_user_id", "learner2")
		case "mismatch":
			c.Locals("user_id", int64(11))
			c.Locals("clerk_user_id", "learner2")
		}
		c.Locals("clerk_plans", "u:free")
		return h.Redeem(c)
	})
	code, _ := issue(t, db, nil)
	check := func(account, body string, status int, reason string) time.Time {
		t.Helper()
		req := httptest.NewRequest("POST", "/redeem", strings.NewReader(body))
		req.Header.Set("Account", account)
		req.Header.Set("Content-Type", "application/json")
		res, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		data, err := io.ReadAll(res.Body)
		if err != nil || bytes.Contains(data, []byte(code)) || bytes.Contains(data, []byte("private billing error")) {
			t.Fatal("unsafe or unreadable response")
		}
		var got struct {
			Code    string
			Plan    string
			Expires time.Time `json:"trial_ends_at"`
		}
		if err := json.Unmarshal(data, &got); err != nil {
			t.Fatal(err)
		}
		if res.StatusCode != status || got.Code != reason || res.Header.Get("Cache-Control") != "private, no-store" {
			t.Fatalf("got %d %q, want %d %q", res.StatusCode, got.Code, status, reason)
		}
		if status == 200 && (got.Plan != "pro" || !got.Expires.After(time.Now())) {
			t.Fatal("missing trial entitlement")
		}
		return got.Expires
	}
	payload := func(s string) string { return `{"code":"` + s + `"}` }
	body := payload(code)
	check("", body, 401, "")
	past := time.Now().Add(-time.Hour)
	stale, _ := issue(t, db, &past)
	for _, invalid := range []string{"", "{}", body + "{}", payload(stale), payload(GenerateCode()), payload("abc"), `{"user_id":22,"code":"` + code + `"}`, strings.Repeat(" ", 513) + body} {
		check("first", invalid, 400, "TRIAL_INVALID")
	}
	if calls != 0 {
		t.Fatal("invalid submissions must not make billing requests")
	}
	for _, plan = range []string{"pro", "basic"} {
		check("first", body, 409, "PLAN_ACTIVE")
	}
	for _, plan = range []string{"outage", "unknown", ""} {
		check("first", body, 503, "SUBSCRIPTION_UNAVAILABLE")
	}
	plan = "free"
	check("mismatch", body, 503, "SUBSCRIPTION_UNAVAILABLE")
	end := check("first", body, 200, "")
	t.Setenv("CLERK_SECRET_KEY", "")
	access := services.NewSubscriptionService(db)
	grant, err := access.Resolve(t.Context(), 11, "learner1", "u:free")
	if err != nil || grant.Plan != "pro" || grant.TrialEndsAt == nil || !grant.TrialEndsAt.Equal(end) {
		t.Fatalf("redeemed grant is not active: %v", err)
	}
	for _, id := range []int64{11, 22} {
		other, err := access.Resolve(t.Context(), id, "learner2", "u:free")
		if err != nil || other.Plan != "free" || other.TrialEndsAt != nil {
			t.Fatalf("grant transferred to another subject: %v", err)
		}
	}
	plan = "outage"
	beforeRetry := calls
	if !check("first", payload(strings.ToLower(strings.ReplaceAll(code, "-", ""))), 200, "").Equal(end) {
		t.Fatal("retry extended the trial")
	}
	check("second", body, 400, "TRIAL_INVALID")
	check("mismatch", body, 503, "SUBSCRIPTION_UNAVAILABLE")
	if calls != beforeRetry {
		t.Fatal("retried an established grant against billing")
	}
	plan = "free"
	next, _ := issue(t, db, nil)
	check("first", payload(next), 409, "TRIAL_USED")
	if err := db.Exec("UPDATE trial_codes SET redeemed_at = '2023-12-31T23:59:59Z' WHERE user_id=11").Error; err != nil {
		t.Fatal(err)
	}
	var feb bool
	if err := db.Raw("SELECT expires_at = '2024-02-29T23:59:59Z'::timestamptz FROM trial_codes WHERE user_id=11").Row().Scan(&feb); err != nil || !feb {
		t.Fatal("did not expire at two calendar months UTC")
	}
	check("first", body, 409, "TRIAL_USED")
	check("first", payload(next), 409, "TRIAL_USED")
	check("second", payload(next), 200, "")
}

func TestConcurrentRedemptions(t *testing.T) {
	for _, tc := range []struct {
		name string
		user int64
		same bool
		want error
	}{
		{"two learners one code", 22, true, errInvalid},
		{"one learner two codes", 11, false, errUsed},
		{"duplicate retries", 11, true, nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			db, peer := database(t)
			_, a := issue(t, db, nil)
			b := a
			if !tc.same {
				_, b = issue(t, db, nil)
			}
			type outcome struct {
				end time.Time
				err error
			}
			start, results := make(chan struct{}), make(chan outcome, 2)
			attempt := func(tx *gorm.DB, id int64, hash []byte) {
				<-start
				subject := "learner1"
				if id == 22 {
					subject = "learner2"
				}
				end, err := claim(tx, id, subject, hash)
				results <- outcome{end, err}
			}
			go attempt(db, 11, a)
			go attempt(peer, tc.user, b)
			close(start)
			first, second := <-results, <-results
			if first.err != nil {
				first, second = second, first
			}
			if first.err != nil || !errors.Is(second.err, tc.want) || (tc.want == nil && !first.end.Equal(second.end)) {
				t.Fatalf("unexpected results: %v %v", first.err, second.err)
			}
			var count int
			if err := db.Raw("SELECT count(*) FROM trial_codes WHERE redeemed_at IS NOT NULL").Row().Scan(&count); err != nil || count != 1 {
				t.Fatal("expected exactly one redeemed code")
			}
		})
	}
}

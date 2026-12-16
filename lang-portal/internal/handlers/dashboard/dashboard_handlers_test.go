package dashboard

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"strings"
	"testing"
	"time"

	"lang-portal/internal/handlers/furigana"
	"lang-portal/internal/testdb"

	"github.com/gofiber/fiber/v2"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

type testDictionaryCountCache struct {
	value    string
	getErr   error
	setErr   error
	key      string
	setValue string
	ttl      time.Duration
	gets     int
}

func (c *testDictionaryCountCache) Get(_ context.Context, key string) (string, error) {
	c.gets++
	c.key = key
	if c.getErr != nil {
		return "", c.getErr
	}
	if c.value == "" {
		return "", errors.New("cache miss")
	}
	return c.value, nil
}

func (c *testDictionaryCountCache) Set(_ context.Context, key, value string, ttl time.Duration) error {
	c.key, c.setValue, c.ttl = key, value, ttl
	if c.setErr != nil {
		return c.setErr
	}
	c.value = value
	return nil
}

func TestStudyProgressCacheOnlySharesDictionaryCount(t *testing.T) {
	db := testdb.Open(t, `
		CREATE TEMP TABLE words (id BIGINT PRIMARY KEY);
		CREATE TEMP TABLE progress (user_id BIGINT, item_type TEXT, item_id BIGINT, seen_cnt INT);
		CREATE TEMP TABLE study_sessions (id BIGINT, user_id BIGINT);
		CREATE TEMP TABLE review_items (session_id BIGINT, item_type TEXT, item_id BIGINT, correct BOOLEAN);
		INSERT INTO words VALUES (1), (2), (3);
		INSERT INTO progress VALUES (10, 'word', 1, 1), (10, 'word', 999, 1), (20, 'word', 2, 1);
	`)
	cache := &testDictionaryCountCache{}
	h := NewDashboardHandler(db)
	h.wordCountCache = cache
	request := func(userID int64) StudyProgress {
		t.Helper()
		app := fiber.New()
		app.Use(func(c *fiber.Ctx) error { c.Locals("user_id", userID); return c.Next() })
		app.Get("/progress", h.GetStudyProgress)
		var got StudyProgress
		get(t, app, "/progress", http.StatusOK, &got)
		return got
	}
	if got := request(10); got != (StudyProgress{TotalWordsStudied: 1, TotalAvailableWords: 3}) {
		t.Fatalf("learner 10 progress = %+v", got)
	}
	if cache.key != dictionaryWordCountCacheKey || cache.setValue != "3" || cache.ttl != time.Minute {
		t.Fatalf("dictionary cache write key/value/TTL = %q/%q/%s", cache.key, cache.setValue, cache.ttl)
	}
	if got := request(20); got != (StudyProgress{TotalWordsStudied: 1, TotalAvailableWords: 3}) {
		t.Fatalf("learner 20 progress = %+v", got)
	}
	if cache.gets != 2 {
		t.Fatalf("cache reads = %d, want 2", cache.gets)
	}
	if err := db.Exec("INSERT INTO progress VALUES (10, 'word', 3, 1)").Error; err != nil {
		t.Fatal(err)
	}
	if got := request(10); got.TotalWordsStudied != 2 || got.TotalAvailableWords != 3 {
		t.Fatalf("studied count was cached: %+v", got)
	}
	if got := request(20); got.TotalWordsStudied != 1 || got.TotalAvailableWords != 3 {
		t.Fatalf("learner 20 progress changed with learner 10: %+v", got)
	}
	for _, value := range []string{"1", "-1", "invalid"} {
		cache.value, cache.setValue = value, ""
		if got := request(10); got.TotalWordsStudied != 2 || got.TotalAvailableWords != 3 || cache.setValue != "3" {
			t.Fatalf("invalid dictionary cache entry %q was not refreshed: progress=%+v cache=%q", value, got, cache.setValue)
		}
	}
}

func TestStudyProgressCacheFailureFallsBackToDatabase(t *testing.T) {
	db := testdb.Open(t, `
		CREATE TEMP TABLE words (id BIGINT PRIMARY KEY);
		CREATE TEMP TABLE progress (user_id BIGINT, item_type TEXT, item_id BIGINT, seen_cnt INT);
		CREATE TEMP TABLE study_sessions (id BIGINT, user_id BIGINT);
		CREATE TEMP TABLE review_items (session_id BIGINT, item_type TEXT, item_id BIGINT, correct BOOLEAN);
		INSERT INTO words VALUES (1), (2);
	`)
	cache := &testDictionaryCountCache{getErr: errors.New("Valkey unavailable"), setErr: errors.New("Valkey unavailable")}
	h := NewDashboardHandler(db)
	h.wordCountCache = cache
	count, err := h.dictionaryWordCount(context.Background(), 0)
	if err != nil || count != 2 {
		t.Fatalf("dictionary count after cache failure = %d, %v", count, err)
	}
}

func TestDictionaryCacheIOHonorsDeadline(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Millisecond)
	defer cancel()
	started := time.Now()
	release := make(chan struct{})
	_, err := runDictionaryCacheIO(ctx, func() (string, error) {
		<-release
		return "", nil
	})
	close(release)
	if err != context.DeadlineExceeded {
		t.Fatalf("cache operation error = %v, want deadline exceeded", err)
	}
	if elapsed := time.Since(started); elapsed > 100*time.Millisecond {
		t.Fatalf("cache deadline took %s", elapsed)
	}
}

func TestStreak(t *testing.T) {
	for _, tc := range []struct {
		name string
		ages []int
		want int
	}{
		{"no activity", nil, 0},
		{"today", []int{0}, 1},
		{"completed yesterday", []int{1, 2, 3}, 3},
		{"break", []int{0, 1, 3, 4}, 2},
		{"missed yesterday", []int{0, 2}, 1},
		{"expired", []int{2, 3}, 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			today := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
			calendar := activityCalendar{Today: today.Format(time.DateOnly)}
			for _, age := range tc.ages {
				calendar.Dates = append(calendar.Dates, today.AddDate(0, 0, -age).Format(time.DateOnly))
			}
			if got := calendar.streak(); got != tc.want {
				t.Fatalf("streak = %d, want %d", got, tc.want)
			}
		})
	}
}

func dashboardApp(db *gorm.DB, userID int64) *fiber.App {
	app := fiber.New()
	h := NewDashboardHandler(db)
	app.Use(func(c *fiber.Ctx) error {
		if userID != 0 {
			c.Locals("user_id", userID)
		}
		return c.Next()
	})
	app.Get("/learning", h.GetLearning)
	app.Get("/stats", h.GetQuickStats)
	app.Put("/progress", h.SetDailyProgress)
	app.Get("/progress", h.GetStudyProgress)
	app.Get("/dates", h.GetActivityDates)
	app.Get("/recent", h.GetRecentActivities)
	app.Get("/last", h.GetLastStudySession)
	return app
}

func get(t *testing.T, app *fiber.App, path string, wantStatus int, output any) {
	t.Helper()
	res, err := app.Test(httptest.NewRequest(http.MethodGet, path, nil))
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != wantStatus {
		t.Fatalf("%s status = %d, want %d", path, res.StatusCode, wantStatus)
	}
	if output != nil {
		if err := json.NewDecoder(res.Body).Decode(output); err != nil {
			t.Fatal(err)
		}
	}
}

func TestDashboardRequiresLearner(t *testing.T) {
	for _, id := range []int64{-1, 0} {
		app := dashboardApp(nil, id)
		for _, path := range []string{"/learning", "/learning?furigana=1", "/stats", "/dates", "/progress", "/recent", "/last"} {
			get(t, app, path, http.StatusUnauthorized, nil)
		}
	}
}

func TestZoneCatalogDoesNotCacheLearners(t *testing.T) {
	db := testdb.Open(t, `
		CREATE TEMP TABLE user_settings (user_id bigint PRIMARY KEY, timezone text);
		INSERT INTO user_settings VALUES (1, 'Asia/Tokyo'), (2, 'America/Los_Angeles'), (3, 'Invalid/Zone'), (4, NULL);
	`)
	catalogReads := 0
	if err := db.Callback().Row().After("gorm:row").Register("test:count_zone_reads", func(tx *gorm.DB) {
		if strings.Contains(tx.Statement.SQL.String(), "pg_timezone_names") {
			catalogReads++
		}
	}); err != nil {
		t.Fatal(err)
	}
	h := NewDashboardHandler(db)
	check := func(id int64, want string) {
		t.Helper()
		if got, err := h.learnerZone(id); err != nil || got != want {
			t.Fatalf("learner %d zone = %q, %v, want %q", id, got, err, want)
		}
	}
	check(1, "Asia/Tokyo")
	check(2, "America/Los_Angeles")
	check(3, "UTC")
	check(4, "UTC")
	check(5, "UTC")
	if err := db.Exec("UPDATE user_settings SET timezone = 'Pacific/Honolulu' WHERE user_id = 1").Error; err != nil {
		t.Fatal(err)
	}
	check(1, "Pacific/Honolulu")
	check(2, "America/Los_Angeles")
	if catalogReads != 1 {
		t.Fatalf("expected one catalog read, got %d", catalogReads)
	}
	h.zones = nil
	check(1, "Pacific/Honolulu")
	check(3, "UTC")
}

func TestDashboardPostgres(t *testing.T) {
	dsn := os.Getenv("SORAMI_DASHBOARD_TEST_DSN")
	if dsn == "" {
		t.Skip("set SORAMI_DASHBOARD_TEST_DSN for PostgreSQL integration checks")
	}
	if err := furigana.WarmUp(); err != nil {
		t.Fatal(err)
	}
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		t.Fatal("could not open the dashboard test database")
	}
	pool, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	tx := db.Begin()
	if tx.Error != nil {
		t.Fatal(tx.Error)
	}
	defer tx.Rollback()
	exec := func(query string) {
		t.Helper()
		if err := tx.Exec(query).Error; err != nil {
			t.Fatal(err)
		}
	}
	exec(`
	SET LOCAL search_path = pg_temp, pg_catalog;
	SET LOCAL TIME ZONE 'UTC';
	CREATE TEMP TABLE quiz_clips (id bigint PRIMARY KEY, user_id bigint);
	CREATE TEMP TABLE user_settings (user_id BIGINT PRIMARY KEY, timezone TEXT);
	CREATE TEMP TABLE daily_review_adjustment (user_id BIGINT PRIMARY KEY, review_day DATE, zone TEXT, adjustment BIGINT);
	CREATE TEMP TABLE enhanced_study_sessions (
		id BIGINT PRIMARY KEY, user_id BIGINT, session_type TEXT, notes JSONB,
		started_at TIMESTAMPTZ, ended_at TIMESTAMPTZ, created_at TIMESTAMPTZ DEFAULT now(),
		total_correct INT DEFAULT 0, total_incorrect INT DEFAULT 0
	);
	CREATE TEMP TABLE learning_activities (
		id BIGINT, user_id BIGINT, activity_type TEXT, started_at TIMESTAMPTZ, completed_at TIMESTAMPTZ
	);
	CREATE TEMP TABLE chat_sessions (id BIGINT, user_id BIGINT, messages JSONB, started_at TIMESTAMPTZ);
	CREATE TEMP TABLE chat_messages (session_id BIGINT, sender TEXT, message TEXT, created_at TIMESTAMPTZ);
	CREATE TEMP TABLE progress (
		user_id BIGINT, item_type TEXT, item_id BIGINT, seen_cnt INT, correct_cnt INT,
		last_seen TIMESTAMPTZ, next_due TIMESTAMPTZ
	);
	CREATE TEMP TABLE study_sessions (id BIGINT, user_id BIGINT);
	CREATE TEMP TABLE review_items (session_id BIGINT, item_type TEXT, item_id BIGINT, correct BOOLEAN, created_at TIMESTAMPTZ);
	CREATE TEMP TABLE words (id BIGINT PRIMARY KEY, kana TEXT, kanji TEXT, romaji TEXT, english TEXT, part_of_speech TEXT, jlpt INT, audio_path TEXT);
	CREATE TEMP TABLE kanji (id BIGINT PRIMARY KEY, meanings JSONB, onyomi TEXT, kunyomi TEXT, character TEXT, jlpt INT, audio_path TEXT);
	CREATE TEMP TABLE word_practice_senses (
		headword TEXT, preference INTEGER, kana TEXT, romaji TEXT, english TEXT, part_of_speech TEXT
	);
	ALTER TABLE kanji ADD COLUMN heisig_en TEXT, ADD COLUMN detail TEXT;
	CREATE TEMP TABLE jlpt_questions (id BIGINT PRIMARY KEY, tag TEXT, raw_data JSONB);
	CREATE TEMP TABLE jlpt_grammar_questions (
		id BIGINT PRIMARY KEY, question_id BIGINT, answers JSONB, correct_answer_index INT, question_text TEXT
	);
	CREATE TEMP TABLE jlpt_reading_questions (LIKE jlpt_grammar_questions, passage TEXT);
	INSERT INTO kanji (id,meanings,character) VALUES (5, '["sky"]', '空'), (8, NULL, '山'), (9,'["sea"]','海');
	INSERT INTO jlpt_questions VALUES (90, 'grammar', '{}'),
		(91, 'read', '{"general":{"txt_read":"日本語"}}'),
		(92, 'read', '{}'), (93, 'read', '{"general":{"txt_read":"<img alt=駅>"}}');
	INSERT INTO jlpt_grammar_questions VALUES
		(6,90,'["a","b"]',0,'Question'),(60,90,'["a","b"]',2,'Bad index'),
		(61,90,'[]',0,'No choices'),(62,91,'["a","b"]',0,'Wrong tag'),
		(63,90,'["山　の上","山 の上","海"]',1,'Duplicate correct choice');
	INSERT INTO jlpt_reading_questions VALUES
		(7,91,'["a","b"]',1,'Question','Japanese'),
		(70,91,'["","b"]',0,'Empty choice','Japanese'),
		(71,92,'["a","b"]',0,'Missing source','Reading Passage'),
		(72,93,'["a","b"]',0,'Image only','Station'),
		(73,91,'["山"," <b>空</b> ","空"]',0,'Duplicate distractor','Japanese');
	CREATE TEMP TABLE groups (id BIGINT, user_id BIGINT);
	INSERT INTO groups VALUES (8,7), (9,8);
	INSERT INTO words (id,kana,english) VALUES (100,'そら','sky'), (101,'くも','cloud'), (102,NULL,NULL);
	INSERT INTO enhanced_study_sessions (id,user_id,session_type,notes,started_at,ended_at) VALUES
		(1,7,'jlpt_practice','{"reading_config":{}}',now(),NULL),
		(2,7,'kanji_study',NULL,CURRENT_DATE - 1,NULL),
		(3,8,'vocabulary_review',NULL,now(),now());
	INSERT INTO learning_activities VALUES (1,7,'word_builder',CURRENT_DATE - 2,NULL);
	INSERT INTO chat_sessions VALUES (1,7,'[]',CURRENT_DATE - 3), (2,7,'[{"role":"assistant"}]',CURRENT_DATE - 4);
	INSERT INTO study_sessions VALUES (1,7), (2,8);
	INSERT INTO review_items VALUES (1,'word',102,NULL,now()), (2,'word',102,true,now());
	INSERT INTO progress VALUES (8,'word',102,1,1,now(),now()), (7,'word',102,0,0,now(),NULL);
	`)
	app := dashboardApp(tx, 7)
	var stats QuickStats
	type calendarResponse struct {
		Today string
		Dates []string
	}
	var dates calendarResponse
	var recent struct {
		Items []RecentActivity
		Total int
	}
	var progress StudyProgress
	get(t, app, "/stats", 200, &stats)
	if stats != (QuickStats{TotalStudySessions: 2, TotalActiveGroups: 1}) {
		t.Fatalf("starts, empty chats, or another learner counted as practice: %+v", stats)
	}
	get(t, app, "/dates", 200, &dates)
	if dates.Dates == nil || len(dates.Dates) != 0 {
		t.Fatalf("empty dates = %#v", dates.Dates)
	}
	get(t, app, "/progress", 200, &progress)
	if progress != (StudyProgress{TotalAvailableWords: 3}) {
		t.Fatalf("empty progress = %+v", progress)
	}
	get(t, app, "/recent?limit=1", 200, &recent)
	if recent.Total != 1 || len(recent.Items) != 1 || recent.Items[0].Type != "reading" || recent.Items[0].Description != "Started" {
		t.Fatalf("starts must remain visible in recent activity: %+v", recent)
	}
	var last struct{ ID int }
	get(t, app, "/last", 200, &last)
	if last.ID != 1 {
		t.Fatalf("last session ID = %d", last.ID)
	}

	exec(`
	UPDATE enhanced_study_sessions SET ended_at = now() WHERE id = 2;
	INSERT INTO enhanced_study_sessions (id,user_id,session_type,notes,started_at,ended_at) VALUES
		(4,7,'jlpt_practice','{"grammar_config":{},"kind":"grammar","questions":[]}',CURRENT_DATE - 9,CURRENT_DATE - 1);
	UPDATE learning_activities SET completed_at = CURRENT_DATE - 2 WHERE id = 1;
	UPDATE chat_sessions SET messages = '[{"role":"user","content":"こんにちは"}]' WHERE id = 1;
	INSERT INTO chat_messages VALUES (2,'user','こんにちは',CURRENT_DATE - 4);
	INSERT INTO review_items VALUES (1,'word',100,false,CURRENT_DATE - 5),(1,'word',101,true,CURRENT_DATE - 5);
	INSERT INTO progress VALUES
		(7,'word',100,1,0,now(),now()),
		(7,'word',999,1,0,now(),now()),
		(7,'kanji',8,1,1,now(),now()),
		(7,'grammar_question',60,1,1,now(),now()),
		(7,'grammar_question',61,1,1,now(),now()),
		(7,'grammar_question',62,1,1,now(),now()),
		(7,'grammar_question',63,1,1,now(),now()),
		(7,'reading_question',70,1,1,now(),now()),
		(7,'reading_question',71,1,1,now(),now()),
		(7,'reading_question',72,1,1,now(),now()),
		(7,'reading_question',73,1,1,now(),now()),
		(7,'kanji',5,1,1,CURRENT_DATE - 6,now()),
		(7,'grammar_question',6,1,0,now(),now()),
		(7,'reading_question',7,1,1,now(),now()),
		(7,'grammar',1,1,0,now(),now()),
		(7,'reading',2,1,1,now(),now()),
		(8,'grammar_question',63,1,1,now(),now()),
		(8,'reading_question',7,1,1,now(),now()),
		(7,'word',101,1,0,now(),CURRENT_DATE + 1);
	`)
	get(t, app, "/stats", 200, &stats)
	if stats.TotalStudySessions != 3 || stats.TotalSessionsCompleted != 2 || stats.StudyStreakDays != 7 || stats.ItemsInReview != 4 {
		t.Fatalf("after completion: %+v", stats)
	}
	if stats.ReviewCounts != (ReviewCounts{Vocabulary: 1, Kanji: 1, Grammar: 1, Reading: 1}) {
		t.Fatalf("review counts included invalid or missing content: %+v", stats.ReviewCounts)
	}
	var other QuickStats
	get(t, dashboardApp(tx, 8), "/stats", 200, &other)
	if other.ReviewCounts != (ReviewCounts{Reading: 1}) {
		t.Fatalf("review counts for second learner: %+v", other.ReviewCounts)
	}
	exec("UPDATE progress SET next_due = CURRENT_DATE + 1 WHERE user_id = 7 AND item_type <> 'reading_question'")
	get(t, app, "/stats", 200, &stats)
	if stats.ReviewCounts != (ReviewCounts{Reading: 1}) || stats.ItemsInReview != 1 {
		t.Fatalf("single remaining review queue: %+v", stats)
	}
	get(t, app, "/progress", 200, &progress)
	if progress != (StudyProgress{TotalWordsStudied: 2, TotalAvailableWords: 3}) {
		t.Fatalf("deduplicated progress = %+v", progress)
	}
	get(t, app, "/dates", 200, &dates)
	var today time.Time
	if err := tx.Raw("SELECT CURRENT_DATE").Scan(&today).Error; err != nil {
		t.Fatal(err)
	}
	var expected []string
	for day := 0; day < 7; day++ {
		expected = append(expected, today.AddDate(0, 0, -day).Format(time.DateOnly))
	}
	if dates.Today != expected[0] || !reflect.DeepEqual(dates.Dates, expected) {
		t.Fatalf("calendar = %+v, want %+v", dates.Dates, expected)
	}
	get(t, app, "/recent?limit=3", 200, &recent)
	if recent.Total != 3 || len(recent.Items) != 3 || recent.Items[1].Description != "Completed" || recent.Items[1].Type != "kanji" {
		t.Fatalf("mixed activity: %+v", recent)
	}
	exec(`
	INSERT INTO words (id,kana,english) VALUES (104,'はし','bridge'),(105,' はし ','chopsticks');
	INSERT INTO progress VALUES (7,'word',104,1,0,now(),now()),(7,'word',105,1,0,now(),now());
	DELETE FROM kanji WHERE id = 9;
	UPDATE progress SET next_due = now() WHERE user_id=7 AND item_type='kanji';
	`)
	get(t, app, "/stats", 200, &stats)
	if stats.ReviewCounts != (ReviewCounts{Reading: 1}) || stats.ItemsInReview != 1 {
		t.Fatalf("ambiguous or single-choice card included in review counts: %+v", stats)
	}
	exec(`
	SET LOCAL TIME ZONE 'Pacific/Honolulu';
	INSERT INTO user_settings VALUES (9, 'Asia/Tokyo'), (10, 'Invalid/Zone'), (11, 'America/Los_Angeles');
	INSERT INTO enhanced_study_sessions (id, user_id, ended_at) VALUES
		(5, 9, (DATE(now() AT TIME ZONE 'Asia/Tokyo') + TIME '00:05') AT TIME ZONE 'Asia/Tokyo'),
		(6, 9, (DATE(now() AT TIME ZONE 'Asia/Tokyo') - INTERVAL '1 minute') AT TIME ZONE 'Asia/Tokyo'),
		(7, 10, '2024-11-03 00:01:00+00'),
		(8, 11, '2024-11-03 08:30:00+00'),
		(9, 11, '2024-11-03 09:30:00+00');
	`)
	var tokyo time.Time
	if err := tx.Raw("SELECT DATE(now() AT TIME ZONE 'Asia/Tokyo')").Scan(&tokyo).Error; err != nil {
		t.Fatal(err)
	}
	tokyoApp := dashboardApp(tx, 9)
	get(t, tokyoApp, "/dates", 200, &dates)
	if dates.Today != tokyo.Format(time.DateOnly) || !reflect.DeepEqual(dates.Dates, []string{dates.Today, tokyo.AddDate(0, 0, -1).Format(time.DateOnly)}) {
		t.Fatalf("local midnight in Tokyo: %+v", dates)
	}
	get(t, tokyoApp, "/stats", 200, &stats)
	if stats.StudyStreakDays != 2 {
		t.Fatalf("local midnight streak = %d", stats.StudyStreakDays)
	}
	var defaultStats map[string]json.RawMessage
	get(t, tokyoApp, "/stats", 200, &defaultStats)
	if _, exists := defaultStats["calendar"]; exists {
		t.Fatalf("default stats response unexpectedly includes calendar: %v", defaultStats)
	}
	type statsWithCalendar struct {
		QuickStats
		Calendar calendarResponse `json:"calendar"`
	}
	var tokyoCombined statsWithCalendar
	get(t, tokyoApp, "/stats?include_calendar=1", 200, &tokyoCombined)
	if tokyoCombined.QuickStats != stats {
		t.Fatalf("combined Tokyo stats = %+v, want ordinary stats %+v", tokyoCombined.QuickStats, stats)
	}
	if !reflect.DeepEqual(tokyoCombined.Calendar, dates) || tokyoCombined.Calendar.Today != tokyo.Format(time.DateOnly) || tokyoCombined.StudyStreakDays != 2 {
		t.Fatalf("combined Tokyo calendar/streak = %+v/%d, want %+v/2", tokyoCombined.Calendar, tokyoCombined.StudyStreakDays, dates)
	}
	exec(`
	UPDATE enhanced_study_sessions SET
		session_type = 'vocabulary_review', started_at = ended_at - INTERVAL '10 minutes',
		notes = '{"flashcard_config":{"flashcard_type":"word","content_source":"srs"},"card_count":50}',
		total_correct = 0, total_incorrect = 1 WHERE id IN (5, 6);
	INSERT INTO enhanced_study_sessions (id, user_id, session_type, ended_at, notes, total_correct, total_incorrect) VALUES
		(10, 9, 'kanji_study', now(), '{"flashcard_config":{"flashcard_type":"kanji","content_source":"srs"}}', 1, 1),
		(11, 9, 'jlpt_practice', now(), '{"grammar_config":{"use_srs":true}}', 1, 0),
		(12, 9, 'jlpt_practice', now(), '{"reading_config":{"use_srs":true}}', 1, 2),
		(13, 9, 'jlpt_practice', NULL, '{"reading_config":{"use_srs":true}}', 20, 0),
		(14, 9, 'jlpt_practice', now(), '{"grammar_config":{"use_srs":false}}', 20, 0),
		(15, 9, 'vocabulary_review', now(), '{"flashcard_config":{"content_source":"unit"}}', 20, 0),
		(16, 9, 'speech', now(), '{"grammar_config":{"use_srs":true}}', 20, 0),
		(17, 10, 'vocabulary_review', now(), '{"flashcard_config":{"content_source":"srs"}}', 20, 0);
	INSERT INTO progress VALUES (9, 'word', 100, 25, 20, now(), now() + INTERVAL '1 day');
	`)
	for range 2 {
		get(t, tokyoApp, "/stats", 200, &stats)
		if stats.ReviewsCompletedToday != 7 {
			t.Fatalf("graded reviews on the learner's day = %d, want 7", stats.ReviewsCompletedToday)
		}
	}
	adjust := func(app *fiber.App, day, fields string, want int) {
		t.Helper()
		req := httptest.NewRequest(http.MethodPut, "/progress", strings.NewReader(`{"day":"`+day+`",`+fields+`}`))
		req.Header.Set("Content-Type", "application/json")
		res, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		if res.StatusCode != want {
			t.Fatalf("adjust status = %d, want %d", res.StatusCode, want)
		}
	}
	day := tokyo.Format(time.DateOnly)
	fields := `"recorded":7,"count":2`
	adjust(dashboardApp(nil, 0), day, fields, 401)
	adjust(tokyoApp, day, `"recorded":7,"count":-1`, 400)
	adjust(tokyoApp, day, `"recorded":7`, 400)
	adjust(tokyoApp, "2020-01-01", fields, 409)
	adjust(tokyoApp, day, `"recorded":5,"count":2`, 409)
	for range 2 {
		adjust(tokyoApp, day, fields, 204)
		get(t, tokyoApp, "/stats", 200, &stats)
		if stats.ReviewsCompletedToday != 7 || stats.DailyReviewProgress != 2 {
			t.Fatalf("correction changed recorded reviews: %+v", stats)
		}
	}
	exec("UPDATE enhanced_study_sessions SET total_correct = total_correct + 1 WHERE id = 10")
	get(t, tokyoApp, "/stats", 200, &stats)
	if stats.DailyReviewProgress != 3 || stats.ReviewsCompletedToday != 8 {
		t.Fatalf("new review after correction: %+v", stats)
	}
	adjust(tokyoApp, day, fields, 409)
	get(t, dashboardApp(tx, 10), "/stats", 200, &stats)
	if stats.ReviewsCompletedToday != 20 || stats.DailyReviewProgress != 20 {
		t.Fatalf("other learner's UTC review count = %d, want 20", stats.ReviewsCompletedToday)
	}
	exec("UPDATE daily_review_adjustment SET review_day = review_day - 1")
	get(t, tokyoApp, "/stats", 200, &stats)
	if stats.DailyReviewProgress != 8 {
		t.Fatalf("previous day's correction carried over: %+v", stats)
	}
	adjust(tokyoApp, day, `"recorded":8,"count":0`, 204)
	get(t, tokyoApp, "/stats", 200, &stats)
	if stats.DailyReviewProgress != 0 {
		t.Fatalf("zero adjustment: %+v", stats)
	}
	adjust(tokyoApp, day, `"recorded":8,"count":8`, 204)
	get(t, tokyoApp, "/stats", 200, &stats)
	if stats.DailyReviewProgress != 8 {
		t.Fatalf("reset: %+v", stats)
	}
	get(t, dashboardApp(tx, 10), "/dates", 200, &dates)
	if dates.Today != today.Format(time.DateOnly) || !reflect.DeepEqual(dates.Dates, []string{dates.Today, "2024-11-03"}) {
		t.Fatalf("invalid time zone fallback: %+v", dates)
	}
	get(t, dashboardApp(tx, 11), "/dates", 200, &dates)
	if !reflect.DeepEqual(dates.Dates, []string{"2024-11-03"}) {
		t.Fatalf("repeated daylight-saving hour: %+v", dates)
	}
	losAngelesApp := dashboardApp(tx, 11)
	var losAngelesStats QuickStats
	get(t, losAngelesApp, "/stats", 200, &losAngelesStats)
	var losAngelesCombined statsWithCalendar
	get(t, losAngelesApp, "/stats?include_calendar=1", 200, &losAngelesCombined)
	if losAngelesCombined.QuickStats != losAngelesStats {
		t.Fatalf("combined Los Angeles stats = %+v, want ordinary stats %+v", losAngelesCombined.QuickStats, losAngelesStats)
	}
	if !reflect.DeepEqual(losAngelesCombined.Calendar, dates) || !reflect.DeepEqual(losAngelesCombined.Calendar.Dates, []string{"2024-11-03"}) {
		t.Fatalf("combined Los Angeles calendar = %+v, want %+v", losAngelesCombined.Calendar, dates)
	}
	exec(`
        INSERT INTO quiz_clips VALUES(17,21),(18,22);
        INSERT INTO progress VALUES
        (21,'clip_question',17,3,1,now(),now()),
        (21,'clip_question',18,3,1,now(),now()),
        (21,'kanji',5,3,1,now(),now()+interval '1 day'),
        (21,'kanji',8,3,0,now()-interval '50 days',NULL),
        (22,'kanji',8,4,1,now(),NULL);
        INSERT INTO enhanced_study_sessions(id,user_id,session_type,started_at,ended_at,notes,total_correct,total_incorrect) VALUES
        (100,21,'mixed',now(),now(),'{"kind":"clip","clip_config":{"use_srs":true}}',3,1),
        (101,21,'mixed',now(),NULL,'{"kind":"clip"}',0,0),
        (102,22,'mixed',now(),now(),'{"kind":"clip"}',1,4),
        (103,21,'mixed',now()-interval '50 days',now()-interval '50 days','{"kind":"clip"}',3,1);
    `)
	mine := dashboardApp(tx, 21)
	var summary learningSummary
	get(t, mine, "/learning?user_id=22", 200, &summary)
	if !reflect.DeepEqual(summary.Activity, []learningTotals{{"clips", 1, 3, 4}}) || !reflect.DeepEqual(summary.Terms, []practiceTerm{{"kanji", "空", 3, 2}}) {
		t.Fatalf("learner summary: %+v", summary)
	}
	var legacy map[string]json.RawMessage
	get(t, mine, "/learning?user_id=22", 200, &legacy)
	if len(legacy) != 2 {
		t.Fatalf("non-opt-in response keys changed: %v", legacy)
	}
	var annotated learningSummary
	get(t, mine, "/learning?furigana=1&user_id=22", 200, &annotated)
	if len(annotated.Terms) != 1 || annotated.Furigana == nil || len(*annotated.Furigana) != 1 || len((*annotated.Furigana)[0]) != 1 {
		t.Fatalf("opt-in annotations do not match this learner's terms: %+v", annotated)
	}
	get(t, dashboardApp(tx, 22), "/learning", 200, &summary)
	if !reflect.DeepEqual(summary.Activity, []learningTotals{{"clips", 1, 1, 5}}) || !reflect.DeepEqual(summary.Terms, []practiceTerm{{"kanji", "山", 4, 3}}) {
		t.Fatalf("other learner: %+v", summary)
	}
	get(t, dashboardApp(tx, 22), "/learning?furigana=1", 200, &annotated)
	if len(annotated.Terms) != 1 || annotated.Terms[0].Term != "山" || annotated.Furigana == nil || len(*annotated.Furigana) != 1 || len((*annotated.Furigana)[0]) != 1 {
		t.Fatalf("other learner's annotations crossed terms: %+v", annotated)
	}
	var fresh QuickStats
	get(t, mine, "/stats", 200, &fresh)
	if fresh.ItemsInReview != 1 || fresh.ReviewCounts.Clips != 1 || fresh.ReviewsCompletedToday != 4 {
		t.Fatalf("due clips: %+v", fresh)
	}
	var feed struct{ Items []RecentActivity }
	get(t, mine, "/recent?user_id=22", 200, &feed)
	if len(feed.Items) != 3 || feed.Items[0].Type != "clips" || feed.Items[0].Name != "Clips" {
		t.Fatal("missing clip activity")
	}
	if started := feed.Items[0]; started.Description != "Started" || started.Score != nil || started.Total != nil {
		t.Fatalf("ungraded clip: %+v", started)
	}
	if done := feed.Items[1]; done.ID != 100 || done.Score == nil || *done.Score != 3 || done.Total == nil || *done.Total != 4 {
		t.Fatalf("graded clip: %+v", done)
	}
	t.Run("recent scores", func(t *testing.T) { checkRecentScores(t, tx) })
	t.Run("review schedule", func(t *testing.T) { checkReviewSchedule(t, tx) })
	exec("DROP TABLE pg_temp.progress")
	get(t, app, "/stats", 500, nil)
}

func checkReviewSchedule(t *testing.T, tx *gorm.DB) {
	if err := tx.Exec(`
		INSERT INTO user_settings VALUES (41, 'Asia/Tokyo'), (42, 'America/Los_Angeles');
		INSERT INTO progress VALUES
			(41, 'word', 100, 1, 1, now(), now()),
			(41, 'word', 101, 1, 1, now(), now() + interval '2 hours'),
			(41, 'word', 102, 1, 1, now(), NULL),
			(41, 'grammar_question', 6, 1, 1, now(), now() + interval '24 hours'),
			(41, 'grammar_question', 63, 1, 1, now(), now() + interval '30 minutes'),
			(41, 'word', 103, 1, 1, now(), now() + interval '24 hours 1 second'),
			(42, 'word', 101, 1, 1, now(), now() + interval '1 hour'),
			(42, 'grammar_question', 6, 1, 1, now(), now() + interval '3 hours'),
			(42, 'word', 104, 1, 1, now(), now() + interval '5 hours');
		INSERT INTO enhanced_study_sessions (id, user_id, session_type, ended_at, notes) VALUES
			(301, 41, 'jlpt_practice', now(), '{"result":{"results":[{"item_id":63,"item_type":"grammar"},{"item_id":6,"item_type":"grammar"}]}}'),
			(302, 42, 'vocabulary_review', now(), '{"result":{"results":[{"item_id":101,"item_type":"word"}]}}'),
			(303, 41, 'vocabulary_review', NULL, '{"result":{"results":[{"item_id":101,"item_type":"word"}]}}');
	`).Error; err != nil {
		t.Fatal(err)
	}
	var now time.Time
	if err := tx.Raw("SELECT now()").Scan(&now).Error; err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		owner, count int64
		wait         time.Duration
	}{
		{41, 2, 2 * time.Hour},
		{42, 3, time.Hour},
	} {
		var stats QuickStats
		get(t, dashboardApp(tx, tc.owner), "/stats", 200, &stats)
		if stats.ItemsDueWithin24Hours != tc.count || stats.NextDueAt == nil || !stats.NextDueAt.Equal(now.Add(tc.wait)) {
			t.Fatalf("learner %d schedule: %+v", tc.owner, stats)
		}
	}
	for _, tc := range []struct {
		owner   int64
		session string
		wait    time.Duration
	}{
		{41, "301", 24 * time.Hour},
		{42, "302", time.Hour},
		{41, "302", 0},
		{42, "301", 0},
		{41, "303", 0},
	} {
		var schedule QuickStats
		get(t, dashboardApp(tx, tc.owner), "/stats?review_session_id="+tc.session, 200, &schedule)
		if tc.wait == 0 && schedule.NextDueAt != nil || tc.wait > 0 && (schedule.NextDueAt == nil || !schedule.NextDueAt.Equal(now.Add(tc.wait))) {
			t.Fatalf("learner %d, session %s: next due = %v", tc.owner, tc.session, schedule.NextDueAt)
		}
	}
	get(t, dashboardApp(tx, 41), "/stats?review_session_id=invalid", 400, nil)
}

func checkRecentScores(t *testing.T, tx *gorm.DB) {
	if err := tx.Exec(`
	INSERT INTO enhanced_study_sessions(id,user_id,session_type,started_at,ended_at,notes,total_correct,total_incorrect) VALUES
		(201,31,'vocabulary_review',now(),now(),'{"flashcard_config":{"flashcard_type":"word"}}',0,2),
		(202,31,'kanji_study',now(),now(),'{"flashcard_config":{"flashcard_type":"kanji"}}',4,1),
		(203,31,'jlpt_practice',now(),now(),'{"grammar_config":{},"questions":["private"]}',3,2),
		(204,31,'vocabulary_review',now(),now(),'{"reading_config":{}}',1,2),
		(205,31,'jlpt_practice',now(),NULL,'{"reading_config":{}}',6,1),
		(206,31,'speech',now(),now(),'{"transcription":"private"}',3,1),
		(207,31,'kanji_study',now(),now(),'{"flashcard_config":{"flashcard_type":"word"}}',9,1),
		(208,31,'jlpt_practice',now(),now(),'{"reading_config":{}}',0,0),
		(209,31,'jlpt_practice',now(),now(),'{"grammar_config":{}}',NULL,1),
		(210,32,'mixed',now(),now(),'{"clip_config":{}}',8,2);
	INSERT INTO chat_sessions VALUES (203,31,'[{"role":"user","content":"private"}]',now());
	INSERT INTO learning_activities VALUES (203,31,'word_builder',now(),now());
	`).Error; err != nil {
		t.Fatal(err)
	}
	var feed struct{ Items []RecentActivity }
	get(t, dashboardApp(tx, 31), "/recent?user_id=32&limit=20", 200, &feed)
	if len(feed.Items) != 11 {
		t.Fatalf("expected only this learner's sessions, got %d", len(feed.Items))
	}
	type grade struct {
		id           int64
		kind         string
		score, total int64
	}
	var got []grade
	for _, item := range feed.Items {
		if item.Score == nil && item.Total == nil {
			continue
		}
		if item.Score == nil || item.Total == nil || item.Description != "Completed" {
			t.Fatalf("incomplete grade: %+v", item)
		}
		got = append(got, grade{item.ID, item.Type, *item.Score, *item.Total})
	}
	want := []grade{
		{204, "reading", 1, 3},
		{203, "quiz", 3, 5},
		{202, "kanji", 4, 5},
		{201, "flashcards", 0, 2},
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("recent grades = %+v, want %+v", got, want)
	}
	get(t, dashboardApp(tx, 32), "/recent?user_id=31", 200, &feed)
	if len(feed.Items) != 1 || feed.Items[0].Type != "clips" || feed.Items[0].Score == nil || *feed.Items[0].Score != 8 {
		t.Fatalf("other learner's scores: %+v", feed.Items)
	}
}

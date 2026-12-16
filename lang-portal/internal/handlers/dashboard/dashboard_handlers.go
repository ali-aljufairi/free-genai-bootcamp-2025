package dashboard

import (
	"context"
	"database/sql"
	"strconv"
	"time"

	"lang-portal/internal/config"
	"lang-portal/internal/handlers/flashcard"

	"github.com/getsentry/sentry-go"
	"github.com/gofiber/fiber/v2"
	"github.com/lib/pq"
	"github.com/redis/go-redis/v9"
	"gorm.io/gorm"
)

const dictionaryWordCountCacheKey = "dashboard:dictionary-word-count:v1"
const dictionaryWordCountCacheTTL = time.Minute
const dictionaryWordCountCacheTimeout = 75 * time.Millisecond

var dictionaryCountCacheSlots = make(chan struct{}, 8)

type dictionaryCountCache interface {
	Get(context.Context, string) (string, error)
	Set(context.Context, string, string, time.Duration) error
}

type redisDictionaryCountCache struct{ client *redis.Client }

func (c redisDictionaryCountCache) Get(ctx context.Context, key string) (string, error) {
	return c.client.Get(ctx, key).Result()
}

func (c redisDictionaryCountCache) Set(ctx context.Context, key, value string, ttl time.Duration) error {
	return c.client.Set(ctx, key, value, ttl).Err()
}

type DashboardHandler struct {
	DB             *gorm.DB
	zones          map[string]bool
	wordCountCache dictionaryCountCache
}

type StudyProgress struct {
	TotalWordsStudied   int64 `json:"total_words_studied"`
	TotalAvailableWords int64 `json:"total_available_words"`
}

type ReviewCounts struct {
	Clips      int64 `json:"clips"`
	Vocabulary int64 `json:"vocabulary"`
	Kanji      int64 `json:"kanji"`
	Grammar    int64 `json:"grammar"`
	Reading    int64 `json:"reading"`
}

type QuickStats struct {
	SuccessRate            float64      `json:"success_rate"`
	TotalStudySessions     int64        `json:"total_study_sessions"`
	TotalActiveGroups      int64        `json:"total_active_groups"`
	StudyStreakDays        int          `json:"study_streak_days"`
	TotalSessionsCompleted int64        `json:"total_sessions_completed"`
	DailyReviewProgress    int64        `json:"daily_review_progress"`
	ReviewsCompletedToday  int64        `json:"reviews_completed_today"`
	ItemsInReview          int64        `json:"items_in_review"`
	NextDueAt              *time.Time   `json:"next_due_at"`
	ItemsDueWithin24Hours  int64        `json:"items_due_within_24_hours"`
	ReviewCounts           ReviewCounts `json:"review_counts" gorm:"-"`
}

func NewDashboardHandler(db *gorm.DB) *DashboardHandler {
	h := &DashboardHandler{DB: db}
	if cache := config.GetCacheClient(); cache != nil {
		// Set socket deadlines even when the shared client ignores context deadlines.
		h.wordCountCache = redisDictionaryCountCache{client: cache.WithTimeout(dictionaryWordCountCacheTimeout)}
	}
	if db == nil || db.Dialector.Name() != "postgres" {
		return h
	}
	// PostgreSQL computes offsets for every entry each time it reads this view.
	// Only the names are shared. PostgreSQL still applies DST at each event time.
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	var names []string
	if err := db.WithContext(ctx).Raw("SELECT name FROM pg_catalog.pg_timezone_names").Scan(&names).Error; err == nil && len(names) > 0 {
		h.zones = make(map[string]bool, len(names))
		for _, name := range names {
			h.zones[name] = true
		}
	}
	return h
}

func (h *DashboardHandler) GetLastStudySession(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}

	var session struct {
		ID        int64     `json:"id"`
		CreatedAt time.Time `json:"created_at"`
		StartedAt time.Time `json:"started_at"`
	}
	result := h.DB.Table("enhanced_study_sessions").
		Where("user_id = ?", userID).
		Order("started_at DESC NULLS LAST, id DESC").
		Limit(1).
		Scan(&session)

	if result.Error != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Database error"})
	}

	return c.JSON(session)
}

func (h *DashboardHandler) GetStudyProgress(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}

	var progress StudyProgress
	err := h.DB.Raw(`
		SELECT COUNT(seen.item_id)
		FROM words w
		JOIN (
			SELECT item_id FROM progress
			WHERE user_id = @uid AND item_type = 'word' AND seen_cnt > 0
			UNION
			SELECT r.item_id FROM review_items r JOIN study_sessions s ON s.id = r.session_id
			WHERE s.user_id = @uid AND r.item_type = 'word' AND r.correct IS NOT NULL
		) seen ON seen.item_id = w.id`, sql.Named("uid", userID)).Scan(&progress.TotalWordsStudied).Error
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Database error"})
	}
	progress.TotalAvailableWords, err = h.dictionaryWordCount(c.UserContext(), progress.TotalWordsStudied)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Database error"})
	}
	return c.JSON(progress)
}

func (h *DashboardHandler) dictionaryWordCount(parent context.Context, studiedCount int64) (int64, error) {
	ctx, cancel := context.WithTimeout(parent, dictionaryWordCountCacheTimeout)
	defer cancel()
	if h.wordCountCache != nil {
		if value, err := runDictionaryCacheIO(ctx, func() (string, error) {
			return h.wordCountCache.Get(ctx, dictionaryWordCountCacheKey)
		}); err == nil {
			if count, parseErr := strconv.ParseInt(value, 10, 64); parseErr == nil && count >= studiedCount {
				return count, nil
			}
		}
	}
	var count int64
	if err := h.DB.WithContext(parent).Table("words").Count(&count).Error; err != nil {
		return 0, err
	}
	if h.wordCountCache != nil && ctx.Err() == nil {
		_, _ = runDictionaryCacheIO(ctx, func() (struct{}, error) {
			return struct{}{}, h.wordCountCache.Set(ctx, dictionaryWordCountCacheKey, strconv.FormatInt(count, 10), dictionaryWordCountCacheTTL)
		})
	}
	return count, nil
}

func runDictionaryCacheIO[T any](ctx context.Context, operation func() (T, error)) (T, error) {
	var zero T
	// Bound abandoned calls too: go-redis may retry or dial after this request has moved on.
	select {
	case dictionaryCountCacheSlots <- struct{}{}:
	default:
		return zero, context.DeadlineExceeded
	}
	type outcome struct {
		value T
		err   error
	}
	result := make(chan outcome, 1)
	go func() {
		defer func() { <-dictionaryCountCacheSlots }()
		value, err := operation()
		result <- outcome{value: value, err: err}
	}()
	select {
	case completed := <-result:
		return completed.value, completed.err
	case <-ctx.Done():
		return zero, ctx.Err()
	}
}

func (h *DashboardHandler) learnerZone(userID int64) (string, error) {
	query := "SELECT COALESCE(timezone, 'UTC') FROM user_settings WHERE user_id = ?"
	if h.zones == nil {
		// Preserve validation if the catalog was unavailable at startup.
		query += " AND timezone IN (SELECT name FROM pg_catalog.pg_timezone_names)"
	}
	var zone string
	if err := h.DB.Raw(query, userID).Scan(&zone).Error; err != nil {
		return "", err
	}
	if zone == "" || (h.zones != nil && !h.zones[zone]) {
		return "UTC", nil
	}
	return zone, nil
}

const learnerClockSQL = `
	WITH clock AS (
		SELECT CAST(@zone AS text) AS zone, DATE(CURRENT_TIMESTAMP AT TIME ZONE @zone) AS today
	)`

const reviewTotalsSQL = learnerClockSQL + `, totals AS (
		SELECT COUNT(*) AS total_study_sessions, COUNT(ended_at) AS total_sessions_completed,
			COALESCE(SUM(COALESCE(total_correct, 0) + COALESCE(total_incorrect, 0)) FILTER (
				WHERE DATE(ended_at AT TIME ZONE zone) = today AND (
					(session_type IN ('vocabulary_review', 'kanji_study')
						AND notes @> '{"flashcard_config":{"content_source":"srs"}}')
					OR (session_type = 'mixed' AND notes @> '{"clip_config":{"use_srs":true}}')
					OR (session_type IN ('jlpt_practice', 'vocabulary_review') AND (
						notes @> '{"grammar_config":{"use_srs":true}}'
						OR notes @> '{"reading_config":{"use_srs":true}}'
					))
				)
			), 0) AS reviews_completed_today
		FROM enhanced_study_sessions CROSS JOIN clock
		WHERE user_id = @uid
	)`

// Save the difference from the graded total so later reviews still count.
// A stale tab must not overwrite a new day's progress or hide new answers.
func (h *DashboardHandler) SetDailyProgress(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}
	var input struct {
		Day      string `json:"day"`
		Recorded *int64 `json:"recorded"`
		Count    *int64 `json:"count"`
	}
	if c.BodyParser(&input) != nil || input.Recorded == nil || input.Count == nil ||
		*input.Recorded < 0 || *input.Count < 0 || *input.Count > 99999 {
		return c.Status(400).JSON(fiber.Map{"error": "Enter a review count from 0 to 99,999"})
	}
	if _, err := time.Parse(time.DateOnly, input.Day); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid review day"})
	}
	zone, err := h.learnerZone(userID)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Database error"})
	}
	result := h.DB.Exec(reviewTotalsSQL+`
		INSERT INTO daily_review_adjustment (user_id, review_day, zone, adjustment)
		SELECT @uid, today, zone, @count - reviews_completed_today
		FROM totals CROSS JOIN clock
		WHERE today = CAST(@day AS date) AND reviews_completed_today = @recorded
		ON CONFLICT (user_id) DO UPDATE SET
			review_day = EXCLUDED.review_day, zone = EXCLUDED.zone, adjustment = EXCLUDED.adjustment`,
		sql.Named("uid", userID), sql.Named("zone", zone), sql.Named("day", input.Day),
		sql.Named("recorded", *input.Recorded), sql.Named("count", *input.Count))
	if result.Error != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Database error"})
	}
	if result.RowsAffected == 0 {
		return c.Status(409).JSON(fiber.Map{"error": "Today's reviews changed. Refresh your progress and try again."})
	}
	return c.SendStatus(fiber.StatusNoContent)
}

func (h *DashboardHandler) GetQuickStats(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}
	if sessionID := c.Query("review_session_id"); sessionID != "" {
		return h.getSessionReviewSchedule(c, userID, sessionID)
	}

	zone, err := h.learnerZone(userID)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Database error"})
	}
	var stats QuickStats
	err = h.DB.Raw(reviewTotalsSQL+`
		SELECT totals.*, GREATEST(0, reviews_completed_today + COALESCE(a.adjustment, 0)) AS daily_review_progress
		FROM totals CROSS JOIN clock
		LEFT JOIN daily_review_adjustment a ON a.user_id = @uid AND a.review_day = clock.today AND a.zone = clock.zone`, sql.Named("uid", userID), sql.Named("zone", zone)).Scan(&stats).Error
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Database error"})
	}

	var progress struct {
		Reviewed int64
		Correct  int64
		Groups   int64
	}
	err = h.DB.Raw(`
		SELECT COUNT(*) FILTER (WHERE seen_cnt > 0) AS reviewed,
			COUNT(*) FILTER (WHERE seen_cnt > 0 AND correct_cnt > 0) AS correct,
			(SELECT COUNT(*) FROM groups WHERE user_id = @uid) AS groups
		FROM progress WHERE user_id = @uid`, sql.Named("uid", userID)).Scan(&progress).Error
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Database error"})
	}
	if progress.Reviewed > 0 {
		stats.SuccessRate = float64(progress.Correct) / float64(progress.Reviewed) * 100
	}
	stats.TotalActiveGroups = progress.Groups
	queue, err := h.reviewQueue(userID)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Database error"})
	}
	stats.NextDueAt = queue.NextDueAt
	stats.ItemsDueWithin24Hours = queue.ItemsDueWithin24Hours
	stats.ReviewCounts = queue.ReviewCounts
	stats.ItemsInReview = queue.Vocabulary + queue.Kanji + queue.Grammar + queue.Reading + queue.Clips
	calendar, err := h.activityDays(userID, zone)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Database error"})
	}
	stats.StudyStreakDays = calendar.streak()
	if c.Query("include_calendar") == "1" {
		return c.JSON(struct {
			QuickStats
			Calendar activityCalendar `json:"calendar"`
		}{QuickStats: stats, Calendar: calendar})
	}
	return c.JSON(stats)
}

type reviewQueue struct {
	ReviewCounts
	NextDueAt             *time.Time
	ItemsDueWithin24Hours int64 `gorm:"column:items_due_within_24_hours"`
}

func (h *DashboardHandler) reviewQueue(userID int64) (reviewQueue, error) {
	var queue reviewQueue
	err := h.DB.Raw(`
		WITH scheduled AS (
			SELECT item_type AS kind, item_id, next_due
			FROM progress WHERE user_id = @uid AND next_due IS NOT NULL
		)`+playableScheduledReviewsSQL+`, due AS (
			SELECT kind, item_id FROM playable WHERE next_due <= CURRENT_TIMESTAMP
		)
		SELECT
			COUNT(*) FILTER (WHERE kind = 'word') AS vocabulary,
			COUNT(*) FILTER (WHERE kind = 'kanji') AS kanji,
			COUNT(*) FILTER (WHERE kind = 'clip_question') AS clips,
			COUNT(*) FILTER (WHERE kind = 'grammar_question') AS grammar,
			COUNT(*) FILTER (WHERE kind = 'reading_question') AS reading,
			(SELECT MIN(next_due) FROM playable WHERE next_due > CURRENT_TIMESTAMP) AS next_due_at,
			(SELECT COUNT(*) FROM playable WHERE next_due > CURRENT_TIMESTAMP
				AND next_due <= CURRENT_TIMESTAMP + INTERVAL '24 hours') AS items_due_within_24_hours
		FROM due`, sql.Named("uid", userID)).Scan(&queue).Error
	if err != nil {
		return reviewQueue{}, err
	}
	cards := flashcard.NewFlashcardHandler(h.DB)
	if queue.Vocabulary > 0 {
		queue.Vocabulary, err = cards.CountAutomaticReviews(userID, flashcard.FlashcardTypeWord)
		if err != nil {
			return reviewQueue{}, err
		}
	}
	if queue.Kanji > 0 {
		queue.Kanji, err = cards.CountAutomaticReviews(userID, flashcard.FlashcardTypeKanji)
	}
	return queue, err
}

type activityCalendar struct {
	Today string         `json:"today"`
	Dates pq.StringArray `json:"dates" gorm:"type:text[]"`
}

func (h *DashboardHandler) activityDays(userID int64, zone string) (activityCalendar, error) {
	var calendar activityCalendar
	err := h.DB.Raw(learnerClockSQL+`, events AS (
			SELECT ended_at AS studied_at FROM enhanced_study_sessions
			WHERE user_id = @uid AND ended_at IS NOT NULL
			UNION ALL
			SELECT completed_at FROM learning_activities
			WHERE user_id = @uid AND completed_at IS NOT NULL
			UNION ALL
			SELECT started_at FROM chat_sessions
			WHERE user_id = @uid AND (messages @> '[{"role":"user"}]' OR messages @> '[{"sender":"user"}]')
			UNION ALL
			SELECT m.created_at FROM chat_messages m JOIN chat_sessions s ON s.id = m.session_id
			WHERE s.user_id = @uid AND m.sender = 'user' AND TRIM(m.message) <> ''
			UNION ALL
			SELECT last_seen FROM progress
			WHERE user_id = @uid AND seen_cnt > 0 AND last_seen IS NOT NULL
			UNION ALL
			SELECT r.created_at FROM review_items r JOIN study_sessions s ON s.id = r.session_id
			WHERE s.user_id = @uid AND r.correct IS NOT NULL
		), studied AS (
			SELECT DISTINCT DATE(studied_at AT TIME ZONE zone) AS studied_on FROM events CROSS JOIN clock
		)
		SELECT TO_CHAR(today, 'YYYY-MM-DD') AS today, ARRAY(
			SELECT TO_CHAR(studied_on, 'YYYY-MM-DD') FROM studied
			WHERE studied_on <= today ORDER BY studied_on DESC
		) AS dates FROM clock`, sql.Named("uid", userID), sql.Named("zone", zone)).Scan(&calendar).Error
	return calendar, err
}

func (calendar activityCalendar) streak() int {
	if len(calendar.Dates) == 0 {
		return 0
	}
	expected, err := time.Parse(time.DateOnly, calendar.Today)
	if err != nil {
		return 0
	}
	if calendar.Dates[0] != calendar.Today {
		expected = expected.AddDate(0, 0, -1)
	}
	for i, day := range calendar.Dates {
		if day != expected.Format(time.DateOnly) {
			return i
		}
		expected = expected.AddDate(0, 0, -1)
	}
	return len(calendar.Dates)
}

func (h *DashboardHandler) GetActivityDates(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}
	zone, err := h.learnerZone(userID)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Database error"})
	}
	calendar, err := h.activityDays(userID, zone)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Database error"})
	}
	return c.JSON(calendar)
}

type RecentActivity struct {
	ID          int64     `json:"id"`
	Type        string    `json:"type"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	CreatedAt   time.Time `json:"created_at"`
	Score       *int64    `json:"score,omitempty"`
	Total       *int64    `json:"total,omitempty"`
}

const activityKindSQL = `CASE
	WHEN notes ->> 'kind' = 'clip' OR notes -> 'clip_config' IS NOT NULL THEN 'clips'
	WHEN notes -> 'reading_config' IS NOT NULL OR notes ->> 'kind' = 'reading' THEN 'reading'
	WHEN notes -> 'grammar_config' IS NOT NULL OR notes ->> 'kind' = 'grammar' THEN 'quiz'
	WHEN session_type = 'kanji_study' THEN 'kanji'
	WHEN session_type = 'speech' AND notes -> 'assistant_id' IS NOT NULL THEN 'companion'
	WHEN session_type = 'speech' OR notes -> 'transcription' IS NOT NULL THEN 'speech'
	ELSE 'flashcards'
END`

func (h *DashboardHandler) GetRecentActivities(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}

	limit := 10
	if limitStr := c.Query("limit"); limitStr != "" {
		if parsedLimit, err := strconv.Atoi(limitStr); err == nil && parsedLimit > 0 && parsedLimit <= 50 {
			limit = parsedLimit
		}
	}

	activities := make([]RecentActivity, 0, limit)
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	// Bound the session rows before inspecting potentially large quiz snapshots.
	err := h.DB.WithContext(c.UserContext()).Raw(`
		WITH sessions AS (
			SELECT id, started_at, ended_at, session_type, notes, total_correct, total_incorrect
			FROM enhanced_study_sessions WHERE user_id = @uid AND started_at IS NOT NULL
			ORDER BY started_at DESC, id DESC LIMIT @limit
		), recent AS (
			SELECT id, started_at AS created_at,
				`+activityKindSQL+` AS type,
				CASE WHEN ended_at IS NULL THEN 'Started' ELSE 'Completed' END AS description,
				grade.score, grade.total
			FROM sessions
			LEFT JOIN LATERAL (
				SELECT total_correct AS score, total_correct::bigint + total_incorrect AS total
				WHERE ended_at IS NOT NULL AND total_correct >= 0 AND total_incorrect >= 0
					AND (total_correct > 0 OR total_incorrect > 0)
					AND (
						(session_type = 'vocabulary_review' AND notes -> 'flashcard_config' ->> 'flashcard_type' = 'word')
						OR (session_type = 'kanji_study' AND notes -> 'flashcard_config' ->> 'flashcard_type' = 'kanji')
						OR (session_type IN ('jlpt_practice', 'vocabulary_review')
							AND (notes -> 'reading_config' IS NOT NULL OR notes -> 'grammar_config' IS NOT NULL))
						OR (session_type IN ('jlpt_practice', 'vocabulary_review', 'mixed') AND notes -> 'clip_config' IS NOT NULL)
					)
			) grade ON TRUE
			UNION ALL
			SELECT id, started_at, activity_type,
				CASE WHEN completed_at IS NULL THEN 'Started' ELSE 'Completed' END, NULL, NULL
			FROM learning_activities WHERE user_id = @uid AND activity_type = 'word_builder'
			UNION ALL
			SELECT id, started_at, 'chat', 'Conversation practice', NULL, NULL
			FROM chat_sessions WHERE user_id = @uid
		)
		SELECT id, type, created_at, description, score, total FROM recent
		WHERE created_at IS NOT NULL
		ORDER BY created_at DESC, id DESC, type LIMIT @limit`,
		sql.Named("uid", userID), sql.Named("limit", limit)).Scan(&activities).Error
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Database error"})
	}
	names := map[string]string{
		"clips": "Clips", "flashcards": "Flashcards", "kanji": "Kanji flashcards",
		"quiz": "Grammar Quiz", "reading": "Reading Quiz",
		"speech": "Speech practice", "companion": "Conversation",
		"word_builder": "Word Builder", "chat": "Chat Practice",
	}
	for i := range activities {
		activities[i].Name = names[activities[i].Type]
	}
	return c.JSON(fiber.Map{"items": activities, "total": len(activities)})
}

func (h *DashboardHandler) TestSentry(c *fiber.Ctx) error {
	testType := c.Query("type", "error")

	switch testType {
	case "error":
		sentry.CaptureException(fiber.NewError(fiber.StatusInternalServerError, "Test error from backend"))
		return c.JSON(fiber.Map{"message": "Test error sent to Sentry"})

	case "message":
		sentry.CaptureMessage("Test message from backend")
		return c.JSON(fiber.Map{"message": "Test message sent to Sentry"})

	case "performance":
		transaction := sentry.StartTransaction(c.Context(), "Test Transaction")
		defer transaction.Finish()

		time.Sleep(100 * time.Millisecond)

		return c.JSON(fiber.Map{"message": "Test performance transaction sent to Sentry"})

	default:
		return c.JSON(fiber.Map{"error": "Invalid test type. Use: error, message, or performance"})
	}
}

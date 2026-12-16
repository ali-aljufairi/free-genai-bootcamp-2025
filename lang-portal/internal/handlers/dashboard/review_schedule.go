package dashboard

import (
	"database/sql"
	"strconv"
	"time"

	"lang-portal/internal/handlers/quiz"

	"github.com/gofiber/fiber/v2"
)

// Both dashboard summaries use the same eligibility rules as quiz selection.
const playableScheduledReviewsSQL = `, playable AS (
		SELECT * FROM scheduled WHERE kind NOT IN ('grammar_question', 'reading_question', 'clip_question')
		UNION ALL
		SELECT p.* FROM scheduled p
		JOIN quiz_clips c ON c.id = p.item_id AND c.user_id = @uid
		WHERE p.kind = 'clip_question'
		UNION ALL
		SELECT p.* FROM scheduled p
		JOIN jlpt_grammar_questions q ON q.id = p.item_id
		JOIN jlpt_questions j ON j.id = q.question_id AND j.tag = 'grammar'
		WHERE p.kind = 'grammar_question' AND ` + quiz.ValidQuestionSQL + `
		UNION ALL
		SELECT p.* FROM scheduled p
		JOIN jlpt_reading_questions q ON q.id = p.item_id
		JOIN jlpt_questions j ON j.id = q.question_id AND j.tag = 'read'
		WHERE p.kind = 'reading_question' AND ` + quiz.HasReadingPassageSQL + ` AND ` + quiz.ValidQuestionSQL + `
	)`

func (h *DashboardHandler) getSessionReviewSchedule(c *fiber.Ctx, userID int64, rawSessionID string) error {
	sessionID, err := strconv.ParseInt(rawSessionID, 10, 64)
	if err != nil || sessionID <= 0 {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid review session"})
	}

	var schedule struct {
		NextDueAt *time.Time `json:"next_due_at"`
	}
	err = h.DB.WithContext(c.UserContext()).Raw(`
		WITH scheduled AS (
			SELECT p.item_type AS kind, p.item_id, p.next_due
			FROM enhanced_study_sessions s
			CROSS JOIN LATERAL jsonb_to_recordset(
				CASE WHEN jsonb_typeof(s.notes #> '{result,results}') = 'array'
					THEN s.notes #> '{result,results}' END
			) AS result(item_id bigint, item_type text)
			JOIN progress p ON p.user_id = s.user_id AND p.item_id = result.item_id
				AND p.item_type::text = CASE result.item_type
					WHEN 'grammar' THEN 'grammar_question'
					WHEN 'reading' THEN 'reading_question'
					WHEN 'clip' THEN 'clip_question'
					ELSE result.item_type
				END
			WHERE s.user_id = @uid AND s.id = @session AND s.ended_at IS NOT NULL
				AND p.next_due > CURRENT_TIMESTAMP
		)`+playableScheduledReviewsSQL+`
		SELECT MIN(next_due) AS next_due_at FROM playable`,
		sql.Named("uid", userID), sql.Named("session", sessionID),
	).Scan(&schedule).Error
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Database error"})
	}
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	return c.JSON(schedule)
}

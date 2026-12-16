package companion

import (
	"errors"
	"time"

	"lang-portal/internal/handlers/speech"
	"lang-portal/internal/services"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type CompanionHandler struct {
	db *gorm.DB
}

func NewCompanionHandler(db *gorm.DB) *CompanionHandler {
	return &CompanionHandler{db: db}
}

var errLimitReached = errors.New("companion study session limit reached")

func (h *CompanionHandler) SaveCompanionStudySession(c *fiber.Ctx) error {
	var input struct {
		SessionID           string `json:"session_id"`
		AssistantID         string `json:"assistant_id"`
		UserTranscript      string `json:"user_transcript"`
		AssistantTranscript string `json:"assistant_transcript"`
		DurationSeconds     int    `json:"duration_seconds"`
		StartedAt           string `json:"started_at"`
		EndedAt             string `json:"ended_at"`
	}

	if err := c.BodyParser(&input); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	userID, _ := c.Locals("user_id").(int64)
	if userID <= 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}
	plan, _ := c.Locals("subscription_plan").(string)
	if !services.IsPaidPlan(plan) {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "A paid plan is required", "code": "PLAN_REQUIRED"})
	}

	var startedAt, endedAt time.Time
	if input.StartedAt != "" {
		startedAt, _ = time.Parse(time.RFC3339, input.StartedAt)
	} else {
		startedAt = time.Now()
	}
	if input.EndedAt != "" {
		endedAt, _ = time.Parse(time.RFC3339, input.EndedAt)
	} else {
		endedAt = time.Now()
	}

	durationMinutes := int(endedAt.Sub(startedAt).Minutes())

	session := speech.Session{
		UserID: userID, ClientID: input.SessionID, Kind: "speech", Notes: input,
		StartedAt: startedAt, EndedAt: endedAt, DurationMinutes: &durationMinutes,
	}
	err := session.Save(c, h.db, func(tx *gorm.DB) error {
		result := tx.Exec(`
			INSERT INTO companion_study_usage (user_id, month_year, session_count, updated_at)
			VALUES (?, ?, 1, CURRENT_TIMESTAMP)
			ON CONFLICT (user_id, month_year) DO UPDATE SET
				session_count = companion_study_usage.session_count + 1,
				updated_at = CURRENT_TIMESTAMP
			WHERE ? OR companion_study_usage.session_count < ?
		`, userID, time.Now().UTC().Format("2006-01"), plan == "pro", services.BasicCompanionLimit)
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return errLimitReached
		}
		return nil
	})
	if errors.Is(err, errLimitReached) {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"error": "Companion study session limit reached", "code": "LIMIT_REACHED", "plan": plan,
			"message": "You have reached your monthly limit of 10 companion study sessions on the Basic plan. Please upgrade to Pro for unlimited access.",
		})
	}
	if err != nil {
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{"error": "Failed to save companion session"})
	}

	return nil
}

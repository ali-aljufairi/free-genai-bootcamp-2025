package speech

import (
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type SpeechHandler struct {
	db *gorm.DB
}

func NewSpeechHandler(db *gorm.DB) *SpeechHandler {
	return &SpeechHandler{db: db}
}

func (h *SpeechHandler) SaveSpeechStudySession(c *fiber.Ctx) error {
	var input struct {
		SessionID                string `json:"session_id"`
		Transcription            string `json:"transcription"`
		Analysis                 string `json:"analysis"`
		ImageURL                 string `json:"image_url"`
		RecordingDurationSeconds int    `json:"recording_duration_seconds"`
		ModelUsed                string `json:"model_used"`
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

	now := time.Now().UTC()
	session := Session{
		UserID: userID, ClientID: input.SessionID, Kind: "mixed", Notes: input,
		StartedAt: now, EndedAt: now,
	}
	if err := session.Save(c, h.db, nil); err != nil {
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{"error": "Failed to save speech session"})
	}
	return nil
}

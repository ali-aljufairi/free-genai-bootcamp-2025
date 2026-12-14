package session

import (
	"errors"
	"strconv"
	"time"

	"lang-portal/internal/database/models"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type StudySessionHandler struct {
	db *gorm.DB
}

func NewStudySessionHandler(db *gorm.DB) *StudySessionHandler {
	return &StudySessionHandler{db: db}
}

type sessionSummary struct {
	ID              int64     `json:"id"`
	StudyActivityID *int64    `json:"study_activity_id" gorm:"column:activity_id"`
	UnitID          *int64    `json:"unit_id,omitempty"`
	GroupID         *int64    `json:"group_id"`
	CreatedAt       time.Time `json:"created_at"`
}

func sessionsFor(db *gorm.DB, userID int64) *gorm.DB {
	return db.Table("study_sessions").
		Select("id", "activity_id", "unit_id", "group_id", "created_at").
		Where("user_id = ?", userID).
		Order("created_at DESC, id DESC")
}

func (h *StudySessionHandler) GetStudySessions(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}

	var sessions []sessionSummary
	if err := sessionsFor(h.db, userID).Find(&sessions).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to get study sessions"})
	}
	return c.JSON(fiber.Map{"items": sessions})
}

func (h *StudySessionHandler) ownedSession(c *fiber.Ctx) (*sessionSummary, *fiber.Error) {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return nil, fiber.ErrUnauthorized
	}
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil || id <= 0 {
		return nil, fiber.NewError(fiber.StatusBadRequest, "Invalid session ID")
	}
	var s sessionSummary
	err = sessionsFor(h.db, userID).Where("id = ?", id).Take(&s).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, fiber.NewError(fiber.StatusNotFound, "Study session not found")
	}
	if err != nil {
		return nil, fiber.NewError(fiber.StatusInternalServerError, "Failed to get study session")
	}
	return &s, nil
}

func (h *StudySessionHandler) GetStudySession(c *fiber.Ctx) error {
	s, problem := h.ownedSession(c)
	if problem != nil {
		return c.Status(problem.Code).JSON(fiber.Map{"error": problem.Message})
	}
	return c.JSON(s)
}

func (h *StudySessionHandler) GetStudySessionWords(c *fiber.Ctx) error {
	s, problem := h.ownedSession(c)
	if problem != nil {
		return c.Status(problem.Code).JSON(fiber.Map{"error": problem.Message})
	}
	var words []models.Word
	err := h.db.Model(&models.Word{}).
		Select("words.id, words.kana, words.kanji, words.romaji, words.english, words.part_of_speech, words.jlpt, words.level, words.audio_path").
		Joins("JOIN review_items r ON r.item_id = words.id AND r.item_type = ?", "word").
		Joins("JOIN study_sessions s ON s.id = r.session_id").
		Where("s.id = ? AND s.user_id = ?", s.ID, c.Locals("user_id")).
		Order("r.created_at, r.item_id").
		Find(&words).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to get study session words"})
	}
	return c.JSON(fiber.Map{"items": words})
}

func catalogActivity(kind models.ActivityType) models.ActivityType {
	switch kind {
	case models.ActivityTypeFlashcards:
		return "flashcard"
	case models.ActivityTypeQuiz:
		return "grammar_quiz"
	case models.ActivityTypeChat:
		return "shadow"
	case models.ActivityTypeDrawing:
		return "stroke"
	case models.ActivityTypeAgent:
		return "speech_image"
	case models.ActivityTypeSpeech:
		return "writing"
	default:
		return kind
	}
}

func (h *StudySessionHandler) CreateStudySession(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}

	var input struct {
		GroupID      int32               `json:"group_id"`
		ActivityType models.ActivityType `json:"activity_type"`
	}
	if err := c.BodyParser(&input); err != nil || input.GroupID <= 0 || input.ActivityType == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "A group and activity type are required"})
	}
	var activity models.StudyActivity
	err := h.db.Where("CAST(activity_type AS TEXT) = ? AND is_active = ?", catalogActivity(input.ActivityType), true).Take(&activity).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Unknown or inactive study activity"})
	}
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to get study activity"})
	}

	var created sessionSummary
	result := h.db.Raw(`
		INSERT INTO study_sessions (user_id, activity_id, group_id)
		SELECT ?, ?, id FROM groups
		WHERE id = ? AND (user_id = ? OR user_id IS NULL)
		RETURNING id, created_at`, userID, activity.ID, input.GroupID, userID).Scan(&created)
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to create study session"})
	}
	if result.RowsAffected == 0 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Group not found"})
	}
	return c.JSON(fiber.Map{
		"id":            created.ID,
		"group_id":      input.GroupID,
		"created_at":    created.CreatedAt,
		"activity_id":   activity.ID,
		"activity_type": activity.ActivityType,
		"name":          activity.Name,
		"description":   activity.Description,
	})
}

func (h *StudySessionHandler) ReviewWord(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}
	sessionID, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil || sessionID <= 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid session ID"})
	}
	wordID, err := strconv.ParseInt(c.Params("word_id"), 10, 32)
	if err != nil || wordID <= 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid word ID"})
	}
	var req struct {
		Correct *bool `json:"correct"`
	}
	if err := c.BodyParser(&req); err != nil || req.Correct == nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "A review result is required"})
	}

	var review struct{ CreatedAt time.Time }
	result := h.db.Raw(`
		INSERT INTO review_items (session_id, item_type, item_id, correct)
		SELECT s.id, 'word', wg.word_id, ?
		FROM study_sessions s
		JOIN groups g ON g.id = s.group_id
		JOIN word_groups wg ON wg.group_id = g.id
		WHERE s.id = ? AND s.user_id = ? AND wg.word_id = ?
		  AND (g.user_id IS NULL OR g.user_id = s.user_id)
		ON CONFLICT (session_id, item_type, item_id)
		DO UPDATE SET correct = excluded.correct
		RETURNING created_at`, *req.Correct, sessionID, userID, wordID).Scan(&review)
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to record word review"})
	}
	if result.RowsAffected == 0 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Study session or word not found"})
	}
	return c.JSON(fiber.Map{
		"success":          true,
		"word_id":          wordID,
		"study_session_id": sessionID,
		"correct":          *req.Correct,
		"created_at":       review.CreatedAt,
	})
}

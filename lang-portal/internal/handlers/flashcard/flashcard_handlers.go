package flashcard

import (
	"errors"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type FlashcardHandler struct {
	db *gorm.DB
}

func NewFlashcardHandler(db *gorm.DB) *FlashcardHandler {
	return &FlashcardHandler{db: db}
}

func (h *FlashcardHandler) StartFlashcardSession(c *fiber.Ctx) error {
	var config FlashcardConfig
	if err := c.BodyParser(&config); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid flashcard configuration",
		})
	}

	if err := h.validateFlashcardConfig(&config); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	userID, err := h.getUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "User not authenticated",
		})
	}

	cards, err := h.generateFlashcards(userID, &config)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to generate flashcards",
		})
	}

	session := FlashcardSession{
		UserID:    userID,
		Config:    config,
		Cards:     cards,
		StartedAt: time.Now().UTC(),
		Total:     len(cards),
	}

	h.attachFlashcardReveals(config.FlashcardType, session.Cards)
	if err := h.createFlashcardSession(&session); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to create flashcard session",
		})
	}

	return c.Status(fiber.StatusCreated).JSON(session)
}

func (h *FlashcardHandler) SubmitFlashcardSession(c *fiber.Ctx) error {
	userID, err := h.getUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}

	var submission FlashcardSubmission
	if err := c.BodyParser(&submission); err != nil || submission.SessionID <= 0 ||
		len(submission.Answers) == 0 || len(submission.Answers) > 100 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid flashcard submission"})
	}

	result, err := h.submitFlashcardSession(userID, submission)
	switch {
	case errors.Is(err, gorm.ErrRecordNotFound):
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Flashcard session not found"})
	case errors.Is(err, errInvalidAnswers):
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	case errors.Is(err, errSessionConflict), errors.Is(err, errInvalidSnapshot):
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": err.Error()})
	case err != nil:
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to save flashcard results"})
	}
	return c.JSON(result)
}

func (h *FlashcardHandler) GetFlashcardHistory(c *fiber.Ctx) error {
	userID, err := h.getUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "User not authenticated",
		})
	}
	page, _ := strconv.Atoi(c.Query("page", "1"))
	pageSize, _ := strconv.Atoi(c.Query("pageSize", "10"))

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 50 {
		pageSize = 10
	}

	offset := (page - 1) * pageSize

	sessions, total, err := h.getFlashcardHistory(userID, pageSize, offset)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to get flashcard history",
		})
	}

	return c.JSON(fiber.Map{
		"sessions":   sessions,
		"total":      total,
		"page":       page,
		"pageSize":   pageSize,
		"totalPages": (total + int64(pageSize) - 1) / int64(pageSize),
	})
}

func (h *FlashcardHandler) GetAvailableCourses(c *fiber.Ctx) error {
	var courses []struct {
		ID    int    `json:"id"`
		Name  string `json:"name"`
		Level int    `json:"level"`
	}

	err := h.db.Table("courses").
		Select("id, name, level").
		Order("level, name").
		Find(&courses).Error

	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to get courses",
		})
	}

	return c.JSON(courses)
}

func (h *FlashcardHandler) GetCourseUnits(c *fiber.Ctx) error {
	courseID := c.Params("courseId")
	if courseID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Course ID is required",
		})
	}

	courseIDInt, err := strconv.Atoi(courseID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid course ID",
		})
	}

	userID, err := h.getUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}
	units, err := h.getCourseUnits(userID, courseIDInt)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to get units"})
	}
	return c.JSON(units)
}

func (h *FlashcardHandler) GetAvailablePartsOfSpeech(c *fiber.Ctx) error {
	var partsOfSpeech []string

	err := h.db.Table("words").
		Select("DISTINCT CAST(part_of_speech AS TEXT) AS part_of_speech").
		Where("part_of_speech IS NOT NULL").
		Order("part_of_speech").
		Pluck("part_of_speech", &partsOfSpeech).Error

	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to get parts of speech",
		})
	}

	return c.JSON(partsOfSpeech)
}

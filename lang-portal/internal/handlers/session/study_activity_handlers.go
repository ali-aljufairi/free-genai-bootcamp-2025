package session

import (
	"errors"
	"lang-portal/internal/database/models"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type StudyActivityHandler struct {
	db *gorm.DB
}

func NewStudyActivityHandler(db *gorm.DB) *StudyActivityHandler {
	return &StudyActivityHandler{db: db}
}

func (h *StudyActivityHandler) GetStudyActivity(c *fiber.Ctx) error {
	activityID, err := strconv.Atoi(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid activity ID"})
	}

	var activity models.StudyActivity
	result := h.db.First(&activity, activityID)
	if result.Error != nil {
		if errors.Is(result.Error, gorm.ErrRecordNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Study activity not found"})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to get study activity"})
	}

	return c.JSON(activity)
}

func (h *StudyActivityHandler) GetStudyActivitySessions(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}

	activityID, err := strconv.Atoi(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid activity ID"})
	}

	page, err := strconv.Atoi(c.Query("page", "1"))
	if err != nil || page < 1 {
		page = 1
	}
	itemsPerPage, err := strconv.Atoi(c.Query("per_page", "10"))
	if err != nil || itemsPerPage < 1 {
		itemsPerPage = 10
	}
	offset := (page - 1) * itemsPerPage

	var sessions []sessionSummary
	var total int64

	countResult := h.db.
		Table("study_sessions").
		Where("user_id = ? AND activity_id = ?", userID, activityID).
		Count(&total)
	if countResult.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to get sessions count"})
	}

	result := sessionsFor(h.db, userID).
		Where("activity_id = ?", activityID).
		Offset(offset).
		Limit(itemsPerPage).
		Find(&sessions)
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to get sessions"})
	}

	return c.JSON(fiber.Map{
		"items": sessions,
		"total": total,
		"page":  page,
	})
}

func (h *StudyActivityHandler) CreateStudyActivity(c *fiber.Ctx) error {
	var input struct {
		Name         string              `json:"name"`
		ActivityType models.ActivityType `json:"activity_type"`
		Description  string              `json:"description"`
		IsActive     *bool               `json:"is_active,omitempty"`
	}

	if err := c.BodyParser(&input); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	if input.Name == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Name is required"})
	}
	if input.ActivityType == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Activity type is required"})
	}

	description := input.Description
	activity := models.StudyActivity{
		Name:         input.Name,
		ActivityType: input.ActivityType,
		Description:  &description,
		IsActive:     input.IsActive,
		CreatedAt:    time.Now(),
	}

	result := h.db.Create(&activity)
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to create study activity"})
	}

	return c.Status(fiber.StatusCreated).JSON(activity)
}

func (h *StudyActivityHandler) GetStudyActivities(c *fiber.Ctx) error {
	page, err := strconv.Atoi(c.Query("page", "1"))
	if err != nil || page < 1 {
		page = 1
	}
	itemsPerPage, err := strconv.Atoi(c.Query("per_page", "20"))
	if err != nil || itemsPerPage < 1 {
		itemsPerPage = 20
	}
	offset := (page - 1) * itemsPerPage

	var activities []models.StudyActivity
	var total int64

	countResult := h.db.Model(&models.StudyActivity{}).Count(&total)
	if countResult.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to count study activities",
		})
	}

	result := h.db.
		Order("created_at DESC").
		Offset(offset).
		Limit(itemsPerPage).
		Find(&activities)

	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to get study activities",
		})
	}

	return c.JSON(fiber.Map{
		"items": activities,
		"total": total,
		"page":  page,
	})
}

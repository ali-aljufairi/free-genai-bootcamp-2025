package server

import (
	"strconv"

	"lang-portal/internal/handlers/flashcard"

	"github.com/gofiber/fiber/v2"
)

func (s *FiberServer) vocabularyAccess(paid fiber.Handler) fiber.Handler {
	return func(c *fiber.Ctx) error {
		groupID, err := strconv.ParseInt(c.Query("group_id"), 10, 32)
		userID, _ := c.Locals("user_id").(int64)
		if err == nil && groupID > 0 && userID > 0 {
			var count int64
			if err := s.postgresDB.Table("groups").Where("id = ? AND user_id = ?", groupID, userID).
				Count(&count).Error; err != nil {
				return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{"error": "Unable to verify group"})
			}
			if count == 1 {
				return c.Next()
			}
		}
		return paid(c)
	}
}

func flashcardAccess(paid fiber.Handler) fiber.Handler {
	return func(c *fiber.Ctx) error {
		var config flashcard.FlashcardConfig
		if err := c.BodyParser(&config); err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid flashcard configuration"})
		}
		if config.ContentSource == flashcard.ContentSourceUnit && config.FlashcardType == flashcard.FlashcardTypeWord &&
			config.CourseID != nil && *config.CourseID > 0 {
			return c.Next()
		}
		return paid(c)
	}
}

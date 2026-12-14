package grammar

import (
	"errors"
	"fmt"
	"strconv"

	"lang-portal/internal/handlers/furigana"
	"lang-portal/internal/repositories"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type GrammarBrowseHandler struct {
	store *repositories.GrammarStore
}

func NewGrammarBrowseHandler(store *repositories.GrammarStore) *GrammarBrowseHandler {
	return &GrammarBrowseHandler{store: store}
}

func (h *GrammarBrowseHandler) getUserID(c *fiber.Ctx) (int64, error) {
	userIDInterface := c.Locals("user_id")
	if userIDInterface == nil {
		return 0, fmt.Errorf("user not authenticated")
	}

	userID, ok := userIDInterface.(int64)
	if !ok || userID <= 0 {
		return 0, fmt.Errorf("invalid user ID in context")
	}

	return userID, nil
}

func (h *GrammarBrowseHandler) ListGrammarPoints(c *fiber.Ctx) error {
	userID, err := h.getUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "User not authenticated",
		})
	}

	grammarPoints, err := h.store.ListGrammarPoints(userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to get grammar points",
		})
	}

	return c.JSON(grammarPoints)
}

func (h *GrammarBrowseHandler) GetGrammarPointDetail(c *fiber.Ctx) error {
	userID, err := h.getUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "User not authenticated",
		})
	}

	grammarID, err := strconv.ParseInt(c.Params("id"), 10, 32)
	if err != nil || grammarID <= 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid grammar point ID",
		})
	}

	detail, err := h.store.GetGrammarPointDetail(grammarID)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Grammar point not found",
		})
	}

	response := struct {
		*repositories.GrammarPointDetail
		IsLearned *bool              `json:"is_learned,omitempty"`
		Furigana  *[][]furigana.Span `json:"furigana,omitempty"`
	}{GrammarPointDetail: detail}
	if isLearned, err := h.store.CheckGrammarLearnedStatus(userID, grammarID); err == nil {
		response.IsLearned = &isLearned
	}
	if c.Query("furigana") == "1" {
		lines := make([]string, len(detail.Examples))
		for i, example := range detail.Examples {
			lines[i] = example.Japanese
		}
		if spans, err := furigana.AnnotateLines(h.store.DB, c.UserContext(), lines); err == nil {
			response.Furigana = &spans
		}
	}
	return c.JSON(response)
}

func (h *GrammarBrowseHandler) GetRecentGrammarProgress(c *fiber.Ctx) error {
	userID, err := h.getUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "User not authenticated",
		})
	}

	limitStr := c.Query("limit", "10")
	limit, err := strconv.Atoi(limitStr)
	if err != nil || limit < 1 || limit > 50 {
		limit = 10
	}

	recentGrammar, err := h.store.GetRecentGrammarProgress(userID, limit)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to get recent grammar progress",
		})
	}

	return c.JSON(recentGrammar)
}

func (h *GrammarBrowseHandler) MarkGrammarAsLearned(c *fiber.Ctx) error {
	userID, err := h.getUserID(c)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "User not authenticated",
		})
	}

	grammarID, err := strconv.ParseInt(c.Params("id"), 10, 32)
	if err != nil || grammarID <= 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid grammar point ID",
		})
	}

	err = h.store.MarkGrammarAsLearned(userID, grammarID)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Grammar point not found",
		})
	}
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to mark grammar as learned",
		})
	}

	return c.JSON(fiber.Map{
		"message":    "Grammar point marked as learned",
		"grammar_id": grammarID,
	})
}

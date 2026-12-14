package word_builder

import (
	"errors"
	"slices"
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type WordBuilderHandler struct {
	DB *gorm.DB
}

func NewWordBuilderHandler(db *gorm.DB) *WordBuilderHandler {
	return &WordBuilderHandler{DB: db}
}

func gameError(c *fiber.Ctx, err error) error {
	var requestError *fiber.Error
	if errors.As(err, &requestError) {
		return c.Status(requestError.Code).JSON(fiber.Map{"error": requestError.Message})
	}
	if errors.Is(err, errNoBoard) {
		return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{"error": "No more playable sets for this level"})
	}
	return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Could not load Word Builder"})
}

func (game *LearningActivity) addBoard(board RefreshResponse) {
	for _, tile := range board.Kanji {
		game.ItemIDs = append(game.ItemIDs, tile.ID)
	}
	for _, word := range board.ValidWords {
		game.Config.Playable = append(game.Config.Playable, word.Kanji)
	}
}

func (h *WordBuilderHandler) StartSession(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}
	var req StartSessionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}
	if req.JLPTLevel < 1 || req.JLPTLevel > 5 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "JLPT level must be between 1 and 5"})
	}
	if req.TimeLimit < 60 || req.TimeLimit > 3600 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Time limit must be between 60 and 3600 seconds"})
	}

	board, err := h.buildBoard(c.UserContext(), req.JLPTLevel, nil)
	if err != nil {
		return gameError(c, err)
	}
	game := LearningActivity{
		UserID: userID, ActivityType: "word_builder", ContentType: "kanji", JLPTLevel: req.JLPTLevel,
		StartedAt: time.Now(), Config: gameConfig{TimeLimit: req.TimeLimit, Formed: []string{}},
	}
	game.addBoard(board)
	if err := h.DB.WithContext(c.UserContext()).Create(&game).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to create session"})
	}
	return c.JSON(StartSessionResponse{SessionID: game.ID, Kanji: board.Kanji, ValidWords: board.ValidWords, TimeLimit: req.TimeLimit})
}

func (h *WordBuilderHandler) findGame(c *fiber.Ctx, id int64) (*LearningActivity, error) {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return nil, fiber.NewError(fiber.StatusUnauthorized, "User not authenticated")
	}
	var game LearningActivity
	err := h.DB.WithContext(c.UserContext()).Where("id = ? AND user_id = ? AND activity_type = 'word_builder'", id, userID).First(&game).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, fiber.NewError(fiber.StatusNotFound, "Session not found")
	}
	if err != nil {
		return nil, fiber.NewError(fiber.StatusInternalServerError, "Failed to load session")
	}
	return &game, nil
}

func (h *WordBuilderHandler) saveGame(c *fiber.Ctx, game *LearningActivity, previousTiles int) error {
	result := h.DB.WithContext(c.UserContext()).
		Where("user_id = ? AND activity_type = 'word_builder' AND completed_at IS NULL AND cardinality(item_ids) = ?", game.UserID, previousTiles).
		Select("ItemIDs", "Config", "CompletedAt", "CorrectCount", "ItemCount", "TotalTimeSeconds").Updates(game)
	if result.Error != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "Failed to save session")
	}
	if result.RowsAffected != 1 {
		return fiber.NewError(fiber.StatusConflict, "Session has changed")
	}
	return nil
}

func (h *WordBuilderHandler) RefreshKanji(c *fiber.Ctx) error {
	var req RefreshRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}
	game, err := h.findGame(c, req.SessionID)
	if err != nil {
		return gameError(c, err)
	}
	if req.JLPTLevel < 1 || req.JLPTLevel > 5 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "JLPT level must be between 1 and 5"})
	}
	if game.CompletedAt != nil || req.JLPTLevel != game.JLPTLevel {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": "Session is closed or the level has changed"})
	}
	excluded := append(slices.Clone(game.ItemIDs), req.UsedKanjiIDs...)
	board, err := h.buildBoard(c.UserContext(), game.JLPTLevel, excluded)
	if err != nil {
		return gameError(c, err)
	}
	previous := len(game.ItemIDs)
	game.addBoard(board)
	game.Config.RefreshCount++
	if err := h.saveGame(c, game, previous); err != nil {
		return gameError(c, err)
	}
	return c.JSON(board)
}

func (game *LearningActivity) validResult(req SubmitRequest) bool {
	if req.TimeSpent < 0 || req.TimeSpent > game.Config.TimeLimit || req.TotalAttempts < len(req.FormedWords) || req.RefreshCount < 0 || req.RefreshCount > game.Config.RefreshCount {
		return false
	}
	playable := make(map[string]bool, len(game.Config.Playable))
	for _, word := range game.Config.Playable {
		playable[word] = true
	}
	for _, word := range req.FormedWords {
		if !playable[word] {
			return false
		}
		delete(playable, word)
	}
	return true
}

func (h *WordBuilderHandler) SubmitResults(c *fiber.Ctx) error {
	var req SubmitRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}
	game, err := h.findGame(c, req.SessionID)
	if err != nil {
		return gameError(c, err)
	}
	if game.CompletedAt != nil {
		if !slices.Equal(req.FormedWords, game.Config.Formed) || req.TotalAttempts != game.ItemCount || req.TimeSpent != game.TotalTimeSeconds || req.RefreshCount < 0 || req.RefreshCount > game.Config.RefreshCount {
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": "Session already completed"})
		}
	} else {
		if !game.validResult(req) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid Word Builder results"})
		}
		now := time.Now()
		game.CompletedAt = &now
		game.Config.Formed = req.FormedWords
		game.CorrectCount = len(req.FormedWords)
		game.ItemCount = req.TotalAttempts
		game.TotalTimeSeconds = req.TimeSpent
		if err := h.saveGame(c, game, len(game.ItemIDs)); err != nil {
			return gameError(c, err)
		}
	}
	var accuracy float64
	if game.ItemCount > 0 {
		accuracy = float64(game.CorrectCount) / float64(game.ItemCount) * 100
	}
	return c.JSON(SubmitResponse{SessionID: game.ID, WordsFormed: game.CorrectCount, Accuracy: accuracy, TimeSpent: game.TotalTimeSeconds})
}

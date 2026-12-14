package words

import (
	"lang-portal/internal/repositories"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/gofiber/fiber/v2"
)

type WordsHandler struct {
	Store *repositories.WordsStore
}

func NewWordsHandler(store *repositories.WordsStore) *WordsHandler {
	return &WordsHandler{Store: store}
}

func (h *WordsHandler) GetWords(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}

	page, _ := strconv.Atoi(c.Query("page", "1"))
	pageSize, _ := strconv.Atoi(c.Query("pageSize", "20"))

	if err := h.validateListParams(page, pageSize); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	words, total, err := h.getWordsFromStore(userID, page, pageSize)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to get words",
		})
	}

	totalPages := calculateTotalPages(total, pageSize)

	response := WordResponse{
		Items:      words,
		Total:      total,
		Page:       page,
		PageSize:   pageSize,
		TotalPages: totalPages,
	}

	return c.JSON(response)
}

func (h *WordsHandler) SearchWords(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}

	params := repositories.SearchWordsParams{UserID: userID}
	if qStr := c.Query("q"); qStr != "" {
		params.Query = &qStr
	}

	if jlptStr := c.Query("jlpt"); jlptStr != "" {
		val, _ := strconv.Atoi(jlptStr)
		params.JLPT = &val
	}

	if posStr := c.Query("part_of_speech"); posStr != "" {
		for pos := range strings.SplitSeq(posStr, ",") {
			params.PartOfSpeech = append(params.PartOfSpeech, strings.TrimSpace(pos))
		}
	}

	if c.Context().QueryArgs().Has("correct_count") {
		raw := c.Query("correct_count")
		if raw != "0" && raw != "1" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "correct_count must be 0 or 1"})
		}
		val, _ := strconv.Atoi(raw)
		params.CorrectCount = &val
	}

	if levelStr := c.Query("level"); levelStr != "" {
		val, _ := strconv.Atoi(levelStr)
		params.Level = &val
	}

	if hasKanjiStr := c.Query("has_kanji"); hasKanjiStr != "" {
		val := hasKanjiStr == "true"
		params.HasKanji = &val
	}

	if c.Context().QueryArgs().Has("group_id") {
		for idStr := range strings.SplitSeq(c.Query("group_id"), ",") {
			val, err := strconv.ParseInt(strings.TrimSpace(idStr), 10, 32)
			if err != nil || val <= 0 {
				return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid group ID"})
			}
			params.GroupID = append(params.GroupID, val)
		}
	}

	if limitStr := c.Query("limit"); limitStr != "" {
		val, _ := strconv.Atoi(limitStr)
		params.Limit = &val
	}

	if offsetStr := c.Query("offset"); offsetStr != "" {
		val, _ := strconv.Atoi(offsetStr)
		params.Offset = &val
	}

	if err := h.validateSearchParams(&params); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	items, total, err := h.searchWordsFromStore(params)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to search words",
		})
	}

	response := WordSearchResponse{
		Items: items,
		Total: total,
	}

	return c.JSON(response)
}

func (h *WordsHandler) SearchSavedWords(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}

	term := strings.TrimSpace(c.Query("q"))
	if c.Context().QueryArgs().Len() != 1 || !utf8.ValidString(term) || utf8.RuneCountInString(term) > 64 ||
		!strings.ContainsFunc(term, unicode.IsLetter) || strings.ContainsAny(term, "\\%_") || strings.ContainsFunc(term, unicode.IsControl) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Provide one search term of up to 64 characters"})
	}

	items, hasMore, err := h.Store.SearchSaved(userID, term)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to search saved words"})
	}
	return c.JSON(fiber.Map{"items": items, "has_more": hasMore})
}

func (h *WordsHandler) GetRandomWord(c *fiber.Ctx) error {
	word, err := h.Store.GetRandom()
	if err != nil {
		c.App().Config().ErrorHandler(c, err)

		errorMsg := "Failed to get random word"
		if err.Error() == "record not found" {
			errorMsg = "No words found in database"
		}

		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":  errorMsg,
			"detail": err.Error(),
		})
	}

	japanese := word.Kana
	if word.Kanji != nil && *word.Kanji != "" {
		japanese = *word.Kanji
	}

	if japanese == "" && word.Kana == "" {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":  "Word has no readable form",
			"detail": "Both Kanji and Kana are empty",
		})
	}

	response := fiber.Map{
		"id":       word.ID,
		"japanese": japanese,
		"romaji":   word.Romaji,
		"english":  word.English,
		"parts": fiber.Map{
			"type": word.PartOfSpeech,
		},
	}

	return c.JSON(response)
}

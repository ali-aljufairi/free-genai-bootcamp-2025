package kanji

import (
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v2"
)

type KanjiStoreInterface interface {
	Search(params KanjiSearchParams) ([]KanjiModel, int64, error)
	GetRandom(jlpt *int, hasSVG bool) (*KanjiModel, error)
}

type KanjiHandler struct {
	Store KanjiStoreInterface
}

func NewKanjiHandler(store KanjiStoreInterface) *KanjiHandler {
	return &KanjiHandler{Store: store}
}

func (h *KanjiHandler) SearchKanji(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "User not authenticated"})
	}

	var q *string
	if qStr := c.Query("q"); qStr != "" {
		q = &qStr
	}

	var jlpt *int
	if jlptStr := c.Query("jlpt"); jlptStr != "" {
		val, _ := strconv.Atoi(jlptStr)
		jlpt = &val
	}

	var strokesMin *int
	if strokesMinStr := c.Query("strokes_min"); strokesMinStr != "" {
		val, _ := strconv.Atoi(strokesMinStr)
		strokesMin = &val
	}

	var strokesMax *int
	if strokesMaxStr := c.Query("strokes_max"); strokesMaxStr != "" {
		val, _ := strconv.Atoi(strokesMaxStr)
		strokesMax = &val
	}

	var hasSVG *bool
	if hasSVGStr := c.Query("has_svg"); hasSVGStr != "" {
		val := hasSVGStr == "true"
		hasSVG = &val
	}

	var freqMin *int
	if freqMinStr := c.Query("frequency_min"); freqMinStr != "" {
		val, _ := strconv.Atoi(freqMinStr)
		freqMin = &val
	}

	var freqMax *int
	if freqMaxStr := c.Query("frequency_max"); freqMaxStr != "" {
		val, _ := strconv.Atoi(freqMaxStr)
		freqMax = &val
	}

	var onyomi *bool
	if onyomiStr := c.Query("onyomi"); onyomiStr != "" {
		val := onyomiStr == "true"
		onyomi = &val
	}

	var kunyomi *bool
	if kunyomiStr := c.Query("kunyomi"); kunyomiStr != "" {
		val := kunyomiStr == "true"
		kunyomi = &val
	}

	var components *string
	if componentsStr := c.Query("components"); componentsStr != "" {
		components = &componentsStr
	}

	var groupIDs []int64
	if c.Context().QueryArgs().Has("group_id") {
		for idStr := range strings.SplitSeq(c.Query("group_id"), ",") {
			val, err := strconv.ParseInt(strings.TrimSpace(idStr), 10, 32)
			if err != nil || val <= 0 {
				return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid group ID"})
			}
			groupIDs = append(groupIDs, val)
		}
	}

	pageSize, _ := strconv.Atoi(c.Query("limit", c.Query("pageSize", "20")))

	var offset *int
	if offsetStr := c.Query("offset"); offsetStr != "" {
		val, _ := strconv.Atoi(offsetStr)
		offset = &val
	} else if pageStr := c.Query("page"); pageStr != "" {
		page, _ := strconv.Atoi(pageStr)
		val := (page - 1) * pageSize
		offset = &val
	}

	queryStr := ""
	if q != nil {
		queryStr = *q
	}

	params := buildSearchParams(queryStr, jlpt, strokesMin, strokesMax, hasSVG,
		freqMin, freqMax, onyomi, kunyomi, components, groupIDs, &pageSize, offset)
	params.UserID = userID
	params.SortBy = c.Query("sort_by")

	if err := h.validateSearchParams(&params); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	items, total, err := h.searchKanjiFromStore(params)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to search kanji",
		})
	}

	page := 1
	if params.Offset != nil {
		page = (*params.Offset / pageSize) + 1
	}
	totalPages := calculateTotalPages(total, pageSize)

	response := KanjiResponse{
		Items:      items,
		Total:      total,
		Page:       page,
		PageSize:   pageSize,
		TotalPages: totalPages,
	}

	return c.JSON(response)
}

func (h *KanjiHandler) GetRandomKanji(c *fiber.Ctx) error {
	var jlpt *int
	if jlptStr := c.Query("jlpt"); jlptStr != "" {
		val, _ := strconv.Atoi(jlptStr)
		if val >= 0 && val <= 5 {
			jlpt = &val
		}
	}

	hasSVG := c.Query("has_svg", "true") == "true"

	kanjiModel, err := h.Store.GetRandom(jlpt, hasSVG)
	if err != nil {
		c.App().Config().ErrorHandler(c, err)

		errorMsg := "Failed to get random kanji"
		if err.Error() == "record not found" {
			errorMsg = "No kanji found in database"
		}

		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":  errorMsg,
			"detail": err.Error(),
		})
	}

	response := Kanji{
		ID:          kanjiModel.ID,
		Character:   kanjiModel.Character,
		HeisigEn:    kanjiModel.HeisigEn,
		Meanings:    []string(kanjiModel.Meanings),
		Detail:      kanjiModel.Detail,
		Unicode:     kanjiModel.Unicode,
		Onyomi:      kanjiModel.Onyomi,
		Kunyomi:     kanjiModel.Kunyomi,
		JLPT:        kanjiModel.JLPT,
		Frequency:   kanjiModel.Frequency,
		Components:  kanjiModel.Components,
		StrokeCount: kanjiModel.StrokeCount,
		StrokesSVG:  kanjiModel.StrokesSVG,
		AudioPath:   kanjiModel.AudioPath,
	}

	return c.JSON(response)
}

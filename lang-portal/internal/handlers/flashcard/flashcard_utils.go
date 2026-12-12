package flashcard

import (
	"errors"
	"strings"

	"github.com/gofiber/fiber/v2"
)

func (content FlashcardContent) displayKey() string {
	var parts []string
	for _, value := range []*string{
		content.Kanji, content.Kana, content.Romaji, content.English, content.PartOfSpeech,
		content.Character, content.Onyomi, content.Kunyomi, content.Meanings,
	} {
		if value != nil {
			if text := strings.Join(strings.Fields(*value), " "); text != "" {
				parts = append(parts, strings.ToLower(text))
			}
		}
	}
	return strings.Join(parts, " · ")
}

func (h *FlashcardHandler) getUserID(c *fiber.Ctx) (int64, error) {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return 0, errors.New("user not authenticated")
	}
	return userID, nil
}

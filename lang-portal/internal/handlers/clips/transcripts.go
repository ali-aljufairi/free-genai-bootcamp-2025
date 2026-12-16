package clips

import (
	"strconv"
	"time"

	"github.com/gofiber/fiber/v2"
)

type transcript struct {
	ID         int       `json:"id"`
	Series     string    `json:"series"`
	Title      string    `json:"title"`
	Season     *int      `json:"season"`
	Episode    *int      `json:"episode"`
	DurationMS int       `json:"duration_ms" gorm:"column:duration_ms"`
	Japanese   string    `json:"japanese"`
	English    *string   `json:"english"`
	UpdatedAt  time.Time `json:"updated_at"`
}

// PendingTranscript cycles through the learner's unchecked lines without
// exposing playback links or treating skipped lines as checked.
func (h *Handler) PendingTranscript(c *fiber.Ctx) error {
	userID := learner(c)
	if userID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "User not authenticated")
	}
	after, err := strconv.ParseInt(c.Query("after", "0"), 10, 32)
	if err != nil || after < 0 {
		return fail(c, fiber.StatusBadRequest, "Invalid clip number")
	}
	var line transcript
	result := h.db.WithContext(c.UserContext()).Raw(`
		SELECT id, series_title AS series, item_title AS title, season_number AS season,
		       episode_number AS episode, end_ms - start_ms AS duration_ms,
		       japanese_text AS japanese, english_text AS english, updated_at
		FROM media_clips WHERE user_id = ? AND transcribed AND reviewed_japanese IS NULL
		ORDER BY (id > ?) DESC, id LIMIT 1`, userID, after).Scan(&line)
	if result.Error != nil {
		return fail(c, fiber.StatusInternalServerError, "Could not load the transcript")
	}
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	if result.RowsAffected == 0 {
		return c.JSON(fiber.Map{"line": nil})
	}
	return c.JSON(fiber.Map{"line": line})
}

func (h *Handler) ReviewTranscript(c *fiber.Ctx) error {
	userID := learner(c)
	if userID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "User not authenticated")
	}
	id, err := strconv.ParseInt(c.Params("id"), 10, 32)
	var input struct {
		UpdatedAt time.Time `json:"updated_at"`
		Japanese  string    `json:"japanese"`
		English   *string   `json:"english"`
	}
	if err != nil || id <= 0 || c.BodyParser(&input) != nil || input.UpdatedAt.IsZero() {
		return fail(c, fiber.StatusBadRequest, "Invalid transcript")
	}
	japanese, err := text("Japanese", input.Japanese, 300)
	if err != nil {
		return fail(c, fiber.StatusBadRequest, err.Error())
	}
	english, err := optionalText("English", input.English, 500)
	if err != nil {
		return fail(c, fiber.StatusBadRequest, err.Error())
	}
	result := h.db.WithContext(c.UserContext()).Exec(`
		UPDATE media_clips SET reviewed_japanese = ?, reviewed_english = ?
		WHERE id = ? AND user_id = ? AND transcribed AND reviewed_japanese IS NULL
		    AND updated_at = ?`, japanese, english, id, userID, input.UpdatedAt)
	if result.Error != nil {
		return fail(c, fiber.StatusInternalServerError, "Could not save the transcript")
	}
	if result.RowsAffected == 0 {
		return fail(c, fiber.StatusConflict, "This clip is no longer available for review. Reload to check the latest version.")
	}
	return c.JSON(fiber.Map{"saved": true})
}

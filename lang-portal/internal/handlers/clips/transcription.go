package clips

import (
	"strconv"

	"github.com/gofiber/fiber/v2"
)

// Each cloud request contains at most 30 seconds of mono audio. A single
// account-wide counter prevents unlinking or adding servers to reset it.
const dailyTranscriptionRequests = 120

// CloudConsent is called by the signed-in learner. Revocation remains
// available if the plan lapses.
func (h *Handler) CloudConsent(c *fiber.Ctx) error {
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	userID := learner(c)
	if userID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "User not authenticated")
	}
	id, err := strconv.ParseInt(c.Params("id"), 10, 32)
	if err != nil || id <= 0 {
		return fail(c, fiber.StatusNotFound, "Unknown media server")
	}
	enabled := c.Method() == fiber.MethodPut
	result := h.db.WithContext(c.UserContext()).Exec(
		"UPDATE media_links SET cloud_transcription = ? WHERE user_id = ? AND id = ?", enabled, userID, id)
	if result.Error != nil {
		return fail(c, fiber.StatusInternalServerError, "Could not change transcription settings")
	}
	if result.RowsAffected != 1 {
		return fail(c, fiber.StatusNotFound, "Unknown media server")
	}
	return c.JSON(fiber.Map{"cloud_transcription": enabled})
}

// CloudOwner follows RequireToken and supplies the verified link owner's
// identity to RequirePaid. No caller-provided user, plan or claim is trusted.
func (h *Handler) CloudOwner(c *fiber.Ctx) error {
	link, ok := c.Locals("media_link").(linkRef)
	if !ok || link.ID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "Invalid link token")
	}
	var owner struct{ ClerkID string }
	result := h.db.WithContext(c.UserContext()).Raw(`
        SELECT u.clerk_id FROM users u JOIN media_links l ON l.user_id = u.id
        WHERE l.id = ? AND u.id = ? AND l.cloud_transcription`, link.ID, link.UserID).Scan(&owner)
	if result.Error != nil {
		return fail(c, fiber.StatusServiceUnavailable, "Could not verify transcription access")
	}
	if result.RowsAffected != 1 || owner.ClerkID == "" {
		return fail(c, fiber.StatusForbidden, "Enable cloud transcription for this server in Study → Clips")
	}
	c.Locals("user_id", link.UserID)
	c.Locals("clerk_user_id", owner.ClerkID)
	return c.Next()
}

// Check access before audio leaves Jellyfin. A subsequent POST repeats the
// consent and billing checks and reserves one request before contacting Groq.
func (h *Handler) TranscriptionAccess(c *fiber.Ctx) error {
	link, ok := c.Locals("media_link").(linkRef)
	if !ok || link.UserID != learner(c) {
		return fail(c, fiber.StatusUnauthorized, "Invalid link token")
	}
	db := h.db.WithContext(c.UserContext())
	const today = "(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date"
	var available bool
	var err error
	if c.Method() == fiber.MethodGet {
		err = db.Raw(`SELECT NOT EXISTS (
            SELECT 1 FROM media_transcription_usage
            WHERE user_id = ? AND usage_day = `+today+` AND requests >= ?)`, link.UserID, dailyTranscriptionRequests).Scan(&available).Error
	} else {
		result := db.Exec(`
            INSERT INTO media_transcription_usage AS u (user_id, usage_day, requests)
            SELECT user_id, `+today+`, 1 FROM media_links
            WHERE id = ? AND user_id = ? AND cloud_transcription
            ON CONFLICT (user_id) DO UPDATE SET usage_day = EXCLUDED.usage_day,
                requests = CASE WHEN u.usage_day = EXCLUDED.usage_day THEN u.requests + 1 ELSE 1 END
            WHERE u.usage_day <> EXCLUDED.usage_day OR u.requests < ?`, link.ID, link.UserID, dailyTranscriptionRequests)
		available, err = result.RowsAffected == 1, result.Error
	}
	if err != nil {
		return fail(c, fiber.StatusServiceUnavailable, "Could not check transcription usage")
	}
	if !available {
		return fail(c, fiber.StatusTooManyRequests, "Daily transcription limit reached")
	}
	return c.SendStatus(fiber.StatusNoContent)
}

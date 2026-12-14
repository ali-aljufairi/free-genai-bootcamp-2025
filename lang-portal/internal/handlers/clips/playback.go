package clips

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v2"
)

const playbackLifetime = 5 * time.Minute

// The plugin derives the same key from the high-entropy link token.
// Sign just one file so a poster link grants no access to the video.
func signedURL(raw, name string, key []byte, expires int64) string {
	expiry := strconv.FormatInt(expires, 10)
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte("sorami-playback-v1\n" + name + "\n" + expiry))
	return raw + "?expires=" + expiry + "&signature=" + hex.EncodeToString(mac.Sum(nil))
}

// Playback issues fresh links only while the clip still belongs to the caller.
// No request to the private media server is made from Sorami.
func (h *Handler) Playback(c *fiber.Ctx) error {
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	userID := learner(c)
	if userID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "User not authenticated")
	}
	id, err := strconv.ParseInt(c.Params("id"), 10, 32)
	if err != nil || id <= 0 {
		return fail(c, fiber.StatusNotFound, "Clip unavailable")
	}

	var clip struct {
		ExternalID  string
		MediaURL    string
		PosterURL   *string
		MediaOrigin string
		TokenHash   []byte
	}
	result := h.db.WithContext(c.UserContext()).Raw(`
        SELECT c.external_id, c.media_url, c.poster_url, l.media_origin, l.token_hash
        FROM media_clips c JOIN media_links l ON l.id = c.link_id AND l.user_id = c.user_id
        WHERE c.id = ? AND c.user_id = ? AND c.source = 'jellyfin'`, id, userID).Scan(&clip)
	if result.Error != nil {
		return fail(c, fiber.StatusInternalServerError, "Could not load clip")
	}
	if result.RowsAffected != 1 || len(clip.TokenHash) != sha256.Size {
		return fail(c, fiber.StatusNotFound, "Clip unavailable")
	}
	expires := time.Now().Add(playbackLifetime).Unix()
	video := clip.ExternalID + ".mp4"
	if _, err := mediaLink("media_url", clip.MediaURL, clip.MediaOrigin, video); err != nil {
		return fail(c, fiber.StatusNotFound, "Sync this clip again")
	}
	playback := fiber.Map{"url": signedURL(clip.MediaURL, video, clip.TokenHash, expires)}
	if clip.PosterURL != nil {
		poster := clip.ExternalID + ".jpg"
		if _, err := mediaLink("poster_url", *clip.PosterURL, clip.MediaOrigin, poster); err == nil {
			playback["poster_url"] = signedURL(*clip.PosterURL, poster, clip.TokenHash, expires)
		}
	}
	return c.JSON(playback)
}

package clips

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"log"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

const (
	// MaxLinksPerUser bounds how many media servers one learner can link.
	MaxLinksPerUser = 5
	// syncPause is the shortest gap between two syncs from one link.
	syncPause   = 10 * time.Second
	tokenPrefix = "smc_"
)

var tokenShape = regexp.MustCompile(`^smc_[A-Za-z0-9_-]{43}$`)

// newToken returns a fresh link token and the digest Sorami stores. The token
// itself is shown to the learner once and never kept.
func newToken() (string, []byte, error) {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return "", nil, err
	}
	token := tokenPrefix + base64.RawURLEncoding.EncodeToString(raw)
	sum := sha256.Sum256([]byte(token))
	return token, sum[:], nil
}

// tokenDigest reads a bearer token in the shape newToken makes.
func tokenDigest(header string) ([]byte, bool) {
	token, ok := strings.CutPrefix(header, "Bearer ")
	if !ok || !tokenShape.MatchString(token) {
		return nil, false
	}
	sum := sha256.Sum256([]byte(token))
	return sum[:], true
}

// linkRef is the link a sync request signed in with.
type linkRef struct {
	ID     int   `gorm:"column:id"`
	UserID int64 `gorm:"column:user_id"`
}

// RequireToken guards the sync route: the media server signs in with the link
// token its learner made in Sorami.
func (h *Handler) RequireToken(c *fiber.Ctx) error {
	c.Set(fiber.HeaderCacheControl, "no-store")
	if c.Get(fiber.HeaderOrigin) != "" {
		// Browsers never call this route; media servers do.
		return fail(c, fiber.StatusForbidden, "Browser requests are not accepted")
	}
	digest, ok := tokenDigest(c.Get(fiber.HeaderAuthorization))
	if !ok {
		return fail(c, fiber.StatusUnauthorized, "Invalid link token")
	}
	var link linkRef
	err := h.db.WithContext(c.UserContext()).
		Raw("SELECT id, user_id FROM media_links WHERE token_hash = ?", digest).Scan(&link).Error
	if err != nil {
		log.Printf("media link lookup failed: %v", err)
		return fail(c, fiber.StatusInternalServerError, "Could not check the link token")
	}
	if link.ID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "Invalid link token")
	}
	c.Locals("media_link", link)
	return c.Next()
}

// Link is one linked media server as the learner sees it.
type Link struct {
	CloudTranscription bool       `json:"cloud_transcription"`
	ID                 int        `json:"id"`
	Name               string     `json:"name"`
	Source             string     `json:"source"`
	MediaOrigin        *string    `json:"media_origin"`
	CreatedAt          time.Time  `json:"created_at"`
	LastSyncAt         *time.Time `json:"last_sync_at"`
	Clips              int        `json:"clips"`
}

func learner(c *fiber.Ctx) int64 {
	userID, _ := c.Locals("user_id").(int64)
	return userID
}

// Links lists the learner's linked media servers.
func (h *Handler) Links(c *fiber.Ctx) error {
	userID := learner(c)
	if userID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "User not authenticated")
	}
	links := []Link{}
	err := h.db.WithContext(c.UserContext()).Raw(`
        SELECT l.id, l.name, l.source, l.media_origin, l.created_at, l.last_sync_at, l.cloud_transcription, COUNT(c.id) AS clips
        FROM media_links l
        LEFT JOIN media_clips c ON c.link_id = l.id
        WHERE l.user_id = ?
        GROUP BY l.id
        ORDER BY l.created_at, l.id`, userID).Scan(&links).Error
	if err != nil {
		return fail(c, fiber.StatusInternalServerError, "Failed to load your media servers")
	}
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	return c.JSON(fiber.Map{"links": links, "max": MaxLinksPerUser})
}

var errTooManyLinks = errors.New("too many links")

// CreateLink makes a new link and returns its token once.
func (h *Handler) CreateLink(c *fiber.Ctx) error {
	c.Set(fiber.HeaderCacheControl, "no-store")
	userID := learner(c)
	if userID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "User not authenticated")
	}
	var input struct {
		Name string `json:"name"`
	}
	if err := c.BodyParser(&input); err != nil {
		return fail(c, fiber.StatusBadRequest, "Send the server name as JSON")
	}
	name, err := text("name", input.Name, 80)
	if err != nil {
		return fail(c, fiber.StatusBadRequest, err.Error())
	}
	token, digest, err := newToken()
	if err != nil {
		return fail(c, fiber.StatusInternalServerError, "Could not make a link token")
	}
	link := Link{Name: name, Source: "jellyfin"}
	err = h.db.WithContext(c.UserContext()).Transaction(func(tx *gorm.DB) error {
		// Lock the learner so two requests cannot pass the limit together.
		if err := tx.Exec("SELECT id FROM users WHERE id = ? FOR UPDATE", userID).Error; err != nil {
			return err
		}
		var count int64
		if err := tx.Raw("SELECT COUNT(*) FROM media_links WHERE user_id = ?", userID).Scan(&count).Error; err != nil {
			return err
		}
		if count >= MaxLinksPerUser {
			return errTooManyLinks
		}
		return tx.Raw(`INSERT INTO media_links (user_id, source, name, token_hash) VALUES (?, 'jellyfin', ?, ?)
            RETURNING id, created_at`, userID, name, digest).Scan(&link).Error
	})
	switch {
	case errors.Is(err, errTooManyLinks):
		return fail(c, fiber.StatusConflict, "You can link up to "+strconv.Itoa(MaxLinksPerUser)+" media servers")
	case err != nil || link.ID <= 0:
		log.Printf("create media link failed: %v", err)
		return fail(c, fiber.StatusInternalServerError, "Could not link the media server")
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"link": link, "token": token})
}

// DeleteLink unlinks a media server and removes its clips and their reviews.
func (h *Handler) DeleteLink(c *fiber.Ctx) error {
	userID := learner(c)
	if userID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "User not authenticated")
	}
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil || id <= 0 {
		return fail(c, fiber.StatusBadRequest, "Unknown media server")
	}
	var removed int64
	err = h.db.WithContext(c.UserContext()).Transaction(func(tx *gorm.DB) error {
		err := tx.Exec(`DELETE FROM progress WHERE user_id = ? AND item_type = 'clip_question'
            AND item_id IN (SELECT c.id FROM media_clips c JOIN media_links l ON l.id = c.link_id
                WHERE l.id = ? AND l.user_id = ?)`, userID, id, userID).Error
		if err != nil {
			return err
		}
		result := tx.Exec("DELETE FROM media_links WHERE id = ? AND user_id = ?", id, userID)
		removed = result.RowsAffected
		return result.Error
	})
	if err != nil {
		log.Printf("delete media link failed: %v", err)
		return fail(c, fiber.StatusInternalServerError, "Could not unlink the media server")
	}
	if removed == 0 {
		return fail(c, fiber.StatusNotFound, "Unknown media server")
	}
	return c.JSON(fiber.Map{"removed": true})
}

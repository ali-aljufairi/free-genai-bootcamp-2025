package clips

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"log"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

const (
	// MaxMomentsPerUser bounds how many YouTube moments one learner can save.
	MaxMomentsPerUser = 500
	// maxMomentStartMS keeps saved times inside a long live stream.
	maxMomentStartMS = 12 * 60 * 60 * 1000
	youtubeEmbed     = "https://www.youtube-nocookie.com/embed/"
)

var (
	videoIDShape     = regexp.MustCompile(`^[A-Za-z0-9_-]{11}$`)
	errTooManyMoment = errors.New("too many moments")
)

// VideoID reads a YouTube video id from a watch, short, share, embed or live
// link, or from a bare id. Only YouTube's own hosts are accepted.
func VideoID(raw string) (string, bool) {
	raw = strings.TrimSpace(raw)
	if videoIDShape.MatchString(raw) {
		return raw, true
	}
	if !strings.Contains(raw, "://") {
		raw = "https://" + raw
	}
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.User != nil {
		return "", false
	}
	host := strings.TrimPrefix(strings.ToLower(u.Hostname()), "www.")
	parts := strings.Split(strings.Trim(u.EscapedPath(), "/"), "/")
	var id string
	switch host {
	case "youtu.be":
		id = parts[0]
	case "youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com":
		switch {
		case len(parts) == 1 && parts[0] == "watch":
			id = u.Query().Get("v")
		case len(parts) == 2 && (parts[0] == "shorts" || parts[0] == "embed" || parts[0] == "live" || parts[0] == "v"):
			id = parts[1]
		}
	}
	if !videoIDShape.MatchString(id) {
		return "", false
	}
	return id, true
}

// MomentInput is a line the learner saves from a YouTube video.
type MomentInput struct {
	Video    string  `json:"video"`
	StartMS  int     `json:"start_ms"`
	EndMS    int     `json:"end_ms"`
	Japanese string  `json:"japanese"`
	English  *string `json:"english"`
	Series   string  `json:"series"`
}

// Moment is a saved YouTube moment as the learner sees it.
type Moment struct {
	ID        int64     `json:"id" gorm:"column:id"`
	VideoID   string    `json:"video_id" gorm:"column:video_id"`
	Series    string    `json:"series" gorm:"column:series"`
	StartMS   int       `json:"start_ms" gorm:"column:start_ms"`
	EndMS     int       `json:"end_ms" gorm:"column:end_ms"`
	Japanese  string    `json:"japanese" gorm:"column:japanese"`
	English   *string   `json:"english" gorm:"column:english"`
	CreatedAt time.Time `json:"created_at" gorm:"column:created_at"`
}

// clock writes a time as 1:23 or 1:02:03 for titles.
func clock(ms int) string {
	s := ms / 1000
	if s >= 3600 {
		return strconv.Itoa(s/3600) + ":" + pad(s/60%60) + ":" + pad(s%60)
	}
	return strconv.Itoa(s/60) + ":" + pad(s%60)
}

func pad(n int) string {
	if n < 10 {
		return "0" + strconv.Itoa(n)
	}
	return strconv.Itoa(n)
}

// Validate checks a moment and fills its defaults.
func (m MomentInput) Validate() (Moment, error) {
	id, ok := VideoID(m.Video)
	if !ok {
		return Moment{}, errors.New("paste a YouTube video link")
	}
	if m.StartMS < 0 || m.StartMS > maxMomentStartMS || m.EndMS-m.StartMS < 500 || m.EndMS-m.StartMS > 30000 {
		return Moment{}, errors.New("a moment must run between half a second and 30 seconds")
	}
	japanese, err := text("japanese", m.Japanese, 300)
	if err != nil {
		return Moment{}, err
	}
	english, err := optionalText("english", m.English, 500)
	if err != nil {
		return Moment{}, err
	}
	series := "YouTube"
	if strings.TrimSpace(m.Series) != "" {
		if series, err = text("series", m.Series, 80); err != nil {
			return Moment{}, err
		}
	}
	return Moment{VideoID: id, Series: series, StartMS: m.StartMS, EndMS: m.EndMS, Japanese: japanese, English: english}, nil
}

const momentColumns = `id, source_item_id AS video_id, series_title AS series, start_ms, end_ms,
    japanese_text AS japanese, english_text AS english, created_at`

// Moments lists the learner's saved YouTube moments, newest first.
func (h *Handler) Moments(c *fiber.Ctx) error {
	userID := learner(c)
	if userID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "User not authenticated")
	}
	moments := []Moment{}
	err := h.db.WithContext(c.UserContext()).Raw(`SELECT `+momentColumns+` FROM media_clips
        WHERE user_id = ? AND source = 'youtube' ORDER BY created_at DESC, id DESC`, userID).Scan(&moments).Error
	if err != nil {
		return fail(c, fiber.StatusInternalServerError, "Failed to load your YouTube moments")
	}
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	return c.JSON(fiber.Map{"moments": moments, "max": MaxMomentsPerUser})
}

// CreateMoment saves one YouTube moment for the signed-in learner.
func (h *Handler) CreateMoment(c *fiber.Ctx) error {
	userID := learner(c)
	if userID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "User not authenticated")
	}
	var input MomentInput
	if err := c.BodyParser(&input); err != nil {
		return fail(c, fiber.StatusBadRequest, "Send the moment as JSON")
	}
	moment, err := input.Validate()
	if err != nil {
		return fail(c, fiber.StatusBadRequest, err.Error())
	}
	raw := make([]byte, 12)
	if _, err := rand.Read(raw); err != nil {
		return fail(c, fiber.StatusInternalServerError, "Could not save the moment")
	}
	err = h.db.WithContext(c.UserContext()).Transaction(func(tx *gorm.DB) error {
		// Lock the learner so two requests cannot pass the limit together.
		if err := tx.Exec("SELECT id FROM users WHERE id = ? FOR UPDATE", userID).Error; err != nil {
			return err
		}
		var count int64
		if err := tx.Raw("SELECT COUNT(*) FROM media_clips WHERE user_id = ? AND source = 'youtube'", userID).
			Scan(&count).Error; err != nil {
			return err
		}
		if count >= MaxMomentsPerUser {
			return errTooManyMoment
		}
		return tx.Raw(`INSERT INTO media_clips (user_id, source, external_id, source_item_id, series_title,
                item_title, start_ms, end_ms, japanese_text, english_text, media_url, poster_url)
            VALUES (?, 'youtube', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            RETURNING `+momentColumns,
			userID, hex.EncodeToString(raw), moment.VideoID, moment.Series, "From "+clock(moment.StartMS),
			moment.StartMS, moment.EndMS, moment.Japanese, moment.English, youtubeEmbed+moment.VideoID,
			"https://i.ytimg.com/vi/"+moment.VideoID+"/hqdefault.jpg").Scan(&moment).Error
	})
	switch {
	case errors.Is(err, errTooManyMoment):
		return fail(c, fiber.StatusConflict, "You can save up to "+strconv.Itoa(MaxMomentsPerUser)+" YouTube moments")
	case err != nil || moment.ID <= 0:
		log.Printf("save youtube moment failed: %v", err)
		return fail(c, fiber.StatusInternalServerError, "Could not save the moment")
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"moment": moment})
}

// DeleteMoment removes one of the learner's YouTube moments and its reviews.
func (h *Handler) DeleteMoment(c *fiber.Ctx) error {
	userID := learner(c)
	if userID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "User not authenticated")
	}
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil || id <= 0 {
		return fail(c, fiber.StatusBadRequest, "Unknown moment")
	}
	var removed int64
	err = h.db.WithContext(c.UserContext()).Transaction(func(tx *gorm.DB) error {
		result := tx.Exec("DELETE FROM media_clips WHERE id = ? AND user_id = ? AND source = 'youtube'", id, userID)
		if result.Error != nil || result.RowsAffected == 0 {
			return result.Error
		}
		removed = result.RowsAffected
		return tx.Exec("DELETE FROM progress WHERE user_id = ? AND item_type = 'clip_question' AND item_id = ?",
			userID, id).Error
	})
	if err != nil {
		log.Printf("delete youtube moment failed: %v", err)
		return fail(c, fiber.StatusInternalServerError, "Could not remove the moment")
	}
	if removed == 0 {
		return fail(c, fiber.StatusNotFound, "Unknown moment")
	}
	return c.JSON(fiber.Map{"removed": true})
}

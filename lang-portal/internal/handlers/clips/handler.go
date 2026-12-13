package clips

import (
	"errors"
	"log"
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type Handler struct {
	db       *gorm.DB
	settings *Settings
}

func New(db *gorm.DB, settings *Settings) *Handler {
	return &Handler{db: db, settings: settings}
}

func fail(c *fiber.Ctx, status int, msg string) error {
	return c.Status(status).JSON(fiber.Map{"error": msg})
}

// RequireToken guards the server-to-server sync route.
func (h *Handler) RequireToken(c *fiber.Ctx) error {
	c.Set(fiber.HeaderCacheControl, "no-store")
	if h.settings == nil {
		return fail(c, fiber.StatusNotFound, "Not found")
	}
	if c.Get(fiber.HeaderOrigin) != "" {
		// Browsers never call this route; the home server does.
		return fail(c, fiber.StatusForbidden, "Browser requests are not accepted")
	}
	if !tokenMatches(c.Get(fiber.HeaderAuthorization), h.settings.token) {
		return fail(c, fiber.StatusUnauthorized, "Invalid sync token")
	}
	return c.Next()
}

type row struct {
	UserID       int64     `gorm:"column:user_id"`
	Source       string    `gorm:"column:source"`
	ExternalID   string    `gorm:"column:external_id"`
	SourceItemID string    `gorm:"column:source_item_id"`
	SeriesTitle  string    `gorm:"column:series_title"`
	ItemTitle    string    `gorm:"column:item_title"`
	Season       *int      `gorm:"column:season_number"`
	Episode      *int      `gorm:"column:episode_number"`
	StartMS      int       `gorm:"column:start_ms"`
	EndMS        int       `gorm:"column:end_ms"`
	Japanese     string    `gorm:"column:japanese_text"`
	English      *string   `gorm:"column:english_text"`
	MediaURL     string    `gorm:"column:media_url"`
	PosterURL    *string   `gorm:"column:poster_url"`
	UpdatedAt    time.Time `gorm:"column:updated_at"`
}

func (row) TableName() string { return "media_clips" }

var errNoOwner = errors.New("owner not found")

// save upserts the clips and, for a complete sync, removes the owner's other
// clips from the same source. Progress rows for removed clips are kept.
func save(db *gorm.DB, ownerClerkID, source string, clips []Clip, complete bool) (saved int, removed int64, err error) {
	err = db.Transaction(func(tx *gorm.DB) error {
		var owner int64
		if err := tx.Raw("SELECT id FROM users WHERE clerk_id = ?", ownerClerkID).Scan(&owner).Error; err != nil {
			return err
		}
		if owner <= 0 {
			return errNoOwner
		}
		now := time.Now().UTC()
		rows := make([]row, 0, len(clips))
		ids := make([]string, 0, len(clips))
		for _, c := range clips {
			ids = append(ids, c.ExternalID)
			rows = append(rows, row{
				UserID: owner, Source: source, ExternalID: c.ExternalID, SourceItemID: c.SourceItemID,
				SeriesTitle: c.Series, ItemTitle: c.Title, Season: c.Season, Episode: c.Episode,
				StartMS: c.StartMS, EndMS: c.EndMS, Japanese: c.Japanese, English: c.English,
				MediaURL: c.MediaURL, PosterURL: c.PosterURL, UpdatedAt: now,
			})
		}
		if len(rows) > 0 {
			err := tx.Clauses(clause.OnConflict{
				Columns: []clause.Column{{Name: "user_id"}, {Name: "source"}, {Name: "external_id"}},
				DoUpdates: clause.AssignmentColumns([]string{
					"source_item_id", "series_title", "item_title", "season_number", "episode_number",
					"start_ms", "end_ms", "japanese_text", "english_text", "media_url", "poster_url", "updated_at",
				}),
			}).CreateInBatches(rows, 500).Error
			if err != nil {
				return err
			}
		}
		saved = len(rows)
		if complete {
			stale := tx.Where("user_id = ? AND source = ?", owner, source)
			if len(ids) > 0 {
				stale = stale.Where("external_id NOT IN ?", ids)
			}
			result := stale.Delete(&row{})
			if result.Error != nil {
				return result.Error
			}
			removed = result.RowsAffected
		}
		return nil
	})
	return saved, removed, err
}

// Sync receives the home server's clip list.
func (h *Handler) Sync(c *fiber.Ctx) error {
	var input Sync
	if err := c.BodyParser(&input); err != nil {
		return fail(c, fiber.StatusBadRequest, "Send the clips as JSON")
	}
	clips, err := input.Validate(h.settings.origin)
	if err != nil {
		return fail(c, fiber.StatusBadRequest, err.Error())
	}
	saved, removed, err := save(h.db.WithContext(c.UserContext()), h.settings.owner, input.Source, clips, input.Complete)
	switch {
	case errors.Is(err, errNoOwner):
		return fail(c, fiber.StatusConflict, "The clip owner has not signed in to Sorami yet")
	case err != nil:
		log.Printf("clip sync failed: %v", err)
		return fail(c, fiber.StatusInternalServerError, "Could not save the clips")
	}
	return c.JSON(fiber.Map{"saved": saved, "removed": removed})
}

type Series struct {
	Title string `json:"title"`
	Clips int    `json:"clips"`
	Due   int    `json:"due"`
}

// Library lists the learner's synced series with clip and review counts.
func (h *Handler) Library(c *fiber.Ctx) error {
	userID, _ := c.Locals("user_id").(int64)
	if userID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "User not authenticated")
	}
	series := []Series{}
	err := h.db.WithContext(c.UserContext()).Raw(`
        SELECT c.series_title AS title, COUNT(*) AS clips,
            COUNT(*) FILTER (WHERE p.next_due <= NOW()) AS due
        FROM media_clips c
        LEFT JOIN progress p ON p.user_id = c.user_id AND p.item_type = 'clip_question' AND p.item_id = c.id
        WHERE c.user_id = ?
        GROUP BY c.series_title
        ORDER BY c.series_title`, userID).Scan(&series).Error
	if err != nil {
		return fail(c, fiber.StatusInternalServerError, "Failed to load your clips")
	}
	total, due := 0, 0
	for _, s := range series {
		total += s.Clips
		due += s.Due
	}
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	return c.JSON(fiber.Map{"series": series, "total": total, "due": due})
}

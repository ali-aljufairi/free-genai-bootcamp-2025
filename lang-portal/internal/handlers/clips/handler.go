package clips

import (
	"errors"
	"log"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type Handler struct {
	db *gorm.DB
}

func New(db *gorm.DB) *Handler {
	return &Handler{db: db}
}

func fail(c *fiber.Ctx, status int, msg string) error {
	return c.Status(status).JSON(fiber.Map{"error": msg})
}

type row struct {
	Transcribed  bool      `gorm:"column:transcribed"`
	UserID       int64     `gorm:"column:user_id"`
	LinkID       int       `gorm:"column:link_id"`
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

var (
	errBusy        = errors.New("synced moments ago")
	errTooManyClip = errors.New("too many clips")
)

// save upserts the clips for one link and, for a complete sync, removes the
// link's other clips. Progress rows for removed clips are kept, so a clip that
// comes back keeps its reviews.
func save(db *gorm.DB, link linkRef, origin, source string, clips []Clip, complete bool) (saved int, removed int64, err error) {
	err = db.Transaction(func(tx *gorm.DB) error {
		pause := tx.Exec(`UPDATE media_links SET last_sync_at = NOW(), media_origin = ?
            WHERE id = ? AND (last_sync_at IS NULL OR last_sync_at < NOW() - make_interval(secs => ?))`,
			origin, link.ID, syncPause.Seconds())
		if pause.Error != nil {
			return pause.Error
		}
		if pause.RowsAffected == 0 {
			return errBusy
		}
		now := time.Now().UTC()
		rows := make([]row, 0, len(clips))
		ids := make([]string, 0, len(clips))
		for _, c := range clips {
			ids = append(ids, c.ExternalID)
			rows = append(rows, row{
				UserID: link.UserID, LinkID: link.ID, Source: source, ExternalID: c.ExternalID,
				SourceItemID: c.SourceItemID, SeriesTitle: c.Series, ItemTitle: c.Title, Season: c.Season,
				Episode: c.Episode, StartMS: c.StartMS, EndMS: c.EndMS, Japanese: c.Japanese, Transcribed: c.Transcribed,
				English: c.English, MediaURL: c.MediaURL, PosterURL: c.PosterURL, UpdatedAt: now,
			})
		}
		if len(rows) > 0 {
			updates := clause.AssignmentColumns([]string{
				"source_item_id", "series_title", "item_title", "season_number", "episode_number",
				"start_ms", "end_ms", "transcribed", "japanese_text", "english_text", "media_url", "poster_url", "updated_at",
			})
			// A routine sync must preserve corrections, but never transfer them to changed audio or text.
			const unchanged = `CASE WHEN
				(media_clips.source_item_id, media_clips.start_ms, media_clips.end_ms, media_clips.media_url,
				 media_clips.transcribed, media_clips.japanese_text, media_clips.english_text)
				IS NOT DISTINCT FROM
				(excluded.source_item_id, excluded.start_ms, excluded.end_ms, excluded.media_url,
				 excluded.transcribed, excluded.japanese_text, excluded.english_text)
				THEN media_clips.`
			updates = append(updates, clause.Assignments(map[string]any{
				"reviewed_japanese": gorm.Expr(unchanged + "reviewed_japanese END"),
				"reviewed_english":  gorm.Expr(unchanged + "reviewed_english END"),
			})...)
			err := tx.Clauses(clause.OnConflict{
				Columns:   []clause.Column{{Name: "link_id"}, {Name: "external_id"}},
				DoUpdates: updates,
			}).CreateInBatches(rows, 500).Error
			if err != nil {
				return err
			}
		}
		saved = len(rows)
		if complete {
			stale := tx.Where("link_id = ?", link.ID)
			if len(ids) > 0 {
				stale = stale.Where("external_id NOT IN ?", ids)
			}
			result := stale.Delete(&row{})
			if result.Error != nil {
				return result.Error
			}
			removed = result.RowsAffected
		}
		var total int64
		if err := tx.Model(&row{}).Where("link_id = ?", link.ID).Count(&total).Error; err != nil {
			return err
		}
		if total > MaxClipsPerSync {
			return errTooManyClip
		}
		return nil
	})
	return saved, removed, err
}

// Sync receives a linked media server's clip list.
func (h *Handler) Sync(c *fiber.Ctx) error {
	link, ok := c.Locals("media_link").(linkRef)
	if !ok || link.ID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "Invalid link token")
	}
	var input Sync
	if err := c.BodyParser(&input); err != nil {
		return fail(c, fiber.StatusBadRequest, "Send the clips as JSON")
	}
	origin, clips, err := input.Validate()
	if err != nil {
		return fail(c, fiber.StatusBadRequest, err.Error())
	}
	saved, removed, err := save(h.db.WithContext(c.UserContext()), link, origin, input.Source, clips, input.Complete)
	switch {
	case errors.Is(err, errBusy):
		c.Set(fiber.HeaderRetryAfter, strconv.Itoa(int(syncPause.Seconds())))
		return fail(c, fiber.StatusTooManyRequests, "This server synced moments ago; try again shortly")
	case errors.Is(err, errTooManyClip):
		return fail(c, fiber.StatusRequestEntityTooLarge,
			"A media server can keep at most "+strconv.Itoa(MaxClipsPerSync)+" clips; send a complete sync")
	case err != nil:
		log.Printf("clip sync failed: %v", err)
		return fail(c, fiber.StatusInternalServerError, "Could not save the clips")
	}
	return c.JSON(fiber.Map{"saved": saved, "removed": removed})
}

type Series struct {
	Title   string `json:"title"`
	Clips   int    `json:"clips"`
	Due     int    `json:"due"`
	Pending int    `json:"-"`
}

// Library lists the learner's synced series with clip and review counts.
func (h *Handler) Library(c *fiber.Ctx) error {
	userID := learner(c)
	if userID <= 0 {
		return fail(c, fiber.StatusUnauthorized, "User not authenticated")
	}
	var rows []Series
	err := h.db.WithContext(c.UserContext()).Raw(`
        SELECT c.series_title AS title, COUNT(*) FILTER (WHERE NOT c.transcribed OR c.reviewed_japanese IS NOT NULL) AS clips,
            COUNT(*) FILTER (WHERE c.transcribed AND c.reviewed_japanese IS NULL) AS pending,
            COUNT(*) FILTER (WHERE p.next_due <= NOW() AND (NOT c.transcribed OR c.reviewed_japanese IS NOT NULL)) AS due
        FROM media_clips c
        LEFT JOIN progress p ON p.user_id = c.user_id AND p.item_type = 'clip_question' AND p.item_id = c.id
        WHERE c.user_id = ?
        GROUP BY c.series_title
        ORDER BY c.series_title`, userID).Scan(&rows).Error
	if err != nil {
		return fail(c, fiber.StatusInternalServerError, "Failed to load your clips")
	}
	series := []Series{}
	total, due, pending := 0, 0, 0
	for _, s := range rows {
		pending += s.Pending
		if s.Clips == 0 {
			continue
		}
		series = append(series, s)
		total += s.Clips
		due += s.Due
	}
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	return c.JSON(fiber.Map{"series": series, "total": total, "due": due, "pending": pending})
}

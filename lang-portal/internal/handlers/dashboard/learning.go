package dashboard

import (
	"database/sql"

	"github.com/gofiber/fiber/v2"
	"lang-portal/internal/handlers/furigana"
)

type learningTotals struct {
	Subject  string `json:"subject"`
	Sessions int64  `json:"sessions"`
	Correct  int64  `json:"correct"`
	Answers  int64  `json:"answers"`
}

type practiceTerm struct {
	Subject  string `json:"subject"`
	Term     string `json:"term"`
	Attempts int64  `json:"attempts"`
	Misses   int64  `json:"misses"`
}

type learningSummary struct {
	Activity []learningTotals   `json:"activity"`
	Terms    []practiceTerm     `json:"terms"`
	Furigana *[][]furigana.Span `json:"furigana,omitempty"`
}

// GetLearning projects existing records, so opening a page or retrying a save
// never creates a learning event. No clip text, media, URLs or messages leave SQL.
func (h *DashboardHandler) GetLearning(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int64)
	if !ok || userID <= 0 {
		return c.Status(401).JSON(fiber.Map{"error": "User not authenticated"})
	}
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	uid := sql.Named("uid", userID)
	summary := learningSummary{Activity: []learningTotals{}, Terms: []practiceTerm{}}
	db := h.DB.WithContext(c.UserContext())
	err := db.Raw(`
        WITH records AS (
            SELECT `+activityKindSQL+` AS subject, total_correct AS hits, total_incorrect AS misses
            FROM enhanced_study_sessions
            WHERE user_id = @uid AND ended_at >= now() - interval '30 days'
            UNION ALL
            SELECT 'word_builder', 0, 0 FROM learning_activities
            WHERE user_id = @uid AND activity_type='word_builder' AND completed_at >= now() - interval '30 days'
            UNION ALL
            SELECT 'chat', 0, 0 FROM chat_sessions
            WHERE user_id = @uid AND started_at >= now() - interval '30 days'
        )
        SELECT subject, COUNT(*) AS sessions, SUM(COALESCE(hits,0)) AS correct,
          SUM(COALESCE(hits,0)+COALESCE(misses,0)) AS answers
        FROM records GROUP BY subject ORDER BY sessions DESC, subject`, uid).Scan(&summary.Activity).Error
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Learning history unavailable"})
	}
	// Counts are lifetime totals on recently practiced dictionary items. Exclude
	// one-off slips and high-accuracy items with older mistakes.
	err = db.Raw(`
        SELECT p.item_type::text AS subject,
            COALESCE(NULLIF(w.kanji,''), w.kana, k.character) AS term,
            p.seen_cnt AS attempts, p.seen_cnt-p.correct_cnt AS misses
        FROM progress p
        LEFT JOIN words w ON p.item_type='word' AND w.id=p.item_id
        LEFT JOIN kanji k ON p.item_type='kanji' AND k.id=p.item_id
        WHERE p.user_id=@uid AND p.last_seen >= now() - interval '30 days'
            AND p.seen_cnt-p.correct_cnt >= 2 AND p.correct_cnt::float/NULLIF(p.seen_cnt,0) < 0.8
            AND length(COALESCE(NULLIF(w.kanji,''),w.kana,k.character)) BETWEEN 1 AND 32
        ORDER BY (p.seen_cnt-p.correct_cnt) DESC,p.last_seen DESC, p.item_type,p.item_id
        LIMIT 5`, uid).Scan(&summary.Terms).Error
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Practice items unavailable"})
	}
	if c.Query("furigana") == "1" {
		terms := make([]string, len(summary.Terms))
		for i, term := range summary.Terms {
			terms[i] = term.Term
		}
		if spans, err := furigana.AnnotateLines(h.DB, c.UserContext(), terms); err == nil {
			summary.Furigana = &spans
		}
	}
	return c.JSON(summary)
}

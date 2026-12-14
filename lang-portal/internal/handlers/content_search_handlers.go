package handlers

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"lang-portal/internal/config"
	"lang-portal/internal/database/models"
	"lang-portal/internal/handlers/kanji"
	"lang-portal/internal/repositories"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type ContentSearchHandler struct {
	DB *gorm.DB
}

type ContentSearchRequest struct {
	Query       string `json:"query" query:"q"`
	ContentType string `json:"content_type" query:"type"`
	JLPTLevel   *int   `json:"jlpt_level" query:"jlpt"`
	Limit       *int   `json:"limit" query:"limit"`
	Offset      *int   `json:"offset" query:"offset"`
}

type ContentSearchResult struct {
	Type         string      `json:"type"`
	ID           int         `json:"id"`
	Content      interface{} `json:"content"`
	Relevance    float64     `json:"relevance"`
	MatchedField string      `json:"matched_field"`
}

type UnifiedSearchResponse struct {
	Results     []ContentSearchResult `json:"results"`
	Total       int64                 `json:"total"`
	Limit       int                   `json:"limit"`
	Offset      int                   `json:"offset"`
	HasMore     bool                  `json:"has_more"`
	Query       string                `json:"query"`
	ContentType string                `json:"content_type"`
}

func NewContentSearchHandler(db *gorm.DB) *ContentSearchHandler {
	return &ContentSearchHandler{DB: db}
}

func (h *ContentSearchHandler) SearchContent(c *fiber.Ctx) error {
	var req ContentSearchRequest
	if err := c.QueryParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid query parameters"})
	}
	req.Query = strings.TrimSpace(req.Query)
	if req.Query == "" {
		return c.Status(400).JSON(fiber.Map{"error": "Search query is required"})
	}
	switch req.ContentType {
	case "":
		req.ContentType = "all"
	case "all", "kanji", "word", "grammar":
	default:
		return c.Status(400).JSON(fiber.Map{"error": "Invalid content type"})
	}

	page := UnifiedSearchResponse{Results: []ContentSearchResult{}, Limit: 50, Query: req.Query, ContentType: req.ContentType}
	if req.Limit != nil && *req.Limit > 0 && *req.Limit <= 100 {
		page.Limit = *req.Limit
	}
	if req.Offset != nil && *req.Offset >= 0 {
		page.Offset = *req.Offset
	}
	if err := searchContent(h.DB.WithContext(c.UserContext()), &page, req.JLPTLevel); err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Could not search learning content"})
	}
	page.HasMore = int64(page.Offset) < page.Total-int64(len(page.Results))
	return c.JSON(page)
}

func appendMatches[T any](page *UnifiedSearchResponse, db *gorm.DB, result func(T) ContentSearchResult) error {
	var count int64
	if err := db.Count(&count).Error; err != nil {
		return err
	}
	skip := max(int64(page.Offset)-page.Total, 0)
	page.Total += count
	remaining := page.Limit - len(page.Results)
	if skip >= count || remaining == 0 {
		return nil
	}

	var items []T
	if err := db.Limit(remaining).Offset(int(skip)).Find(&items).Error; err != nil {
		return err
	}
	for _, item := range items {
		page.Results = append(page.Results, result(item))
	}
	return nil
}

func searchContent(db *gorm.DB, page *UnifiedSearchResponse, level *int) error {
	term := page.Query
	escaped := strings.NewReplacer("\\", "\\\\", "%", "\\%", "_", "\\_").Replace(term)
	pattern := "%" + escaped + "%"
	lower := strings.ToLower(term)
	contains := func(value string) bool { return strings.Contains(strings.ToLower(value), lower) }
	if page.ContentType == "all" || page.ContentType == "kanji" {
		q := db.Model(&kanji.KanjiModel{}).
			Where(`character = ? OR heisig_en ILIKE ? OR EXISTS (
                 SELECT 1 FROM jsonb_array_elements_text(
                    CASE WHEN jsonb_typeof(meanings) = 'array' THEN meanings ELSE '[]'::jsonb END
                 ) AS m(value) WHERE m.value ILIKE ?
             )`, term, pattern, pattern).Order("frequency ASC NULLS LAST, id ASC")
		if level != nil {
			q = q.Where("jlpt = ?", *level)
		}
		err := appendMatches(page, q, func(k kanji.KanjiModel) ContentSearchResult {
			hit := ContentSearchResult{Type: "kanji", ID: k.ID, Content: k, Relevance: 0.6, MatchedField: "heisig"}
			if k.Character == term {
				hit.MatchedField, hit.Relevance = "character", 1
			} else {
				for _, meaning := range k.Meanings {
					if contains(meaning) {
						hit.MatchedField, hit.Relevance = "meaning", 0.8
						break
					}
				}
			}
			return hit
		})
		if err != nil {
			return err
		}
	}
	if page.ContentType == "all" || page.ContentType == "word" {
		q := db.Model(&models.Word{}).Omit("Embedding", "RawData").
			Where("kana ILIKE ? OR kanji ILIKE ? OR romaji ILIKE ? OR english ILIKE ?", pattern, pattern, pattern, pattern).
			Order("level ASC, kana ASC, id ASC")
		if level != nil {
			q = q.Where("jlpt = ?", *level)
		}
		err := appendMatches(page, q, func(w models.Word) ContentSearchResult {
			hit := ContentSearchResult{Type: "word", ID: int(w.ID), Content: w, Relevance: 0.5, MatchedField: "english"}
			switch {
			case w.Kana == term || w.Kanji != nil && *w.Kanji == term:
				hit.MatchedField, hit.Relevance = "japanese", 1
			case strings.EqualFold(w.Romaji, term):
				hit.MatchedField, hit.Relevance = "romaji", 0.9
			case strings.EqualFold(w.English, term):
				hit.Relevance = 0.8
			case contains(w.Kana) || w.Kanji != nil && contains(*w.Kanji):
				hit.MatchedField = "japanese"
			case contains(w.Romaji):
				hit.MatchedField = "romaji"
			}
			return hit
		})
		if err != nil {
			return err
		}
	}
	if page.ContentType == "all" || page.ContentType == "grammar" {
		type grammarMatch struct {
			repositories.GrammarPoint
			Meaning *string `json:"meaning"`
		}
		q := db.Table("grammar_points AS g").
			Joins("LEFT JOIN grammar_details d ON d.grammar_id = g.id").
			Select("g.id, g.key, g.base_form, g.level, g.structure, d.meaning").
			Where("g.key ILIKE ? OR g.base_form ILIKE ? OR g.structure ILIKE ? OR d.meaning ILIKE ?", pattern, pattern, pattern, pattern).
			Order("g.level DESC, g.key ASC, g.id ASC")
		if level != nil {
			q = q.Where("g.level = ?", fmt.Sprintf("N%d", *level))
		}
		return appendMatches(page, q, func(g grammarMatch) ContentSearchResult {
			hit := ContentSearchResult{Type: "grammar", ID: int(g.ID), Content: g, Relevance: 0.6, MatchedField: "meaning"}
			switch {
			case contains(g.BaseForm):
				hit.MatchedField, hit.Relevance = "base_form", 1
			case contains(g.Key):
				hit.MatchedField, hit.Relevance = "key", 0.9
			case g.Structure != nil && contains(*g.Structure):
				hit.MatchedField, hit.Relevance = "structure", 0.8
			}
			return hit
		})
	}
	return nil
}

const contentStatsCacheKey = "content_stats:v1"

func (h *ContentSearchHandler) GetContentStats(c *fiber.Ctx) error {
	var stats struct {
		Kanji map[string]int64 `json:"kanji"`
		Words map[string]int64 `json:"words"`
	}

	ctx, cancel := context.WithTimeout(context.Background(), 500*time.Millisecond)
	defer cancel()

	if cache := config.GetCacheClient(); cache != nil {
		if data, err := cache.Get(ctx, contentStatsCacheKey).Bytes(); err == nil && len(data) > 0 {
			if err := json.Unmarshal(data, &stats); err == nil {
				return c.JSON(stats)
			}
		}
	}

	stats.Kanji = make(map[string]int64)
	var totalKanji int64
	h.DB.Model(&kanji.KanjiModel{}).Count(&totalKanji)
	stats.Kanji["total"] = totalKanji

	var kanjiWithSVG int64
	h.DB.Model(&kanji.KanjiModel{}).
		Where("strokes_svg IS NOT NULL AND strokes_svg != ''").
		Count(&kanjiWithSVG)
	stats.Kanji["with_svg"] = kanjiWithSVG

	stats.Words = make(map[string]int64)
	var totalWords int64
	h.DB.Model(&models.Word{}).Count(&totalWords)
	stats.Words["total"] = totalWords

	if cache := config.GetCacheClient(); cache != nil {
		if data, err := json.Marshal(stats); err == nil {
			_ = cache.Set(ctx, contentStatsCacheKey, data, 5*time.Minute).Err()
		}
	}

	return c.JSON(stats)
}

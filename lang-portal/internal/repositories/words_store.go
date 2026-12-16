package repositories

import (
	"slices"
	"strings"

	"lang-portal/internal/database/models"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type WordsStore struct {
	DB *gorm.DB
}

func NewWordsStore(db *gorm.DB) *WordsStore {
	return &WordsStore{DB: db}
}

func (s *WordsStore) List(userID int64, page, pageSize int) ([]models.Word, int64, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 10
	}

	offset := (page - 1) * pageSize
	return s.Search(SearchWordsParams{UserID: userID, Limit: &pageSize, Offset: &offset})
}

func groupItemIDs(db *gorm.DB, table, itemColumn string, userID int64, groupIDs []int64) *gorm.DB {
	ids := slices.Clone(groupIDs)
	slices.Sort(ids)
	ids = slices.Compact(ids)

	members := db.Table(table).Select(itemColumn).
		Joins("JOIN groups AS g ON g.id = group_id").
		Where("(g.user_id = ? OR g.user_id IS NULL)", userID).
		Where("group_id IN ?", ids)
	if len(ids) > 1 {
		members = members.Group(itemColumn).Having("COUNT(DISTINCT group_id) = ?", len(ids))
	}
	return members
}

func wordMatch(pattern string) clause.Expr {
	return gorm.Expr("words.kana ILIKE ? OR words.kanji ILIKE ? OR words.romaji ILIKE ? OR words.english ILIKE ?",
		pattern, pattern, pattern, pattern)
}

// Match the ideographic iteration mark, ideographic zero, and the unified
// and compatibility ideograph blocks, including supplementary planes.
const wordKanjiPattern = "[々〇\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF" +
	"\U00020000-\U0002A6DF\U0002A700-\U0002EE5F\U0002F800-\U0002FA1F\U00030000-\U0003347F]"

// FilterWordKanji leaves the query unrestricted for nil. Missing spellings
// belong to the false case, along with spellings made entirely of non-Han text.
func FilterWordKanji(query *gorm.DB, spelling clause.Column, hasKanji *bool) *gorm.DB {
	if hasKanji == nil {
		return query
	}
	return query.Where(`(COALESCE(?, '') COLLATE "C" ~ ?) = ?`, spelling, wordKanjiPattern, *hasKanji)
}

type SavedWord struct {
	Kana         string  `json:"kana"`
	Kanji        *string `json:"kanji"`
	English      string  `json:"english"`
	PartOfSpeech string  `json:"part_of_speech"`
	JLPT         *int    `json:"jlpt" gorm:"column:jlpt"`
	ExactMatch   bool    `json:"exact_match"`
}

func (s *WordsStore) SearchSaved(userID int64, term string) ([]SavedWord, bool, error) {
	if userID <= 0 || strings.TrimSpace(term) == "" {
		return nil, false, gorm.ErrInvalidData
	}
	const limit = 5
	var items []SavedWord
	membership := s.DB.Table("word_groups AS wg").Select("1").
		Joins("JOIN groups AS g ON g.id = wg.group_id").
		Where("wg.word_id = words.id AND g.user_id = ?", userID)
	err := s.DB.Model(&models.Word{}).
		Select(`words.kana, words.kanji, words.english, words.part_of_speech, words.jlpt,
			COALESCE(?, FALSE) AS exact_match`, wordMatch(term)).
		Where("EXISTS (?)", membership).
		Where(wordMatch("%" + term + "%")).
		Order("exact_match DESC, words.id").
		Limit(limit + 1).Find(&items).Error
	if err != nil {
		return nil, false, err
	}
	return items[:min(limit, len(items))], len(items) > limit, nil
}

func (s *WordsStore) Search(params SearchWordsParams) ([]models.Word, int64, error) {
	if params.UserID <= 0 {
		return nil, 0, gorm.ErrInvalidData
	}
	limit := 50
	offset := 0
	if params.Limit != nil {
		limit = *params.Limit
		if limit <= 0 || limit > 100 {
			limit = 50
		}
	}
	if params.Offset != nil {
		offset = *params.Offset
		if offset < 0 {
			offset = 0
		}
	}

	query := s.DB.Model(&models.Word{}).
		Joins("LEFT JOIN progress AS p ON p.user_id = ? AND p.item_type = 'word' AND p.item_id = words.id", params.UserID)

	if params.Query != nil && *params.Query != "" {
		query = query.Where(wordMatch("%" + *params.Query + "%"))
	}

	if params.JLPT != nil {
		jlpt := *params.JLPT
		if jlpt >= 1 && jlpt <= 5 {
			query = query.Where("jlpt = ?", jlpt)
		}
	}

	if len(params.PartOfSpeech) > 0 {
		query = query.Where("part_of_speech IN ?", params.PartOfSpeech)
	}

	if params.CorrectCount != nil {
		switch *params.CorrectCount {
		case 0:
			query = query.Where("COALESCE(p.correct_cnt, 0) = 0")
		case 1:
			query = query.Where("p.correct_cnt >= 1")
		default:
			return nil, 0, gorm.ErrInvalidData
		}
	}

	if params.Level != nil {
		level := *params.Level
		if level >= 1 && level <= 10 {
			query = query.Where("level = ?", level)
		}
	}

	query = FilterWordKanji(query, clause.Column{Table: "words", Name: "kanji"}, params.HasKanji)

	if len(params.GroupID) > 0 {
		members := groupItemIDs(s.DB, "word_groups", "word_id", params.UserID, params.GroupID)
		query = query.Where("words.id IN (?)", members)
	} else {
		// Prefer the ID the learner already saved or practiced. When filtering
		// by progress, compare only entries that match the same filter.
		var alternativeProgress string
		if params.CorrectCount != nil {
			alternativeProgress = " AND (COALESCE(alt_progress.correct_cnt, 0) >= 1) = (COALESCE(p.correct_cnt, 0) >= 1)"
		}
		query = query.Where(`NOT EXISTS (
			SELECT 1
			FROM vocabulary_library_equivalents AS pair
			JOIN words AS alternative ON alternative.id = CASE
				WHEN words.id = pair.canonical_id THEN pair.duplicate_id ELSE pair.canonical_id END
			LEFT JOIN progress AS alt_progress ON alt_progress.user_id = ?
				AND alt_progress.item_type = 'word' AND alt_progress.item_id = alternative.id
			WHERE words.id IN (pair.canonical_id, pair.duplicate_id)`+alternativeProgress+`
			  AND (
				EXISTS (SELECT 1 FROM word_groups wg JOIN groups g ON g.id = wg.group_id
				        WHERE wg.word_id = alternative.id AND g.user_id = ?),
				COALESCE(alt_progress.correct_cnt, 0),
				alternative.id = pair.canonical_id
			  ) > (
				EXISTS (SELECT 1 FROM word_groups wg JOIN groups g ON g.id = wg.group_id
				        WHERE wg.word_id = words.id AND g.user_id = ?),
				COALESCE(p.correct_cnt, 0),
				words.id = pair.canonical_id
			  )
		)`, params.UserID, params.UserID, params.UserID)
	}

	var words []models.Word
	var total int64

	if err := query.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return nil, 0, err
	}

	if err := query.Select(`words.id, words.kana, words.kanji, words.romaji, words.english,
		words.part_of_speech, words.jlpt, words.level, words.audio_path,
		COALESCE(p.correct_cnt, 0) AS correct_count`).
		Order("words.id ASC").Limit(limit).Offset(offset).Find(&words).Error; err != nil {
		return nil, 0, err
	}

	ids := make([]int64, len(words))
	for i := range words {
		ids[i] = words[i].ID
	}
	groups, err := groupIDsByItem(s.DB, params.UserID, "word_groups", "word_id", ids)
	if err != nil {
		return nil, 0, err
	}
	for i := range words {
		words[i].GroupIDs = groups[words[i].ID]
	}

	return words, total, nil
}

func (s *WordsStore) GetRandom() (*models.Word, error) {
	var word models.Word

	var count int64
	if err := s.DB.Model(&models.Word{}).Count(&count).Error; err != nil {
		return nil, err
	}

	if count == 0 {
		return nil, gorm.ErrRecordNotFound
	}

	if err := s.DB.Order("RANDOM()").Limit(1).First(&word).Error; err != nil {
		return nil, err
	}
	return &word, nil
}

type SearchWordsParams struct {
	UserID       int64
	Query        *string
	JLPT         *int
	PartOfSpeech []string
	CorrectCount *int
	Level        *int
	HasKanji     *bool
	GroupID      []int64
	Limit        *int
	Offset       *int
}

package repositories

import (
	"lang-portal/internal/database/models"
	"lang-portal/internal/handlers/kanji"

	"gorm.io/gorm"
)

type KanjiStore struct {
	DB *gorm.DB
}

func NewKanjiStore(db *gorm.DB) *KanjiStore {
	return &KanjiStore{DB: db}
}

func (s *KanjiStore) Search(params kanji.KanjiSearchParams) ([]kanji.KanjiModel, int64, error) {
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

	query := s.DB.Model(&kanji.KanjiModel{})

	if params.Query != nil && *params.Query != "" {
		q := *params.Query
		query = query.Where(
			"character ILIKE ? OR heisig_en ILIKE ? OR detail ILIKE ? OR onyomi ILIKE ? OR kunyomi ILIKE ? OR components ILIKE ?",
			"%"+q+"%", "%"+q+"%", "%"+q+"%", "%"+q+"%", "%"+q+"%", "%"+q+"%",
		)
	}

	if params.JLPT != nil {
		jlpt := *params.JLPT
		if jlpt >= 0 && jlpt <= 5 {
			query = query.Where("jlpt = ?", jlpt)
		}
	}

	if params.StrokesMin != nil {
		query = query.Where("stroke_count >= ?", *params.StrokesMin)
	}

	if params.StrokesMax != nil {
		query = query.Where("stroke_count <= ?", *params.StrokesMax)
	}

	if params.HasSVG != nil && *params.HasSVG {
		query = query.Where("strokes_svg IS NOT NULL AND strokes_svg != ''")
	}

	if params.FrequencyMin != nil {
		query = query.Where("frequency >= ?", *params.FrequencyMin)
	}

	if params.FrequencyMax != nil {
		query = query.Where("frequency <= ?", *params.FrequencyMax)
	}

	if params.Onyomi != nil && *params.Onyomi {
		query = query.Where("onyomi IS NOT NULL AND onyomi != ''")
	}

	if params.Kunyomi != nil && *params.Kunyomi {
		query = query.Where("kunyomi IS NOT NULL AND kunyomi != ''")
	}

	if params.Components != nil && *params.Components != "" {
		query = query.Where("components ILIKE ?", "%"+*params.Components+"%")
	}

	if len(params.GroupID) > 0 {
		members := groupItemIDs(s.DB, "kanji_groups", "kanji_id", params.UserID, params.GroupID)
		query = query.Where("kanji.id IN (?)", members)
	}

	var kanjiModels []kanji.KanjiModel
	var total int64

	if err := query.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return nil, 0, err
	}

	if params.SortBy == "frequency" {
		query = query.Order("frequency ASC NULLS LAST")
	}
	if err := query.Order("kanji.id ASC").Limit(limit).Offset(offset).Find(&kanjiModels).Error; err != nil {
		return nil, 0, err
	}

	ids := make([]int64, len(kanjiModels))
	for i := range kanjiModels {
		ids[i] = int64(kanjiModels[i].ID)
	}
	groups, err := groupIDsByItem(s.DB, params.UserID, "kanji_groups", "kanji_id", ids)
	if err != nil {
		return nil, 0, err
	}
	for i := range kanjiModels {
		kanjiModels[i].GroupIDs = groups[ids[i]]
		if len(kanjiModels[i].Meanings) == 0 {
			if kanjiModels[i].HeisigEn != nil && *kanjiModels[i].HeisigEn != "" {
				kanjiModels[i].Meanings = kanji.StringSlice{*kanjiModels[i].HeisigEn}
			} else {
				var word models.Word
				err := s.DB.Model(&models.Word{}).
					Where("kanji LIKE ?", "%"+kanjiModels[i].Character+"%").
					First(&word).Error

				if err == nil && word.English != "" {
					kanjiModels[i].Meanings = kanji.StringSlice{word.English}
				}
			}
		}
	}

	return kanjiModels, total, nil
}

func (s *KanjiStore) GetRandom(jlpt *int, hasSVG bool) (*kanji.KanjiModel, error) {
	query := s.DB.Model(&kanji.KanjiModel{})

	if jlpt != nil {
		jlptVal := *jlpt
		if jlptVal >= 0 && jlptVal <= 5 {
			query = query.Where("jlpt = ?", jlptVal)
		}
	}

	if hasSVG {
		query = query.Where("strokes_svg IS NOT NULL AND strokes_svg != ''")
	}

	var count int64
	countQuery := query
	if err := countQuery.Count(&count).Error; err != nil {
		return nil, err
	}

	if count == 0 {
		return nil, gorm.ErrRecordNotFound
	}

	var kanjiModel kanji.KanjiModel
	if err := query.Order("RANDOM()").Limit(1).First(&kanjiModel).Error; err != nil {
		return nil, err
	}

	if len(kanjiModel.Meanings) == 0 {
		if kanjiModel.HeisigEn != nil && *kanjiModel.HeisigEn != "" {
			kanjiModel.Meanings = kanji.StringSlice{*kanjiModel.HeisigEn}
		}
	}

	return &kanjiModel, nil
}

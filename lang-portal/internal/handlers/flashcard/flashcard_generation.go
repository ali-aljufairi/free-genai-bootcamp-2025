package flashcard

import (
	"errors"
	"math/rand/v2"
	"strings"

	"gorm.io/gorm"
)

type flashcardCandidate struct {
	ID            int64
	SenseHeadword *string
	Question      FlashcardContent `gorm:"embedded;embeddedPrefix:q_"`
	Answer        FlashcardContent `gorm:"embedded;embeddedPrefix:a_"`
	JLPT          *int
	PartOfSpeech  string
	AudioPath     *string
}

const wordPartOfSpeech = "COALESCE(sense.part_of_speech, item.part_of_speech)"

// Heisig supplies an isolated-character keyword. Detail retains the source's
// meaning order when there is no keyword, and meanings remains the fallback.
const kanjiPrimaryGloss = "COALESCE(NULLIF(TRIM(item.heisig_en), ''), NULLIF(TRIM(split_part(item.detail, ',', 1)), ''), item.meanings ->> 0)"

type practiceField struct {
	column, expression string
	show, ask          bool
}

func (config *FlashcardConfig) practiceFields() []practiceField {
	if config.FlashcardType == FlashcardTypeWord {
		opts := config.WordOptions
		return []practiceField{
			{"kana", "COALESCE(sense.kana, item.kana)", opts.ShowKana, opts.AskForKana},
			{"kanji", "item.kanji", opts.ShowKanji, opts.AskForKanji},
			{"romaji", "COALESCE(sense.romaji, item.romaji)", opts.ShowRomaji, opts.AskForRomaji},
			{"english", "COALESCE(sense.english, split_part(item.english, ',', 1))", opts.ShowEnglish, opts.AskForEnglish},
			{"part_of_speech", "CAST(" + wordPartOfSpeech + " AS TEXT)", opts.ShowPartOfSpeech, opts.AskForPartOfSpeech},
		}
	}
	opts := config.KanjiOptions
	return []practiceField{
		{"character", "item.character", opts.ShowCharacter, opts.AskForCharacter},
		{"onyomi", "item.onyomi", opts.ShowOnyomi, opts.AskForOnyomi},
		{"kunyomi", "item.kunyomi", opts.ShowKunyomi, opts.AskForKunyomi},
		{"meanings", kanjiPrimaryGloss, opts.ShowEnglish, opts.AskForEnglish},
	}
}

func catalogQuery(db *gorm.DB, config *FlashcardConfig, requirePrompt bool) *gorm.DB {
	columns := []string{"item.id", "item.audio_path", "item.jlpt"}
	var query *gorm.DB
	if config.FlashcardType == FlashcardTypeWord {
		opts := config.WordOptions
		join := "LEFT JOIN word_practice_senses AS sense ON sense.headword = item.kanji"
		if config.AutomaticReview || !(opts.ShowKana && !opts.AskForKana ||
			opts.ShowRomaji && !opts.AskForRomaji || opts.ShowEnglish && !opts.AskForEnglish) {
			join += " AND sense.preference = 1"
		}
		query = db.Table("words AS item").Joins(join)
		columns = append(columns, wordPartOfSpeech+" AS part_of_speech", "sense.headword AS sense_headword")
	} else {
		query = db.Table("kanji AS item")
	}

	var prompts, answers []string
	for _, field := range config.practiceFields() {
		value := "NULLIF(TRIM(" + field.expression + "), '')"
		if config.AutomaticReview {
			columns = append(columns, value+" AS q_"+field.column)
			continue
		}
		if field.show && !field.ask {
			columns = append(columns, value+" AS q_"+field.column)
			prompts = append(prompts, value+" IS NOT NULL")
		}
		if field.ask {
			columns = append(columns, value+" AS a_"+field.column)
			answers = append(answers, value+" IS NOT NULL")
		}
	}
	if config.AutomaticReview {
		return query.Select(strings.Join(columns, ", "))
	}
	if requirePrompt {
		query = query.Where("(" + strings.Join(prompts, " OR ") + ")")
	}
	return query.Select(strings.Join(columns, ", ")).Where("(" + strings.Join(answers, " OR ") + ")")
}

func (h *FlashcardHandler) candidateQuery(userID int64, config *FlashcardConfig) (*gorm.DB, error) {
	query := catalogQuery(h.db, config, true)
	switch config.ContentSource {
	case ContentSourceSRS:
		query = query.Joins("JOIN progress p ON p.item_id = item.id").
			Where("p.user_id = ? AND p.item_type = ? AND p.next_due <= CURRENT_TIMESTAMP", userID, string(config.FlashcardType)).
			Order("p.next_due, p.item_id")
		if config.AutomaticReview {
			return query, nil
		}
	case ContentSourceUnit:
		items := h.db.Table("unit_items ui").Select("ui.item_id").
			Joins("JOIN units u ON u.id = ui.unit_id").
			Where("u.course_id = ? AND ui.item_type = ?", *config.CourseID, string(config.FlashcardType))
		if config.UnitID != nil {
			items = items.Where("ui.unit_id = ?", *config.UnitID)
		}
		query = query.Where("item.id IN (?)", items)
	case ContentSourceGroup:
		if config.FlashcardType == FlashcardTypeWord {
			query = query.Joins("JOIN word_groups membership ON membership.word_id = item.id")
		} else {
			query = query.Joins("JOIN kanji_groups membership ON membership.kanji_id = item.id")
		}
		query = query.Joins("JOIN groups g ON g.id = membership.group_id").
			Where("g.id = ? AND (g.user_id IS NULL OR g.user_id = ?)", *config.GroupID, userID)
	case ContentSourceJLPT:
	default:
		return nil, errors.New("unsupported content source")
	}

	filters := config.Filters
	if len(filters.JLPTLevels) > 0 {
		query = query.Where("item.jlpt IN ?", filters.JLPTLevels)
	}
	if config.FlashcardType == FlashcardTypeWord {
		if len(filters.PartsOfSpeech) > 0 {
			query = query.Where(wordPartOfSpeech+" IN ?", filters.PartsOfSpeech)
		}
		if len(filters.DifficultyLevels) > 0 {
			query = query.Where("item.level IN ?", filters.DifficultyLevels)
		}
		if filters.HasKanji != nil {
			if *filters.HasKanji {
				query = query.Where("NULLIF(TRIM(item.kanji), '') IS NOT NULL")
			} else {
				query = query.Where("NULLIF(TRIM(item.kanji), '') IS NULL")
			}
		}
	}
	if config.ContentSource != ContentSourceSRS {
		query = query.Order("RANDOM()")
	}
	return query.Limit(config.CardCount * 2), nil
}

func (h *FlashcardHandler) generateFlashcards(userID int64, config *FlashcardConfig) ([]Flashcard, error) {
	query, err := h.candidateQuery(userID, config)
	if err != nil {
		return nil, err
	}
	var candidates []flashcardCandidate
	if err := query.Find(&candidates).Error; err != nil {
		return nil, err
	}

	if config.AutomaticReview {
		return h.automaticReview(config, candidates)
	}
	cards := make([]Flashcard, 0, config.CardCount)
	seen := make(map[string]bool, config.CardCount)
	seenItems := make(map[int64]bool, config.CardCount)
	var extra []flashcardCandidate
	for _, item := range candidates {
		prompt, answer := item.Question.displayKey(), item.Answer.displayKey()
		if item.ID <= 0 || prompt == "" || answer == "" || seen[prompt] || seenItems[item.ID] {
			continue
		}
		choices := item.distractors(candidates, nil)
		if len(choices) < 3 {
			if extra == nil {
				err := distractorQuery(h.db, config).Find(&extra).Error
				if err != nil {
					return nil, err
				}
			}
			choices = item.distractors(extra, choices)
		}
		if len(choices) == 0 {
			continue
		}
		seen[prompt], seenItems[item.ID] = true, true
		cards = append(cards, item.card(config, choices))
		if len(cards) == config.CardCount {
			break
		}
	}
	return cards, nil
}

func (item flashcardCandidate) card(config *FlashcardConfig, choices []FlashcardContent) Flashcard {
	choices = append(choices, item.Answer)
	correct := len(choices) - 1
	if config.ShuffleOptions {
		rand.Shuffle(len(choices), func(i, j int) {
			choices[i], choices[j] = choices[j], choices[i]
			switch correct {
			case i:
				correct = j
			case j:
				correct = i
			}
		})
	}
	return Flashcard{
		Type: config.FlashcardType, ItemType: string(config.FlashcardType), ItemID: item.ID,
		Question: item.Question, Answer: item.Answer, AudioPath: item.AudioPath,
		Options: choices, CorrectIndex: correct,
	}
}

func distractorQuery(db *gorm.DB, config *FlashcardConfig) *gorm.DB {
	if config.FlashcardType == FlashcardTypeWord {
		opts := config.WordOptions
		if opts.AskForPartOfSpeech && !opts.AskForKanji && !opts.AskForKana && !opts.AskForEnglish && !opts.AskForRomaji {
			return db.Table("words").Select("DISTINCT CAST(part_of_speech AS TEXT) AS a_part_of_speech").
				Where("part_of_speech IS NOT NULL")
		}
	}
	return catalogQuery(db, config, false).Order("RANDOM()").Limit(24)
}

func (item flashcardCandidate) distractors(pool []flashcardCandidate, choices []FlashcardContent) []FlashcardContent {
	prompt := item.Question.displayKey()
	used := map[string]bool{"": true, item.Answer.displayKey(): true}
	for _, choice := range choices {
		used[choice.displayKey()] = true
	}
	order := rand.Perm(len(pool))
	for _, similarOnly := range []bool{true, false} {
		for _, i := range order {
			other := pool[i]
			if similarOnly && (item.PartOfSpeech != other.PartOfSpeech ||
				(item.JLPT != nil && (other.JLPT == nil || *item.JLPT != *other.JLPT))) {
				continue
			}
			key := other.Answer.displayKey()
			sameHeadword := item.SenseHeadword != nil && other.SenseHeadword != nil && *item.SenseHeadword == *other.SenseHeadword
			if other.ID == item.ID || sameHeadword || used[key] || other.Question.displayKey() == prompt {
				continue
			}
			used[key] = true
			choices = append(choices, other.answerWithItemID())
			if len(choices) == 3 {
				return choices
			}
		}
	}
	return choices
}

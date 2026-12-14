package flashcard

import (
	"slices"
	"strings"
)

func (row flashcardCandidate) reviewCard(field string) flashcardCandidate {
	data := row.Question
	var question, answer FlashcardContent
	switch field {
	case "english", "part_of_speech", "romaji":
		question.Kanji = data.Kanji
		if data.Kana != nil && (data.Kanji == nil || *data.Kana != *data.Kanji) {
			question.Kana = data.Kana
		}
		if question.displayKey() == "" && field != "romaji" {
			question.Romaji = data.Romaji
		}
		switch field {
		case "english":
			answer.English = data.English
		case "romaji":
			answer.Romaji = data.Romaji
		case "part_of_speech":
			if question.displayKey() == "" {
				question.English = data.English
			}
			answer.PartOfSpeech = data.PartOfSpeech
		}
	case "kana":
		question.Kanji, answer.Kana = data.Kanji, data.Kana
	case "meanings":
		question.Character, answer.Meanings = data.Character, data.Meanings
	case "onyomi":
		question.Character, answer.Onyomi = data.Character, data.Onyomi
	case "kunyomi":
		question.Character, answer.Kunyomi = data.Character, data.Kunyomi
	}
	row.Question, row.Answer = question, answer
	return row
}

func (row flashcardCandidate) reviewFormat(fields []string) (flashcardCandidate, string) {
	for _, field := range fields {
		item := row.reviewCard(field)
		prompt, answer := item.Question.displayKey(), item.Answer.displayKey()
		if prompt != "" && answer != "" && !slices.Contains(strings.Split(prompt, " · "), answer) {
			return item, field
		}
	}
	return flashcardCandidate{}, ""
}

func (h *FlashcardHandler) CountAutomaticReviews(userID int64, kind FlashcardType) (int64, error) {
	config := &FlashcardConfig{FlashcardType: kind, ContentSource: ContentSourceSRS, AutomaticReview: true, CardCount: 1}
	if err := h.validateFlashcardConfig(config); err != nil {
		return 0, err
	}
	query, err := h.candidateQuery(userID, config)
	if err != nil {
		return 0, err
	}
	var due []flashcardCandidate
	if err := query.Find(&due).Error; err != nil {
		return 0, err
	}
	queue, _, err := h.reviewQueue(config, due)
	return int64(len(queue)), err
}

type reviewPrompt struct {
	flashcardCandidate
	mode string
}

func (h *FlashcardHandler) automaticReview(config *FlashcardConfig, due []flashcardCandidate) ([]Flashcard, error) {
	queue, pools, err := h.reviewQueue(config, due)
	if err != nil {
		return nil, err
	}
	cards := make([]Flashcard, 0, config.CardCount)
	for _, item := range queue {
		choices := item.distractors(pools[item.mode], nil)
		if len(choices) == 0 {
			continue
		}
		cards = append(cards, item.card(config, choices))
		if len(cards) == config.CardCount {
			break
		}
	}
	return cards, nil
}

func (h *FlashcardHandler) reviewQueue(config *FlashcardConfig, due []flashcardCandidate) ([]reviewPrompt, map[string][]flashcardCandidate, error) {
	fields := []string{"english", "kana", "romaji", "part_of_speech"}
	if config.FlashcardType == FlashcardTypeKanji {
		fields = []string{"meanings", "onyomi", "kunyomi"}
	}

	answers := make(map[string]string)
	queue := make([]reviewPrompt, 0, len(due))
	for _, row := range due {
		item, mode := row.reviewFormat(fields)
		if mode == "" || item.ID <= 0 {
			continue
		}
		question, answer := item.Question.displayKey(), item.Answer.displayKey()
		if previous, found := answers[question]; found {
			if previous != answer {
				answers[question] = ""
			}
			continue
		}
		answers[question] = answer
		queue = append(queue, reviewPrompt{item, mode})
	}
	queue = slices.DeleteFunc(queue, func(item reviewPrompt) bool {
		return answers[item.Question.displayKey()] == ""
	})

	pools := make(map[string][]flashcardCandidate)
	seen := make(map[[2]string]bool)
	for _, item := range queue {
		key := [2]string{item.mode, item.Answer.displayKey()}
		if !seen[key] && len(pools[item.mode]) < 64 {
			pools[item.mode] = append(pools[item.mode], item.flashcardCandidate)
			seen[key] = true
		}
	}
	for mode, pool := range pools {
		if len(pool) >= 4 {
			continue
		}
		more, err := h.reviewDistractors(config, mode, pool[0].Answer.displayKey())
		if err != nil {
			return nil, nil, err
		}
		pools[mode] = append(pool, more...)
		if len(pool) == 1 {
			queue = slices.DeleteFunc(queue, func(item reviewPrompt) bool {
				if item.mode != mode {
					return false
				}
				prompt, answer := item.Question.displayKey(), item.Answer.displayKey()
				return !slices.ContainsFunc(more, func(other flashcardCandidate) bool {
					key := other.Answer.displayKey()
					return key != "" && key != answer && item.ID != other.ID && prompt != other.Question.displayKey()
				})
			})
		}
	}
	return queue, pools, nil
}

func (h *FlashcardHandler) reviewDistractors(config *FlashcardConfig, mode, excluded string) ([]flashcardCandidate, error) {
	var rows []flashcardCandidate
	if mode == "part_of_speech" {
		labels := *config
		labels.WordOptions = &WordPracticeOptions{AskForPartOfSpeech: true}
		err := distractorQuery(h.db, &labels).Find(&rows).Error
		return rows, err
	}
	query := catalogQuery(h.db, config, false)
	for _, field := range config.practiceFields() {
		if field.column == mode {
			query = query.Where("LOWER(NULLIF(TRIM("+field.expression+"), '')) <> ?", excluded)
			break
		}
	}
	if err := query.Order("item.id").Limit(24).Find(&rows).Error; err != nil {
		return nil, err
	}
	for i := range rows {
		rows[i] = rows[i].reviewCard(mode)
	}
	return rows, nil
}

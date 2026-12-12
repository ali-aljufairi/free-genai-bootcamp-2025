package flashcard

import "errors"

func (h *FlashcardHandler) validateFlashcardConfig(config *FlashcardConfig) error {
	if config.FlashcardType != FlashcardTypeWord && config.FlashcardType != FlashcardTypeKanji {
		return errors.New("invalid flashcard type")
	}

	if config.ContentSource != ContentSourceUnit &&
		config.ContentSource != ContentSourceGroup &&
		config.ContentSource != ContentSourceJLPT &&
		config.ContentSource != ContentSourceSRS {
		return errors.New("invalid content source")
	}

	if config.AutomaticReview {
		if config.ContentSource != ContentSourceSRS {
			return errors.New("automatic review is only available for due cards")
		}
		config.CourseID, config.UnitID, config.GroupID = nil, nil, nil
		config.Filters = ContentFilters{JLPTLevels: []int{}, PartsOfSpeech: []string{}, DifficultyLevels: []int{}}
		if config.FlashcardType == FlashcardTypeWord {
			config.WordOptions = &WordPracticeOptions{ShowKana: true, ShowKanji: true, AskForEnglish: true}
			config.KanjiOptions = nil
		} else {
			config.KanjiOptions = &KanjiPracticeOptions{ShowCharacter: true, AskForEnglish: true}
			config.WordOptions = nil
		}
	}

	switch config.ContentSource {
	case ContentSourceUnit:
		if config.CourseID == nil {
			return errors.New("course_id is required for unit-based practice")
		}
	case ContentSourceGroup:
		if config.GroupID == nil {
			return errors.New("group_id is required for group-based practice")
		}
	}

	if config.FlashcardType == FlashcardTypeWord && config.WordOptions == nil {
		return errors.New("word_options is required for word flashcards")
	}
	if config.FlashcardType == FlashcardTypeKanji && config.KanjiOptions == nil {
		return errors.New("kanji_options is required for kanji flashcards")
	}

	var hasPrompt, hasAnswer bool
	for _, field := range config.practiceFields() {
		hasPrompt = hasPrompt || field.show && !field.ask
		hasAnswer = hasAnswer || field.ask
	}
	if !hasAnswer {
		return errors.New("at least one 'ask_for' option must be true")
	}
	if !hasPrompt {
		return errors.New("choose a prompt field that is not part of the answer")
	}

	if config.CardCount <= 0 || config.CardCount > 100 {
		return errors.New("card count must be between 1 and 100")
	}

	if config.RequiredCorrectCount != nil && *config.RequiredCorrectCount < 1 {
		return errors.New("required correct count must be positive")
	}

	if config.TimeLimit != nil && *config.TimeLimit <= 0 {
		return errors.New("time limit must be positive")
	}

	return nil
}

func gradeFlashcards(snapshot *flashcardSnapshot, submission FlashcardSubmission) (*FlashcardResult, error) {
	if len(snapshot.Cards) == 0 || len(submission.Answers) != len(snapshot.Cards) {
		return nil, errInvalidAnswers
	}
	answers := make(map[int64]int, len(submission.Answers))
	for _, answer := range submission.Answers {
		id := answer.CardID
		if id == 0 {
			id = answer.QuestionID
		} else if answer.QuestionID != 0 {
			return nil, errInvalidAnswers
		}
		if _, exists := answers[id]; exists || id <= 0 || answer.Answer == nil {
			return nil, errInvalidAnswers
		}
		answers[id] = *answer.Answer
	}

	result := &FlashcardResult{
		SessionID: submission.SessionID, Total: len(snapshot.Cards),
		Results: make([]CardResult, 0, len(snapshot.Cards)),
	}
	items := make(map[int64]bool, len(snapshot.Cards))
	prompts := make(map[string]bool, len(snapshot.Cards))
	for _, card := range snapshot.Cards {
		prompt := card.Question.displayKey()
		if card.ID <= 0 || card.ItemID <= 0 || items[card.ItemID] || prompt == "" || prompts[prompt] ||
			card.Type != snapshot.Config.FlashcardType || card.ItemType != string(card.Type) || !card.validChoices() {
			return nil, errInvalidSnapshot
		}
		items[card.ItemID] = true
		prompts[prompt] = true
		choice, found := answers[card.ID]
		if !found || choice < 0 || choice >= len(card.Options) {
			return nil, errInvalidAnswers
		}
		delete(answers, card.ID)
		correct := choice == card.CorrectIndex
		if correct {
			result.CorrectCount++
		}
		result.Results = append(result.Results, CardResult{
			CardID: card.ID, ItemID: card.ItemID, ItemType: card.ItemType,
			UserAnswer: choice, CorrectIndex: card.CorrectIndex, IsCorrect: correct,
		})
	}
	result.Score = result.CorrectCount
	result.WrongCount = result.Total - result.CorrectCount
	result.Percentage = 100 * float64(result.Score) / float64(result.Total)
	return result, nil
}

func (card Flashcard) validChoices() bool {
	if len(card.Options) < 2 || card.CorrectIndex < 0 || card.CorrectIndex >= len(card.Options) {
		return false
	}
	seen := make(map[string]bool, len(card.Options))
	for _, option := range card.Options {
		key := option.displayKey()
		if key == "" || seen[key] {
			return false
		}
		seen[key] = true
	}
	return card.Options[card.CorrectIndex].displayKey() == card.Answer.displayKey()
}

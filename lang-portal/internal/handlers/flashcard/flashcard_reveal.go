package flashcard

type FlashcardReveal struct {
	Correct FlashcardContent   `json:"correct"`
	Choices []FlashcardContent `json:"choices"`
}

func (item flashcardCandidate) answerWithItemID() FlashcardContent {
	answer := item.Answer
	answer.itemID = item.ID
	return answer
}

func (h *FlashcardHandler) attachFlashcardReveals(kind FlashcardType, cards []Flashcard) {
	if len(cards) == 0 {
		return
	}
	ids := make([]int64, 0, len(cards)*4)
	for _, card := range cards {
		ids = append(ids, card.ItemID)
		for _, option := range card.Options {
			if option.itemID > 0 {
				ids = append(ids, option.itemID)
			}
		}
	}

	// All IDs come from the issued cards and reference the shared, read-only catalog.
	type catalogEntry struct {
		ID               int64
		FlashcardContent `gorm:"embedded"`
	}
	var entries []catalogEntry
	query := h.db.Where("id IN ?", ids)
	if kind == FlashcardTypeWord {
		query = query.Table("words").Select("id, kanji, kana, TRIM(split_part(english, ',', 1)) AS english, CAST(part_of_speech AS TEXT) AS part_of_speech")
	} else {
		query = query.Table("kanji").Select("id, character, onyomi, kunyomi, meanings ->> 0 AS meanings")
	}
	if err := query.Find(&entries).Error; err != nil {
		// Optional context is independent of the persisted grading snapshot.
		return
	}
	catalog := make(map[int64]FlashcardContent, len(entries))
	for _, entry := range entries {
		catalog[entry.ID] = entry.FlashcardContent
	}
	for i := range cards {
		card := &cards[i]
		correct := catalog[card.ItemID]
		if card.Answer.English != nil {
			correct.English = card.Answer.English
		}
		choices := make([]FlashcardContent, len(card.Options))
		for index, option := range card.Options {
			content := catalog[option.itemID]
			if index == card.CorrectIndex {
				content = correct
			}
			if option.English != nil {
				content.English = option.English
			}
			if option.Meanings != nil {
				content.Meanings = option.Meanings
			}
			choices[index] = FlashcardContent{
				Kanji: content.Kanji, Kana: content.Kana, Character: content.Character,
				English: content.English, Meanings: content.Meanings,
			}
		}
		card.Reveal = &FlashcardReveal{Correct: correct, Choices: choices}
	}
}

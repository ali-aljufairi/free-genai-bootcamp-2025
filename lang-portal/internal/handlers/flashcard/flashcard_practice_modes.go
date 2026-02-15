package flashcard

import "fmt"

// normalizeWordPracticeOptions applies predefined practice_mode mappings, if provided.
func normalizeWordPracticeOptions(options *WordPracticeOptions) error {
	switch options.PracticeMode {
	case "":
		return nil
	case WordPracticeModeJapaneseToEnglish:
		options.ShowKana = true
		options.ShowKanji = true
		options.ShowRomaji = false
		options.ShowEnglish = false
		options.AskForKana = false
		options.AskForKanji = false
		options.AskForRomaji = false
		options.AskForEnglish = true
	case WordPracticeModeEnglishToJapanese:
		options.ShowKana = false
		options.ShowKanji = false
		options.ShowRomaji = false
		options.ShowEnglish = true
		options.AskForKana = true
		options.AskForKanji = true
		options.AskForRomaji = false
		options.AskForEnglish = false
	case WordPracticeModeKanjiToKana:
		options.ShowKana = false
		options.ShowKanji = true
		options.ShowRomaji = false
		options.ShowEnglish = true
		options.AskForKana = true
		options.AskForKanji = false
		options.AskForRomaji = false
		options.AskForEnglish = false
	case WordPracticeModeKanaToKanji:
		options.ShowKana = true
		options.ShowKanji = false
		options.ShowRomaji = false
		options.ShowEnglish = true
		options.AskForKana = false
		options.AskForKanji = true
		options.AskForRomaji = false
		options.AskForEnglish = false
	case WordPracticeModeMixedRecall:
		options.ShowKana = false
		options.ShowKanji = false
		options.ShowRomaji = true
		options.ShowEnglish = false
		options.AskForKana = true
		options.AskForKanji = true
		options.AskForRomaji = false
		options.AskForEnglish = true
	default:
		return fmt.Errorf("invalid word practice_mode: %s", options.PracticeMode)
	}

	return nil
}

// normalizeKanjiPracticeOptions applies predefined practice_mode mappings, if provided.
func normalizeKanjiPracticeOptions(options *KanjiPracticeOptions) error {
	switch options.PracticeMode {
	case "":
		return nil
	case KanjiPracticeModeCharacterToMeaning:
		options.ShowCharacter = true
		options.ShowOnyomi = false
		options.ShowKunyomi = false
		options.ShowEnglish = false
		options.AskForCharacter = false
		options.AskForOnyomi = false
		options.AskForKunyomi = false
		options.AskForEnglish = true
	case KanjiPracticeModeMeaningToCharacter:
		options.ShowCharacter = false
		options.ShowOnyomi = false
		options.ShowKunyomi = false
		options.ShowEnglish = true
		options.AskForCharacter = true
		options.AskForOnyomi = false
		options.AskForKunyomi = false
		options.AskForEnglish = false
	case KanjiPracticeModeCharacterToOnyomi:
		options.ShowCharacter = true
		options.ShowOnyomi = false
		options.ShowKunyomi = false
		options.ShowEnglish = true
		options.AskForCharacter = false
		options.AskForOnyomi = true
		options.AskForKunyomi = false
		options.AskForEnglish = false
	case KanjiPracticeModeCharacterToKunyomi:
		options.ShowCharacter = true
		options.ShowOnyomi = false
		options.ShowKunyomi = false
		options.ShowEnglish = true
		options.AskForCharacter = false
		options.AskForOnyomi = false
		options.AskForKunyomi = true
		options.AskForEnglish = false
	case KanjiPracticeModeMixedReadings:
		options.ShowCharacter = true
		options.ShowOnyomi = false
		options.ShowKunyomi = false
		options.ShowEnglish = false
		options.AskForCharacter = false
		options.AskForOnyomi = true
		options.AskForKunyomi = true
		options.AskForEnglish = true
	default:
		return fmt.Errorf("invalid kanji practice_mode: %s", options.PracticeMode)
	}

	return nil
}

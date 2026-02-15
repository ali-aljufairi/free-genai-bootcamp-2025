package flashcard

import "testing"

func TestNormalizeWordPracticeOptions_AppliesPreset(t *testing.T) {
	options := &WordPracticeOptions{
		PracticeMode:  WordPracticeModeEnglishToJapanese,
		ShowKana:      true,
		AskForEnglish: true,
	}

	err := normalizeWordPracticeOptions(options)
	if err != nil {
		t.Fatalf("normalizeWordPracticeOptions returned error: %v", err)
	}

	if options.ShowEnglish != true || options.ShowKana || options.ShowKanji || options.ShowRomaji {
		t.Fatalf("unexpected show options after normalization: %+v", options)
	}
	if !options.AskForKana || !options.AskForKanji || options.AskForRomaji || options.AskForEnglish {
		t.Fatalf("unexpected ask options after normalization: %+v", options)
	}
}

func TestNormalizeWordPracticeOptions_EmptyModeKeepsOptions(t *testing.T) {
	options := &WordPracticeOptions{
		ShowKana:      true,
		ShowKanji:     true,
		AskForEnglish: true,
	}

	err := normalizeWordPracticeOptions(options)
	if err != nil {
		t.Fatalf("normalizeWordPracticeOptions returned error: %v", err)
	}

	if !options.ShowKana || !options.ShowKanji || !options.AskForEnglish {
		t.Fatalf("expected options to remain unchanged: %+v", options)
	}
}

func TestNormalizeWordPracticeOptions_InvalidMode(t *testing.T) {
	options := &WordPracticeOptions{
		PracticeMode: WordPracticeMode("invalid_mode"),
	}

	err := normalizeWordPracticeOptions(options)
	if err == nil {
		t.Fatal("expected error for invalid word practice mode, got nil")
	}
}

func TestNormalizeKanjiPracticeOptions_AppliesPreset(t *testing.T) {
	options := &KanjiPracticeOptions{
		PracticeMode:    KanjiPracticeModeCharacterToOnyomi,
		ShowCharacter:   false,
		AskForCharacter: true,
	}

	err := normalizeKanjiPracticeOptions(options)
	if err != nil {
		t.Fatalf("normalizeKanjiPracticeOptions returned error: %v", err)
	}

	if !options.ShowCharacter || !options.ShowEnglish || options.ShowOnyomi || options.ShowKunyomi {
		t.Fatalf("unexpected show options after normalization: %+v", options)
	}
	if options.AskForCharacter || !options.AskForOnyomi || options.AskForKunyomi || options.AskForEnglish {
		t.Fatalf("unexpected ask options after normalization: %+v", options)
	}
}

func TestNormalizeKanjiPracticeOptions_InvalidMode(t *testing.T) {
	options := &KanjiPracticeOptions{
		PracticeMode: KanjiPracticeMode("invalid_mode"),
	}

	err := normalizeKanjiPracticeOptions(options)
	if err == nil {
		t.Fatal("expected error for invalid kanji practice mode, got nil")
	}
}

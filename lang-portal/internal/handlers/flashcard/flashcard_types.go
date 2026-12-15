package flashcard

import "time"

type FlashcardType string

const (
	FlashcardTypeWord  FlashcardType = "word"
	FlashcardTypeKanji FlashcardType = "kanji"
)

type ContentSource string

const (
	ContentSourceUnit  ContentSource = "unit"
	ContentSourceGroup ContentSource = "group"
	ContentSourceJLPT  ContentSource = "jlpt"
	ContentSourceSRS   ContentSource = "srs"
)

type WordPracticeOptions struct {
	ShowKana         bool `json:"show_kana"`
	ShowKanji        bool `json:"show_kanji"`
	ShowRomaji       bool `json:"show_romaji"`
	ShowEnglish      bool `json:"show_english"`
	ShowPartOfSpeech bool `json:"show_part_of_speech"`

	AskForKana         bool `json:"ask_for_kana"`
	AskForKanji        bool `json:"ask_for_kanji"`
	AskForRomaji       bool `json:"ask_for_romaji"`
	AskForEnglish      bool `json:"ask_for_english"`
	AskForPartOfSpeech bool `json:"ask_for_part_of_speech"`
}

type KanjiPracticeOptions struct {
	ShowCharacter bool `json:"show_character"`
	ShowOnyomi    bool `json:"show_onyomi"`
	ShowKunyomi   bool `json:"show_kunyomi"`
	ShowEnglish   bool `json:"show_english"`

	AskForCharacter bool `json:"ask_for_character"`
	AskForOnyomi    bool `json:"ask_for_onyomi"`
	AskForKunyomi   bool `json:"ask_for_kunyomi"`
	AskForEnglish   bool `json:"ask_for_english"`
}

type ContentFilters struct {
	JLPTLevels       []int    `json:"jlpt_levels"`
	PartsOfSpeech    []string `json:"parts_of_speech"`
	DifficultyLevels []int    `json:"difficulty_levels"`
	HasKanji         *bool    `json:"has_kanji"`
}

type FlashcardConfig struct {
	FlashcardType   FlashcardType `json:"flashcard_type"`
	ContentSource   ContentSource `json:"content_source"`
	AutomaticReview bool          `json:"automatic_review,omitempty"`

	CourseID *int `json:"course_id"`
	UnitID   *int `json:"unit_id"`
	GroupID  *int `json:"group_id"`

	WordOptions  *WordPracticeOptions  `json:"word_options"`
	KanjiOptions *KanjiPracticeOptions `json:"kanji_options"`

	Filters ContentFilters `json:"filters"`

	CardCount            int  `json:"card_count"`
	TimeLimit            *int `json:"time_limit"`
	ShuffleOptions       bool `json:"shuffle_options"`
	RequiredCorrectCount *int `json:"required_correct_count"`
}

type FlashcardContent struct {
	itemID       int64   `json:"-" gorm:"-"`
	Kana         *string `json:"kana,omitempty"`
	Kanji        *string `json:"kanji,omitempty"`
	Romaji       *string `json:"romaji,omitempty"`
	English      *string `json:"english,omitempty"`
	PartOfSpeech *string `json:"part_of_speech,omitempty"`

	Character *string `json:"character,omitempty"`
	Onyomi    *string `json:"onyomi,omitempty"`
	Kunyomi   *string `json:"kunyomi,omitempty"`
	Meanings  *string `json:"meanings,omitempty"`
}

type Flashcard struct {
	ID           int64              `json:"id"`
	Type         FlashcardType      `json:"type"`
	Question     FlashcardContent   `json:"question"`
	Answer       FlashcardContent   `json:"answer"`
	Options      []FlashcardContent `json:"options"`
	CorrectIndex int                `json:"correct_index"`
	ItemID       int64              `json:"item_id"`
	ItemType     string             `json:"item_type"`
	AudioPath    *string            `json:"audio_path,omitempty"`
	Reveal       *FlashcardReveal   `json:"reveal,omitempty"`
}

type FlashcardSession struct {
	ID        int64           `json:"id"`
	UserID    int64           `json:"user_id"`
	Config    FlashcardConfig `json:"config"`
	Cards     []Flashcard     `json:"cards"`
	StartedAt time.Time       `json:"started_at"`
	EndedAt   *time.Time      `json:"ended_at"`
	Score     *int            `json:"score"`
	Total     int             `json:"total"`
}

type FlashcardAnswer struct {
	CardID     int64 `json:"card_id,omitempty"`
	QuestionID int64 `json:"question_id,omitempty"`
	Answer     *int  `json:"answer"`
}

type FlashcardSubmission struct {
	SessionID int64             `json:"session_id"`
	Answers   []FlashcardAnswer `json:"answers"`
}

type FlashcardResult struct {
	SessionID    int64        `json:"session_id"`
	Score        int          `json:"score"`
	Total        int          `json:"total"`
	Percentage   float64      `json:"percentage"`
	CorrectCount int          `json:"correct_count"`
	WrongCount   int          `json:"wrong_count"`
	Duration     int          `json:"duration"`
	Results      []CardResult `json:"results"`
}

type CardResult struct {
	CardID       int64  `json:"card_id"`
	ItemID       int64  `json:"item_id"`
	ItemType     string `json:"item_type"`
	UserAnswer   int    `json:"user_answer"`
	CorrectIndex int    `json:"correct_index"`
	IsCorrect    bool   `json:"is_correct"`
}

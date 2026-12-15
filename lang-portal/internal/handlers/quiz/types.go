package quiz

import (
	"errors"
	"slices"
	"time"
	"unicode/utf8"
)

type Kind string

const (
	Grammar Kind = "grammar"
	Reading Kind = "reading"
	// Clips quizzes a learner's own synced media clips (see media_clips).
	Clips Kind = "clip"
)

func (k Kind) progressType() string { return string(k) + "_question" }
func (k Kind) configKey() string    { return string(k) + "_config" }

// sessionType keeps clip sets out of the JLPT practice counts.
func (k Kind) sessionType() string {
	if k == Clips {
		return "mixed"
	}
	return "jlpt_practice"
}

type Config struct {
	Level                int    `json:"level"`
	QuestionType         string `json:"question_type"`
	UseSRS               bool   `json:"use_srs"`
	QuestionCount        int    `json:"question_count"`
	TimeLimit            *int   `json:"time_limit"`
	ShuffleOptions       bool   `json:"shuffle_options"`
	RequiredCorrectCount *int   `json:"required_correct_count"`
	// Series limits a clip set to one show or film. Empty means every clip.
	Series string `json:"series,omitempty"`
}

func (c Config) validate(kind Kind) error {
	if kind == Clips {
		if c.Level != 0 {
			return errors.New("Clip sets have no JLPT level")
		}
		if utf8.RuneCountInString(c.Series) > 200 {
			return errors.New("Choose a shorter series name")
		}
	} else if c.Series != "" {
		return errors.New("Only clip sets can be limited to a series")
	} else if c.Level < 0 || c.Level > 5 || (c.Level == 0 && !c.UseSRS) {
		return errors.New("Choose a JLPT level between 1 and 5, or 0 for review across levels")
	}
	if c.QuestionCount < 1 || c.QuestionCount > 100 {
		return errors.New("Choose between 1 and 100 questions")
	}
	if c.TimeLimit != nil && *c.TimeLimit < 0 {
		return errors.New("Time limit must be non-negative")
	}
	if c.RequiredCorrectCount != nil && *c.RequiredCorrectCount < 1 {
		return errors.New("Required correct count must be positive")
	}
	var allowed []string
	switch kind {
	case Grammar:
		allowed = []string{"all", "grammar_choice", "passage_grammar", "sentence_composition"}
	case Reading:
		allowed = []string{"all", "information_search", "long_passage", "medium_passage", "reading_comprehensive", "reading_topic", "short_passage"}
	case Clips:
		allowed = []string{"all", ClipListening, ClipCloze, ClipMeaning, ClipFamiliar, ClipWordMeaning, ClipReading}
	}
	if !slices.Contains(allowed, c.QuestionType) {
		return errors.New("Invalid question type")
	}
	return nil
}

type Question struct {
	ID           int64     `json:"id"`
	QuestionID   int64     `json:"question_id"`
	QuestionType string    `json:"question_type"`
	QuestionText string    `json:"question_text"`
	Passage      *string   `json:"passage,omitempty"`
	Answers      []string  `json:"answers" gorm:"serializer:json"`
	CorrectIndex int       `json:"correct_index"`
	Explanation  *string   `json:"explanation"`
	Level        int       `json:"level"`
	Feedback     *Feedback `json:"feedback,omitempty" gorm:"-"`
	GrammarKey   string    `json:"-" gorm:"column:grammar_key"`
	// Clip is set only for clip questions.
	Clip   *ClipMedia `json:"clip,omitempty" gorm:"-"`
	WordID int64      `json:"word_id,omitempty" gorm:"-"`
}

type Session struct {
	ID        int64      `json:"id"`
	UserID    int64      `json:"user_id"`
	Config    Config     `json:"config"`
	Questions []Question `json:"questions"`
	StartedAt time.Time  `json:"started_at"`
	EndedAt   *time.Time `json:"ended_at"`
	Score     *int       `json:"score"`
	Total     int        `json:"total"`
}

type Answer struct {
	QuestionID int64 `json:"question_id"`
	Answer     *int  `json:"answer"`
}

type Submission struct {
	SessionID int64    `json:"session_id"`
	Answers   []Answer `json:"answers"`
}

type Result struct {
	SessionID    int64            `json:"session_id"`
	Score        int              `json:"score"`
	Total        int              `json:"total"`
	Percentage   float64          `json:"percentage"`
	CorrectCount int              `json:"correct_count"`
	WrongCount   int              `json:"wrong_count"`
	Duration     int              `json:"duration"`
	Results      []QuestionResult `json:"results"`
}

type QuestionResult struct {
	QuestionID   int64 `json:"question_id"`
	ItemID       int64 `json:"item_id"`
	ItemType     Kind  `json:"item_type"`
	UserAnswer   int   `json:"user_answer"`
	CorrectIndex int   `json:"correct_index"`
	IsCorrect    bool  `json:"is_correct"`
}

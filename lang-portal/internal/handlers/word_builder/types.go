package word_builder

import (
	"time"

	pq "github.com/lib/pq"
)

type gameConfig struct {
	TimeLimit    int      `json:"time_limit"`
	Playable     []string `json:"playable_words"`
	Formed       []string `json:"formed_words"`
	RefreshCount int      `json:"refresh_count"`
}

type LearningActivity struct {
	ID               int64         `gorm:"primaryKey"`
	UserID           int64         `gorm:"column:user_id"`
	ActivityType     string        `gorm:"column:activity_type"`
	ContentType      string        `gorm:"column:content_type"`
	JLPTLevel        int           `gorm:"column:jlpt_level"`
	ItemIDs          pq.Int64Array `gorm:"column:item_ids;type:bigint[]"`
	ItemCount        int           `gorm:"column:item_count"`
	CorrectCount     int           `gorm:"column:correct_count"`
	TotalTimeSeconds int           `gorm:"column:total_time_seconds"`
	StartedAt        time.Time     `gorm:"column:started_at"`
	CompletedAt      *time.Time    `gorm:"column:completed_at"`
	Config           gameConfig    `gorm:"column:config;type:jsonb;serializer:json"`
}

func (LearningActivity) TableName() string {
	return "learning_activities"
}

type ValidWord struct {
	Kanji    string  `json:"kanji"`
	Kana     string  `json:"kana"`
	English  string  `json:"english"`
	WordID   int64   `json:"word_id"`
	KanjiIDs []int64 `json:"kanji_ids"`
}

type KanjiData struct {
	ID        int64    `json:"id"`
	Character string   `json:"character"`
	Onyomi    *string  `json:"onyomi"`
	Kunyomi   *string  `json:"kunyomi"`
	Meanings  []string `json:"meanings"`
}

type StartSessionRequest struct {
	JLPTLevel int `json:"jlpt_level"`
	TimeLimit int `json:"time_limit"`
}

type StartSessionResponse struct {
	SessionID  int64       `json:"session_id"`
	Kanji      []KanjiData `json:"kanji"`
	ValidWords []ValidWord `json:"valid_words"`
	TimeLimit  int         `json:"time_limit"`
}

type RefreshRequest struct {
	SessionID    int64   `json:"session_id"`
	JLPTLevel    int     `json:"jlpt_level"`
	UsedKanjiIDs []int64 `json:"used_kanji_ids"`
}

type RefreshResponse struct {
	Kanji      []KanjiData `json:"kanji"`
	ValidWords []ValidWord `json:"valid_words"`
}

type SubmitRequest struct {
	SessionID     int64    `json:"session_id"`
	FormedWords   []string `json:"formed_words"`
	TotalAttempts int      `json:"total_attempts"`
	TimeSpent     int      `json:"time_spent"`
	RefreshCount  int      `json:"refresh_count"`
}

type SubmitResponse struct {
	SessionID   int64   `json:"session_id"`
	WordsFormed int     `json:"words_formed"`
	Accuracy    float64 `json:"accuracy"`
	TimeSpent   int     `json:"time_spent"`
}

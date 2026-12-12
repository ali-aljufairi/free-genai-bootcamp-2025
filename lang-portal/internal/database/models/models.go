package models

import "time"

type ActivityType string

const (
	ActivityTypeFlashcards ActivityType = "flashcards"
	ActivityTypeQuiz       ActivityType = "quiz"
	ActivityTypeChat       ActivityType = "chat"
	ActivityTypeDrawing    ActivityType = "drawing"
	ActivityTypeAgent      ActivityType = "agent"
	ActivityTypeSpeech     ActivityType = "speech"
)

type Word struct {
	ID           int64     `json:"id" gorm:"primaryKey"`
	GroupIDs     []int64   `json:"-" gorm:"-"`
	Kana         string    `json:"kana" gorm:"not null"`
	Kanji        *string   `json:"kanji" gorm:"column:kanji"`
	Romaji       string    `json:"romaji" gorm:"not null"`
	English      string    `json:"english" gorm:"not null"`
	PartOfSpeech string    `json:"part_of_speech" gorm:"column:part_of_speech;type:pos_enum;not null"`
	JLPT         *int      `json:"jlpt" gorm:"column:jlpt"`
	Level        int       `json:"level" gorm:"default:5"`
	CorrectCount int       `json:"correct_count" gorm:"default:0"`
	AudioPath    *string   `json:"audio_path" gorm:"column:audio_path"`
	Embedding    []float32 `json:"embedding" gorm:"type:vector(384)"`
	RawData      *string   `json:"raw_data" gorm:"column:raw_data;type:jsonb"`
}

func (Word) TableName() string {
	return "words"
}

type Group struct {
	ID          int64     `json:"id" gorm:"primaryKey"`
	Name        string    `json:"name" gorm:"not null"`
	Description *string   `json:"description"`
	UserID      *int64    `json:"user_id" gorm:"column:user_id"`
	CreatedAt   time.Time `json:"created_at" gorm:"autoCreateTime"`
}

type StudyActivity struct {
	ID           int64        `json:"id" gorm:"primaryKey"`
	Name         string       `json:"name" gorm:"not null"`
	ActivityType ActivityType `json:"activity_type" gorm:"column:activity_type;type:activity_type_enum;not null;uniqueIndex"`
	Description  *string      `json:"description"`
	IsActive     *bool        `json:"is_active" gorm:"default:true"`
	CreatedAt    time.Time    `json:"created_at" gorm:"default:now()"`
}

func (StudyActivity) TableName() string {
	return "study_activities"
}

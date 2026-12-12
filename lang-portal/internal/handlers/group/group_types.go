package group

import "time"

type GroupRequest struct {
	Name        string  `json:"name" validate:"required,min=1,max=100"`
	Description *string `json:"description" validate:"omitempty,max=500"`
}

type GroupResponse struct {
	ID          int64     `json:"id"`
	Name        string    `json:"name"`
	Description *string   `json:"description"`
	UserID      *int64    `json:"user_id"`
	WordCount   int64     `json:"word_count"`
	KanjiCount  int64     `json:"kanji_count"`
	CreatedAt   time.Time `json:"created_at"`
}

type AddWordRequest struct {
	WordID int64 `json:"word_id" validate:"required,min=1"`
}

type AddKanjiRequest struct {
	KanjiID int64 `json:"kanji_id" validate:"required,min=1"`
}

package words

import "time"

type WordResponse struct {
	Items      []Word `json:"items"`
	Total      int64  `json:"total"`
	Page       int    `json:"page"`
	PageSize   int    `json:"page_size"`
	TotalPages int64  `json:"total_pages"`
}

type Word struct {
	ID           int64     `json:"id"`
	GroupIDs     []int64   `json:"group_ids"`
	Kana         string    `json:"kana"`
	Kanji        *string   `json:"kanji"`
	Romaji       string    `json:"romaji"`
	English      string    `json:"english"`
	PartOfSpeech string    `json:"part_of_speech"`
	JLPT         *int      `json:"jlpt"`
	Level        int       `json:"level"`
	CorrectCount int       `json:"correct_count"`
	AudioPath    *string   `json:"audio_path"`
	CreatedAt    time.Time `json:"created_at"`
}

type WordSearchResponse struct {
	Items []Word `json:"items"`
	Total int64  `json:"total"`
}

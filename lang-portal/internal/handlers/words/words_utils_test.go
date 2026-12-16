package words

import (
	"testing"

	"lang-portal/internal/database/models"
)

func TestReviewedDisplayPreservesMembership(t *testing.T) {
	phrase := "ワイシャツにアイロンをかける"
	source := models.Word{ID: 12, Kanji: &phrase, Kana: "わいしゃつ", PartOfSpeech: "noun", GroupIDs: []int64{7}}
	w := convertModelToWord(source)
	if w.Kana != "わいしゃつにあいろんをかける" || w.PartOfSpeech != "phrase" || w.ID != 12 || len(w.GroupIDs) != 1 || w.GroupIDs[0] != 7 || source.Kana != "わいしゃつ" {
		t.Fatal(w)
	}
}

package clips

import (
	"strconv"
	"testing"
)

func TestVideoID(t *testing.T) {
	good := map[string]string{
		"dQw4w9WgXcQ": "dQw4w9WgXcQ",
		"https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s":  "dQw4w9WgXcQ",
		"youtube.com/watch?v=dQw4w9WgXcQ":                    "dQw4w9WgXcQ",
		"https://m.youtube.com/watch?v=dQw4w9WgXcQ":          "dQw4w9WgXcQ",
		"https://youtu.be/dQw4w9WgXcQ?si=abc&t=10":           "dQw4w9WgXcQ",
		"https://www.youtube.com/shorts/dQw4w9WgXcQ":         "dQw4w9WgXcQ",
		"https://www.youtube.com/live/dQw4w9WgXcQ?feature=x": "dQw4w9WgXcQ",
		"https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ": "dQw4w9WgXcQ",
		"  https://music.youtube.com/watch?v=dQw4w9WgXcQ  ":  "dQw4w9WgXcQ",
	}
	for raw, want := range good {
		if got, ok := VideoID(raw); !ok || got != want {
			t.Errorf("VideoID(%q) = %q, %v", raw, got, ok)
		}
	}
	for _, raw := range []string{
		"", "dQw4w9WgXc", "https://example.com/watch?v=dQw4w9WgXcQ", "https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ",
		"https://www.youtube.com/watch?v=dQw4w9WgXcQ<", "https://user@youtube.com/watch?v=dQw4w9WgXcQ",
		"javascript:alert(1)", "https://www.youtube.com/channel/UCabcdefghijk", "ftp://youtu.be/dQw4w9WgXcQ",
	} {
		if got, ok := VideoID(raw); ok {
			t.Errorf("VideoID(%q) accepted %q", raw, got)
		}
	}
}

func TestMomentValidate(t *testing.T) {
	english := "  "
	m, err := MomentInput{Video: "https://youtu.be/dQw4w9WgXcQ", StartMS: 61000, EndMS: 63500, Japanese: " 行ってきます ", English: &english}.Validate()
	if err != nil || m.VideoID != "dQw4w9WgXcQ" || m.Series != "YouTube" || m.Japanese != "行ってきます" || m.English != nil {
		t.Fatalf("moment = %+v, %v", m, err)
	}
	bad := []MomentInput{
		{Video: "https://example.com/x", StartMS: 0, EndMS: 2000, Japanese: "はい"},
		{Video: "dQw4w9WgXcQ", StartMS: 2000, EndMS: 2000, Japanese: "はい"},
		{Video: "dQw4w9WgXcQ", StartMS: 0, EndMS: 30001, Japanese: "はい"},
		{Video: "dQw4w9WgXcQ", StartMS: -1, EndMS: 2000, Japanese: "はい"},
		{Video: "dQw4w9WgXcQ", StartMS: 0, EndMS: 2000, Japanese: ""},
		{Video: "dQw4w9WgXcQ", StartMS: 0, EndMS: 2000, Japanese: "<b>はい</b>"},
		{Video: "dQw4w9WgXcQ", StartMS: 0, EndMS: 2000, Japanese: "はい", Series: "<script>"},
	}
	for i, input := range bad {
		if _, err := input.Validate(); err == nil {
			t.Errorf("bad moment %d accepted", i)
		}
	}
	if clock(3723000) != "1:02:03" || clock(61000) != "1:01" || clock(5000) != "0:05" {
		t.Fatal("clock formats times as 1:01 and 1:02:03")
	}
}

func TestMoments(t *testing.T) {
	db := database(t)
	a := app(db)
	body := `{"video":"https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=61","start_ms":61000,"end_ms":63500,` +
		`"japanese":"行ってきます","english":"I'm off.","series":"Vlogs"}`

	status, out := call(t, a, "POST", "/moments", "", body)
	if status != 201 {
		t.Fatalf("create = %d %v", status, out)
	}
	moment := out["moment"].(map[string]any)
	id := strconv.Itoa(int(moment["id"].(float64)))
	if moment["video_id"] != "dQw4w9WgXcQ" || moment["series"] != "Vlogs" {
		t.Fatalf("moment = %v", moment)
	}
	var stored struct {
		MediaURL  string `gorm:"column:media_url"`
		ItemTitle string `gorm:"column:item_title"`
	}
	db.Raw("SELECT media_url, item_title FROM media_clips WHERE id = ?", id).Scan(&stored)
	if stored.MediaURL != "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" || stored.ItemTitle != "From 1:01" {
		t.Fatalf("stored = %+v", stored)
	}

	if status, _ := call(t, a, "POST", "/moments", "", `{"video":"https://example.com/v","start_ms":0,"end_ms":1000,"japanese":"はい"}`); status != 400 {
		t.Fatalf("bad link = %d", status)
	}

	// The other learner sees nothing and cannot remove it.
	if _, out := call(t, a, "GET", "/moments", "", "", "Account", "second"); len(out["moments"].([]any)) != 0 {
		t.Fatalf("second learner sees %v", out)
	}
	if status, _ := call(t, a, "DELETE", "/moments/"+id, "", "", "Account", "second"); status != 404 {
		t.Fatalf("other learner delete = %d", status)
	}

	// A complete Jellyfin sync never touches moments, and the library counts them.
	_, token := link(t, a, "Home")
	if status, out := call(t, a, "POST", "/sync", token, `{"source":"jellyfin","complete":true,"media_origin":"https://media.example.test","clips":[]}`); status != 200 {
		t.Fatalf("empty sync = %d %v", status, out)
	}
	if _, out := call(t, a, "GET", "/library", "", ""); out["total"].(float64) != 1 {
		t.Fatalf("library = %v", out)
	}

	db.Exec("INSERT INTO progress VALUES (11, 'clip_question', ?, NOW())", id)
	if status, _ := call(t, a, "DELETE", "/moments/"+id, "", ""); status != 200 {
		t.Fatalf("delete = %d", status)
	}
	var left int64
	db.Raw("SELECT (SELECT COUNT(*) FROM media_clips) + (SELECT COUNT(*) FROM progress)").Scan(&left)
	if left != 0 {
		t.Fatalf("%d rows left after delete", left)
	}
}

func TestMomentLimit(t *testing.T) {
	db := database(t)
	a := app(db)
	err := db.Exec(`INSERT INTO media_clips (user_id, source, external_id, source_item_id, series_title, item_title,
            start_ms, end_ms, japanese_text, media_url)
        SELECT 11, 'youtube', md5(g::text), 'dQw4w9WgXcQ', 'YouTube', 'From 0:00', 0, 1000, 'はい',
            'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'
        FROM generate_series(1, ?) g`, MaxMomentsPerUser).Error
	if err != nil {
		t.Fatal(err)
	}
	body := `{"video":"dQw4w9WgXcQ","start_ms":0,"end_ms":1000,"japanese":"はい"}`
	if status, _ := call(t, a, "POST", "/moments", "", body); status != 409 {
		t.Fatalf("over the limit = %d", status)
	}
	if status, _ := call(t, a, "POST", "/moments", "", body, "Account", "second"); status != 201 {
		t.Fatalf("second learner = %d", status)
	}
	// The table refuses a YouTube row that points anywhere but YouTube's embed.
	err = db.Exec(`INSERT INTO media_clips (user_id, source, external_id, source_item_id, series_title, item_title,
            start_ms, end_ms, japanese_text, media_url)
        VALUES (11, 'youtube', 'abcdefabcdefabcdef', 'dQw4w9WgXcQ', 'YouTube', 'x', 0, 1000, 'はい', 'https://evil.test/x')`).Error
	if err == nil {
		t.Fatal("a YouTube row with another address was stored")
	}
}

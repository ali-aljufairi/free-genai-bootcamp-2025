package clips

import (
	"encoding/json"
	"strconv"
	"testing"
)

func TestTranscriptReview(t *testing.T) {
	db := database(t)
	a := app(db)
	_, token := link(t, a, "Home")
	first, second := good(), good()
	first.Transcribed, second.Transcribed = true, true
	first.Japanese = "日本です。"
	second.ExternalID = "fedcba9876543210"
	second.MediaURL = origin + "/Sorami/Clips/" + second.ExternalID + ".mp4"
	sync := func() {
		t.Helper()
		if err := db.Exec("UPDATE media_links SET last_sync_at = NULL").Error; err != nil {
			t.Fatal(err)
		}
		if status, out := call(t, a, "POST", "/sync", token, payload(t, true, first, second)); status != 200 {
			t.Fatalf("sync: %d %v", status, out)
		}
	}
	check := func(total, pending, due int) {
		t.Helper()
		_, out := call(t, a, "GET", "/library", "", "")
		if out["total"] != float64(total) || out["pending"] != float64(pending) || out["due"] != float64(due) {
			t.Fatalf("unexpected library: %v", out)
		}
	}
	sync()
	check(0, 2, 0)
	_, other := call(t, a, "GET", "/transcripts", "", "", "Account", "second")
	if other["line"] != nil {
		t.Fatal("another learner's transcript visible")
	}
	_, out := call(t, a, "GET", "/transcripts", "", "")
	line := out["line"].(map[string]any)
	id := strconv.Itoa(int(line["id"].(float64)))
	if line["japanese"] != first.Japanese || line["duration_ms"] != float64(first.EndMS-first.StartMS) {
		t.Fatalf("missing transcript data: %v", line)
	}
	_, next := call(t, a, "GET", "/transcripts?after="+id, "", "")
	if next["line"].(map[string]any)["id"] == line["id"] {
		t.Fatal("skip returned the same clip")
	}
	if err := db.Exec("INSERT INTO progress SELECT user_id,'clip_question',id,NOW() FROM media_clips").Error; err != nil {
		t.Fatal(err)
	}
	check(0, 2, 0)
	save := func(japanese string, expected int, headers ...string) {
		t.Helper()
		body, _ := json.Marshal(map[string]any{"japanese": japanese, "english": "", "updated_at": line["updated_at"]})
		status, res := call(t, a, "PUT", "/transcripts/"+id, "", string(body), headers...)
		if status != expected {
			t.Fatalf("save got %d, expected %d: %v", status, expected, res)
		}
	}
	save("学校です。", 409, "Account", "second")
	save("<bad>", 400)
	first.Japanese = "学校に行きます。"
	sync()
	save("学校です。", 409)
	_, out = call(t, a, "GET", "/transcripts", "", "")
	line = out["line"].(map[string]any)
	save("学校です。", 200)
	save("学校に行く。", 409)
	check(1, 1, 1)
	sync()
	check(1, 1, 1)
	var valid int
	if err := db.Raw("SELECT COUNT(*) FROM quiz_clips WHERE japanese_text='学校です。' AND english_text IS NULL").Scan(&valid).Error; err != nil || valid != 1 {
		t.Fatalf("review was lost on sync: %v, %d", err, valid)
	}
	first.EndMS++
	sync()
	check(0, 2, 0)
}

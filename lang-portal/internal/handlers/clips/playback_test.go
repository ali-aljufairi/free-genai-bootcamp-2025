package clips

import (
	"crypto/sha256"
	"net/url"
	"strconv"
	"strings"
	"testing"
	"time"
)

// Shared with the Jellyfin verifier's test. These are synthetic credentials.
func TestPlaybackSignature(t *testing.T) {
	key := sha256.Sum256([]byte("smc_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ"))
	const name = "0123456789abcdef01234567.mp4"
	const raw = origin + "/jellyfin/Sorami/Clips/" + name
	if signedURL(raw, name, key[:], 1900000300) != raw+"?expires=1900000300&signature=4752af8e09672d25411973d88bc946cbf80e63124b59e7a1233d2b871576fa9b" {
		t.Fatal("signature no longer matches the Jellyfin plugin")
	}
}

func TestPlaybackBelongsToLearner(t *testing.T) {
	db := database(t)
	a := app(db)
	linkID, token := link(t, a, "Private server")
	clip := good()
	poster := strings.TrimSuffix(clip.MediaURL, ".mp4") + ".jpg"
	clip.PosterURL = &poster
	if status, _ := call(t, a, "POST", "/sync", token, payload(t, true, clip)); status != 200 {
		t.Fatalf("sync: %d", status)
	}
	var id int
	db.Raw("SELECT id FROM media_clips WHERE external_id = ?", clip.ExternalID).Scan(&id)
	path := "/clips/" + strconv.Itoa(id) + "/playback"
	if status, _ := call(t, a, "GET", path, "", "", "Account", "second"); status != 404 {
		t.Fatalf("another learner got playback: %d", status)
	}
	start := time.Now().Unix()
	status, data := call(t, a, "GET", path, "", "")
	if status != 200 || len(data) != 2 {
		t.Fatalf("playback: %d", status)
	}
	key := sha256.Sum256([]byte(token))
	for field, ext := range map[string]string{"url": ".mp4", "poster_url": ".jpg"} {
		raw, _ := data[field].(string)
		parsed, err := url.Parse(raw)
		if err != nil || strings.Contains(raw, token) {
			t.Fatalf("unsafe %s", field)
		}
		expires, err := strconv.ParseInt(parsed.Query().Get("expires"), 10, 64)
		if err != nil || expires < start+300 || expires > time.Now().Unix()+300 {
			t.Fatalf("wrong expiry for %s", field)
		}
		name := clip.ExternalID + ext
		if raw != signedURL(origin+"/jellyfin/Sorami/Clips/"+name, name, key[:], expires) {
			t.Fatalf("invalid signature for %s", field)
		}
	}
	if status, _ := call(t, a, "DELETE", "/links/"+strconv.Itoa(int(linkID)), "", ""); status != 200 {
		t.Fatalf("unlink: %d", status)
	}
	if status, _ := call(t, a, "GET", path, "", ""); status != 404 {
		t.Fatalf("issued playback after unlink: %d", status)
	}
}

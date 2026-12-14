package clips

import (
	"context"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v2"
)

// This transport simulates the YouTube Data API. It never contacts a provider.
type youtubeTransport func(req *http.Request) (*http.Response, error)

func (r youtubeTransport) RoundTrip(req *http.Request) (*http.Response, error) { return r(req) }

func TestYouTubeBrowse(t *testing.T) {
	const channel = "UC0123456789012345678901"
	const playlist = "PL01234567890123456789012345678901"
	calls := 0
	transport := youtubeTransport(func(req *http.Request) (*http.Response, error) {
		calls++
		if req.URL.Scheme != "https" || req.URL.Host != "youtube.googleapis.com" || req.Header.Get("X-Goog-Api-Key") != "fixture" || req.Header.Get("Authorization") != "" || strings.Contains(req.URL.String(), "fixture") {
			t.Fatal("unexpected provider request")
		}
		query := req.URL.Query()
		var body string
		switch req.URL.Path {
		case "/youtube/v3/search":
			if query.Get("type") != "playlist" || query.Get("q") != "anime & music" || query.Get("safeSearch") != "strict" {
				t.Fatal("search filters")
			}
			body = `{"items":[{"id":{"playlistId":"` + playlist + `"},"snippet":{"title":"A &amp; B","channelId":"` + channel + `"}}],"nextPageToken":"PAGE-02"}`
		case "/youtube/v3/channels":
			if query.Get("forHandle") != "@study" {
				t.Fatal("lost channel handle")
			}
			body = `{"items":[{"id":"` + channel + `"}]}`
		case "/youtube/v3/playlists":
			if query.Get("channelId") != channel || query.Get("pageToken") != "PAGE-02" {
				t.Fatal("lost channel ID or pagination")
			}
			body = `{"items":[{"id":"` + playlist + `","snippet":{"title":"A & B"}}]}`
		case "/youtube/v3/playlistItems":
			if query.Get("playlistId") != playlist {
				t.Fatal("lost playlist ID")
			}
			body = `{"items":[{"snippet":{"resourceId":{"videoId":"abcdefghijk"},"title":"One","videoOwnerChannelTitle":"Creator"}},{"snippet":{"resourceId":{"videoId":"12345678901"},"title":"Private"}},{"snippet":{"resourceId":{"videoId":"ABCDEFGHJKL"},"title":"Cannot embed"}},{"snippet":{"resourceId":{"videoId":"../unsafe"},"title":"Bad"}}]}`
		case "/youtube/v3/videos":
			if query.Get("id") != "abcdefghijk,12345678901,ABCDEFGHJKL" {
				t.Fatal("invalid IDs forwarded")
			}
			body = `{"items":[{"id":"abcdefghijk","status":{"privacyStatus":"public","embeddable":true}},{"id":"12345678901","status":{"privacyStatus":"private","embeddable":true}},{"id":"ABCDEFGHJKL","status":{"privacyStatus":"public","embeddable":false}}]}`
		default:
			t.Fatal("unexpected endpoint")
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(body))}, nil
	})
	client := youtubeClient{client: &http.Client{Transport: transport}, key: "fixture"}
	search, err := client.browse(context.Background(), youtubeQuery{Kind: "search", Value: "anime & music"})
	if err != nil || len(search.Items) != 1 || search.Items[0].Title != "A & B" || search.Items[0].ChannelID != channel || search.Next != "PAGE-02" {
		t.Fatalf("playlist search: %+v %v", search, err)
	}
	for _, value := range []string{"@study", channel} {
		results, err := client.browse(context.Background(), youtubeQuery{Kind: "channel", Value: value, Page: search.Next})
		if err != nil || len(results.Items) != 1 || results.Items[0].ID != playlist {
			t.Fatal("channel playlists unavailable")
		}
	}
	videos, err := client.browse(context.Background(), youtubeQuery{Kind: "playlist", Value: playlist})
	if err != nil || len(videos.Items) != 1 || videos.Items[0].ID != "abcdefghijk" || videos.Items[0].Channel != "Creator" || calls != 6 {
		t.Fatalf("playable videos: %+v %v", videos, err)
	}
}

func TestYouTubeRequiresLearnerAndValidatedInput(t *testing.T) {
	t.Setenv("YOUTUBE_API_KEY", "")
	app := fiber.New()
	h := New(nil)
	app.Post("/public", h.YouTube)
	app.Post("/signed", func(c *fiber.Ctx) error { c.Locals("user_id", int64(11)); return c.Next() }, h.YouTube)
	ok := `{"kind":"search","value":"anime"}`
	if status, _ := call(t, app, "POST", "/public", "", ok); status != 401 {
		t.Fatal("lookup allowed without login")
	}
	for _, bad := range []string{`{"kind":"channel","value":"@bad/other"}`, `{"kind":"search","value":"https://example.org"}`, `{"kind":"playlist","value":"../sensitive"}`, `{"kind":"search","value":"anime","page":"&extra"}`, `{"kind":"videos","value":"test"}`} {
		if status, _ := call(t, app, "POST", "/signed", "", bad); status != 400 {
			t.Fatalf("accepted %s", bad)
		}
	}
	if status, _ := call(t, app, "POST", "/signed", "", ok); status != 503 {
		t.Fatal("missing provider key must fail closed")
	}
}

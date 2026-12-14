package clips

import (
	"context"
	"encoding/json"
	"errors"
	"html"
	"io"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
)

var (
	channelID           = regexp.MustCompile(`^UC[A-Za-z0-9_-]{22}$`)
	channelHandle       = regexp.MustCompile(`^@[\p{L}\p{M}\p{N}_.-]{1,30}$`)
	playlistID          = regexp.MustCompile(`^[A-Za-z0-9_-]{10,80}$`)
	pageToken           = regexp.MustCompile(`^[A-Za-z0-9_=-]{0,512}$`)
	providerUnavailable = errors.New("YouTube lookup failed")
)

type youtubeQuery struct {
	Kind  string `json:"kind"`
	Value string `json:"value"`
	Page  string `json:"page"`
}

func (q youtubeQuery) valid() bool {
	if !pageToken.MatchString(q.Page) {
		return false
	}
	switch q.Kind {
	case "channel":
		return channelID.MatchString(q.Value) || channelHandle.MatchString(q.Value)
	case "playlist":
		return playlistID.MatchString(q.Value)
	case "search":
		_, err := text("search", q.Value, 100)
		return err == nil && !strings.Contains(q.Value, "://") && !strings.ContainsAny(q.Value, "\r\n\x00")
	}
	return false
}

type youtubeItem struct {
	ID        string `json:"id"`
	Title     string `json:"title"`
	Channel   string `json:"channel"`
	ChannelID string `json:"channel_id"`
}

type youtubePage struct {
	Items []youtubeItem `json:"items"`
	Next  string        `json:"next,omitempty"`
}

// YouTube uses an object for search IDs, a string for playlist and channel IDs,
// and a nested resource ID for each video in a playlist.
type youtubeFeed struct {
	Next  string `json:"nextPageToken"`
	Items []struct {
		ID      json.RawMessage
		Snippet struct {
			Title                  string
			ChannelTitle           string
			ChannelID              string
			VideoOwnerChannelTitle string
			VideoOwnerChannelID    string
			ResourceID             struct{ VideoID string }
		}
		Status struct {
			PrivacyStatus string
			Embeddable    bool
		}
	}
}

type youtubeClient struct {
	client *http.Client
	key    string
}

func (y youtubeClient) get(ctx context.Context, resource string, query url.Values) (youtubeFeed, error) {
	var feed youtubeFeed
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://youtube.googleapis.com/youtube/v3/"+resource+"?"+query.Encode(), nil)
	if err != nil {
		return feed, providerUnavailable
	}
	req.Header.Set("X-Goog-Api-Key", y.key)
	resp, err := y.client.Do(req)
	if err != nil {
		return feed, providerUnavailable
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK || json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&feed) != nil {
		return feed, providerUnavailable
	}
	return feed, nil
}

func (y youtubeClient) browse(ctx context.Context, q youtubeQuery) (youtubePage, error) {
	page := youtubePage{Items: []youtubeItem{}}
	params := url.Values{"part": {"snippet"}, "maxResults": {"12"}}
	if q.Page != "" {
		params.Set("pageToken", q.Page)
	}
	var resource string
	switch q.Kind {
	case "search":
		resource = "search"
		params.Set("type", "playlist")
		params.Set("q", q.Value)
		params.Set("relevanceLanguage", "ja")
		params.Set("safeSearch", "strict")
	case "playlist":
		resource = "playlistItems"
		params.Set("playlistId", q.Value)
	case "channel":
		channel := q.Value
		if channelHandle.MatchString(channel) {
			result, err := y.get(ctx, "channels", url.Values{"part": {"id"}, "forHandle": {channel}})
			if err != nil {
				return page, err
			}
			if len(result.Items) == 0 {
				return page, nil
			}
			if json.Unmarshal(result.Items[0].ID, &channel) != nil || !channelID.MatchString(channel) {
				return page, providerUnavailable
			}
		}
		resource = "playlists"
		params.Set("channelId", channel)
	default:
		return page, providerUnavailable
	}
	feed, err := y.get(ctx, resource, params)
	if err != nil {
		return page, err
	}
	if pageToken.MatchString(feed.Next) {
		page.Next = feed.Next
	}
	var ids []string
	for _, row := range feed.Items {
		s := row.Snippet
		item := youtubeItem{Title: s.Title, Channel: s.ChannelTitle, ChannelID: s.ChannelID}
		switch q.Kind {
		case "search":
			var id struct{ PlaylistID string }
			if json.Unmarshal(row.ID, &id) != nil {
				continue
			}
			item.ID = id.PlaylistID
			item.Title = html.UnescapeString(item.Title)
			item.Channel = html.UnescapeString(item.Channel)
		case "channel":
			if json.Unmarshal(row.ID, &item.ID) != nil {
				continue
			}
		case "playlist":
			item.ID = s.ResourceID.VideoID
			if !videoIDShape.MatchString(item.ID) {
				continue
			}
			if s.VideoOwnerChannelTitle != "" {
				item.Channel, item.ChannelID = s.VideoOwnerChannelTitle, s.VideoOwnerChannelID
			}
			ids = append(ids, item.ID)
		}
		if q.Kind != "playlist" && !playlistID.MatchString(item.ID) {
			continue
		}
		if !channelID.MatchString(item.ChannelID) {
			item.ChannelID = ""
		}
		if strings.TrimSpace(item.Title) != "" {
			page.Items = append(page.Items, item)
		}
	}
	if len(ids) > 0 {
		// Skip deleted, private, and non-embeddable videos. Keep playlist order.
		status, err := y.get(ctx, "videos", url.Values{"part": {"status"}, "id": {strings.Join(ids, ",")}})
		if err != nil {
			return page, err
		}
		playable := map[string]bool{}
		for _, video := range status.Items {
			var id string
			if json.Unmarshal(video.ID, &id) == nil && video.Status.Embeddable && video.Status.PrivacyStatus == "public" {
				playable[id] = true
			}
		}
		shown := page.Items[:0]
		for _, item := range page.Items {
			if playable[item.ID] {
				shown = append(shown, item)
			}
		}
		page.Items = shown
	}
	return page, nil
}

// YouTube looks up public metadata only. Never send a learner's credentials,
// saved moments, or private server address to YouTube.
func (h *Handler) YouTube(c *fiber.Ctx) error {
	c.Set(fiber.HeaderCacheControl, "private, no-store")
	if learner(c) <= 0 {
		return fail(c, 401, "User not authenticated")
	}
	var query youtubeQuery
	if len(c.Body()) > 4096 || c.BodyParser(&query) != nil || !query.valid() {
		return fail(c, 400, "Enter a playlist name, channel handle or YouTube playlist link.")
	}
	key := strings.TrimSpace(os.Getenv("YOUTUBE_API_KEY"))
	if key == "" {
		return fail(c, 503, "YouTube search is unavailable. You can still use a video link.")
	}
	ctx, cancel := context.WithTimeout(c.UserContext(), 8*time.Second)
	defer cancel()
	y := youtubeClient{key: key, client: &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}
	results, err := y.browse(ctx, query)
	if err != nil {
		return fail(c, 502, "Couldn’t load public YouTube results. Try again or use a video link.")
	}
	return c.JSON(results)
}

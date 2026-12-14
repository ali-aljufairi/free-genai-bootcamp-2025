// Package clips stores short clips that the Sorami plugin for Jellyfin cuts
// from a learner's own library, so the clip quiz can use them. Each learner
// links their media servers with their own tokens. Sorami keeps only the
// subtitle lines, timing and links; the clip files stay on that server.
package clips

import (
	"errors"
	"fmt"
	"net/url"
	"regexp"
	"strings"
	"unicode/utf8"
)

// MaxClipsPerSync bounds one sync request and the clips one link may keep. It
// keeps a full sync well under the API's 4 MB request limit.
const MaxClipsPerSync = 3000

var externalID = regexp.MustCompile(`^[a-f0-9]{16,64}$`)

// Clip is one clip as the home server sends it.
type Clip struct {
	Transcribed  bool    `json:"transcribed,omitempty"`
	ExternalID   string  `json:"external_id"`
	SourceItemID string  `json:"source_item_id"`
	Series       string  `json:"series"`
	Title        string  `json:"title"`
	Season       *int    `json:"season"`
	Episode      *int    `json:"episode"`
	StartMS      int     `json:"start_ms"`
	EndMS        int     `json:"end_ms"`
	Japanese     string  `json:"japanese"`
	English      *string `json:"english"`
	MediaURL     string  `json:"media_url"`
	PosterURL    *string `json:"poster_url"`
}

// Sync replaces the link's clips when Complete is true, and only adds or
// updates them otherwise. MediaOrigin is the https origin that serves the clip
// files, usually the learner's Jellyfin server.
type Sync struct {
	Source      string `json:"source"`
	Complete    bool   `json:"complete"`
	MediaOrigin string `json:"media_origin"`
	Clips       []Clip `json:"clips"`
}

func text(field, value string, limit int) (string, error) {
	value = strings.TrimSpace(value)
	if value == "" || !utf8.ValidString(value) || utf8.RuneCountInString(value) > limit || strings.ContainsAny(value, "<>") {
		return "", fmt.Errorf("%s must be plain text of 1 to %d characters", field, limit)
	}
	return value, nil
}

func optionalText(field string, value *string, limit int) (*string, error) {
	if value == nil || strings.TrimSpace(*value) == "" {
		return nil, nil
	}
	v, err := text(field, *value, limit)
	return &v, err
}

// Origin returns the clean https origin a sync names for its clip files.
func Origin(raw string) (string, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Scheme != "https" || u.Host == "" || u.User != nil || strings.Trim(u.Path, "/") != "" ||
		u.RawQuery != "" || u.Fragment != "" || len(u.Host) > 200 {
		return "", errors.New("media_origin must be an https origin such as https://jellyfin.example.net")
	}
	return "https://" + strings.ToLower(u.Host), nil
}

// mediaLink accepts only https links on the origin the sync names, so every
// stored link for a learner points at their own server.
func mediaLink(field, value, origin, filename string) (string, error) {
	u, err := url.Parse(value)
	if err != nil || len(value) > 2048 || u.Scheme != "https" || u.User != nil || strings.ContainsAny(value, "?#") ||
		"https://"+strings.ToLower(u.Host) != origin || !strings.HasSuffix(u.EscapedPath(), "/Sorami/Clips/"+filename) {
		return "", fmt.Errorf("%s must point to the matching file on the Jellyfin server", field)
	}
	return u.String(), nil
}

// Validate checks a sync request and returns its media origin and clean clips.
func (s Sync) Validate() (string, []Clip, error) {
	if s.Source != "jellyfin" {
		return "", nil, errors.New("source must be jellyfin")
	}
	origin, err := Origin(s.MediaOrigin)
	if err != nil {
		return "", nil, err
	}
	if len(s.Clips) > MaxClipsPerSync {
		return "", nil, fmt.Errorf("send at most %d clips at a time", MaxClipsPerSync)
	}
	seen := make(map[string]bool, len(s.Clips))
	out := make([]Clip, 0, len(s.Clips))
	for i, c := range s.Clips {
		var err error
		wrap := func(e error) error { return fmt.Errorf("clip %d: %w", i, e) }
		if !externalID.MatchString(c.ExternalID) || seen[c.ExternalID] {
			return "", nil, wrap(errors.New("external_id must be a unique lowercase hex id"))
		}
		seen[c.ExternalID] = true
		if c.SourceItemID, err = text("source_item_id", c.SourceItemID, 64); err != nil {
			return "", nil, wrap(err)
		}
		if c.Series, err = text("series", c.Series, 200); err != nil {
			return "", nil, wrap(err)
		}
		if c.Title, err = text("title", c.Title, 200); err != nil {
			return "", nil, wrap(err)
		}
		if c.Japanese, err = text("japanese", c.Japanese, 300); err != nil {
			return "", nil, wrap(err)
		}
		if c.English, err = optionalText("english", c.English, 500); err != nil {
			return "", nil, wrap(err)
		}
		if (c.Season != nil && *c.Season < 0) || (c.Episode != nil && *c.Episode < 0) {
			return "", nil, wrap(errors.New("season and episode must not be negative"))
		}
		if c.StartMS < 0 || c.EndMS <= c.StartMS || c.EndMS-c.StartMS > 30000 {
			return "", nil, wrap(errors.New("a clip must run between 1 millisecond and 30 seconds"))
		}
		if c.MediaURL, err = mediaLink("media_url", c.MediaURL, origin, c.ExternalID+".mp4"); err != nil {
			return "", nil, wrap(err)
		}
		if c.PosterURL != nil {
			poster, err := mediaLink("poster_url", *c.PosterURL, origin, c.ExternalID+".jpg")
			if err != nil {
				return "", nil, wrap(err)
			}
			c.PosterURL = &poster
		}
		out = append(out, c)
	}
	return origin, out, nil
}

package clips

import (
	"crypto/sha256"
	"errors"
	"fmt"
	"net/url"
	"os"
	"strings"
)

// Settings come from the environment. Sync stays off until all three are set.
//
//	MEDIA_CLIP_SYNC_TOKEN_FILE (or MEDIA_CLIP_SYNC_TOKEN): shared secret the home server sends
//	MEDIA_CLIP_SYNC_OWNER: Clerk user ID of the learner who owns the synced clips
//	MEDIA_CLIP_MEDIA_ORIGIN: https origin that serves the clip files
type Settings struct {
	token  [32]byte
	owner  string
	origin string
}

// SettingsFromEnv returns nil when clip sync is not configured.
func SettingsFromEnv() (*Settings, error) {
	secret := os.Getenv("MEDIA_CLIP_SYNC_TOKEN")
	if path := os.Getenv("MEDIA_CLIP_SYNC_TOKEN_FILE"); path != "" {
		raw, err := os.ReadFile(path)
		if err != nil {
			return nil, fmt.Errorf("read MEDIA_CLIP_SYNC_TOKEN_FILE: %w", err)
		}
		secret = string(raw)
	}
	secret = strings.TrimSpace(secret)
	owner := strings.TrimSpace(os.Getenv("MEDIA_CLIP_SYNC_OWNER"))
	rawOrigin := strings.TrimSpace(os.Getenv("MEDIA_CLIP_MEDIA_ORIGIN"))
	if secret == "" && owner == "" && rawOrigin == "" {
		return nil, nil
	}
	if len(secret) < 32 || owner == "" || rawOrigin == "" {
		return nil, errors.New("clip sync needs a token of at least 32 characters, MEDIA_CLIP_SYNC_OWNER and MEDIA_CLIP_MEDIA_ORIGIN")
	}
	u, err := url.Parse(rawOrigin)
	if err != nil || u.Scheme != "https" || u.Host == "" || strings.Trim(u.Path, "/") != "" || u.RawQuery != "" || u.User != nil {
		return nil, errors.New("MEDIA_CLIP_MEDIA_ORIGIN must be an https origin such as https://clips.example.net")
	}
	return &Settings{token: sha256.Sum256([]byte(secret)), owner: owner, origin: "https://" + u.Host}, nil
}

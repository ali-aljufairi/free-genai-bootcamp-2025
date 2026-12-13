package clips

import (
	"crypto/sha256"
	"strings"
	"testing"
)

const origin = "https://clips.example.test"

func good() Clip {
	english := "There is only one truth!"
	return Clip{
		ExternalID: "0123456789abcdef", SourceItemID: "item1", Series: "Detective Conan", Title: "Kid vs. Hakuba",
		StartMS: 1000, EndMS: 3500, Japanese: " 真実はいつもひとつ！ ", English: &english,
		MediaURL: origin + "/clips/0123456789abcdef.mp4",
	}
}

func TestValidateCleansGoodClip(t *testing.T) {
	poster := origin + "/clips/0123456789abcdef.jpg"
	c := good()
	c.PosterURL = &poster
	out, err := Sync{Source: "jellyfin", Clips: []Clip{c}}.Validate(origin)
	if err != nil {
		t.Fatal(err)
	}
	if out[0].Japanese != "真実はいつもひとつ！" || *out[0].PosterURL != poster {
		t.Fatalf("unexpected clean clip %+v", out[0])
	}
	blank := "  "
	c.English = &blank
	out, err = Sync{Source: "jellyfin", Clips: []Clip{c}}.Validate(origin)
	if err != nil || out[0].English != nil {
		t.Fatalf("blank English should be dropped: %+v %v", out, err)
	}
}

func TestValidateRejects(t *testing.T) {
	cases := map[string]func(*Clip){
		"bad id":          func(c *Clip) { c.ExternalID = "../../etc" },
		"upper id":        func(c *Clip) { c.ExternalID = "0123456789ABCDEF" },
		"no line":         func(c *Clip) { c.Japanese = " " },
		"markup":          func(c *Clip) { c.Japanese = "<i>真実</i>" },
		"long line":       func(c *Clip) { c.Japanese = strings.Repeat("あ", 301) },
		"backwards":       func(c *Clip) { c.EndMS = c.StartMS },
		"too long":        func(c *Clip) { c.EndMS = c.StartMS + 30001 },
		"negative":        func(c *Clip) { c.StartMS = -1 },
		"http":            func(c *Clip) { c.MediaURL = "http://clips.example.test/a.mp4" },
		"other host":      func(c *Clip) { c.MediaURL = "https://evil.example.test/a.mp4" },
		"look-alike host": func(c *Clip) { c.MediaURL = "https://clips.example.test.evil.test/a.mp4" },
		"userinfo":        func(c *Clip) { c.MediaURL = "https://user@clips.example.test/a.mp4" },
		"bad poster": func(c *Clip) {
			p := "javascript:alert(1)"
			c.PosterURL = &p
		},
		"negative episode": func(c *Clip) {
			e := -1
			c.Episode = &e
		},
	}
	for name, change := range cases {
		c := good()
		change(&c)
		if _, err := (Sync{Source: "jellyfin", Clips: []Clip{c}}).Validate(origin); err == nil {
			t.Errorf("%s: expected rejection", name)
		}
	}
	if _, err := (Sync{Source: "plex", Clips: []Clip{good()}}).Validate(origin); err == nil {
		t.Error("unknown source accepted")
	}
	if _, err := (Sync{Source: "jellyfin", Clips: []Clip{good(), good()}}).Validate(origin); err == nil {
		t.Error("duplicate ids accepted")
	}
	if _, err := (Sync{Source: "jellyfin", Clips: make([]Clip, MaxClipsPerSync+1)}).Validate(origin); err == nil {
		t.Error("oversized sync accepted")
	}
}

func TestTokenMatches(t *testing.T) {
	want := sha256.Sum256([]byte("a-very-long-shared-secret-for-tests-only"))
	if !tokenMatches("Bearer a-very-long-shared-secret-for-tests-only", want) {
		t.Fatal("valid token rejected")
	}
	for _, header := range []string{"", "Bearer ", "a-very-long-shared-secret-for-tests-only", "Bearer wrong", "bearer a-very-long-shared-secret-for-tests-only"} {
		if tokenMatches(header, want) {
			t.Fatalf("accepted %q", header)
		}
	}
}

func TestSettingsFromEnv(t *testing.T) {
	t.Setenv("MEDIA_CLIP_SYNC_TOKEN", "")
	t.Setenv("MEDIA_CLIP_SYNC_TOKEN_FILE", "")
	t.Setenv("MEDIA_CLIP_SYNC_OWNER", "")
	t.Setenv("MEDIA_CLIP_MEDIA_ORIGIN", "")
	if s, err := SettingsFromEnv(); s != nil || err != nil {
		t.Fatalf("unset settings should turn sync off: %v %v", s, err)
	}
	t.Setenv("MEDIA_CLIP_SYNC_TOKEN", "short")
	t.Setenv("MEDIA_CLIP_SYNC_OWNER", "user_test")
	t.Setenv("MEDIA_CLIP_MEDIA_ORIGIN", origin)
	if _, err := SettingsFromEnv(); err == nil {
		t.Fatal("short token accepted")
	}
	t.Setenv("MEDIA_CLIP_SYNC_TOKEN", "a-very-long-shared-secret-for-tests-only")
	for _, bad := range []string{"http://clips.example.test", "https://clips.example.test/path", "clips.example.test"} {
		t.Setenv("MEDIA_CLIP_MEDIA_ORIGIN", bad)
		if _, err := SettingsFromEnv(); err == nil {
			t.Fatalf("accepted origin %q", bad)
		}
	}
	t.Setenv("MEDIA_CLIP_MEDIA_ORIGIN", origin+"/")
	s, err := SettingsFromEnv()
	if err != nil || s.origin != origin || s.owner != "user_test" {
		t.Fatalf("unexpected settings %+v %v", s, err)
	}
}

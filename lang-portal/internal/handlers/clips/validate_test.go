package clips

import (
	"strings"
	"testing"
)

const origin = "https://clips.example.test"

func good() Clip {
	english := "There is only one truth!"
	return Clip{
		ExternalID: "0123456789abcdef", SourceItemID: "item1", Series: "Detective Conan", Title: "Kid vs. Hakuba",
		StartMS: 1000, EndMS: 3500, Japanese: " 真実はいつもひとつ！ ", English: &english,
		MediaURL: origin + "/jellyfin/Sorami/Clips/0123456789abcdef.mp4",
	}
}

func TestValidateCleansGoodClip(t *testing.T) {
	poster := origin + "/jellyfin/Sorami/Clips/0123456789abcdef.jpg"
	c := good()
	c.PosterURL = &poster
	got, out, err := Sync{Source: "jellyfin", MediaOrigin: origin + "/", Clips: []Clip{c}}.Validate()
	if err != nil || got != origin {
		t.Fatal(got, err)
	}
	if out[0].Japanese != "真実はいつもひとつ！" || *out[0].PosterURL != poster {
		t.Fatalf("unexpected clean clip %+v", out[0])
	}
	blank := "  "
	c.English = &blank
	_, out, err = Sync{Source: "jellyfin", MediaOrigin: origin, Clips: []Clip{c}}.Validate()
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
		"query":       func(c *Clip) { c.MediaURL += "?token=never" },
		"fragment":    func(c *Clip) { c.MediaURL += "#ignore" },
		"wrong file":  func(c *Clip) { c.MediaURL = origin + "/Sorami/Clips/abcdef0123456789.mp4" },
		"other route": func(c *Clip) { c.MediaURL = origin + "/videos/" + c.ExternalID + ".mp4" },
		"negative episode": func(c *Clip) {
			e := -1
			c.Episode = &e
		},
	}
	for name, change := range cases {
		c := good()
		change(&c)
		if _, _, err := (Sync{Source: "jellyfin", MediaOrigin: origin, Clips: []Clip{c}}).Validate(); err == nil {
			t.Errorf("%s: expected rejection", name)
		}
	}
	if _, _, err := (Sync{Source: "plex", MediaOrigin: origin, Clips: []Clip{good()}}).Validate(); err == nil {
		t.Error("unknown source accepted")
	}
	if _, _, err := (Sync{Source: "jellyfin", MediaOrigin: origin, Clips: []Clip{good(), good()}}).Validate(); err == nil {
		t.Error("duplicate ids accepted")
	}
	if _, _, err := (Sync{Source: "jellyfin", MediaOrigin: origin, Clips: make([]Clip, MaxClipsPerSync+1)}).Validate(); err == nil {
		t.Error("oversized sync accepted")
	}
}

func TestValidateMediaOrigin(t *testing.T) {
	for _, bad := range []string{"", "http://clips.example.test", "https://clips.example.test/path",
		"clips.example.test", "https://user@clips.example.test", "https://clips.example.test?x=1"} {
		if _, _, err := (Sync{Source: "jellyfin", MediaOrigin: bad, Clips: []Clip{good()}}).Validate(); err == nil {
			t.Errorf("accepted origin %q", bad)
		}
	}
	// Clips must live on the origin the sync names.
	c := good()
	c.MediaURL = "https://other.example.test/jellyfin/Sorami/Clips/0123456789abcdef.mp4"
	if _, _, err := (Sync{Source: "jellyfin", MediaOrigin: origin, Clips: []Clip{c}}).Validate(); err == nil {
		t.Error("accepted a clip on another origin")
	}
	got, _, err := (Sync{Source: "jellyfin", MediaOrigin: "https://Clips.Example.Test", Clips: []Clip{good()}}).Validate()
	if err != nil || got != origin {
		t.Fatalf("origin case should not matter: %q %v", got, err)
	}
}

func TestTokens(t *testing.T) {
	token, digest, err := newToken()
	if err != nil || !strings.HasPrefix(token, "smc_") || len(digest) != 32 {
		t.Fatalf("bad token %q %v", token, err)
	}
	other, _, _ := newToken()
	if other == token {
		t.Fatal("tokens repeat")
	}
	got, ok := tokenDigest("Bearer " + token)
	if !ok || string(got) != string(digest) {
		t.Fatal("valid token rejected")
	}
	for _, header := range []string{"", "Bearer ", token, "bearer " + token, "Bearer " + token + "x", "Bearer smc_short"} {
		if _, ok := tokenDigest(header); ok {
			t.Fatalf("accepted %q", header)
		}
	}
}

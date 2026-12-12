package trial

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base32"
	"errors"
	"strings"
)

var (
	codeEncoding = base32.NewEncoding("23456789ABCDEFGHJKLMNPQRSTUVWXYZ").WithPadding(base32.NoPadding)
	errInvalid   = errors.New("invalid or unavailable trial code")
)

func GenerateCode() string {
	var entropy [20]byte
	rand.Read(entropy[:])
	raw := codeEncoding.EncodeToString(entropy[:])
	var groups [8]string
	for i := range groups {
		groups[i] = raw[4*i : 4*i+4]
	}
	return strings.Join(groups[:], "-")
}

func CodeHash(code string) ([]byte, error) {
	code = strings.TrimSpace(code)
	if len(code) == 39 {
		parts := strings.Split(code, "-")
		for _, group := range parts {
			if len(group) != 4 {
				return nil, errInvalid
			}
		}
		code = strings.Join(parts, "")
	}
	if len(code) != 32 {
		return nil, errInvalid
	}
	code = strings.ToUpper(code)
	if raw, err := codeEncoding.DecodeString(code); err != nil || len(raw) != 20 {
		return nil, errInvalid
	}
	sum := sha256.Sum256([]byte(code))
	return sum[:], nil
}

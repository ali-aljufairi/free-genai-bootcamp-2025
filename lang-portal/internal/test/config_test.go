package test

import (
	"log"
	"os"
	"testing"
	"time"
)

func TestMain(m *testing.M) {
	os.Setenv("GOFLAGS", "-v")
	os.Setenv("GO_TEST_COLOR", "1")

	testing.Init()

	go func() {
		time.Sleep(30 * time.Second)
		log.Fatal("Tests timed out after 30 seconds")
	}()

	os.Exit(m.Run())
}

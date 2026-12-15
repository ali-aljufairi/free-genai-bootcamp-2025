package main

import (
	"bytes"
	"context"
	"errors"
	"log"
	"os"
	"strings"
	"testing"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func TestDatabaseDiagnosticsOmitQueryAndDriverDetails(t *testing.T) {
	var out bytes.Buffer
	previous := log.Writer()
	log.SetOutput(&out)
	t.Cleanup(func() { log.SetOutput(previous) })
	trace := poolLogger{Interface: logger.Discard}
	trace.Trace(context.Background(), time.Now().Add(-time.Second), func() (string, int64) {
		t.Fatal("diagnostics requested SQL")
		return "", 0
	}, errors.New("private driver message"))
	if got := out.String(); !strings.Contains(got, "failed=true") || !strings.Contains(got, "pool_test.go:") || strings.Contains(got, "private") {
		t.Fatalf("unexpected diagnostic %q", got)
	}
}

func TestDatabasePoolSettingsUseConfiguredBounds(t *testing.T) {
	env := map[string]string{
		"DB_MIN_CONNECTIONS":    "5",
		"DB_MAX_CONNECTIONS":    "20",
		"DB_CONNECTION_TIMEOUT": "30",
	}
	settings, err := databasePoolSettings(func(key string) string { return env[key] })
	if err != nil {
		t.Fatal(err)
	}
	if settings.MinConnections != 5 || settings.MaxConnections != 20 || settings.ConnectionTimeout != 30*time.Second {
		t.Fatalf("unexpected pool settings: %+v", settings)
	}
	env["DB_MIN_CONNECTIONS"] = "21"
	if _, err := databasePoolSettings(func(key string) string { return env[key] }); err == nil {
		t.Fatal("accepted minimum larger than maximum")
	}
}

func TestWarmDatabasePoolKeepsConnectionsReusable(t *testing.T) {
	var dialect gorm.Dialector = sqlite.Open(":memory:")
	if dsn := os.Getenv("SORAMI_TEST_DSN"); dsn != "" {
		dialect = postgres.Open(dsn)
	}
	db, err := gorm.Open(dialect, &gorm.Config{Logger: logger.Discard})
	if err != nil {
		t.Fatal(err)
	}
	sqlDB, err := configureDatabasePool(db, databasePoolConfig{
		MinConnections: 5, MaxConnections: 10, ConnectionTimeout: time.Second,
	})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = sqlDB.Close() })
	if err := warmDatabasePool(context.Background(), sqlDB, databasePoolConfig{
		MinConnections: 5, MaxConnections: 10, ConnectionTimeout: time.Second,
	}); err != nil {
		t.Fatal(err)
	}
	warmed := sqlDB.Stats()
	if warmed.OpenConnections != 7 || warmed.Idle != 7 || warmed.MaxOpenConnections != 10 {
		t.Fatalf("pool not prepared for parallel reads: %+v", warmed)
	}
	for range 3 {
		if err := sqlDB.Ping(); err != nil {
			t.Fatal(err)
		}
	}
	reused := sqlDB.Stats()
	if reused.OpenConnections != warmed.OpenConnections || reused.MaxIdleClosed != 0 {
		t.Fatalf("database connections were discarded instead of reused: before=%+v after=%+v", warmed, reused)
	}
}

func TestWarmDatabasePoolIsBoundedByTimeoutAndRecovers(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	sqlDB, err := configureDatabasePool(db, databasePoolConfig{
		MinConnections: 1, MaxConnections: 1, ConnectionTimeout: time.Second,
	})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = sqlDB.Close() })
	held, err := sqlDB.Conn(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if err := warmDatabasePool(context.Background(), sqlDB, databasePoolConfig{
		MinConnections: 1, MaxConnections: 1, ConnectionTimeout: 20 * time.Millisecond,
	}); err == nil {
		t.Fatal("warm-up unexpectedly passed while the only connection was held")
	}
	if err := held.Close(); err != nil {
		t.Fatal(err)
	}
	if err := warmDatabasePool(context.Background(), sqlDB, databasePoolConfig{
		MinConnections: 1, MaxConnections: 1, ConnectionTimeout: time.Second,
	}); err != nil {
		t.Fatalf("warm-up did not recover after timeout: %v", err)
	}
	if err := sqlDB.Ping(); err != nil {
		t.Fatalf("pool unusable after warm-up: %v", err)
	}
}

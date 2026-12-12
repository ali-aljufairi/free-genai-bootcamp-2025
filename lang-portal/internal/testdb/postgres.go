package testdb

import (
	"os"
	"testing"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func Open(t *testing.T, fixture string) *gorm.DB {
	t.Helper()
	dsn := os.Getenv("SORAMI_TEST_DSN")
	if dsn == "" {
		t.Skip("run scripts/test-portal.sh for disposable PostgreSQL tests")
	}
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal("cannot open the PostgreSQL test database")
	}
	pool, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { pool.Close() })
	pool.SetMaxOpenConns(1)
	if err := db.Exec("SET search_path = pg_temp, pg_catalog; " + fixture).Error; err != nil {
		t.Fatal(err)
	}
	return db
}

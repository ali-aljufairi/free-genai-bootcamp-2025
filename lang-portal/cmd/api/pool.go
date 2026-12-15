package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log"
	"path/filepath"
	"strconv"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/logger"
	"gorm.io/gorm/utils"
)

type databasePoolConfig struct {
	MinConnections    int
	MaxConnections    int
	ConnectionTimeout time.Duration
}

// Keep one connection available for each of the parallel dashboard reads.
func (c databasePoolConfig) idleConnections() int {
	return min(c.MaxConnections, max(7, c.MinConnections))
}

type poolLogger struct{ logger.Interface }

// Record slow queries and failures without logging SQL, parameters or error details.
func (poolLogger) Trace(_ context.Context, start time.Time, _ func() (string, int64), err error) {
	elapsed := time.Since(start)
	failed := err != nil && !errors.Is(err, gorm.ErrRecordNotFound)
	if failed || elapsed >= 200*time.Millisecond {
		frame := utils.CallerFrame()
		log.Printf("database query source=%s:%d elapsed_ms=%d failed=%t", filepath.Base(frame.File), frame.Line, elapsed.Milliseconds(), failed)
	}
}

func databasePoolSettings(getenv func(string) string) (databasePoolConfig, error) {
	config := databasePoolConfig{MinConnections: 5, MaxConnections: 20, ConnectionTimeout: 30 * time.Second}
	for _, setting := range []struct {
		name   string
		target *int
	}{{"DB_MIN_CONNECTIONS", &config.MinConnections}, {"DB_MAX_CONNECTIONS", &config.MaxConnections}} {
		if raw := getenv(setting.name); raw != "" {
			value, err := strconv.Atoi(raw)
			if err != nil || value < 1 {
				return databasePoolConfig{}, fmt.Errorf("%s must be a positive integer", setting.name)
			}
			*setting.target = value
		}
	}
	if raw := getenv("DB_CONNECTION_TIMEOUT"); raw != "" {
		seconds, err := strconv.ParseInt(raw, 10, 32)
		if err != nil || seconds < 1 {
			return databasePoolConfig{}, fmt.Errorf("DB_CONNECTION_TIMEOUT must be a positive number of seconds")
		}
		config.ConnectionTimeout = time.Duration(seconds) * time.Second
	}
	if config.MinConnections > config.MaxConnections {
		return databasePoolConfig{}, fmt.Errorf("DB_MIN_CONNECTIONS cannot exceed DB_MAX_CONNECTIONS")
	}
	return config, nil
}

func configureDatabasePool(db *gorm.DB, config databasePoolConfig) (*sql.DB, error) {
	conn, err := db.DB()
	if err != nil {
		return nil, err
	}
	conn.SetMaxOpenConns(config.MaxConnections)
	conn.SetMaxIdleConns(config.idleConnections())
	return conn, nil
}

func warmDatabasePool(ctx context.Context, db *sql.DB, config databasePoolConfig) error {
	target := config.idleConnections()
	warmCtx, cancel := context.WithTimeout(ctx, min(config.ConnectionTimeout, 3*time.Second))
	defer cancel()
	var connections []*sql.Conn
	defer func() {
		for _, conn := range connections {
			_ = conn.Close()
		}
	}()
	for range target {
		conn, err := db.Conn(warmCtx)
		if err != nil {
			return err
		}
		connections = append(connections, conn)
	}
	return nil
}

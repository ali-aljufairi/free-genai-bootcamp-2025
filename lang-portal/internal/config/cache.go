package config

import (
	"context"
	"log"
	"os"
	"strconv"
	"time"

	"github.com/redis/go-redis/v9"
)

var cacheClient *redis.Client

func InitCache() {
	host := os.Getenv("VALKEY_HOST")
	if host == "" {
		log.Print("Valkey disabled: VALKEY_HOST is empty")
		return
	}

	port := os.Getenv("VALKEY_PORT")
	if port == "" {
		port = "6379"
		log.Printf("Valkey cache: VALKEY_PORT not set, using default port 6379")
	}

	dbStr := os.Getenv("VALKEY_DB")
	db := 0
	if dbStr != "" {
		if v, err := strconv.Atoi(dbStr); err == nil && v >= 0 {
			db = v
		} else {
			log.Printf("Valkey: invalid VALKEY_DB value '%s', using default db=0", dbStr)
		}
	}

	addr := host + ":" + port
	log.Printf("Valkey cache: Attempting to connect to %s (db=%d)...", addr, db)

	client := redis.NewClient(&redis.Options{
		Addr:         addr,
		DB:           db,
		ReadTimeout:  500 * time.Millisecond,
		WriteTimeout: 500 * time.Millisecond,
	})

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	if err := client.Ping(ctx).Err(); err != nil {
		log.Printf("Valkey unavailable at %s: %v", addr, err)
		_ = client.Close()
		return
	}
	cacheClient = client
}

func GetCacheClient() *redis.Client {
	return cacheClient
}

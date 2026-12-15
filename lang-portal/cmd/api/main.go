package main

import (
	"context"
	"fmt"
	"lang-portal/internal/config"
	"lang-portal/internal/handlers/furigana"
	"lang-portal/internal/server"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/joho/godotenv"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

func run() error {
	if err := godotenv.Load(); err != nil {
		log.Printf("Warning: .env file not found")
	}

	if err := config.InitSentry(); err != nil {
		log.Printf("Failed to initialize Sentry: %v", err)
	}
	defer config.FlushSentry()

	config.InitCache()

	dbHost := os.Getenv("DB_HOST")
	dbPort := os.Getenv("DB_PORT")
	dbUser := os.Getenv("DB_USER")
	dbPassword := os.Getenv("DB_PASSWORD")
	dbName := os.Getenv("DB_NAME")

	if dbHost == "" || dbUser == "" || dbName == "" {
		return fmt.Errorf("database configuration missing: DB_HOST, DB_USER, and DB_NAME are required")
	}

	if dbPort == "" {
		dbPort = "5432"
	}
	poolConfig, err := databasePoolSettings(os.Getenv)
	if err != nil {
		return err
	}

	dsn := fmt.Sprintf("host=%s port=%s user=%s password=%s dbname=%s sslmode=disable connect_timeout=%d",
		dbHost, dbPort, dbUser, dbPassword, dbName, int(poolConfig.ConnectionTimeout.Seconds()))
	postgresDB, err := gorm.Open(postgres.Open(dsn), &gorm.Config{Logger: poolLogger{Interface: logger.Discard}})
	if err != nil {
		return fmt.Errorf("failed to connect to PostgreSQL database: %w", err)
	}
	sqlDB, err := configureDatabasePool(postgresDB, poolConfig)
	if err != nil {
		return fmt.Errorf("configure PostgreSQL connection pool: %w", err)
	}
	defer sqlDB.Close()
	if err := warmDatabasePool(context.Background(), sqlDB, poolConfig); err != nil {
		log.Printf("The API will open the remaining database connections on demand")
	}
	log.Printf("Connected to PostgreSQL database")

	if err := furigana.WarmUp(); err != nil {
		log.Print("Furigana dictionary unavailable, continuing without readings")
	}

	fiberServer, err := server.NewFiberServer(postgresDB)
	if err != nil {
		return fmt.Errorf("failed to create server: %w", err)
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	return serve(ctx, fiberServer, port)
}

func serve(ctx context.Context, api *server.FiberServer, port string) error {
	stopped := make(chan error, 1)
	go func() { stopped <- api.Start(port) }()
	select {
	case err := <-stopped:
		if err != nil {
			return fmt.Errorf("listen on port %s: %w", port, err)
		}
		return nil
	case <-ctx.Done():
		return api.App.ShutdownWithTimeout(5 * time.Second)
	}
}

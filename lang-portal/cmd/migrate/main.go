package main

import (
	"context"
	"database/sql"
	"flag"
	"fmt"
	"lang-portal/internal/config"
	"log"
	"os"

	_ "github.com/lib/pq"
	"github.com/pressly/goose/v3"
)

var (
	flags   = flag.NewFlagSet("migrate", flag.ExitOnError)
	dir     = flags.String("dir", "internal/database/migrations", "directory with migration files")
	verbose = flags.Bool("v", false, "enable verbose mode")
	envFile = flags.String("env", ".env", "Path to .env file")
)

func main() {
	flags.Parse(os.Args[1:])
	args := flags.Args()

	if len(args) < 1 {
		flags.Usage()
		log.Fatal("Usage: migrate [command] [args...]")
		return
	}

	if err := config.LoadEnvFile(*envFile); err != nil {
		log.Printf("Warning: Could not load .env file: %v", err)
	}

	command := args[0]

	dbString := os.Getenv("DATABASE_URL")
	if dbString == "" {
		dbHost := os.Getenv("DB_HOST")
		dbPort := os.Getenv("DB_PORT")
		dbUser := os.Getenv("DB_USER")
		dbPassword := os.Getenv("DB_PASSWORD")
		dbName := os.Getenv("DB_NAME")

		if dbHost == "" || dbUser == "" || dbName == "" {
			log.Fatal("Either DATABASE_URL or DB_HOST/DB_USER/DB_NAME environment variables are required")
		}

		if dbPort == "" {
			dbPort = "5432"
		}

		dbString = fmt.Sprintf("host=%s port=%s user=%s password=%s dbname=%s sslmode=disable",
			dbHost, dbPort, dbUser, dbPassword, dbName)
		log.Printf("Constructed database connection from DB_* variables")
	} else {
		log.Printf("Using DATABASE_URL for database connection")
	}

	db, err := sql.Open("postgres", dbString)
	if err != nil {
		log.Fatalf("failed to open database: %v", err)
	}
	defer db.Close()

	if err := db.Ping(); err != nil {
		log.Fatalf("failed to ping database: %v", err)
	}

	if *verbose {
		goose.SetVerbose(true)
	}

	if err := goose.RunContext(context.Background(), command, db, *dir, args[1:]...); err != nil {
		log.Fatalf("migrate %v: %v", command, err)
	}
}

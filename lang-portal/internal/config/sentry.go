package config

import (
	"log"
	"os"
	"time"

	"github.com/getsentry/sentry-go"
)

func InitSentry() error {
	dsn := os.Getenv("SENTRY_DSN")
	if dsn == "" {
		log.Printf("Warning: SENTRY_DSN not set, Sentry will not be initialized")
		return nil
	}

	environment := os.Getenv("APP_ENV")
	if environment == "" {
		environment = "development"
	}

	enableInDev := os.Getenv("SENTRY_ENABLE_IN_DEV")
	if environment == "development" && enableInDev != "true" && enableInDev != "false" {
		log.Printf("Sentry enabled in development environment (set SENTRY_ENABLE_IN_DEV=false to disable)")
	} else if environment == "development" && enableInDev == "false" {
		log.Printf("Sentry disabled in development environment")
		return nil
	}

	debug := environment == "development"

	err := sentry.Init(sentry.ClientOptions{
		Dsn:              dsn,
		Environment:      environment,
		Debug:            debug,
		EnableTracing:    true,
		TracesSampleRate: getTracesSampleRate(environment),
		ServerName:       getServerName(),
		Release:          os.Getenv("APP_VERSION"),
		BeforeSend: func(event *sentry.Event, hint *sentry.EventHint) *sentry.Event {
			if event.Request != nil && event.Request.URL == "/health" {
				return nil
			}
			return event
		},
	})

	if err != nil {
		return err
	}

	log.Printf("Sentry initialized successfully for environment: %s (debug: %v)", environment, debug)
	return nil
}

func FlushSentry() {
	sentry.Flush(2 * time.Second)
}

func getTracesSampleRate(environment string) float64 {
	switch environment {
	case "production", "prod":
		return 0.1
	case "staging":
		return 0.5
	case "development", "dev":
		return 1.0
	default:
		return 1.0
	}
}

func getServerName() string {
	if serverName := os.Getenv("SERVER_NAME"); serverName != "" {
		return serverName
	}
	if hostname, err := os.Hostname(); err == nil {
		return hostname
	}
	return "lang-portal-backend"
}

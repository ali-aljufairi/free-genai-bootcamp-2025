package server

import (
	"fmt"
	"log"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type FiberServer struct {
	App        *fiber.App
	postgresDB *gorm.DB
}

func NewFiberServer(postgresDB *gorm.DB) (*FiberServer, error) {
	if postgresDB == nil {
		return nil, fmt.Errorf("PostgreSQL database connection is required")
	}

	auth, err := newClerkAuth(postgresDB)
	if err != nil {
		return nil, fmt.Errorf("initialize Clerk authentication: %w", err)
	}

	server := &FiberServer{
		App: fiber.New(fiber.Config{
			DisableStartupMessage: false,
		}),
		postgresDB: postgresDB,
	}

	server.App.Hooks().OnShutdown(func() error {
		auth.jwks.EndBackground()
		return nil
	})
	server.registerFiberRoutes(auth)
	return server, nil
}

func (s *FiberServer) Start(port string) error {
	log.Printf("Server is starting on port %s", port)
	return s.App.Listen(fmt.Sprintf(":%s", port))
}

func (s *FiberServer) Health() map[string]interface{} {
	sqlDB, err := s.postgresDB.DB()
	postgresStatus := "connected"
	if err != nil {
		postgresStatus = "error"
	} else if err := sqlDB.Ping(); err != nil {
		postgresStatus = "disconnected"
	}

	return map[string]interface{}{
		"status":   "healthy",
		"postgres": postgresStatus,
	}
}

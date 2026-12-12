package main

import (
	"context"
	"errors"
	"net"
	"strconv"
	"syscall"
	"testing"
	"time"

	"lang-portal/internal/server"

	"github.com/gofiber/fiber/v2"
)

func TestOccupiedPort(t *testing.T) {
	listener, err := net.Listen("tcp4", ":0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	port := strconv.Itoa(listener.Addr().(*net.TCPAddr).Port)
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	api := &server.FiberServer{App: fiber.New()}
	if err := serve(ctx, api, port); !errors.Is(err, syscall.EADDRINUSE) {
		t.Fatalf("expected address in use, got %v", err)
	}
	conn, err := net.DialTimeout("tcp4", "127.0.0.1:"+port, time.Second)
	if err != nil {
		t.Fatal(err)
	}
	conn.Close()
}

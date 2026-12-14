package server

import (
	"context"
	"fmt"
	"net/http"
	"time"

	"github.com/getsentry/sentry-go"
	"github.com/gofiber/fiber/v2"
)

func SentryMiddleware() fiber.Handler {
	return func(c *fiber.Ctx) error {
		hub := sentry.CurrentHub().Clone()

		req, _ := http.NewRequest(c.Method(), c.OriginalURL(), nil)
		for k, v := range c.GetReqHeaders() {
			if len(v) > 0 {
				req.Header.Set(k, v[0])
			}
		}

		hub.Scope().SetRequest(req)

		if userID := c.Locals("user_id"); userID != nil {
			hub.Scope().SetUser(sentry.User{
				ID: fmt.Sprintf("%v", userID),
			})
		}

		if clerkUserID := c.Locals("clerk_user_id"); clerkUserID != nil {
			hub.Scope().SetTag("clerk_user_id", fmt.Sprintf("%v", clerkUserID))
		}

		hub.Scope().SetTag("route", c.Route().Path)
		hub.Scope().SetTag("method", c.Method())
		hub.Scope().SetContext("request", map[string]interface{}{
			"url":        c.OriginalURL(),
			"method":     c.Method(),
			"user_agent": c.Get("User-Agent"),
			"ip":         c.IP(),
		})

		transactionName := fmt.Sprintf("%s %s", c.Method(), c.Route().Path)
		transaction := sentry.StartTransaction(context.Background(), transactionName)
		transaction.SetTag("http.method", c.Method())
		transaction.SetTag("http.route", c.Route().Path)
		defer transaction.Finish()

		defer func() {
			if r := recover(); r != nil {
				hub.Recover(r)
				hub.Flush(2 * time.Second)

				panic(r)
			}
		}()

		err := c.Next()

		if err != nil {
			hub.CaptureException(err)
		}

		transaction.SetTag("http.status_code", fmt.Sprintf("%d", c.Response().StatusCode()))

		return err
	}
}

package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"

	"lang-portal/internal/database/models"

	"github.com/MicahParks/keyfunc/v2"
	"github.com/gofiber/fiber/v2"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/sync/singleflight"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type ClerkUser struct {
	ID                    string `json:"id"`
	PrimaryEmailAddressID string `json:"primary_email_address_id"`
	EmailAddresses        []struct {
		EmailAddress string `json:"email_address"`
		ID           string `json:"id"`
	} `json:"email_addresses"`
	FirstName *string `json:"first_name"`
	LastName  *string `json:"last_name"`
	FullName  *string `json:"full_name"`
	Username  *string `json:"username"`
}

func fetchClerkUser(userID string) (*ClerkUser, error) {
	secretKey := os.Getenv("CLERK_SECRET_KEY")
	if secretKey == "" {
		return nil, errors.New("CLERK_SECRET_KEY environment variable not set")
	}

	url := fmt.Sprintf("https://api.clerk.com/v1/users/%s", url.PathEscape(userID))
	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return nil, fmt.Errorf("failed to create request: %w", err)
	}

	req.Header.Set("Authorization", "Bearer "+secretKey)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("failed to make request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("clerk API returned status %d", resp.StatusCode)
	}

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("failed to read response: %w", err)
	}

	var user ClerkUser
	if err := json.Unmarshal(body, &user); err != nil {
		return nil, fmt.Errorf("failed to parse response: %w", err)
	}

	return &user, nil
}

type clerkAuth struct {
	jwks              *keyfunc.JWKS
	db                *gorm.DB
	audience          string
	issuer            string
	authorizedParties map[string]bool
	cacheMu           sync.RWMutex
	cache             map[string]cachedUser
	cacheTTL          time.Duration
	userLookup        singleflight.Group
}

type cachedUser struct {
	UserID    int64
	ExpiresAt time.Time
}

func clerkEndpoints() (string, string, error) {
	const jwksPath = "/.well-known/jwks.json"
	issuer := strings.TrimSuffix(strings.TrimSpace(os.Getenv("CLERK_ISSUER")), "/")
	keys := strings.TrimSpace(os.Getenv("CLERK_JWKS_URL"))
	if issuer == "" {
		if !strings.HasSuffix(keys, jwksPath) {
			return "", "", errors.New("CLERK_ISSUER or a canonical CLERK_JWKS_URL is required")
		}
		issuer = strings.TrimSuffix(keys, jwksPath)
	}
	if keys == "" {
		keys = issuer + jwksPath
	}
	for _, endpoint := range []string{issuer, keys} {
		u, err := url.Parse(endpoint)
		if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
			return "", "", errors.New("Clerk issuer and JWKS endpoints must be HTTPS URLs without credentials, query or fragment")
		}
	}
	return issuer, keys, nil
}

func newClerkAuth(postgresDB *gorm.DB) (*clerkAuth, error) {
	issuer, jwksURL, err := clerkEndpoints()
	if err != nil {
		return nil, err
	}

	jwks, err := keyfunc.Get(jwksURL, keyfunc.Options{
		RefreshErrorHandler: func(err error) {
			log.Printf("clerk jwks refresh error: %v", err)
		},
		RefreshUnknownKID: true,
		RefreshRateLimit:  time.Minute * 5,
		RefreshTimeout:    time.Second * 10,
		Client:            &http.Client{Timeout: time.Second * 10},
	})
	if err != nil {
		return nil, err
	}

	if jwks.Len() == 0 {
		jwks.EndBackground()
		return nil, errors.New("Clerk JWKS contains no keys")
	}

	ca := &clerkAuth{
		jwks:              jwks,
		db:                postgresDB,
		audience:          strings.TrimSpace(os.Getenv("CLERK_AUDIENCE")),
		issuer:            issuer,
		authorizedParties: make(map[string]bool),
		cache:             make(map[string]cachedUser),
		cacheTTL:          5 * time.Minute,
	}
	for _, party := range strings.Split(os.Getenv("CLERK_AUTHORIZED_PARTIES"), ",") {
		if origin := strings.TrimSpace(party); origin != "" {
			ca.authorizedParties[origin] = true
		}
	}
	if ttl, err := time.ParseDuration(os.Getenv("AUTH_USER_CACHE_TTL_SECONDS") + "s"); err == nil && ttl > 0 {
		ca.cacheTTL = ttl
	}
	return ca, nil
}

func (a *clerkAuth) Middleware() fiber.Handler {
	options := []jwt.ParserOption{
		jwt.WithValidMethods([]string{jwt.SigningMethodRS256.Alg()}),
		jwt.WithExpirationRequired(),
		jwt.WithIssuer(a.issuer),
	}
	if a.audience != "" {
		options = append(options, jwt.WithAudience(a.audience))
	}
	parser := jwt.NewParser(options...)
	return func(c *fiber.Ctx) error {
		authz := c.Get("Authorization")
		if authz == "" {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "authentication required", "code": "AUTHENTICATION_REQUIRED",
			})
		}
		scheme, token, ok := strings.Cut(authz, " ")
		if !ok || !strings.EqualFold(scheme, "Bearer") {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "invalid authorization header format", "code": "INVALID_AUTH_HEADER",
			})
		}
		claims := jwt.MapClaims{}
		tok, err := parser.ParseWithClaims(strings.TrimSpace(token), claims, a.jwks.Keyfunc)
		if err != nil || !tok.Valid {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "invalid or expired token", "code": "INVALID_TOKEN",
			})
		}
		sub, _ := claims.GetSubject()
		party, _ := claims["azp"].(string)
		if strings.TrimSpace(sub) == "" || claims["sts"] == "pending" || (len(a.authorizedParties) > 0 && !a.authorizedParties[party]) {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "invalid session", "code": "INVALID_CLAIMS",
			})
		}

		userID, err := a.resolveUser(sub, claims)
		if err != nil || userID <= 0 {
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
				"error": "unable to load account", "code": "ACCOUNT_UNAVAILABLE",
			})
		}
		plans, _ := claims["pla"].(string)
		c.Locals("clerk_plans", plans)
		c.Locals("clerk_user_id", sub)
		c.Locals("user_id", userID)
		return c.Next()
	}
}

func (a *clerkAuth) cachedUserID(sub string) (int64, bool) {
	a.cacheMu.RLock()
	entry, ok := a.cache[sub]
	a.cacheMu.RUnlock()
	return entry.UserID, ok && time.Now().Before(entry.ExpiresAt)
}

func (a *clerkAuth) resolveUser(sub string, claims jwt.MapClaims) (int64, error) {
	if id, ok := a.cachedUserID(sub); ok {
		return id, nil
	}
	// Every caller has already verified its own token. Only share the internal ID.
	value, err, _ := a.userLookup.Do(sub, func() (any, error) {
		if id, ok := a.cachedUserID(sub); ok {
			return id, nil
		}

		var user struct{ ID int64 }
		err := a.db.Model(&models.User{}).Select("id").Where("clerk_id = ?", sub).Take(&user).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			user.ID, err = a.createUser(sub, claims)
		}
		if err != nil {
			return nil, err
		}
		a.cacheMu.Lock()
		a.cache[sub] = cachedUser{UserID: user.ID, ExpiresAt: time.Now().Add(a.cacheTTL)}
		a.cacheMu.Unlock()
		return user.ID, nil
	})
	if err != nil {
		return 0, err
	}
	return value.(int64), nil
}

func (a *clerkAuth) createUser(sub string, claims jwt.MapClaims) (int64, error) {
	user := clerkProfile(sub, claims)
	err := a.db.Transaction(func(tx *gorm.DB) error {
		insert := tx.Clauses(clause.OnConflict{
			Columns: []clause.Column{{Name: "clerk_id"}}, DoNothing: true,
		}).Create(&user)
		if insert.Error != nil {
			return insert.Error
		}
		if insert.RowsAffected == 0 {
			return tx.Model(&models.User{}).Select("id").Where("clerk_id = ?", sub).Take(&user).Error
		}
		if err := tx.Create(&models.UserSettings{UserID: user.ID}).Error; err != nil {
			return err
		}
		var role models.Role
		if err := tx.Where("role_name = ?", "student").First(&role).Error; err != nil {
			return err
		}
		return tx.Create(&models.UserRole{UserID: user.ID, RoleID: role.ID}).Error
	})
	if err != nil {
		return 0, err
	}
	return user.ID, nil
}

func clerkProfile(sub string, claims jwt.MapClaims) models.User {
	email, _ := claims["email"].(string)
	name, _ := claims["name"].(string)
	if profile, err := fetchClerkUser(sub); err == nil && profile.ID == sub {
		for i, address := range profile.EmailAddresses {
			if i == 0 || address.ID == profile.PrimaryEmailAddressID {
				email = address.EmailAddress
			}
		}
		switch {
		case profile.FullName != nil && *profile.FullName != "":
			name = *profile.FullName
		case profile.FirstName != nil && *profile.FirstName != "":
			name = *profile.FirstName
			if profile.LastName != nil && *profile.LastName != "" {
				name += " " + *profile.LastName
			}
		case profile.Username != nil && *profile.Username != "":
			name = *profile.Username
		}
	}
	if email == "" {
		email = sub + "@clerk.user"
	}
	if name == "" {
		name = "User"
	}
	return models.User{ClerkID: sub, Email: email, DisplayName: &name}
}

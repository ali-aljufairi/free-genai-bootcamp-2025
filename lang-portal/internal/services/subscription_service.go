package services

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"strings"
	"time"

	"lang-portal/internal/config"

	"github.com/clerk/clerk-sdk-go/v2"
	"github.com/clerk/clerk-sdk-go/v2/billing"
	"github.com/clerk/clerk-sdk-go/v2/user"
	"github.com/redis/go-redis/v9"
	"gorm.io/gorm"
)

const BasicCompanionLimit = 10

var errPlanUnavailable = errors.New("subscription verification unavailable")

type SubscriptionService struct {
	db      *gorm.DB
	billing *billing.Client
	users   *user.Client
	cache   *redis.Client
	ttl     time.Duration
}

func NewSubscriptionService(db *gorm.DB) *SubscriptionService {
	s := &SubscriptionService{db: db, cache: config.GetCacheClient(), ttl: time.Minute}
	key := strings.TrimSpace(os.Getenv("CLERK_SECRET_KEY"))
	if key == "" {
		return s
	}
	cfg := &clerk.ClientConfig{BackendConfig: clerk.BackendConfig{
		Key:        clerk.String(key),
		HTTPClient: &http.Client{Timeout: 4 * time.Second},
	}}
	s.billing = billing.NewClient(cfg)
	s.users = user.NewClient(cfg)
	if ttl, err := time.ParseDuration(os.Getenv("SUBSCRIPTION_CACHE_TTL")); err == nil && ttl >= 0 && ttl < s.ttl {
		s.ttl = ttl
	}
	return s
}

func IsPaidPlan(plan string) bool {
	return plan == "basic" || plan == "pro"
}

func personalPlan(claim string) string {
	plan := ""
	for entry := range strings.SplitSeq(claim, ",") {
		scope, slug, ok := strings.Cut(strings.TrimSpace(entry), ":")
		if !ok || (scope != "u" && scope != "uo" && scope != "ou") {
			continue
		}
		switch slug {
		case "pro":
			return "pro"
		case "basic":
			plan = "basic"
		case "free":
			if plan == "" {
				plan = "free"
			}
		}
	}
	return plan
}

type PlanDetails struct {
	Plan        string     `json:"plan"`
	TrialEndsAt *time.Time `json:"trial_ends_at,omitempty"`
	TrialUsed   bool       `json:"trial_used,omitempty"`
}

func (s *SubscriptionService) Resolve(ctx context.Context, userID int64, subject, verifiedPlans string) (PlanDetails, error) {
	if s == nil || s.db == nil || userID <= 0 || subject == "" {
		return PlanDetails{}, errPlanUnavailable
	}
	var trial struct {
		ExpiresAt *time.Time
		Active    bool
	}
	result := s.db.WithContext(ctx).Table("trial_codes").
		Select("expires_at, expires_at > CURRENT_TIMESTAMP AS active").
		Joins("JOIN users ON users.id = trial_codes.user_id").
		Where("trial_codes.user_id = ? AND users.clerk_id = ?", userID, subject).Scan(&trial)
	if result.Error != nil {
		return PlanDetails{}, errPlanUnavailable
	}
	if trial.Active && trial.ExpiresAt != nil {
		end := trial.ExpiresAt.UTC()
		return PlanDetails{Plan: "pro", TrialEndsAt: &end}, nil
	}
	plan, err := s.resolveBilling(ctx, subject, verifiedPlans, true)
	return PlanDetails{Plan: plan, TrialUsed: trial.ExpiresAt != nil}, err
}

func (s *SubscriptionService) ResolveBilling(ctx context.Context, subject, verifiedPlans string) (string, error) {
	return s.resolveBilling(ctx, subject, verifiedPlans, false)
}

func (s *SubscriptionService) resolveBilling(ctx context.Context, subject, verifiedPlans string, useCache bool) (string, error) {
	if subject == "" {
		return "", errPlanUnavailable
	}
	claim := personalPlan(verifiedPlans)
	if IsPaidPlan(claim) {
		return claim, nil
	}
	if s == nil || s.billing == nil || s.users == nil {
		if useCache && claim == "free" {
			return claim, nil
		}
		return "", errPlanUnavailable
	}
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	key := "sorami:plan:v2:" + subject
	if useCache && s.cache != nil && s.ttl > 0 {
		if cached, err := s.cache.Get(ctx, key).Result(); err == nil && (IsPaidPlan(cached) || cached == "free") {
			return cached, nil
		}
	}
	plan, err := s.lookup(ctx, subject)
	if err != nil {
		return "", errPlanUnavailable
	}
	if s.cache != nil && s.ttl > 0 {
		_ = s.cache.Set(ctx, key, plan, s.ttl).Err()
	}
	return plan, nil
}

func activePlan(item clerk.SubscriptionItem, subject string) string {
	if item.Status != "active" || item.EndedAt != nil || item.Plan == nil ||
		(item.Plan.ForPayerType != "" && item.Plan.ForPayerType != "user") {
		return ""
	}
	if payer := item.Payer; payer != nil && (payer.OrganizationID != nil || payer.UserID == nil || *payer.UserID != subject) {
		return ""
	}
	if slug := item.Plan.Slug; slug != "" {
		if IsPaidPlan(slug) {
			return slug
		}
		return ""
	}
	for _, field := range []string{item.Plan.ID, item.Plan.Name} {
		switch strings.ToLower(strings.TrimSpace(field)) {
		case "pro", "pro-plan", "pro_plan", "plan-pro", "plan_pro", "proplan", "pro plan":
			return "pro"
		case "basic", "basic-plan", "basic_plan", "plan-basic", "plan_basic", "basicplan", "basic plan":
			return "basic"
		}
	}
	return ""
}

func (s *SubscriptionService) lookup(ctx context.Context, subject string) (string, error) {
	items, err := s.billing.ListSubscriptionItems(ctx, &billing.ListSubscriptionItemsParams{
		UserID: clerk.String(subject), Status: clerk.String("active"), PayerType: clerk.String("user"),
	})
	if err != nil || items == nil {
		return "", errPlanUnavailable
	}
	paid := ""
	for _, item := range items.Data {
		if plan := activePlan(item, subject); plan != "" {
			paid = plan
			if plan == "pro" {
				break
			}
		}
	}
	if paid != "" {
		return paid, nil
	}
	profile, err := s.users.Get(ctx, subject)
	if err != nil || profile == nil || profile.ID != subject {
		return "", errPlanUnavailable
	}
	var metadata struct {
		Plan string `json:"subscription_plan"`
	}
	if len(profile.PublicMetadata) > 0 && json.Unmarshal(profile.PublicMetadata, &metadata) != nil {
		return "", errPlanUnavailable
	}
	if plan := strings.ToLower(metadata.Plan); IsPaidPlan(plan) {
		return plan, nil
	}
	return "free", nil
}

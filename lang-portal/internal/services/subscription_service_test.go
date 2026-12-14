package services

import (
	"context"
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/clerk/clerk-sdk-go/v2"
	"github.com/clerk/clerk-sdk-go/v2/billing"
	"github.com/clerk/clerk-sdk-go/v2/user"
)

type planTransport func(*http.Request) (*http.Response, error)

func (fn planTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	return fn(req)
}

func TestClerkPlanLookup(t *testing.T) {
	const basicTrial = `{"status":"active","is_free_trial":true,"plan":{"id":"cplan_123","slug":"basic","name":"Trial"}}`
	const pro = `{"status":"active","plan":{"slug":"pro"},"payer":{"user_id":"user_one"}}`
	const empty = `{"id":"user_one","public_metadata":{}}`
	for _, tc := range []struct{ name, items, profile, want string }{
		{"active trial", basicTrial, "", "basic"},
		{"pro first", pro + "," + basicTrial, "", "pro"},
		{"pro last", basicTrial + "," + pro, "", "pro"},
		{"legacy identifier", `{"status":"active","plan":{"name":"Basic Plan"}}`, "", "basic"},
		{"legacy grant", "", `{"id":"user_one","public_metadata":{"subscription_plan":"Pro"}}`, "pro"},
		{"free plan", `{"status":"active","plan":{"slug":"free","name":"Pro"}}`, empty, "free"},
		{"noncanonical slug", `{"status":"active","plan":{"slug":"pro-demo","name":"Pro"}}`, empty, "free"},
		{"no plan", "", empty, "free"},
		{"expired", `{"status":"ended","plan":{"slug":"pro"}}`, empty, "free"},
		{"other payer", `{"status":"active","plan":{"slug":"pro"},"payer":{"user_id":"user_other"}}`, empty, "free"},
		{"org payer", `{"status":"active","plan":{"slug":"basic"},"payer":{"organization_id":"org_other"}}`, empty, "free"},
		{"untrusted metadata", "", `{"id":"user_one","unsafe_metadata":{"subscription_plan":"pro"}}`, "free"},
		{"wrong profile", "", `{"id":"user_other","public_metadata":{"subscription_plan":"pro"}}`, ""},
		{"billing service unavailable", "offline", empty, ""},
		{"profile service unavailable", "", "offline", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			transport := planTransport(func(req *http.Request) (*http.Response, error) {
				var payload string
				switch {
				case strings.HasSuffix(req.URL.Path, "/billing/subscription_items"):
					q := req.URL.Query()
					if q.Get("user_id") != "user_one" || q.Get("status") != "active" || q.Get("payer_type") != "user" {
						t.Fatal("missing account or active user filter")
					}
					if tc.items == "offline" {
						return nil, errors.New("untrusted provider error")
					}
					payload = `{"data":[` + tc.items + `]}`
				case strings.HasSuffix(req.URL.Path, "/users/user_one"):
					if tc.profile == "" {
						t.Fatal("unexpected profile lookup")
					}
					if tc.profile == "offline" {
						return nil, errors.New("untrusted profile error")
					}
					payload = tc.profile
				default:
					t.Fatal("unexpected provider path")
				}
				return &http.Response{StatusCode: 200, Header: http.Header{"Content-Type": {"application/json"}}, Body: io.NopCloser(strings.NewReader(payload))}, nil
			})
			cfg := &clerk.ClientConfig{BackendConfig: clerk.BackendConfig{
				Key: clerk.String("fixture"), HTTPClient: &http.Client{Transport: transport},
			}}
			service := &SubscriptionService{billing: billing.NewClient(cfg), users: user.NewClient(cfg)}
			plan, err := service.ResolveBilling(context.Background(), "user_one", "")
			if plan != tc.want || (tc.want == "" && err != errPlanUnavailable) || (tc.want != "" && err != nil) {
				t.Fatalf("got plan %q error %v, wanted %q", plan, err, tc.want)
			}
		})
	}
}

func TestTrialCannotRelyOnFreeClaimWhenBillingIsUnavailable(t *testing.T) {
	service := &SubscriptionService{}
	if plan, err := service.ResolveBilling(context.Background(), "user_one", "u:free"); !errors.Is(err, errPlanUnavailable) || plan != "" {
		t.Fatal("missing billing credentials allowed a claim")
	}
}

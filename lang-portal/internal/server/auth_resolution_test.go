package server

import (
	"errors"
	"fmt"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"gorm.io/gorm"
)

func TestResolveUserCoalescesPerSubjectWithoutMixingLearners(t *testing.T) {
	f := newAccessFixture(t)
	auth := &clerkAuth{db: f.db, cache: map[string]cachedUser{}, cacheTTL: time.Minute}
	var lookups atomic.Int32
	if err := f.db.Callback().Query().Before("gorm:query").Register("test:count-user-lookups", func(db *gorm.DB) {
		if db.Statement.Table == "users" {
			lookups.Add(1)
			time.Sleep(30 * time.Millisecond)
		}
	}); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = f.db.Callback().Query().Remove("test:count-user-lookups") })

	const perLearner = 24
	start := make(chan struct{})
	errCh := make(chan error, perLearner*2)
	var wg sync.WaitGroup
	for _, learner := range []struct {
		sub string
		id  int64
	}{{"user_one", 11}, {"user_two", 22}} {
		for range perLearner {
			wg.Add(1)
			go func(sub string, want int64) {
				defer wg.Done()
				<-start
				got, err := auth.resolveUser(sub, jwt.MapClaims{"email": sub + "@claims.invalid"})
				if err != nil {
					errCh <- err
				} else if got != want {
					errCh <- fmt.Errorf("subject %s resolved to %d, wanted %d", sub, got, want)
				}
			}(learner.sub, learner.id)
		}
	}
	close(start)
	wg.Wait()
	close(errCh)
	for err := range errCh {
		t.Error(err)
	}
	if got := lookups.Load(); got != 2 {
		t.Fatalf("performed %d cold lookups, wanted one per learner", got)
	}
}

func TestResolveUserRetriesLookupAfterError(t *testing.T) {
	f := newAccessFixture(t)
	auth := &clerkAuth{db: f.db, cache: map[string]cachedUser{}, cacheTTL: time.Minute}
	var fail atomic.Bool
	fail.Store(true)
	if err := f.db.Callback().Query().Before("gorm:query").Register("test:fail-first-user-lookup", func(db *gorm.DB) {
		if db.Statement.Table == "users" && fail.CompareAndSwap(true, false) {
			db.AddError(errors.New("synthetic lookup failure"))
		}
	}); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = f.db.Callback().Query().Remove("test:fail-first-user-lookup") })

	if _, err := auth.resolveUser("user_one", jwt.MapClaims{}); err == nil {
		t.Fatal("first lookup unexpectedly succeeded")
	}
	if id, err := auth.resolveUser("user_one", jwt.MapClaims{}); err != nil || id != 11 {
		t.Fatalf("retry returned id %d, err %v", id, err)
	}
}

func TestResolveNewUserOnConcurrentFirstVisit(t *testing.T) {
	f := newAccessFixture(t)
	auth := &clerkAuth{db: f.db, cache: map[string]cachedUser{}, cacheTTL: time.Minute}
	var inserts atomic.Int32
	if err := f.db.Callback().Create().Before("gorm:create").Register("test:new-user", func(db *gorm.DB) {
		if db.Statement.Table == "users" {
			inserts.Add(1)
		}
	}); err != nil {
		t.Fatal(err)
	}
	start := make(chan struct{})
	ids := make(chan int64, 7)
	for range cap(ids) {
		go func() {
			<-start
			id, err := auth.resolveUser("new_learner", jwt.MapClaims{})
			if err != nil {
				t.Errorf("provision: %v", err)
			}
			ids <- id
		}()
	}
	close(start)
	first := <-ids
	for i := 1; i < cap(ids); i++ {
		if id := <-ids; id != first || id <= 0 {
			t.Errorf("new account returned inconsistent IDs %d and %d", first, id)
		}
	}
	if got := inserts.Load(); got != 1 {
		t.Fatalf("attempted %d inserts for one new learner", got)
	}
}

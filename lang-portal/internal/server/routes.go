package server

import (
	roothandlers "lang-portal/internal/handlers"
	"lang-portal/internal/handlers/chat"
	"lang-portal/internal/handlers/clips"
	"lang-portal/internal/handlers/companion"
	"lang-portal/internal/handlers/dashboard"
	"lang-portal/internal/handlers/flashcard"
	"lang-portal/internal/handlers/furigana"
	"lang-portal/internal/handlers/grammar"
	"lang-portal/internal/handlers/group"
	"lang-portal/internal/handlers/kanji"
	"lang-portal/internal/handlers/mochi"
	"lang-portal/internal/handlers/quiz"
	"lang-portal/internal/handlers/session"
	"lang-portal/internal/handlers/speech"
	"lang-portal/internal/handlers/subscription"
	"lang-portal/internal/handlers/trial"
	"lang-portal/internal/handlers/user"
	"lang-portal/internal/handlers/word_builder"
	"lang-portal/internal/handlers/words"
	"lang-portal/internal/repositories"
	"lang-portal/internal/services"
	"os"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/limiter"
)

func (s *FiberServer) registerFiberRoutes(auth *clerkAuth) {
	s.App.Use(SentryMiddleware())

	s.App.Use(cors.New(cors.Config{
		AllowOrigins:     "*",
		AllowMethods:     "GET,POST,PUT,DELETE,OPTIONS,PATCH",
		AllowHeaders:     "Accept,Authorization,Content-Type",
		AllowCredentials: false,
		MaxAge:           300,
	}))

	s.App.Get("/", s.HelloWorldHandler)
	s.App.Get("/health", s.healthHandler)

	contentHandler := roothandlers.NewContentSearchHandler(s.postgresDB)
	s.App.Get("/api/public/stats", contentHandler.GetContentStats)

	// A linked media server (the Sorami plugin for Jellyfin) posts its clip list
	// here with the link token its learner made in Sorami.
	clipHandler := clips.New(s.postgresDB)
	s.App.Post("/api/internal/media-clips/sync", clipHandler.RequireToken, clipHandler.Sync)

	dashboardHandler := dashboard.NewDashboardHandler(s.postgresDB)
	if strings.ToLower(os.Getenv("APP_ENV")) != "prod" {
		s.App.Get("/test/sentry", dashboardHandler.TestSentry)
	}

	s.App.Use("/api/langportal", auth.Middleware())

	mochiHandler := mochi.New(s.postgresDB)
	s.App.Get("/api/langportal/mochi", mochiHandler.Get)
	s.App.Put("/api/langportal/mochi", mochiHandler.Put)

	plans := services.NewSubscriptionService(s.postgresDB)
	subscriptionHandler := subscription.NewSubscriptionHandler(s.postgresDB, plans)
	paid := subscriptionHandler.RequirePaid
	for _, method := range []string{fiber.MethodGet, fiber.MethodPost} {
		s.App.Add(method, "/api/internal/media-clips/transcription", clipHandler.RequireToken, clipHandler.CloudOwner, paid, clipHandler.TranscriptionAccess)
	}
	vocabulary := s.vocabularyAccess(paid)
	s.App.Get("/api/langportal/subscription/plan", subscriptionHandler.GetPlan)
	s.App.Post("/api/langportal/subscription/trial/redeem", limiter.New(limiter.Config{
		Max: 10, Expiration: time.Minute,
		KeyGenerator: func(c *fiber.Ctx) string {
			subject, _ := c.Locals("clerk_user_id").(string)
			return subject
		},
		LimitReached: func(c *fiber.Ctx) error {
			c.Set(fiber.HeaderCacheControl, "private, no-store")
			return c.Status(fiber.StatusTooManyRequests).JSON(fiber.Map{"error": "Too many attempts. Try again in a minute.", "code": "RATE_LIMITED"})
		},
	}), trial.New(s.postgresDB, plans.ResolveBilling).Redeem)
	s.App.Get("/api/langportal/subscription/usage", subscriptionHandler.GetUsageCount)
	s.App.Get("/api/langportal/subscription/check-limit", subscriptionHandler.CheckCompanionStudyLimit)

	s.App.Get("/api/langportal/dashboard/last_study_session", dashboardHandler.GetLastStudySession)
	s.App.Get("/api/langportal/dashboard/study_progress", dashboardHandler.GetStudyProgress)
	s.App.Get("/api/langportal/dashboard/learning", dashboardHandler.GetLearning)
	s.App.Get("/api/langportal/dashboard/quick-stats", dashboardHandler.GetQuickStats)
	s.App.Put("/api/langportal/dashboard/daily-progress", dashboardHandler.SetDailyProgress)
	s.App.Get("/api/langportal/dashboard/activity_dates", dashboardHandler.GetActivityDates)
	s.App.Get("/api/langportal/dashboard/recent_activities", dashboardHandler.GetRecentActivities)

	studySessionHandler := session.NewStudySessionHandler(s.postgresDB)
	s.App.Get("/api/langportal/study_sessions", studySessionHandler.GetStudySessions)
	s.App.Get("/api/langportal/study_sessions/:id", studySessionHandler.GetStudySession)
	s.App.Get("/api/langportal/study_sessions/:id/words", studySessionHandler.GetStudySessionWords)
	s.App.Post("/api/langportal/study_sessions", studySessionHandler.CreateStudySession)
	s.App.Post("/api/langportal/study_sessions/:id/words/:word_id/review", studySessionHandler.ReviewWord)

	kanjiStore := repositories.NewKanjiStore(s.postgresDB)
	kanjiHandler := kanji.NewKanjiHandler(kanjiStore)
	s.App.Get("/api/langportal/kanji", vocabulary, kanjiHandler.SearchKanji)
	s.App.Get("/api/langportal/kanji/random", paid, kanjiHandler.GetRandomKanji)

	groupsStore := repositories.NewGroupsStore(s.postgresDB)
	groupsService := services.NewGroupsService(groupsStore, s.postgresDB)
	groupHandler := group.NewGroupHandler(groupsStore, groupsService)
	s.App.Get("/api/langportal/groups", groupHandler.GetGroups)
	s.App.Post("/api/langportal/groups", groupHandler.CreateGroup)
	s.App.Put("/api/langportal/groups/:id", groupHandler.UpdateGroup)
	s.App.Delete("/api/langportal/groups/:id", groupHandler.DeleteGroup)
	s.App.Post("/api/langportal/groups/:id/words", groupHandler.AddWord)
	s.App.Delete("/api/langportal/groups/:id/words/:wordId", groupHandler.RemoveWord)
	s.App.Post("/api/langportal/groups/:id/kanji", groupHandler.AddKanji)
	s.App.Delete("/api/langportal/groups/:id/kanji/:kanjiId", groupHandler.RemoveKanji)

	userHandler := user.NewUserHandler(s.postgresDB, plans)
	s.App.Get("/api/langportal/users/me", userHandler.GetMe)
	s.App.Put("/api/langportal/users/me", userHandler.UpdateMe)
	s.App.Put("/api/langportal/users/me/favorite_group", userHandler.SetFavoriteGroup)
	s.App.Get("/api/langportal/users/:id/settings", userHandler.GetUserSettings)
	s.App.Put("/api/langportal/users/:id/settings", userHandler.UpdateUserSettings)

	wordsStore := repositories.NewWordsStore(s.postgresDB)
	wordsHandler := words.NewWordsHandler(wordsStore)
	s.App.Get("/api/langportal/words", paid, wordsHandler.GetWords)
	s.App.Get("/api/langportal/words/random", paid, wordsHandler.GetRandomWord)
	s.App.Get("/api/langportal/words/search", vocabulary, wordsHandler.SearchWords)
	s.App.Get("/api/langportal/words/saved", wordsHandler.SearchSavedWords)

	s.App.Get("/api/langportal/vocabulary/search", paid, contentHandler.SearchContent)

	studyActivityHandler := session.NewStudyActivityHandler(s.postgresDB)
	s.App.Get("/api/langportal/study_activities", studyActivityHandler.GetStudyActivities)
	s.App.Get("/api/langportal/study_activities/:id", studyActivityHandler.GetStudyActivity)
	s.App.Get("/api/langportal/study_activities/:id/sessions", studyActivityHandler.GetStudyActivitySessions)
	s.App.Post("/api/langportal/study_activities", studyActivityHandler.CreateStudyActivity)

	speechHandler := speech.NewSpeechHandler(s.postgresDB)
	s.App.Post("/api/langportal/speech-study/save", speechHandler.SaveSpeechStudySession)

	companionHandler := companion.NewCompanionHandler(s.postgresDB)
	s.App.Post("/api/langportal/companion-study/save", paid, companionHandler.SaveCompanionStudySession)

	flashcardHandler := flashcard.NewFlashcardHandler(s.postgresDB)
	s.App.Post("/api/langportal/flashcards/start", flashcardAccess(paid), flashcardHandler.StartFlashcardSession)
	s.App.Post("/api/langportal/flashcards/submit", flashcardHandler.SubmitFlashcardSession)
	s.App.Get("/api/langportal/flashcards/history", flashcardHandler.GetFlashcardHistory)
	s.App.Get("/api/langportal/flashcards/courses", flashcardHandler.GetAvailableCourses)
	s.App.Get("/api/langportal/flashcards/courses/:courseId/units", flashcardHandler.GetCourseUnits)
	s.App.Get("/api/langportal/flashcards/parts-of-speech", flashcardHandler.GetAvailablePartsOfSpeech)

	grammarHandler := quiz.New(s.postgresDB, quiz.Grammar)
	s.App.Post("/api/langportal/grammar/start", paid, grammarHandler.Start)
	s.App.Post("/api/langportal/grammar/submit", grammarHandler.Submit)
	s.App.Get("/api/langportal/grammar/history", grammarHandler.History)

	clipQuizHandler := quiz.New(s.postgresDB, quiz.Clips)
	s.App.Get("/api/langportal/clips/library", clipHandler.Library)
	s.App.Get("/api/langportal/clips/transcripts", clipHandler.PendingTranscript)
	s.App.Put("/api/langportal/clips/transcripts/:id", clipHandler.ReviewTranscript)
	s.App.Post("/api/langportal/furigana", limiter.New(limiter.Config{
		Max: 90, Expiration: time.Minute,
		KeyGenerator: func(c *fiber.Ctx) string {
			subject, _ := c.Locals("clerk_user_id").(string)
			return "furigana:" + subject
		},
	}), furigana.Handler(s.postgresDB))
	s.App.Get("/api/langportal/clips/:id/playback", clipHandler.Playback)
	s.App.Get("/api/langportal/clips/links", clipHandler.Links)
	s.App.Post("/api/langportal/clips/links", clipHandler.CreateLink)
	s.App.Delete("/api/langportal/clips/links/:id", clipHandler.DeleteLink)
	s.App.Put("/api/langportal/clips/links/:id/transcription", paid, clipHandler.CloudConsent)
	s.App.Delete("/api/langportal/clips/links/:id/transcription", clipHandler.CloudConsent)
	s.App.Get("/api/langportal/clips/moments", clipHandler.Moments)
	s.App.Post("/api/langportal/clips/youtube", limiter.New(limiter.Config{
		Max: 15, Expiration: time.Minute,
		KeyGenerator: func(c *fiber.Ctx) string {
			subject, _ := c.Locals("clerk_user_id").(string)
			return "youtube:" + subject
		},
		LimitReached: func(c *fiber.Ctx) error {
			return c.Status(fiber.StatusTooManyRequests).JSON(fiber.Map{"error": "Too many YouTube requests. Try again in a minute."})
		},
	}), clipHandler.YouTube)
	s.App.Post("/api/langportal/clips/moments", clipHandler.CreateMoment)
	s.App.Delete("/api/langportal/clips/moments/:id", clipHandler.DeleteMoment)
	s.App.Post("/api/langportal/clips/start", clipQuizHandler.Start)
	s.App.Post("/api/langportal/clips/submit", clipQuizHandler.Submit)
	s.App.Get("/api/langportal/clips/history", clipQuizHandler.History)

	readingHandler := quiz.New(s.postgresDB, quiz.Reading)
	s.App.Post("/api/langportal/reading/start", paid, readingHandler.Start)
	s.App.Post("/api/langportal/reading/submit", readingHandler.Submit)
	s.App.Get("/api/langportal/reading/history", readingHandler.History)

	grammarStore := repositories.NewGrammarStore(s.postgresDB)
	grammarBrowseHandler := grammar.NewGrammarBrowseHandler(grammarStore)
	s.App.Get("/api/langportal/grammar", paid, grammarBrowseHandler.ListGrammarPoints)
	s.App.Get("/api/langportal/grammar/recent", grammarBrowseHandler.GetRecentGrammarProgress)
	s.App.Get("/api/langportal/grammar/:id", paid, grammarBrowseHandler.GetGrammarPointDetail)
	s.App.Post("/api/langportal/grammar/:id/learned", paid, grammarBrowseHandler.MarkGrammarAsLearned)

	chatHandler := chat.NewChatHandler(s.postgresDB)
	s.App.Post("/api/langportal/chat/sessions", chatHandler.SaveChatSession)
	s.App.Get("/api/langportal/chat/sessions", chatHandler.GetChatHistory)
	s.App.Post("/api/langportal/chat/sessions/:id/assessment", chatHandler.SaveSkillAssessment)

	wordBuilderHandler := word_builder.NewWordBuilderHandler(s.postgresDB)
	s.App.Post("/api/langportal/word-builder/start", paid, wordBuilderHandler.StartSession)
	s.App.Post("/api/langportal/word-builder/refresh", paid, wordBuilderHandler.RefreshKanji)
	s.App.Post("/api/langportal/word-builder/submit", wordBuilderHandler.SubmitResults)

}

func (s *FiberServer) HelloWorldHandler(c *fiber.Ctx) error {
	resp := fiber.Map{
		"message": "Hello World",
	}

	return c.JSON(resp)
}

func (s *FiberServer) healthHandler(c *fiber.Ctx) error {
	return c.JSON(s.Health())
}

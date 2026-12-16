import type {
  LibraryGroup,
  QuickStats,
  StudyProgress,
  RecentActivitiesResponse,
  ActivityDatesResponse,
  FlashcardConfig,
  FlashcardSession,
  FlashcardSubmission,
  FlashcardResult,
  Course,
  Unit,
  GrammarQuizConfig,
  GrammarQuizSession,
  GrammarSubmission,
  GrammarResult,
  ReadingQuizConfig,
  ReadingQuizSession,
  ReadingSubmission,
  ReadingResult,
  ClipLibrary,
  ClipTranscript,
  MediaLinks,
  NewMediaLink,
  NewYouTubeMoment,
  YouTubeMoment,
  YouTubeMoments,
  YouTubeQuery,
  YouTubeResults,
  ClipQuizConfig,
  ClipQuizSession,
  WordBuilderConfig,
  WordBuilderSession,
  WordBuilderRefreshRequest,
  WordBuilderRefreshResponse,
  WordBuilderResults,
  WordBuilderSubmitResponse,
} from "@/types/api"

import type { ApiClient } from "@/lib/api-client"

const API_BASE_URL = "/api/langportal"

function endpoint(path: string): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`
  return `${API_BASE_URL}${cleanPath}`
}

export function createApiService(client: ApiClient) {
  const dashboardApi = {
    getStudyProgress: () => client.get<StudyProgress>(endpoint("/dashboard/study_progress")),
    getQuickStats: () =>
      client.get<QuickStats & { calendar?: ActivityDatesResponse }>(
        endpoint("/dashboard/quick-stats?include_calendar=1"),
      ),
    getActivityDates: () => client.get<ActivityDatesResponse>(endpoint("/dashboard/activity_dates")),
    getRecentActivities: (limit?: number) =>
      client.get<RecentActivitiesResponse>(
        endpoint(`/dashboard/recent_activities${limit ? `?limit=${limit}` : ""}`),
      ),
  }

  const groupApi = {
    getGroups: (signal?: AbortSignal) => client.get<LibraryGroup[]>(endpoint("/groups"), { signal }),
    createGroup: (data: { name: string; description?: string }) =>
      client.post<LibraryGroup>(endpoint("/groups"), data),
    updateGroup: (groupId: number, data: { name: string; description?: string }) =>
      client.put<LibraryGroup>(endpoint(`/groups/${groupId}`), data),
    deleteGroup: (groupId: number) => client.delete<void>(endpoint(`/groups/${groupId}`)),
    addWord: (groupId: number, wordId: number) =>
      client.post<{ success: boolean }>(endpoint(`/groups/${groupId}/words`), { word_id: wordId }),
    removeWord: (groupId: number, wordId: number) =>
      client.delete<{ success: boolean }>(endpoint(`/groups/${groupId}/words/${wordId}`)),
    addKanji: (groupId: number, kanjiId: number) =>
      client.post<{ success: boolean }>(endpoint(`/groups/${groupId}/kanji`), { kanji_id: kanjiId }),
    removeKanji: (groupId: number, kanjiId: number) =>
      client.delete<{ success: boolean }>(endpoint(`/groups/${groupId}/kanji/${kanjiId}`)),
  }

  const userApi = {
    setFavoriteGroup: (groupId: number | null) =>
      client.put<{ success: boolean }>(endpoint("/users/me/favorite_group"), { group_id: groupId }),
  }

  const flashcardsV2Api = {
    start: (config: FlashcardConfig) => client.post<FlashcardSession>("/api/flashcards/start", config),
    submit: (submission: FlashcardSubmission) =>
      client.post<FlashcardResult>("/api/flashcards/submit", submission),
    courses: () => client.get<Course[]>("/api/flashcards/courses"),
    units: (courseId: number) => client.get<Unit[]>(`/api/flashcards/courses/${courseId}/units`),
  }

  const grammarApi = {
    start: (config: GrammarQuizConfig) => client.post<GrammarQuizSession>(endpoint("/grammar/start"), config),
    submit: (submission: GrammarSubmission) =>
      client.post<GrammarResult>(endpoint("/grammar/submit"), submission),
    markAsLearned: (id: number) =>
      client.post<{ message: string; grammar_id: number }>(endpoint(`/grammar/${id}/learned`)),
  }

  const readingApi = {
    start: (config: ReadingQuizConfig) => client.post<ReadingQuizSession>(endpoint("/reading/start"), config),
    submit: (submission: ReadingSubmission) =>
      client.post<ReadingResult>(endpoint("/reading/submit"), submission),
  }

  const clipsApi = {
    playback: (id: number) =>
      client.get<{ url: string; poster_url?: string }>(endpoint("/clips/" + id + "/playback")),
    library: () => client.get<ClipLibrary>(endpoint("/clips/library")),
    transcript: (after: number) =>
      client.get<{ line: ClipTranscript | null }>(endpoint("/clips/transcripts?after=" + after)),
    review: (id: number, line: Pick<ClipTranscript, "japanese" | "english" | "updated_at">) =>
      client.put<{ saved: boolean }>(endpoint("/clips/transcripts/" + id), line),
    start: (config: ClipQuizConfig) => client.post<ClipQuizSession>(endpoint("/clips/start"), config),
    submit: (submission: GrammarSubmission) =>
      client.post<GrammarResult>(endpoint("/clips/submit"), submission),
    links: () => client.get<MediaLinks>(endpoint("/clips/links")),
    link: (name: string) => client.post<NewMediaLink>(endpoint("/clips/links"), { name }),
    transcription: (id: number, enabled: boolean) => {
      const path = endpoint("/clips/links/" + id + "/transcription")
      return enabled
        ? client.put<{ cloud_transcription: boolean }>(path, {})
        : client.delete<{ cloud_transcription: boolean }>(path)
    },
    unlink: (id: number) => client.delete<{ removed: boolean }>(endpoint("/clips/links/" + id)),
    moments: () => client.get<YouTubeMoments>(endpoint("/clips/moments")),
    youtube: (input: YouTubeQuery) => client.post<YouTubeResults>(endpoint("/clips/youtube"), input),
    saveMoment: (input: NewYouTubeMoment) =>
      client.post<{ moment: YouTubeMoment }>(endpoint("/clips/moments"), input),
    removeMoment: (id: number) => client.delete<{ removed: boolean }>(endpoint("/clips/moments/" + id)),
  }

  const wordBuilderApi = {
    start: (config: WordBuilderConfig) =>
      client.post<WordBuilderSession>(endpoint("/word-builder/start"), config),
    refresh: (request: WordBuilderRefreshRequest) =>
      client.post<WordBuilderRefreshResponse>(endpoint("/word-builder/refresh"), request),
    submit: (results: WordBuilderResults) =>
      client.post<WordBuilderSubmitResponse>(endpoint("/word-builder/submit"), results),
  }

  const subscriptionApi = {
    getUsageCount: () =>
      client.get<{
        session_count: number
        month_year: string
        plan: string
        limit: number
        remaining: number
      }>(endpoint("/subscription/usage")),
    checkLimit: () =>
      client.get<{
        can_start: boolean
        reason: string
        plan: string
        session_count: number
        limit: number
        remaining: number
      }>(endpoint("/subscription/check-limit")),
  }

  return {
    dashboard: dashboardApi,
    group: groupApi,
    user: userApi,
    flashcardsV2: flashcardsV2Api,
    grammar: grammarApi,
    reading: readingApi,
    clips: clipsApi,
    wordBuilder: wordBuilderApi,
    subscription: subscriptionApi,
  }
}

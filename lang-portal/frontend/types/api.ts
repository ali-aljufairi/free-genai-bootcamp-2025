import { PartOfSpeech } from "./pos-enum"

export interface LibraryGroup {
  id: number
  user_id: number | null
  name: string
  description?: string | null
  word_count: number
  kanji_count: number
}

export interface Word {
  id: number
  group_ids: number[]
  japanese?: string
  kana?: string
  kanji?: string
  romaji: string
  english: string
  parts?: {
    type: string
    category?: string
    formality?: string
  }
  audio_path?: string | null
  jlpt?: number
  part_of_speech?: string
}

type ReviewSubject = "vocabulary" | "kanji" | "grammar" | "reading"
export type ReviewCounts = Record<ReviewSubject, number> & { clips?: number }

export interface QuickStats {
  success_rate: number
  total_study_sessions: number
  total_active_groups: number
  study_streak_days: number
  total_sessions_completed?: number
  reviews_completed_today?: number
  daily_review_progress?: number
  items_in_review?: number
  next_due_at?: string | null
  items_due_within_24_hours?: number
  review_counts?: ReviewCounts
}

export interface StudyProgress {
  total_words_studied: number
  total_available_words: number
}

export interface RecentActivity {
  score?: number
  total?: number
  id: number
  type:
    | ReviewSubject
    | "clips"
    | "words"
    | "quiz"
    | "flashcards"
    | "chat"
    | "companion"
    | "drawing"
    | "speech"
    | "agent"
    | "word_builder"
    | "achievement"
  name: string
  description: string
  created_at: string
}

export interface RecentActivitiesResponse {
  items: RecentActivity[]
  total: number
}

export interface ActivityDatesResponse {
  today?: string
  dates: string[]
}

type FlashcardType = "word" | "kanji"
type ContentSource = "unit" | "group" | "jlpt" | "srs"

interface WordPracticeOptions {
  show_kana: boolean
  show_kanji: boolean
  show_romaji: boolean
  show_english: boolean
  show_part_of_speech: boolean

  ask_for_kana: boolean
  ask_for_kanji: boolean
  ask_for_romaji: boolean
  ask_for_english: boolean
  ask_for_part_of_speech: boolean
}

interface KanjiPracticeOptions {
  show_character: boolean
  show_onyomi: boolean
  show_kunyomi: boolean
  show_english: boolean

  ask_for_character: boolean
  ask_for_onyomi: boolean
  ask_for_kunyomi: boolean
  ask_for_english: boolean
}

interface ContentFilters {
  jlpt_levels: number[]
  parts_of_speech: PartOfSpeech[]
  difficulty_levels: number[]
  has_kanji?: boolean
}

export interface FlashcardConfig {
  flashcard_type: FlashcardType
  content_source: ContentSource
  automatic_review?: boolean
  course_id?: number
  unit_id?: number
  group_id?: number
  word_options?: WordPracticeOptions
  kanji_options?: KanjiPracticeOptions
  filters: ContentFilters
  card_count: number
  time_limit?: number
  shuffle_options: boolean
  required_correct_count?: number
}

export interface FlashcardContent {
  kana?: string
  kanji?: string
  romaji?: string
  english?: string
  part_of_speech?: string

  character?: string
  onyomi?: string
  kunyomi?: string
  meanings?: string
}

export interface Flashcard {
  id: number
  type: FlashcardType
  question: FlashcardContent
  answer: FlashcardContent
  options: FlashcardContent[]
  correct_index: number
  item_id: number
  reveal?: { correct: FlashcardContent; choices: FlashcardContent[] }
  item_type: string
  audio_path?: string | null
}

export interface FlashcardSession {
  id: number
  user_id: number
  config: FlashcardConfig
  cards: Flashcard[]
  started_at: string
  ended_at?: string
  score?: number
  total: number
}

interface FlashcardAnswer {
  card_id: number
  answer: number
}

export interface FlashcardSubmission {
  session_id: number
  answers: FlashcardAnswer[]
}

interface CardResult {
  card_id: number
  item_id: number
  item_type: string
  user_answer: number
  correct_index: number
  is_correct: boolean
}

export interface FlashcardResult {
  session_id: number
  score: number
  total: number
  percentage: number
  correct_count: number
  wrong_count: number
  duration: number
  results: CardResult[]
}

export interface Course {
  id: number
  name: string
  level: number
}
export interface Unit {
  id: number
  name: string
  path: string
  title?: string
}

export interface Kanji {
  id: number
  character: string
  heisig_en?: string
  meanings: string[]
  detail?: string
  unicode: string
  onyomi?: string
  kunyomi?: string
  jlpt?: number
  frequency?: number
  components?: string
  stroke_count?: number
  strokes_svg?: string
  audio_path?: string | null
}

export type GrammarQuestionType = "grammar_choice" | "passage_grammar" | "sentence_composition" | "all"

export interface GrammarQuizConfig {
  level: number
  question_type: GrammarQuestionType
  use_srs: boolean
  question_count: number
  time_limit?: number
  shuffle_options: boolean
  required_correct_count?: number
}

export interface GrammarQuestion {
  id: number
  question_id: number
  question_type: string
  question_text: string
  passage?: string | null
  answers: string[]
  correct_index: number
  explanation?: string | null
  level: number
}

export interface GrammarQuizSession {
  id: number
  user_id: number
  config: GrammarQuizConfig
  questions: GrammarQuestion[]
  started_at: string
  ended_at?: string
  score?: number
  total: number
}

interface GrammarAnswer {
  question_id: number
  answer: number
}

export interface GrammarSubmission {
  session_id: number
  answers: GrammarAnswer[]
}

interface QuestionResult {
  question_id: number
  item_id: number
  item_type: string
  user_answer: number
  correct_index: number
  is_correct: boolean
}

export interface GrammarResult {
  session_id: number
  score: number
  total: number
  percentage: number
  correct_count: number
  wrong_count: number
  duration: number
  results: QuestionResult[]
}

export type ReadingQuestionType =
  | "information_search"
  | "long_passage"
  | "medium_passage"
  | "reading_comprehensive"
  | "reading_topic"
  | "short_passage"
  | "all"

export interface ReadingQuizConfig {
  level: number
  question_type: ReadingQuestionType
  use_srs: boolean
  question_count: number
  time_limit?: number
  shuffle_options: boolean
  required_correct_count?: number
}

interface ReadingQuestion {
  id: number
  question_id: number
  question_type: string
  question_text: string
  passage?: string | null
  answers: string[]
  correct_index: number
  explanation?: string | null
  level: number
}

export interface ReadingQuizSession {
  id: number
  user_id: number
  config: ReadingQuizConfig
  questions: ReadingQuestion[]
  started_at: string
  ended_at?: string
  score?: number
  total: number
}

interface ReadingAnswer {
  question_id: number
  answer: number
}

export interface ReadingSubmission {
  session_id: number
  answers: ReadingAnswer[]
}

export type ClipQuestionType =
  | "listening"
  | "cloze"
  | "meaning"
  | "familiar"
  | "word_meaning"
  | "word_reading"
  | "all"

export interface ClipQuizConfig {
  level: 0
  question_type: ClipQuestionType
  use_srs: boolean
  question_count: number
  shuffle_options: boolean
  required_correct_count?: number
  series?: string
}

export type ClipMedia = {
  transcribed?: boolean
  series: string
  title: string
  episode?: string
  duration_ms: number
} & ({ kind: "video"; clip_id: number } | { kind: "youtube"; url: string; start_ms?: number; end_ms: number })

export interface ClipQuestion extends GrammarQuestion {
  clip?: ClipMedia
}

export interface ClipQuizSession {
  id: number
  user_id: number
  config: ClipQuizConfig
  questions: ClipQuestion[]
  started_at: string
  ended_at?: string
  score?: number
  total: number
}

export interface ClipTranscript {
  id: number
  series: string
  title: string
  season: number | null
  episode: number | null
  duration_ms: number
  japanese: string
  english: string | null
  updated_at: string
}

export interface ClipLibrary {
  pending?: number
  series: { title: string; clips: number; due: number }[]
  total: number
  due: number
}

export interface MediaLink {
  cloud_transcription: boolean
  id: number
  name: string
  source: "jellyfin"
  media_origin: string | null
  created_at: string
  last_sync_at: string | null
  clips: number
}

export interface MediaLinks {
  links: MediaLink[]
  max: number
}

export interface NewMediaLink {
  link: MediaLink
  token: string
}

export interface YouTubeQuery {
  kind: "search" | "channel" | "playlist"
  value: string
  page?: string
}

export interface YouTubeItem {
  id: string
  title: string
  channel: string
  channel_id: string
}

export interface YouTubeResults {
  items: YouTubeItem[]
  next?: string
}

export interface YouTubeMoment {
  id: number
  video_id: string
  series: string
  start_ms: number
  end_ms: number
  japanese: string
  english: string | null
  created_at: string
}

export interface YouTubeMoments {
  moments: YouTubeMoment[]
  max: number
}

export interface NewYouTubeMoment {
  video: string
  start_ms: number
  end_ms: number
  japanese: string
  english?: string | null
  series?: string
}

export interface ReadingResult {
  session_id: number
  score: number
  total: number
  percentage: number
  correct_count: number
  wrong_count: number
  duration: number
  results: QuestionResult[]
}

interface ChatMessage {
  id: string
  role: "user" | "assistant" | "system"
  content: string
  createdAt?: string
}

export interface SaveChatSessionRequest {
  session_id: string
  messages: ChatMessage[]
  model_used: string
  prompt_used: string
}

export interface WordBuilderConfig {
  jlpt_level: number
  time_limit: number
}

export interface WordBuilderValidWord {
  kanji: string
  kana: string
  english: string
  word_id: number
  kanji_ids: number[]
}

export interface WordBuilderSession {
  session_id: number
  kanji: Kanji[]
  valid_words: WordBuilderValidWord[]
  time_limit: number
}

export interface WordBuilderRefreshRequest {
  session_id: number
  jlpt_level: number
  used_kanji_ids: number[]
}

export interface WordBuilderRefreshResponse {
  kanji: Kanji[]
  valid_words: WordBuilderValidWord[]
}

export interface WordBuilderResults {
  session_id: number
  formed_words: string[]
  total_attempts: number
  time_spent: number
  refresh_count: number
}

export interface WordBuilderSubmitResponse {
  session_id: number
  words_formed: number
  accuracy: number
  time_spent: number
}

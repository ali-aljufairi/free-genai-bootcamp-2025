import * as z from "zod"
import { reviewDefaults } from "./review-defaults"
import { readPreference, writePreference } from "@/stores/study-preferences"
import { PartOfSpeech } from "@/types/pos-enum"
import type { GrammarQuestionType, ReadingQuestionType } from "@/types/api"
import type { Subject, PracticeConfig } from "./session"

export const cardFields = {
  words: ["Kana", "Kanji", "Romaji", "Meaning", "Part of speech"],
  kanji: ["Character", "On’yomi", "Kun’yomi", "Meaning"],
}
export const questionTypes = {
  grammar: {
    all: "All questions",
    grammar_choice: "Grammar choice",
    passage_grammar: "Passage grammar",
    sentence_composition: "Sentence composition",
  },
  reading: {
    all: "All questions",
    short_passage: "Short passages",
    medium_passage: "Medium passages",
    long_passage: "Long passages",
    information_search: "Finding information",
    reading_comprehensive: "Comprehension",
    reading_topic: "Finding the topic",
  },
}

const jlpt = z.number().int().min(1).max(5)
const id = z.number().int().positive().nullable()
const preferences = z.object({
  level: jlpt,
  otherLevels: z.array(jlpt).max(4),
  shuffle: z.boolean(),
  automaticReview: z.boolean().default(false),
  count: z.number().int().positive().max(50),
  timerDuration: z.number().int().min(0).max(60),
  requiredCorrectCount: z.number().int().min(1).max(10),
  course: id,
  unit: id,
  group: id,
  parts: z.array(z.enum(PartOfSpeech)),
  show: z.array(z.boolean()).min(4).max(5),
  ask: z.array(z.boolean()).min(4).max(5),
  questionType: z.enum([...Object.keys(questionTypes.grammar), ...Object.keys(questionTypes.reading)] as [
    GrammarQuestionType | ReadingQuestionType,
    ...(GrammarQuestionType | ReadingQuestionType)[],
  ]),
  useSRS: z.boolean(),
})

export type Preferences = z.infer<typeof preferences>

export function initialPreferences(
  subject: Subject,
  review: boolean,
  profileLevel: number,
  userId: string,
): Preferences {
  const saved = readPreference(userId, subject, preferences)
  const fields = subject === "words" ? cardFields.words : cardFields.kanji
  const draft: Preferences = saved ?? {
    level: profileLevel,
    otherLevels: [],
    shuffle: true,
    automaticReview: false,
    count: 10,
    timerDuration: 0,
    requiredCorrectCount: 3,
    course: null,
    unit: null,
    parts: [],
    group: null,
    show: fields.map((_, i) => i === 0),
    ask: fields.map((_, i) => i === 3),
    questionType: "all",
    useSRS: false,
  }
  return review ? reviewDefaults(subject, draft) : draft
}

export function remember(subject: Subject, p: Preferences, markStarted: boolean, userId: string) {
  if (subject === "grammar" && markStarted) writePreference(userId, "grammar-started", true)
  return writePreference(userId, subject, p)
}

export function configure(subject: Subject, p: Preferences, review: boolean): PracticeConfig {
  const { count, level, ask, show, group, course, unit } = p
  const shared = { shuffle_options: true, required_correct_count: p.requiredCorrectCount }
  const quiz = { ...shared, use_srs: review || p.useSRS, question_count: count, level: review ? 0 : level }
  if (subject === "grammar")
    return { subject, settings: { ...quiz, question_type: p.questionType as GrammarQuestionType } }
  if (subject === "reading")
    return { subject, settings: { ...quiz, question_type: p.questionType as ReadingQuestionType } }
  const useCourse = !review && subject === "words" && course !== null
  const useGroup = !review && !useCourse && group !== null
  return {
    subject,
    settings: {
      ...shared,
      card_count: count,
      shuffle_options: p.shuffle,
      automatic_review: (review && p.automaticReview) || undefined,
      flashcard_type: subject === "words" ? "word" : "kanji",
      content_source: review ? "srs" : useCourse ? "unit" : useGroup ? "group" : "jlpt",
      course_id: useCourse ? course : undefined,
      unit_id: useCourse ? (unit ?? undefined) : undefined,
      group_id: useGroup ? group : undefined,
      filters: {
        jlpt_levels: review || useCourse ? [] : [level, ...p.otherLevels],
        difficulty_levels: [],
        parts_of_speech: review || useCourse || subject === "kanji" ? [] : p.parts,
      },
      word_options:
        subject === "words"
          ? {
              show_kana: show[0],
              show_kanji: show[1],
              show_romaji: show[2],
              show_english: show[3],
              show_part_of_speech: show[4],
              ask_for_kana: ask[0],
              ask_for_kanji: ask[1],
              ask_for_romaji: ask[2],
              ask_for_english: ask[3],
              ask_for_part_of_speech: ask[4],
            }
          : undefined,
      kanji_options:
        subject === "kanji"
          ? {
              show_character: show[0],
              show_onyomi: show[1],
              show_kunyomi: show[2],
              show_english: show[3],
              ask_for_character: ask[0],
              ask_for_onyomi: ask[1],
              ask_for_kunyomi: ask[2],
              ask_for_english: ask[3],
            }
          : undefined,
    },
  }
}

import type { createApiService } from "@/services/api"
import type {
  ClipMedia,
  Flashcard,
  FlashcardConfig,
  FlashcardContent,
  FlashcardResult,
  GrammarQuestion,
  GrammarQuizConfig,
  GrammarResult,
  ReadingQuizConfig,
} from "@/types/api"

export const subjects = {
  words: { title: "Vocabulary", jp: "言葉" },
  kanji: { title: "Kanji", jp: "漢字" },
  reading: { title: "Reading", jp: "読解" },
  grammar: { title: "Grammar", jp: "文法" },
}
export type Subject = keyof typeof subjects
export type PracticeConfig =
  | { subject: "words" | "kanji"; settings: FlashcardConfig }
  | { subject: "grammar"; settings: GrammarQuizConfig }
  | { subject: "reading"; settings: ReadingQuizConfig }

export type Prompt = {
  id: number
  prompt: string[]
  options: string[]
  correct: number
  reveal?: { correct: FlashcardContent; choices: FlashcardContent[] }
  audio?: { text: string; path?: string | null }
  passage?: string | null
  explanation?: string | null
  feedback?: QuizFeedback
  quizQuestionType?: string
  clip?: ClipMedia
  clipType?: string
}
type QuizFeedback = {
  translation?: string
  glosses?: string[]
  explanation?: string
  structure?: string
  grammar_point_id?: number
}
export type Session = {
  id: number
  config: PracticeConfig
  prompts: Prompt[]
}
type StudyAPI = Pick<ReturnType<typeof createApiService>, "flashcardsV2" | "grammar" | "reading">

function plainText(content?: string | null) {
  return (content ?? "")
    .replace(/<br\s*\/?\s*>|<\/(p|div|tr|li)>/gi, "\n")
    .replace(/<rt>/gi, "（")
    .replace(/<\/rt>/gi, "）")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
}

function quizPrompt(question: GrammarQuestion & { feedback?: QuizFeedback }): Prompt {
  const feedback = question.feedback
  const explanation = feedback ? feedback.explanation : plainText(question.explanation)
  return {
    id: question.id,
    prompt: [plainText(question.question_text)],
    options: question.answers.map(plainText),
    correct: question.correct_index,
    passage: plainText(question.passage),
    explanation,
    feedback: feedback ?? { explanation },
    quizQuestionType: question.question_type,
  }
}

function cardPrompt(card: Flashcard, config: FlashcardConfig): Prompt {
  const fields: (keyof FlashcardContent)[] =
    config.flashcard_type === "word"
      ? ["kanji", "kana", "romaji", "english", "part_of_speech"]
      : ["character", "onyomi", "kunyomi", "meanings"]
  const options = config.word_options ?? config.kanji_options
  const automatic = config.content_source === "srs" && config.automatic_review
  const visible = (content: FlashcardContent, question: boolean) =>
    fields.flatMap((field) => {
      const name = field === "meanings" ? "english" : field
      const ask = options && Reflect.get(options, `ask_for_${name}`)
      const show = options && Reflect.get(options, `show_${name}`)
      const value = content[field]?.trim()
      return value && (automatic || (question ? show && !ask : ask)) ? [value] : []
    })
  const prompt = visible(card.question, true)
  const text = [
    card.question.kana,
    card.question.kanji,
    card.question.character,
    card.question.onyomi,
    card.question.kunyomi,
  ].find((value) => value && prompt.includes(value))
  return {
    id: card.id,
    prompt,
    options: card.options.map((choice) => visible(choice, false).join(" · ")),
    correct: card.correct_index,
    audio: text ? { text, path: card.audio_path } : undefined,
    reveal: {
      correct: {
        ...card.question,
        ...card.options[card.correct_index],
        ...card.answer,
        ...card.reveal?.correct,
      },
      choices: card.options.map((choice, index) => ({ ...choice, ...card.reveal?.choices[index] })),
    },
  }
}

export class SessionContentError extends Error {}

export async function begin(api: StudyAPI, config: PracticeConfig): Promise<Session> {
  let prompts: Prompt[]
  let id: number
  if (config.subject === "grammar" || config.subject === "reading") {
    const response =
      config.subject === "grammar"
        ? await api.grammar.start(config.settings)
        : await api.reading.start(config.settings)
    id = response.id
    prompts = (response.questions ?? []).map(quizPrompt)
  } else {
    const response = await api.flashcardsV2.start(config.settings)
    id = response.id
    prompts = (response.cards ?? []).map((card) => cardPrompt(card, config.settings))
    const key = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase()
    const questions = prompts.map((p) => key(p.prompt.join(" · ")))
    if (
      config.settings.automatic_review &&
      prompts.some(
        (p) => p.options[p.correct] && p.prompt.some((field) => key(field) === key(p.options[p.correct])),
      )
    ) {
      throw new SessionContentError("This card gives away its answer. Try another set.")
    }
    if (
      new Set(questions).size !== questions.length ||
      prompts.some((p) => new Set(p.options.map(key)).size !== p.options.length)
    ) {
      throw new SessionContentError("This set has repeated prompts or answers. Try another set.")
    }
  }
  if (!prompts.length) {
    const reviewing =
      "use_srs" in config.settings ? config.settings.use_srs : config.settings.content_source === "srs"
    throw new SessionContentError(
      reviewing
        ? "No reviews are due for this selection."
        : "No questions matched. Try another level or a wider selection.",
    )
  }
  if (
    !id ||
    new Set(prompts.map((p) => p.id)).size !== prompts.length ||
    prompts.some(
      (p) =>
        !Number.isSafeInteger(p.id) ||
        p.id <= 0 ||
        !p.prompt[0] ||
        !p.options[p.correct] ||
        p.options.length < 2 ||
        p.options.some((choice) => !choice),
    )
  ) {
    throw new SessionContentError(
      "This set has an incomplete question. Try a different set or change the options.",
    )
  }
  return { id, prompts, config }
}

export type Score = FlashcardResult | GrammarResult

export async function save(api: StudyAPI, session: Session, picks: number[]): Promise<Score> {
  const { id, config, prompts } = session
  if (prompts.length !== picks.length || prompts.some((p, i) => !p.options[picks[i]])) {
    throw new Error("Incomplete study session")
  }
  const answers = prompts.map((question, i) => ({ question_id: question.id, answer: picks[i] }))
  const submission = { session_id: id, answers }
  const result =
    config.subject === "grammar"
      ? await api.grammar.submit(submission)
      : config.subject === "reading"
        ? await api.reading.submit(submission)
        : await api.flashcardsV2.submit({
            session_id: id,
            answers: prompts.map((card, i) => ({ card_id: card.id, answer: picks[i] })),
          })
  if (
    result.session_id !== id ||
    result.total !== picks.length ||
    !Number.isInteger(result.correct_count) ||
    !Array.isArray(result.results) ||
    result.results.length !== prompts.length
  ) {
    throw new Error("Unexpected study result")
  }
  const details = new Map(
    result.results.map((row) => ["card_id" in row ? row.card_id : row.question_id, row]),
  )
  if (prompts.some((prompt, index) => details.get(prompt.id)?.user_answer !== picks[index])) {
    throw new Error("Unexpected study result")
  }
  return result
}

import type { UIMessage } from "ai"
import { ArrowUpLeft, LoaderCircle } from "lucide-react"
import { LearnerMochi } from "@/components/coach/mochi-rewards"
import { lazy, Suspense, useLayoutEffect, useRef } from "react"
import type { SystemPromptID } from "@/ai/prompts"
import styles from "./chat.module.css"
import { messageText } from "./transcript"

const Markdown = lazy(() =>
  import("@/components/ui/markdown").then(({ Markdown }) => ({ default: Markdown })),
)

export const tutorModes: Record<SystemPromptID, { description: string; examples: string[] }> = {
  "Grammar-Explainer": {
    description: "Explore a grammar pattern with examples and practice sentences.",
    examples: ["When do I use は instead of が?", "Help me practice ～たほうがいい."],
  },
  "grammar-focus": {
    description: "Write a Japanese sentence to get corrections and grammar notes.",
    examples: ["Check my particles in 友達を会いました。", "Is 昨日は暑いでした natural?"],
  },
  "sentence-construction": {
    description: "Start in English and build a Japanese sentence one hint at a time.",
    examples: ["I went to the library yesterday.", "I want to make dinner with my friends."],
  },
  "conversation-partner": {
    description: "Pick a topic or role and practice a back-and-forth conversation.",
    examples: ["Let’s order lunch at a café in Japanese.", "週末は何をしましたか？"],
  },
  "japanese-only": {
    description: "Ask in any language. Your tutor will reply in Japanese.",
    examples: ["やさしい日本語で話しましょう。", "東京のおすすめの場所を教えてください。"],
  },
  "vocabulary-builder": {
    description: "Learn related words and expressions for a topic you care about.",
    examples: ["Teach me five words for train travel.", "How are 見る and 観る different?"],
  },
  "speech-analysis-japanese": {
    description: "Paste a Japanese transcript for feedback on grammar and phrasing.",
    examples: ["私の趣味は本を読むことです。", "日本に行く時、温泉に入りたいです。"],
  },
}

interface ChatMessagesProps {
  messages: UIMessage[]
  busy: boolean
  prompt: SystemPromptID
  onExample: (value: string) => void
}

export function ChatMessages({ messages, busy, prompt, onExample }: ChatMessagesProps) {
  const log = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const last = messages.at(-1)
  useLayoutEffect(() => {
    const node = log.current
    if (node && (follow.current || last?.role === "user")) node.scrollTop = node.scrollHeight
  }, [messages, last, busy])

  if (!messages.length) {
    return (
      <div
        className={`${styles.column} ${styles.welcome} flex min-h-0 flex-1 flex-col overflow-y-auto py-3 sm:py-6`}
      >
        <div className="mx-auto my-auto w-full max-w-5xl text-center">
          <div className={styles.greeting}>
            <LearnerMochi
              pose="hello"
              alt=""
              width={124}
              height={110}
              className="mx-auto w-16 sm:w-28 lg:w-32 2xl:w-40"
            />
            <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl 2xl:text-4xl" lang="ja">
              こんにちは！
            </h2>
          </div>
          <p className="mt-2 mb-3 text-sm text-muted-foreground sm:mb-5 sm:text-base 2xl:text-lg">
            Choose a question to edit or write your own.
          </p>
          <div className="grid gap-2 text-left sm:grid-cols-2">
            {tutorModes[prompt].examples.map((example) => (
              <button
                type="button"
                key={example}
                onClick={() => onExample(example)}
                className="flex min-h-12 w-full items-center justify-between gap-3 border bg-background px-3 py-2 text-left text-sm leading-snug font-medium text-primary hover:bg-secondary focus-visible:-outline-offset-3 min-[380px]:text-base sm:min-h-14 sm:px-4 2xl:min-h-16 2xl:text-lg"
              >
                {example}
                <ArrowUpLeft className="size-5 shrink-0" aria-hidden />
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      role="log"
      aria-label="Conversation"
      aria-busy={busy}
      tabIndex={0}
      ref={log}
      onScroll={(event) => {
        const node = event.currentTarget
        follow.current = node.scrollHeight - node.scrollTop - node.clientHeight < 64
      }}
      className="min-h-0 flex-1 overflow-y-auto focus-visible:-outline-offset-3"
    >
      <div className={`${styles.column} space-y-6 py-5 text-base leading-7 [overflow-wrap:anywhere] sm:py-6`}>
        {messages.map((message) => {
          const text = messageText(message)
          if (!text) return null
          return message.role === "user" ? (
            <div key={message.id} className="ml-auto w-fit max-w-[min(92%,46rem)] bg-secondary px-4 py-3">
              <p className="mb-1 text-sm font-semibold text-secondary-foreground">You</p>
              <p className="whitespace-pre-wrap">{text}</p>
            </div>
          ) : (
            <div key={message.id} className="max-w-[46rem]">
              <p className="mb-2 text-sm font-semibold text-primary">Mochi · AI tutor</p>
              <div className="[&_code]:rounded-none [&_p]:my-2 [&_th]:border-border [&_td]:border-border [&_a]:text-primary">
                <Suspense fallback={<p className="whitespace-pre-wrap">{text}</p>}>
                  <Markdown>{text}</Markdown>
                </Suspense>
              </div>
            </div>
          )
        })}
        {busy && (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
            {last?.role === "assistant" && messageText(last) ? "Writing…" : "Thinking…"}
          </p>
        )}
      </div>
    </div>
  )
}

import type { UIMessage } from "ai"
import { ArrowUpLeft, LoaderCircle } from "lucide-react"
import { LearnerMochi } from "@/components/coach/mochi-rewards"
import { useLayoutEffect, useRef } from "react"
import type { SystemPromptID } from "@/ai/prompts"
import { Markdown } from "@/components/ui/markdown"
import { messageText } from "./transcript"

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
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-5">
        <div className="mx-auto my-auto w-full max-w-md text-center">
          <LearnerMochi pose="hello" alt="" width={124} height={110} className="mx-auto w-20 sm:w-28" />
          <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl" lang="ja">
            こんにちは！
          </h2>
          <p className="mt-2 mb-4 text-sm text-muted-foreground sm:text-base">
            Choose a question to edit or write your own.
          </p>
          <div className="divide-y border-y">
            {tutorModes[prompt].examples.map((example) => (
              <button
                type="button"
                key={example}
                onClick={() => onExample(example)}
                className="flex min-h-12 w-full items-center justify-between gap-3 px-2 py-3 text-left font-medium text-primary hover:bg-secondary"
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
      className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4 leading-relaxed [overflow-wrap:anywhere] sm:p-6"
    >
      {messages.map((message) => {
        const text = messageText(message)
        if (!text) return null
        return message.role === "user" ? (
          <div key={message.id} className="ml-auto w-fit max-w-[92%] bg-secondary px-4 py-3 sm:max-w-[80%]">
            <p className="mb-1 text-sm font-semibold text-secondary-foreground">You</p>
            <p className="whitespace-pre-wrap">{text}</p>
          </div>
        ) : (
          <div key={message.id} className="max-w-prose">
            <p className="mb-2 text-sm font-semibold text-primary">Mochi · AI tutor</p>
            <div className="[&_code]:rounded-none [&_p]:my-2 [&_th]:border-border [&_td]:border-border [&_a]:text-primary">
              <Markdown>{text}</Markdown>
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
  )
}

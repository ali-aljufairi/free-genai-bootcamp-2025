import Link from "next/link"
import { ReadingText } from "@/components/study/furigana"
import type { Prompt } from "./session"

const japanese = /([\u3005\u3040-\u30ff\u3400-\u9fff]+(?:[（(][\u3040-\u30ff]+[）)])?)/u

function FeedbackText({ text }: { text: string }) {
  return text.split(japanese).map((part, index) =>
    index % 2 ? (
      <span key={index} lang="ja">
        <ReadingText text={part} />
      </span>
    ) : (
      part
    ),
  )
}

export function Feedback({ prompt }: { prompt: Prompt }) {
  const feedback = prompt.feedback
  if (!feedback) {
    return prompt.explanation ? (
      <p className="mt-2 leading-relaxed whitespace-pre-line">
        <FeedbackText text={prompt.explanation} />
      </p>
    ) : null
  }
  const { translation, explanation, structure, grammar_point_id: grammarId } = feedback
  const glosses = feedback.glosses?.length === prompt.options.length ? feedback.glosses : undefined
  const reportSubject = encodeURIComponent(`Sorami question ${prompt.id} (${prompt.quizQuestionType})`)

  return (
    <div className="mt-4 space-y-4 text-sm leading-relaxed">
      {translation && (
        <div>
          <h3 className="font-semibold">Translation</h3>
          <p className="whitespace-pre-line">
            <FeedbackText text={translation} />
          </p>
        </div>
      )}
      {glosses && (
        <div>
          <h3 className="font-semibold">Choice meanings</h3>
          <ol className="list-decimal space-y-1 pl-5">
            {glosses.map((gloss, index) => (
              <li key={index}>
                <strong lang="ja">
                  <ReadingText text={prompt.options[index]} />
                </strong>
                {" — "}
                <FeedbackText text={gloss} />
              </li>
            ))}
          </ol>
        </div>
      )}
      {explanation ? (
        <div>
          <h3 className="font-semibold">Explanation</h3>
          <p className="whitespace-pre-line">
            <FeedbackText text={explanation} />
          </p>
        </div>
      ) : (
        !structure && <p className="text-muted-foreground">No explanation for this item yet</p>
      )}
      {structure && (
        <div>
          <h3 className="font-semibold">Structure</h3>
          <p className="whitespace-pre-line">
            <FeedbackText text={structure} />
          </p>
        </div>
      )}
      <div className="flex flex-wrap gap-x-5">
        {grammarId && (
          <Link
            href={`/grammar/${grammarId}`}
            className="inline-flex min-h-11 items-center text-primary underline"
          >
            View grammar point
          </Link>
        )}
        {prompt.quizQuestionType && (
          <a
            href={`mailto:support@aljufairi.org?subject=${reportSubject}`}
            className="inline-flex min-h-11 items-center text-primary underline"
          >
            Report this question
          </a>
        )}
      </div>
    </div>
  )
}

import Link from "next/link"
import { ArrowLeft, ArrowRight } from "lucide-react"
import { SubscriptionGate } from "@/components/subscription/subscription-gate"

const paths = [
  ["words", "言葉", "Vocabulary practice", "The same word cards and settings as in Study."],
  ["kanji", "漢字", "Kanji", "Match characters with readings and meanings."],
]

export default function FlashcardsPage() {
  return (
    <SubscriptionGate feature="Flashcards">
      <section className="mx-auto max-w-4xl">
        <Link
          href="/study"
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          Study activities
        </Link>
        <h1 className="mt-1 mb-7 text-4xl font-bold tracking-tight">Flashcards</h1>
        <div className="border-t border-border">
          {paths.map(([path, jp, title, detail]) => (
            <Link
              key={path}
              href={`/study/${path}`}
              className="flex items-center gap-4 border-b border-border py-6 hover:text-primary md:gap-8"
            >
              <span lang="ja" className="font-serif text-3xl font-bold text-primary md:text-5xl">
                {jp}
              </span>
              <div className="flex-1">
                <h2 className="text-2xl font-semibold">{title}</h2>
                <p className="text-muted-foreground">{detail}</p>
              </div>
              <ArrowRight className="size-5 shrink-0 text-primary" />
            </Link>
          ))}
        </div>
        <Link
          href="/srs-review"
          className="mt-6 inline-flex min-h-11 items-center gap-3 text-primary hover:underline"
        >
          Review earlier cards <ArrowRight className="size-4" />
        </Link>
      </section>
    </SubscriptionGate>
  )
}

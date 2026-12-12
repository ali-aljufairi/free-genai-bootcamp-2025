import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Card } from "@/components/ui/card"

const reviews = [
  {
    href: "/srs-review/vocabulary",
    title: "Vocabulary",
    japanese: "単語",
    description: "Recall the readings and meanings of words you’ve studied.",
  },
  {
    href: "/srs-review/grammar",
    title: "Grammar",
    japanese: "文法",
    description: "Revisit grammar patterns in the context of a sentence.",
  },
]

export default function SRSReviewPage() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="font-display text-4xl font-medium tracking-tight sm:text-5xl">Review</h1>
        <span lang="ja" className="text-base tracking-widest text-sea">復習</span>
      </header>

      <Card className="glass-card divide-y overflow-hidden rounded-2xl">
        <div className="bg-secondary/50 px-5 py-5 sm:px-8">
          <h2 className="text-lg font-semibold">Due for review</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Pick a subject to practice the items scheduled for you.
          </p>
        </div>

        {reviews.map(({ href, title, japanese, description }) => (
          <Link
            key={href}
            href={href}
            className="group flex items-center gap-4 px-5 py-7 transition-colors hover:bg-secondary/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:gap-8 sm:px-8 sm:py-10"
          >
            <span lang="ja" className="shrink-0 font-serif text-xl tracking-wider text-sea sm:text-3xl">
              {japanese}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-2xl font-medium tracking-tight sm:text-3xl">{title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
            </div>
            <span className="flex shrink-0 items-center gap-2 text-sm font-semibold text-sea">
              <span className="hidden sm:inline">Start review</span>
              <ArrowRight aria-hidden="true" className="size-5 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
            </span>
          </Link>
        ))}

        <div className="px-5 py-6 sm:px-8">
          <h2 className="font-medium">How spaced repetition works</h2>
          <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted-foreground">
            Items you find difficult come back sooner. As you remember them more easily, Sorami waits
            longer before asking you to review them again.
          </p>
        </div>
      </Card>
    </div>
  )
}

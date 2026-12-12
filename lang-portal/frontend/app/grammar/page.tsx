import { Suspense } from "react"
import { SubscriptionGate } from "@/components/subscription/subscription-gate"
import { LibraryLoading } from "@/components/vocabulary/library-controls"
import { GrammarBrowser } from "@/components/grammar/GrammarBrowser"

export const metadata = { title: "Grammar", robots: { index: false } }

export default function GrammarPage() {
  return (
    <SubscriptionGate feature="Grammar Browser">
      <Suspense fallback={<LibraryLoading label="Loading grammar…" />}>
        <GrammarBrowser />
      </Suspense>
    </SubscriptionGate>
  )
}

import { Suspense } from "react"
import { VocabularyBrowser } from "@/components/vocabulary/vocabulary-browser"
import { LibraryLoading } from "@/components/vocabulary/library-controls"
import { SubscriptionGate } from "@/components/subscription/subscription-gate"

export const metadata = { title: "Vocabulary", robots: { index: false } }

export default function VocabularyPage() {
  return (
    <SubscriptionGate feature="Vocabulary Browser">
      <Suspense fallback={<LibraryLoading />}>
        <VocabularyBrowser />
      </Suspense>
    </SubscriptionGate>
  )
}

import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { VocabularyBrowser } from "@/components/vocabulary/vocabulary-browser";
import { SubscriptionGate } from "@/components/subscription/subscription-gate";

export default function VocabularyPage() {
  return (
    <SubscriptionGate feature="Vocabulary Browser">
      <Suspense fallback={
        <div role="status" className="flex min-h-80 items-center justify-center gap-3 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" /> Loading vocabulary
        </div>
      }>
        <VocabularyBrowser />
      </Suspense>
    </SubscriptionGate>
  );
}

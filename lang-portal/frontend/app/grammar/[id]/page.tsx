"use client";

import { useGrammarDetail } from "@/hooks/api/useGrammar";
import { GrammarDetail } from "@/components/grammar/GrammarDetail";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft } from "lucide-react";
import { SubscriptionGate } from "@/components/subscription/subscription-gate";
import Link from "next/link";
import { useParams } from "next/navigation";

export default function GrammarDetailPage() {
  const params = useParams();
  const id = parseInt(params.id as string, 10);
  const { data, isLoading, error } = useGrammarDetail(id);

  return (
    <SubscriptionGate feature="Grammar Browser">
      <article className="glass-card rounded-sm border border-border hover:!transform-none hover:!shadow-none hover:before:!opacity-0">
        <nav className="border-b border-border px-5 py-3 sm:px-6">
          <Link
            href="/grammar"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Grammar
          </Link>
        </nav>

        {isLoading && (
          <div className="space-y-4 px-5 py-6 sm:px-6">
            <Skeleton className="h-9 w-56" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        )}

        {error && (
          <p role="alert" className="px-5 py-6 text-sm text-destructive sm:px-6">
            Failed to load grammar point. Please try again later.
          </p>
        )}

        {!isLoading && !error && data && <GrammarDetail grammarPoint={data} />}
      </article>
    </SubscriptionGate>
  );
}

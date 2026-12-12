"use client";

import { AlertCircle, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { GrammarDetail } from "@/components/grammar/GrammarDetail";
import { SubscriptionGate } from "@/components/subscription/subscription-gate";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useGrammarDetail } from "@/hooks/api/useGrammar";

function GrammarEntry() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading, error } = useGrammarDetail(Number(id));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <Link href="/grammar" className="inline-flex items-center gap-2 py-2 text-sm font-medium text-sea hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to grammar
      </Link>
      <Card className="glass-card overflow-hidden rounded-2xl">
        {isLoading ? (
          <div role="status" className="space-y-6 p-6 sm:p-10">
            <span className="sr-only">Loading grammar point</span>
            <Skeleton className="h-12 w-1/3" />
            <Skeleton className="h-24" />
            <Skeleton className="h-48" />
          </div>
        ) : error || !data ? (
          <p role="alert" className="flex items-center justify-center gap-2 p-8 text-vermilion">
            <AlertCircle className="size-4 shrink-0" />
            This grammar point couldn’t load. Please try again later.
          </p>
        ) : (
          <GrammarDetail key={data.id} grammarPoint={data} />
        )}
      </Card>
    </div>
  );
}

export default function GrammarDetailPage() {
  return (
    <SubscriptionGate feature="Grammar Browser">
      <GrammarEntry />
    </SubscriptionGate>
  );
}

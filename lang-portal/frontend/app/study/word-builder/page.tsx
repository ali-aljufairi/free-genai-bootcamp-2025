"use client"

import Link from "next/link"
import { useAuth } from "@clerk/nextjs"
import { ArrowLeft } from "lucide-react"
import { WordBuilderConfig } from "@/components/study/configs/word-builder-config"
import { WordBuilderGame } from "@/components/study/word-builder/word-builder-game"
import { useStartWordBuilder } from "@/hooks/api/use-word-builder"
import { SubscriptionGate } from "@/components/subscription/subscription-gate"

export default function WordBuilderPage() {
  const { userId } = useAuth()
  return <SubscriptionGate feature="Word Builder">{userId && <WordBuilder key={userId} />}</SubscriptionGate>
}

function WordBuilder() {
  const start = useStartWordBuilder()
  return (
    <section className="mx-auto max-w-5xl">
      <Link
        href="/study"
        className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" />
        Study activities
      </Link>
      <h1 className="mt-1 mb-5 text-3xl font-bold tracking-tight sm:mb-7 sm:text-4xl">Word Builder</h1>
      {start.data ? (
        <WordBuilderGame session={start.data} onComplete={start.reset} />
      ) : (
        <WordBuilderConfig onStart={start.mutate} isLoading={start.isPending} error={start.isError} />
      )}
    </section>
  )
}

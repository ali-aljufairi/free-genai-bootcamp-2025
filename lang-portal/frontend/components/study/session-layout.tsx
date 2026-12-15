"use client"

import { useCallback, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { SubscriptionGate } from "@/components/subscription/subscription-gate"

export function useSessionProps(sessionId: string) {
  const router = useRouter()
  const onComplete = useCallback(() => router.push("/dashboard"), [router])
  return { sessionId, onComplete }
}

export function SessionLayout({
  title,
  workspace = false,
  children,
}: {
  title: string
  workspace?: boolean
  children: ReactNode
}) {
  return (
    <SubscriptionGate feature={title}>
      <div
        data-chat-workspace={workspace || undefined}
        className={workspace ? "flex h-full min-h-0 flex-col" : "mx-auto max-w-6xl"}
      >
        <div
          className={
            workspace
              ? "mb-3 flex min-h-11 shrink-0 items-center gap-4"
              : "mb-5 flex min-h-11 items-center gap-4"
          }
        >
          <Link
            href="/study"
            aria-label="Study activities"
            className="grid size-11 place-items-center text-primary hover:bg-muted"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <h1
            className={
              workspace
                ? "text-xl font-bold tracking-tight sm:text-2xl"
                : "text-2xl font-bold tracking-tight sm:text-3xl"
            }
          >
            {title}
          </h1>
        </div>
        {children}
      </div>
    </SubscriptionGate>
  )
}

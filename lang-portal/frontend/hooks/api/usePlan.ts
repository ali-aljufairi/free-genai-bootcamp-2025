"use client"

import { useAuth, useClerk } from "@clerk/nextjs"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createContext, useContext, useState } from "react"
import { useApiClient } from "@/hooks/useApiClient"
import { planKey, planStreamTimeoutMs, type LearnerStart } from "@/lib/learner-start"

export type Plan = {
  plan: "free" | "basic" | "pro"
  trial_ends_at?: string
  trial_used?: boolean
}

const subscription = "/api/langportal/subscription"
const freshness = 30_000

type TakePlan = (owner: string) => LearnerStart["pendingPlan"]
export const InitialPlan = createContext<TakePlan | null>(null)

export function useInitialPlan(start?: LearnerStart) {
  // Only the first lookup in this account's query client may consume the stream.
  const [take] = useState<TakePlan | null>(() => {
    if (!start?.pendingPlan) return null
    const { owner, fetchedAt } = start
    let pending: LearnerStart["pendingPlan"] = start.pendingPlan
    return (userId: string) => {
      if (owner !== userId || !pending) return
      const first = pending
      pending = undefined
      if (Math.abs(Date.now() - fetchedAt) < freshness) return first
    }
  })
  return take
}

async function streamedPlan(pending: Promise<Plan | undefined>, signal: AbortSignal) {
  // A broken response stream must not leave the subscription gate waiting indefinitely.
  let timer: ReturnType<typeof setTimeout> | undefined
  const stop = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), planStreamTimeoutMs)
  })
  try {
    const plan = await Promise.race([pending, stop]).catch(() => undefined)
    signal.throwIfAborted()
    if (plan?.trial_ends_at !== undefined && !(Date.parse(plan.trial_ends_at) > Date.now())) return
    return plan
  } finally {
    clearTimeout(timer)
  }
}

export function usePlan() {
  const { isSignedIn, userId } = useAuth()
  const client = useApiClient()
  const take = useContext(InitialPlan)
  return useQuery({
    queryKey: planKey(userId),
    enabled: !!isSignedIn && !!userId,
    queryFn: async ({ signal }) => {
      const pending = userId && take?.(userId)
      if (pending) {
        const plan = await streamedPlan(pending, signal)
        if (plan) return plan
      }
      return client.get<Plan>(subscription + "/plan", { signal })
    },
    staleTime: freshness,
    refetchOnWindowFocus: "always",
    refetchInterval: ({ state }) => {
      const end = state.data?.trial_ends_at
      if (!end) return false
      const remaining = Date.parse(end) - Date.now()
      return remaining > 0 ? Math.min(86_400_000, remaining + 250) : 60_000
    },
  })
}

export function useRedeemTrial() {
  const { userId } = useAuth()
  const clerk = useClerk()
  const client = useApiClient()
  const cache = useQueryClient()
  const queryKey = planKey(userId)
  return useMutation({
    gcTime: 0,
    retry: false,
    mutationFn: (code: string) => {
      if (!userId || clerk.user?.id !== userId) throw new Error("Please sign in again.")
      return client.post<Plan>(subscription + "/trial/redeem", { code: code.trim() })
    },
    onSuccess: async (data) => {
      await cache.cancelQueries({ queryKey })
      if (clerk.user?.id !== userId) return
      cache.setQueryData(queryKey, data)
      void cache.invalidateQueries({ queryKey: ["user", "profile", userId] })
      void cache.invalidateQueries({ queryKey: ["companion-usage", userId] })
      void cache.invalidateQueries({ queryKey: ["dashboard", userId] })
    },
  })
}

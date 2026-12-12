"use client"

import { useAuth, useClerk } from "@clerk/nextjs"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useApiClient } from "@/hooks/useApiClient"

type Plan = {
  plan: "free" | "basic" | "pro"
  trial_ends_at?: string
  trial_used?: boolean
}

const planKey = (userId: string | null | undefined) => ["user", "plan", userId] as const
const subscription = "/api/langportal/subscription"

export function usePlan() {
  const { isSignedIn, userId } = useAuth()
  const client = useApiClient()
  return useQuery({
    queryKey: planKey(userId),
    enabled: !!isSignedIn && !!userId,
    queryFn: ({ signal }) => client.get<Plan>(subscription + "/plan", { signal }),
    staleTime: 30_000,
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

"use client"

import { useAuth, useClerk } from "@clerk/nextjs"
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"

export interface GrammarPoint {
  id: number
  key: string
  base_form: string
  level: string
  structure?: string | null
  is_learned?: boolean
}

export interface GrammarExample {
  id: number
  japanese: string
  english: string
}

interface GrammarDetails {
  meaning?: string | null
  notes?: string | null
  caution?: string[] | null
  fun_fact?: string | null
}

export interface GrammarReading {
  kanji: string
  reading: string
  position: number
}

export interface GrammarPointDetail extends GrammarPoint {
  examples: GrammarExample[] | null
  details?: GrammarDetails | null
  readings: GrammarReading[] | null
}

export function useGrammarList() {
  const { isSignedIn, userId } = useAuth()
  const client = useApiClient()
  return useQuery({
    queryKey: ["grammar", "list", userId],
    queryFn: async ({ signal }) => {
      const points = await client.get<GrammarPoint[]>("/api/langportal/grammar", { signal })
      if (!Array.isArray(points)) throw new Error("Invalid grammar list")
      return points
    },
    enabled: !!isSignedIn,
    staleTime: 0,
    retry: false,
  })
}

export function useGrammarDetail(id: number | undefined) {
  const { isSignedIn, userId } = useAuth()
  const client = useApiClient()
  return useQuery({
    queryKey: ["grammar", "detail", userId, id],
    queryFn: async ({ signal }) => {
      const point = await client.get<GrammarPointDetail>(`/api/langportal/grammar/${id}`, { signal })
      if (!point || point.id !== id) throw new Error("Invalid grammar point")
      return point
    },
    enabled: !!isSignedIn && !!id,
    retry: false,
    staleTime: 0,
  })
}

export function useMarkGrammarAsLearned(id: number) {
  const { userId } = useAuth()
  const clerk = useClerk()
  const client = useApiClient()
  const cache = useQueryClient()
  const mutationKey = ["grammar", "learned", userId, id]
  const detailKey = ["grammar", "detail", userId, id]
  const listKey = ["grammar", "list", userId]
  const pending = useIsMutating({ mutationKey })

  const mutation = useMutation({
    mutationKey,
    networkMode: "always",
    scope: { id: `learn-${userId}-${id}` },
    retry: false,
    mutationFn: async () => {
      if (!userId || clerk.user?.id !== userId) throw new Error("Sign in again.")
      if (cache.getQueryData<GrammarPointDetail>(detailKey)?.is_learned) return
      const result = await createApiService(client).grammar.markAsLearned(id)
      if (result.grammar_id !== id) throw new Error("Couldn’t confirm the learned grammar point.")
    },
    onSuccess: async () => {
      await Promise.all([
        cache.cancelQueries({ queryKey: detailKey }),
        cache.cancelQueries({ queryKey: listKey }),
      ])
      cache.setQueryData<GrammarPointDetail>(detailKey, (point) => point && { ...point, is_learned: true })
      cache.setQueryData<GrammarPoint[]>(listKey, (points) =>
        points?.map((point) => (point.id === id ? { ...point, is_learned: true } : point)),
      )
      void cache.invalidateQueries({ queryKey: ["grammar", "recent"] })
      void cache.invalidateQueries({ queryKey: ["dashboard", userId] })
    },
    onError: () => {
      void cache.invalidateQueries({ queryKey: detailKey })
      void cache.invalidateQueries({ queryKey: listKey })
    },
  })
  return { ...mutation, isPending: mutation.isPending || pending > 0 }
}

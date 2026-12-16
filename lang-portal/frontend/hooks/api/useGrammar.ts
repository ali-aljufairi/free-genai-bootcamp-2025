"use client"

import { useAuth, useClerk } from "@clerk/nextjs"
import { queryOptions, useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ApiClient } from "@/lib/api-client"
import { inlineReadings, useFuriganaMode, type ReadingSpan } from "@/components/study/furigana"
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
  spans?: ReadingSpan[]
}

interface GrammarRelation {
  id: number
  pattern: string
  description: string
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
  relations?: GrammarRelation[]
  details?: GrammarDetails | null
  readings: GrammarReading[] | null
}

export function grammarListQuery(client: ApiClient, userId: string | null | undefined) {
  return queryOptions({
    queryKey: ["grammar", "list", userId],
    queryFn: async ({ signal }) => {
      const points = await client.get<GrammarPoint[]>("/api/langportal/grammar", { signal })
      if (!Array.isArray(points)) throw new Error("Invalid grammar list")
      return points
    },
    staleTime: 30_000,
    retry: false,
  })
}

export function useGrammarList() {
  const { isSignedIn, userId } = useAuth()
  const client = useApiClient()
  return useQuery({
    ...grammarListQuery(client, userId),
    enabled: !!isSignedIn,
  })
}

export function grammarDetailQuery(
  client: ApiClient,
  userId: string | null | undefined,
  id: number | undefined,
  readings: boolean,
) {
  return queryOptions({
    queryKey: ["grammar", "detail", userId, id],
    queryFn: async ({ signal }) => {
      const result = await client.get<GrammarPointDetail & { furigana?: unknown }>(
        `/api/langportal/grammar/${id}${readings ? "?furigana=1" : ""}`,
        { signal },
      )
      if (!result || result.id !== id) throw new Error("Invalid grammar point")
      const { furigana, ...point } = result
      const spans = inlineReadings(furigana, point.examples?.length ?? 0)
      if (spans && point.examples)
        point.examples = point.examples.map((example, i) => ({ ...example, spans: spans[i] }))
      return point
    },
    staleTime: 30_000,
    retry: false,
  })
}

export function useGrammarDetail(id: number | undefined) {
  const { isSignedIn, userId } = useAuth()
  const client = useApiClient()
  const readings = useFuriganaMode() !== "off"
  return useQuery({
    ...grammarDetailQuery(client, userId, id, readings),
    enabled: !!isSignedIn && !!id,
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

"use client"

import { queryOptions, useQuery } from "@tanstack/react-query"
import { useAuth } from "@clerk/nextjs"
import { useApiClient } from "@/hooks/useApiClient"
import type { ApiClient } from "@/lib/api-client"
import type { Word } from "@/types/api"

interface WordSearchParams {
  q?: string
  jlpt?: number
  part_of_speech?: string
  level?: number
  has_kanji?: boolean
  correct_count?: number
  group_id?: number | string
  page?: number
}

export const PAGE_SIZE = 20

export function wordPageQuery(
  client: ApiClient,
  userId: string | null | undefined,
  { page = 1, ...filters }: WordSearchParams = {},
) {
  return queryOptions({
    queryKey: ["words", userId, filters.group_id ? "group" : "catalog", filters, page],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String((page - 1) * PAGE_SIZE) })
      for (const [key, value] of Object.entries(filters)) {
        if (value != null && value !== "") params.set(key, String(value))
      }
      const data = await client.get<{ items: Word[]; total: number }>(
        `/api/langportal/words/search?${params}`,
        { signal },
      )
      if (!Array.isArray(data.items) || !Number.isSafeInteger(data.total) || data.total < 0) {
        throw new Error("Invalid vocabulary page")
      }
      return { ...data, page, pageSize: PAGE_SIZE, totalPages: Math.ceil(data.total / PAGE_SIZE) }
    },
    retry: false,
    staleTime: 60_000,
  })
}

export function useWords(params: WordSearchParams = {}, enabled = true) {
  const { userId, isLoaded, isSignedIn } = useAuth()
  const client = useApiClient()
  const query = useQuery({ ...wordPageQuery(client, userId, params), enabled: enabled && !!isSignedIn })

  return { ...query, isLoading: enabled && (!isLoaded || query.isLoading) }
}

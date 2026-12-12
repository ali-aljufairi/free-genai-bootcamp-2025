"use client"

import { useQuery } from "@tanstack/react-query"
import { useAuth } from "@clerk/nextjs"
import { useApiClient } from "@/hooks/useApiClient"
import { PAGE_SIZE } from "./useWord"

interface KanjiSearchParams {
  q?: string
  jlpt?: number
  strokes_min?: number
  strokes_max?: number
  has_svg?: boolean
  frequency_min?: number
  frequency_max?: number
  onyomi?: boolean
  kunyomi?: boolean
  components?: string
  group_id?: number | string
  sort_by?: "frequency"
  page?: number
}

export interface LibraryKanji {
  id: number
  group_ids: number[]
  character: string
  meanings?: string[] | string | null
  heisig_en?: string | null
  onyomi?: string | null
  kunyomi?: string | null
  frequency?: number | null
  stroke_count?: number | null
  audio_path?: string | null
  jlpt?: number | null
}

export function useKanji({ page = 1, ...filters }: KanjiSearchParams = {}, enabled = true) {
  const { userId, isLoaded, isSignedIn } = useAuth()
  const client = useApiClient()
  const query = useQuery({
    queryKey: ["kanji", userId, filters.group_id ? "group" : "catalog", filters, page],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
      for (const [key, value] of Object.entries(filters)) {
        if (value != null && value !== "") params.set(key, String(value))
      }
      const data = await client.get<{ items: LibraryKanji[]; total: number }>(
        `/api/langportal/kanji?${params}`,
        { signal },
      )
      if (!Array.isArray(data.items) || !Number.isSafeInteger(data.total) || data.total < 0) {
        throw new Error("Invalid kanji page")
      }
      return { ...data, page, pageSize: PAGE_SIZE, totalPages: Math.ceil(data.total / PAGE_SIZE) }
    },
    enabled: enabled && !!isSignedIn,
    retry: false,
    staleTime: 60_000,
  })
  return { ...query, isLoading: enabled && (!isLoaded || query.isLoading) }
}

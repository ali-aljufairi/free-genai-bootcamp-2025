import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"
import type { WordBuilderConfig, WordBuilderRefreshRequest, WordBuilderResults } from "@/types/api"

export function useStartWordBuilder() {
  const { wordBuilder } = createApiService(useApiClient())
  return useMutation({
    mutationFn: async (config: WordBuilderConfig) => {
      const session = await wordBuilder.start(config)
      if (
        !Number.isInteger(session.session_id) ||
        session.session_id <= 0 ||
        !session.kanji?.length ||
        !session.valid_words?.length ||
        !(session.time_limit > 0)
      ) {
        throw new Error("No playable board")
      }
      return session
    },
    retry: false,
  })
}

export function useRefreshKanji() {
  const { wordBuilder } = createApiService(useApiClient())
  return useMutation({
    mutationFn: async (request: WordBuilderRefreshRequest) => {
      const board = await wordBuilder.refresh(request)
      if (!board.kanji?.length || !board.valid_words?.length) throw new Error("No playable board")
      return board
    },
    retry: false,
  })
}

export function useSubmitWordBuilder() {
  const { wordBuilder } = createApiService(useApiClient())
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async (results: WordBuilderResults) => {
      const score = await wordBuilder.submit(results)
      if (score.session_id !== results.session_id) throw new Error("Unexpected result")
      return score
    },
    retry: false,
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ["dashboard"] })
      void cache.invalidateQueries({ queryKey: ["mochi"] })
    },
  })
}

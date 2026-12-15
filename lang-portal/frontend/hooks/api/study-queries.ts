import { queryOptions } from "@tanstack/react-query"
import { clipLibraryKey } from "@/lib/learner-start"
import type { ApiClient } from "@/lib/api-client"
import { createApiService } from "@/services/api"

type Account = string | null | undefined

export function groupsQuery(client: ApiClient, userId: Account) {
  return queryOptions({
    queryKey: ["groups", userId],
    queryFn: async ({ signal }) => {
      const groups = await createApiService(client).group.getGroups(signal)
      if (!Array.isArray(groups)) throw new Error("Invalid group list")
      return groups
    },
    staleTime: 60_000,
    retry: false,
  })
}

export function coursesQuery(client: ApiClient, userId: Account) {
  return queryOptions({
    queryKey: ["courses", userId],
    queryFn: createApiService(client).flashcardsV2.courses,
    retry: false,
  })
}

export function clipLibraryQuery(client: ApiClient, userId: string) {
  return queryOptions({
    queryKey: clipLibraryKey(userId),
    queryFn: createApiService(client).clips.library,
    retry: false,
  })
}

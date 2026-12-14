"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useAuth, useClerk } from "@clerk/nextjs"
import { toast } from "sonner"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"
import type { LibraryGroup } from "@/types/api"
export type { LibraryGroup } from "@/types/api"
import { useAccountProfile } from "./useUserSettings"

export interface UserProfile {
  user: {
    id: number
    favorite_group_id?: number | null
    display_name?: string | null
    email?: string
  }
  settings: {
    user_id: number
    current_jlpt_level: number
    hide_english: boolean
    ui_language: string
    timezone: string
    daily_review_target: number
    jlpt_level_assessed_at?: string | null
    jlpt_level_assessment_method?: string | null
  }
  [key: string]: unknown
}

export function useGroups() {
  const { isLoaded, isSignedIn, userId } = useAuth()
  const client = useApiClient()
  const query = useQuery({
    queryKey: ["groups", userId],
    queryFn: async ({ signal }) => {
      const groups = await client.get<LibraryGroup[]>("/api/langportal/groups", { signal })
      if (!Array.isArray(groups)) throw new Error("Invalid group list")
      return groups
    },
    enabled: !!isSignedIn,
    staleTime: 60_000,
    retry: false,
  })
  return { ...query, isLoading: !isLoaded || query.isLoading }
}

export function useUserProfile() {
  const { isLoaded } = useAuth()
  const query = useAccountProfile()
  return {
    ...query,
    isLoading: !isLoaded || query.isLoading,
    favoriteGroupId: query.data?.user?.favorite_group_id ?? null,
  }
}

export function useGroupApi() {
  const { userId } = useAuth()
  const clerk = useClerk()
  const api = createApiService(useApiClient())
  const cache = useQueryClient()
  const groupsKey = ["groups", userId] as const
  const profileKey = ["user", "profile", userId] as const

  function assertSignedIn() {
    if (!userId || clerk.user?.id !== userId) throw new Error("Please sign in again.")
  }

  async function setFavorite(groupId: number | null) {
    assertSignedIn()
    const result = await api.user.setFavoriteGroup(groupId)
    if (!result.success) throw new Error("Could not save the favorite group.")
    await cache.cancelQueries({ queryKey: profileKey })
    cache.setQueryData<UserProfile>(
      profileKey,
      (profile) =>
        profile && {
          ...profile,
          user: { ...profile.user, favorite_group_id: groupId },
        },
    )
  }

  return { userId, cache, groupsKey, profileKey, api: api.group, assertSignedIn, setFavorite }
}

export function useSaveGroup() {
  const { cache, groupsKey, api, assertSignedIn } = useGroupApi()
  return useMutation({
    networkMode: "always",
    mutationFn: async ({
      id,
      name,
      description,
    }: {
      id?: number
      name: string
      description: string
    }): Promise<LibraryGroup> => {
      assertSignedIn()
      const group: LibraryGroup = id
        ? await api.updateGroup(id, { name, description })
        : await api.createGroup({ name, description: description || undefined })
      if (!group?.id) throw new Error("Could not confirm the saved group.")
      return group
    },
    onSuccess: async (group, { id }) => {
      await cache.cancelQueries({ queryKey: groupsKey })
      cache.setQueryData<LibraryGroup[]>(groupsKey, (groups) => {
        if (!groups) return groups
        return groups.some((item) => item.id === group.id)
          ? groups.map((item) => (item.id === group.id ? group : item))
          : [...groups, group]
      })
      toast.success(id ? "Group updated" : "Group created", { description: group.name })
      void cache.invalidateQueries({ queryKey: groupsKey })
    },
  })
}

export function useSetFavoriteGroup() {
  const { setFavorite, userId, cache, profileKey } = useGroupApi()
  return useMutation({
    networkMode: "always",
    mutationFn: setFavorite,
    scope: { id: `favorite-${userId}` },
    onSuccess: (_, id) => toast.success(id ? "Favorite group updated" : "Favorite group cleared"),
    onError: () => {
      toast.error("Couldn’t update your favorite group. Try again.")
      void cache.invalidateQueries({ queryKey: profileKey })
    },
  })
}

"use client"

import { useAuth, useClerk } from "@clerk/nextjs"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useApiClient } from "@/hooks/useApiClient"
import {
  dashboardNameKey,
  dashboardProfilePath,
  settingsKey,
  type DashboardStart,
} from "@/lib/dashboard-start"
import type { UserProfile } from "./useGroup"

export type UserSettings = UserProfile["settings"]
export type SettingsPatch = Partial<
  Pick<
    UserSettings,
    "current_jlpt_level" | "daily_review_target" | "hide_english" | "ui_language" | "timezone"
  >
>

const profileUrl = "/api/langportal/users/me"
const settingsUrl = `${profileUrl}/settings`
const profileKey = (userId: string | null | undefined) => ["user", "profile", userId] as const

export function useDashboardName() {
  const { isSignedIn, userId } = useAuth()
  const client = useApiClient()
  return useQuery({
    queryKey: dashboardNameKey(userId),
    queryFn: async ({ signal }) => {
      const profile = await client.get<NonNullable<DashboardStart["profile"]>>(dashboardProfilePath, {
        signal,
      })
      return profile.user.display_name ?? null
    },
    enabled: !!isSignedIn,
  })
}

export function useUserSettings() {
  const { isSignedIn, userId } = useAuth()
  const client = useApiClient()
  return useQuery({
    queryKey: settingsKey(userId),
    queryFn: ({ signal }) => client.get<UserSettings>(settingsUrl, { signal }),
    enabled: !!isSignedIn,
    staleTime: 60_000,
  })
}

export function useUpdateUserSettings() {
  const { userId } = useAuth()
  const clerk = useClerk()
  const client = useApiClient()
  const cache = useQueryClient()
  const queryKey = settingsKey(userId)

  return useMutation({
    scope: { id: `settings-${userId}` },
    mutationFn: (changes: SettingsPatch) => {
      if (!userId || clerk.user?.id !== userId) throw new Error("Please sign in again.")
      return client.put<UserSettings>(settingsUrl, changes)
    },
    onSuccess: async (settings, changes) => {
      await Promise.all([
        cache.cancelQueries({ queryKey }),
        cache.cancelQueries({ queryKey: profileKey(userId) }),
      ])
      if (clerk.user?.id !== userId) return

      if (changes.current_jlpt_level !== undefined) {
        const grammar = { queryKey: ["grammar", "list", userId] }
        await cache.cancelQueries(grammar)
        void cache.invalidateQueries(grammar)
      }
      cache.setQueryData(queryKey, settings)
      const profile = cache.setQueryData<UserProfile>(profileKey(userId), (previous) =>
        previous?.user.id === settings.user_id ? { ...previous, settings } : previous,
      )
      if (!profile) void cache.invalidateQueries({ queryKey: profileKey(userId) })
    },
  })
}

export function useAccountProfile() {
  const { isSignedIn, userId } = useAuth()
  const client = useApiClient()
  return useQuery({
    queryKey: profileKey(userId),
    queryFn: ({ signal }) => client.get<UserProfile>(profileUrl, { signal }),
    enabled: !!isSignedIn,
  })
}

export function useUpdateDisplayName() {
  const { userId } = useAuth()
  const clerk = useClerk()
  const client = useApiClient()
  const cache = useQueryClient()

  return useMutation({
    mutationFn: (name: string) => {
      if (!userId || clerk.user?.id !== userId) throw new Error("Please sign in again.")
      return client.put<UserProfile["user"]>(profileUrl, { display_name: name.trim() })
    },
    onSuccess: async (user) => {
      await Promise.all([
        cache.cancelQueries({ queryKey: profileKey(userId) }),
        cache.cancelQueries({ queryKey: dashboardNameKey(userId) }),
      ])
      if (clerk.user?.id !== userId) return
      cache.setQueryData(dashboardNameKey(userId), user.display_name ?? null)
      cache.setQueryData<UserProfile>(profileKey(userId), (profile) =>
        profile?.user.id === user.id
          ? { ...profile, user: { ...profile.user, display_name: user.display_name } }
          : profile,
      )
    },
  })
}

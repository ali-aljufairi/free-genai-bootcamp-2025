"use client"

import { useMutation } from "@tanstack/react-query"
import { toast } from "sonner"
import { type LibraryGroup, type UserProfile, useGroupApi } from "./useGroup"
import type { UnifiedItem } from "./useVocabularyBrowser"

type Membership = { groupId: number; entry: UnifiedItem; remove?: boolean }

export function useVocabularyActions() {
  const { api, userId, cache, groupsKey, profileKey, assertSignedIn, setFavorite } = useGroupApi()

  async function update({ entry, groupId, remove }: Membership) {
    assertSignedIn()
    const groups = cache.getQueryData<LibraryGroup[]>(groupsKey)
    if (!groups?.some((group) => group.id === groupId)) throw new Error("Group unavailable")
    const request =
      entry.kind === "word"
        ? remove
          ? api.removeWord
          : api.addWord
        : remove
          ? api.removeKanji
          : api.addKanji
    const result = await request(groupId, entry.item.id)
    if (!result.success) throw new Error("Could not confirm membership.")
  }

  async function refresh() {
    await Promise.all([
      cache.invalidateQueries({ queryKey: groupsKey }),
      cache.invalidateQueries({ queryKey: ["words", userId, "group"] }),
      cache.invalidateQueries({ queryKey: ["kanji", userId, "group"] }),
    ])
  }

  const remove = useMutation({
    networkMode: "always",
    mutationFn: ({ entry, groupId }: Membership) => update({ entry, groupId, remove: true }),
    onSuccess: () => toast.success("Removed from group"),
    onSettled: refresh,
  })

  const add = useMutation({
    networkMode: "always",
    mutationFn: async ({ groupIds, entry }: { groupIds: number[]; entry: UnifiedItem }) => {
      const results = await Promise.allSettled(groupIds.map((groupId) => update({ groupId, entry })))
      return groupIds.filter((_, i) => results[i].status === "rejected")
    },
    onSuccess: (failed, { groupIds }) => {
      const saved = groupIds.length - failed.length
      if (saved) toast.success(saved === 1 ? "Added to group" : `Added to ${saved} groups`)
    },
    onSettled: refresh,
  })

  const favorite = useMutation({
    networkMode: "always",
    scope: { id: `favorite-${userId}` },
    mutationFn: async (entry: UnifiedItem) => {
      assertSignedIn()
      const groups = cache.getQueryData<LibraryGroup[]>(groupsKey)
      const profile = cache.getQueryData<UserProfile>(profileKey)
      if (!groups || !profile) throw new Error("Groups unavailable")
      const current = profile.user.favorite_group_id
      let group =
        groups.find((item) => item.id === current) ??
        groups.find((item) => item.name.trim().toLowerCase() === "favorites")
      if (!group) {
        const created: LibraryGroup = await api.createGroup({ name: "Favorites" })
        if (!created?.id) throw new Error("Favorites unavailable")
        group = created
        await cache.cancelQueries({ queryKey: groupsKey })
        cache.setQueryData<LibraryGroup[]>(groupsKey, (previous) =>
          previous?.some((item) => item.id === created.id) ? previous : [...(previous ?? []), created],
        )
      }
      if (current !== group.id) await setFavorite(group.id)
      await update({ entry, groupId: group.id })
      return group
    },
    onSuccess: (group) => toast.success(`Saved to ${group.name}`),
    onError: () => {
      toast.error("Couldn’t save to favorites. Try again.")
      void cache.invalidateQueries({ queryKey: profileKey })
    },
    onSettled: refresh,
  })

  return { add, remove, favorite }
}

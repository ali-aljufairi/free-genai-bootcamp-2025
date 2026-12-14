"use client"

import { createContext, useContext, type ComponentProps, type ReactNode } from "react"
import { useAuth, useClerk } from "@clerk/nextjs"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import * as z from "zod"
import { useApiClient } from "@/hooks/useApiClient"
import { MochiAvatar } from "./mochi-avatar"

const head = z.enum(["none", "sakura", "captain", "crown"])
const neck = z.enum(["none", "bow", "scarf", "headphones"])
const item = z.discriminatedUnion("slot", [
  z.object({ slot: z.literal("headwear"), id: head.exclude(["none"]), points: z.int().nonnegative() }),
  z.object({ slot: z.literal("neckwear"), id: neck.exclude(["none"]), points: z.int().nonnegative() }),
])
const wardrobe = z
  .object({
    points: z.int().nonnegative(),
    headwear: head,
    neckwear: neck,
    items: z.array(item).length(6),
  })
  .refine(
    (data) =>
      new Set(data.items.map((i) => i.id)).size === data.items.length &&
      data.items.every((i) => data[i.slot] !== i.id || i.points <= data.points),
  )
type Rewards = z.infer<typeof wardrobe>
export type Outfit = Pick<Rewards, "headwear" | "neckwear">
export const names: Record<Outfit[keyof Outfit], string> = {
  none: "None",
  sakura: "Sakura",
  captain: "Captain",
  crown: "Crown",
  bow: "Bow",
  scarf: "Scarf",
  headphones: "Headphones",
}
const path = "/api/langportal/mochi"

function useRewards() {
  const { userId, isSignedIn } = useAuth()
  const clerk = useClerk()
  const api = useApiClient()
  const cache = useQueryClient()
  const queryKey = ["mochi", userId]
  const query = useQuery({
    queryKey,
    enabled: !!userId && !!isSignedIn,
    staleTime: 30_000,
    queryFn: async ({ signal }) => wardrobe.parse(await api.get(path, { signal })),
  })
  const save = useMutation({
    retry: false,
    mutationFn: async (outfit: Outfit) => {
      if (!userId || clerk.user?.id !== userId) throw Error("Please sign in again.")
      return wardrobe.parse(await api.put(path, { headwear: outfit.headwear, neckwear: outfit.neckwear }))
    },
    onSuccess: async (data) => {
      await cache.cancelQueries({ queryKey })
      if (clerk.user?.id === userId) cache.setQueryData(queryKey, data)
    },
  })
  return { query, save }
}

const MochiContext = createContext<(ReturnType<typeof useRewards> & { customize: () => void }) | null>(null)

export function MochiProvider({ children, customize }: { children: ReactNode; customize: () => void }) {
  const rewards = useRewards()
  return <MochiContext.Provider value={{ ...rewards, customize }}>{children}</MochiContext.Provider>
}

export function useMochi() {
  const value = useContext(MochiContext)
  if (!value) throw Error("Mochi is outside the learner layout")
  return value
}

export function LearnerMochi(props: Omit<ComponentProps<typeof MochiAvatar>, "headwear" | "neckwear">) {
  const data = useMochi().query.data
  return <MochiAvatar {...props} headwear={data?.headwear} neckwear={data?.neckwear} />
}

export function EarnedPoints({ points }: { points: number }) {
  const { query, customize } = useMochi()
  if (!query.data || !points || query.isError) return null
  return (
    <button
      type="button"
      onClick={customize}
      className="mt-1 min-h-11 font-semibold underline underline-offset-4"
    >
      +{points} Mochi {points === 1 ? "point" : "points"}
    </button>
  )
}

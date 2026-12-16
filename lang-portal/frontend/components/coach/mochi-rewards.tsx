"use client"

import { createContext, useContext, type ComponentProps, type ReactNode } from "react"
import { useAuth, useClerk } from "@clerk/nextjs"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { z } from "zod"
import { useApiClient } from "@/hooks/useApiClient"
import { MochiAvatar } from "./mochi-avatar"

const head = z.enum([
  "none",
  "sakura",
  "captain",
  "crown",
  "sprout",
  "riceball",
  "beret",
  "chef",
  "frog",
  "straw",
  "wizard",
  "fox",
])
const neck = z.enum([
  "none",
  "bow",
  "scarf",
  "headphones",
  "bandana",
  "sailor",
  "camera",
  "lucky",
  "cape",
  "wings",
])
const friend = z.enum(["none", "chick", "teru", "fish", "bunny", "firefly", "dragon"])
const scene = z.enum(["none", "fuji", "sakura_river", "bamboo", "lanterns", "seaside", "star_festival"])
const offer = z.object({
  points: z.int().nonnegative(),
  owned: z.boolean(),
  kind: z.enum(["milestone", "shop"]),
})
const item = z.discriminatedUnion("slot", [
  offer.extend({ slot: z.literal("headwear"), id: head.exclude(["none"]) }),
  offer.extend({ slot: z.literal("neckwear"), id: neck.exclude(["none"]) }),
  offer.extend({ slot: z.literal("friend"), id: friend.exclude(["none"]) }),
  offer.extend({ slot: z.literal("scene"), id: scene.exclude(["none"]) }),
])
export const slots = ["headwear", "neckwear", "friend", "scene"] as const
export const slotTitles = { headwear: "Headwear", neckwear: "Neckwear", friend: "Friends", scene: "Scenes" }
const wardrobe = z
  .object({
    points: z.int().nonnegative(),
    lifetime_points: z.int().nonnegative(),
    headwear: head,
    neckwear: neck,
    friend,
    scene: scene.default("none"),
    items: z.array(item).min(1),
  })
  .refine(
    (data) =>
      data.points <= data.lifetime_points &&
      new Set(data.items.map((i) => i.id)).size === data.items.length &&
      data.items.every((i) => i.kind === "shop" || i.owned === data.lifetime_points >= i.points) &&
      slots.every((slot) => data[slot] === "none" || data.items.some((i) => i.id === data[slot] && i.owned)),
  )
export type Rewards = z.infer<typeof wardrobe>
export type StoreItem = z.infer<typeof item>
export type Outfit = Pick<Rewards, keyof typeof slotTitles>
export const names: Record<Outfit[keyof Outfit], string> = {
  none: "None",
  sakura: "Sakura",
  captain: "Captain",
  crown: "Crown",
  bow: "Bow",
  scarf: "Scarf",
  headphones: "Headphones",
  sprout: "Sprout",
  riceball: "Onigiri",
  beret: "Beret",
  chef: "Chef hat",
  frog: "Frog",
  straw: "Straw hat",
  wizard: "Wizard",
  fox: "Fox mask",
  bandana: "Bandana",
  sailor: "Sailor",
  camera: "Camera",
  lucky: "Lucky charm",
  cape: "Cape",
  wings: "Wings",
  chick: "Chick",
  teru: "Rain doll",
  fish: "Goldfish",
  bunny: "Bunny",
  firefly: "Firefly",
  dragon: "Dragon",
  fuji: "Mt. Fuji",
  sakura_river: "Blossoms",
  bamboo: "Bamboo",
  lanterns: "Lanterns",
  seaside: "Seaside",
  star_festival: "Tanabata",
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
  const sync = {
    retry: false,
    onSuccess: async (data: Rewards) => {
      await cache.cancelQueries({ queryKey })
      if (clerk.user?.id === userId) cache.setQueryData(queryKey, data)
    },
    onError: async () => {
      if (clerk.user?.id === userId) await cache.invalidateQueries({ queryKey })
    },
  }
  const save = useMutation({
    ...sync,
    mutationFn: async ({ headwear, neckwear, friend, scene }: Outfit) => {
      if (!userId || clerk.user?.id !== userId) throw Error("Please sign in again.")
      const supportsScenes = query.data?.items.some((item) => item.slot === "scene")
      return wardrobe.parse(
        await api.put(path, { headwear, neckwear, friend, ...(supportsScenes && { scene }) }),
      )
    },
  })
  const buy = useMutation({
    ...sync,
    mutationFn: async (id: StoreItem["id"]) => {
      if (!userId || clerk.user?.id !== userId) throw Error("Please sign in again.")
      const data = wardrobe.parse(await api.post(path + "/purchase", { item_id: id }))
      if (!data.items.some((item) => item.id === id && item.owned))
        throw Error("Purchase could not be confirmed.")
      return data
    },
  })
  return { query, save, buy }
}

const MochiContext = createContext<(ReturnType<typeof useRewards> & { customize: () => void }) | null>(null)

export function MochiProvider({ children, customize }: { children: ReactNode; customize: () => void }) {
  const rewards = useRewards()
  const open = () => {
    if (!rewards.save.isPending) rewards.save.reset()
    customize()
  }
  return <MochiContext.Provider value={{ ...rewards, customize: open }}>{children}</MochiContext.Provider>
}

export function useMochi() {
  const value = useContext(MochiContext)
  if (!value) throw Error("Mochi is outside the learner layout")
  return value
}

export function LearnerMochi({
  showScene,
  ...props
}: Omit<ComponentProps<typeof MochiAvatar>, keyof Outfit> & { showScene?: boolean }) {
  const data = useMochi().query.data
  return (
    <MochiAvatar
      {...props}
      headwear={data?.headwear}
      neckwear={data?.neckwear}
      friend={data?.friend}
      scene={showScene ? data?.scene : undefined}
    />
  )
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

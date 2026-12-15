import * as z from "zod"

const head = z.enum(["none", "sakura", "captain", "crown"])
const neck = z.enum(["none", "bow", "scarf", "headphones"])
const item = z.discriminatedUnion("slot", [
  z.object({ slot: z.literal("headwear"), id: head.exclude(["none"]), points: z.int().nonnegative() }),
  z.object({ slot: z.literal("neckwear"), id: neck.exclude(["none"]), points: z.int().nonnegative() }),
])
export const wardrobe = z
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
export type Rewards = z.infer<typeof wardrobe>
export type Outfit = Pick<Rewards, "headwear" | "neckwear">

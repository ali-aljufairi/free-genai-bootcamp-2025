"use client"

import { useStudySound } from "@/components/study/sound-toggle"
import Link from "next/link"
import { useState } from "react"
import { Check, LockKeyhole, Star, ShoppingBag } from "lucide-react"
import { MochiAvatar } from "./mochi-avatar"
import { AccessoryTabs } from "./accessory-tabs"
import { type Outfit, names, slots, useMochi } from "./mochi-rewards"
import styles from "./wardrobe.module.css"

export function Wardrobe({ onClose }: { onClose: () => void }) {
  const play = useStudySound()
  const { query, save, buy } = useMochi()
  const data = query.data
  const [draft, setDraft] = useState<Outfit>()
  const [slot, select] = useState<keyof Outfit>("headwear")
  if (!data)
    return (
      <div className={styles.message}>
        {query.isError || query.isPaused ? (
          <>
            <p role="alert">Couldn’t load your wardrobe.</p>
            <button type="button" onClick={() => query.refetch()}>
              Try again
            </button>
          </>
        ) : (
          <p role="status">Loading your wardrobe…</p>
        )}
      </div>
    )
  const { points, lifetime_points: lifetime, items } = data
  const sorted = items
    .filter((item) => item.kind === "milestone" || item.owned)
    .toSorted((a, b) => a.points - b.points)
  const next = sorted.find((item) => !item.owned)
  const outfit = draft ?? data
  const locked = sorted.filter((item) => item.id === outfit[item.slot] && !item.owned)
  const changed = slots.some((key) => data[key] !== outfit[key])
  const preview = slots
    .filter((slot) => slot !== "scene")
    .map((slot) => names[outfit[slot]])
    .filter((value) => value !== "None")
    .join(" and ")
  const options = [
    { id: "none" as const, points: 0, owned: true },
    ...sorted.filter((item) => item.slot === slot),
  ]
  const portrait = preview ? "Mochi wearing " + preview : "Mochi"
  return (
    <>
      <div className={styles.body}>
        <div className={styles.stage}>
          <MochiAvatar
            pose={save.isSuccess ? "cheer" : "hello"}
            headwear={outfit.headwear}
            neckwear={outfit.neckwear}
            friend={outfit.friend}
            scene={outfit.scene}
            alt={
              outfit.scene === "none" ? portrait : portrait + " with the " + names[outfit.scene] + " scene"
            }
          />
          <div className={styles.balance}>
            <span>
              <Star aria-hidden size={19} fill="var(--sun)" /> {points.toLocaleString("en")}{" "}
              {points === 1 ? "point" : "points"}
            </span>
            {next ? (
              <>
                <progress
                  value={lifetime}
                  max={next.points}
                  aria-label={"Progress toward " + names[next.id]}
                />
                <p>
                  {next.points - lifetime} more for {names[next.id]}
                </p>
              </>
            ) : (
              <p>All milestones unlocked!</p>
            )}
            <Link className={styles.shop} href="/store" onClick={onClose}>
              <ShoppingBag aria-hidden size={16} />
              Mochi store
            </Link>
          </div>
        </div>
        <AccessoryTabs panel="outfit-options" className={styles.tabs} slot={slot} select={select} />
        <div
          className={styles.options}
          role="tabpanel"
          id="outfit-options"
          aria-labelledby={"outfit-options-" + slot}
        >
          {options.length === 1 ? (
            <div className="col-span-full text-sm text-muted-foreground">
              <p>
                {slot === "scene"
                  ? "Pick a backdrop for Mochi on your dashboard."
                  : "A friend will join Mochi while you study."}
              </p>
              <Link
                href={"/store?category=" + slot}
                onClick={onClose}
                className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary"
              >
                <ShoppingBag size={16} aria-hidden />
                {slot === "scene" ? "Browse scenes" : "Meet friends"}
              </Link>
            </div>
          ) : (
            options.map((item) => (
              <button
                type="button"
                key={slot + item.id}
                aria-label={names[item.id]}
                aria-pressed={outfit[slot] === item.id}
                aria-describedby={item.id + "-cost"}
                disabled={save.isPending || buy.isPending}
                onClick={() => {
                  save.reset()
                  setDraft({
                    headwear: outfit.headwear,
                    neckwear: outfit.neckwear,
                    friend: outfit.friend,
                    scene: outfit.scene,
                    [slot]: item.id,
                  })
                }}
              >
                <MochiAvatar
                  pose="hello"
                  headwear={slot === "headwear" ? item.id : "none"}
                  neckwear={slot === "neckwear" ? item.id : "none"}
                  friend={slot === "friend" ? item.id : "none"}
                  scene={slot === "scene" ? item.id : "none"}
                />
                <strong>{names[item.id]}</strong>
                <span id={item.id + "-cost"}>
                  {!item.owned ? (
                    <>
                      <LockKeyhole aria-hidden size={13} />
                      {item.points} pts
                    </>
                  ) : outfit[slot] === item.id ? (
                    <>
                      <Check aria-hidden size={14} />
                      Selected
                    </>
                  ) : (
                    "Owned"
                  )}
                </span>
              </button>
            ))
          )}
        </div>
        <details className={styles.earn}>
          <summary>How to earn points</summary>
          <p>
            Earn one point for each correct answer in vocabulary, kanji, grammar or reading, including free
            course sets. Each valid word in a saved Word Builder game earns one point too.
          </p>
          <p>
            You’ve earned {lifetime.toLocaleString("en")} points in total. Spending them in the store never
            takes away your milestone rewards.
          </p>
        </details>
      </div>
      <div className={styles.footer}>
        <div aria-live="polite">
          {locked.length ? (
            <p>
              {locked.map((item) => names[item.id] + " unlocks at " + item.points + " points.").join(" ")}
            </p>
          ) : save.isError ? (
            <p role="alert">Couldn’t save your outfit. Try again.</p>
          ) : save.isSuccess && !changed ? (
            <p>Outfit saved.</p>
          ) : null}
        </div>
        <button
          type="button"
          disabled={!!locked.length || save.isPending || buy.isPending || !changed}
          onClick={() =>
            save.mutate(outfit, {
              onSuccess: () => {
                setDraft(undefined)
                play("equip")
              },
              onError: () => play("error"),
            })
          }
        >
          {save.isPending ? "Saving…" : "Save outfit"}
        </button>
      </div>
    </>
  )
}

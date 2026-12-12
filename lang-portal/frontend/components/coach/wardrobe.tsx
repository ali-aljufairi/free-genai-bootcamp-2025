"use client"

import { useRef, useState } from "react"
import { Check, LockKeyhole, Star } from "lucide-react"
import { MochiAvatar } from "./mochi-avatar"
import { type Outfit, names, useMochi } from "./mochi-rewards"
import styles from "./wardrobe.module.css"

const slots = ["headwear", "neckwear"] as const

export function Wardrobe() {
  const { query, save } = useMochi()
  const data = query.data
  const [draft, setDraft] = useState<Outfit>()
  const [slot, select] = useState<keyof Outfit>("headwear")
  const tabs = useRef<HTMLDivElement>(null)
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
  const { points, items } = data
  const sorted = items.toSorted((a, b) => a.points - b.points)
  const next = sorted.find((item) => item.points > points)
  const outfit = draft ?? data
  const locked = sorted.filter((item) => item.id === outfit[item.slot] && item.points > points)
  const changed = slots.some((key) => data[key] !== outfit[key])
  const preview = [names[outfit.headwear], names[outfit.neckwear]]
    .filter((value) => value !== "None")
    .join(" and ")
  const options = [{ id: "none" as const, points: 0 }, ...sorted.filter((item) => item.slot === slot)]
  return (
    <>
      <div className={styles.body}>
        <div className={styles.stage}>
          <MochiAvatar
            pose={save.isSuccess ? "cheer" : "hello"}
            headwear={outfit.headwear}
            neckwear={outfit.neckwear}
            alt={preview ? "Mochi wearing " + preview : "Mochi"}
          />
          <div className={styles.balance}>
            <span>
              <Star aria-hidden size={19} fill="var(--sun)" /> {points.toLocaleString("en")}{" "}
              {points === 1 ? "point" : "points"}
            </span>
            {next ? (
              <>
                <progress value={points} max={next.points} aria-label={"Progress toward " + names[next.id]} />
                <p>
                  {next.points - points} more for {names[next.id]}
                </p>
              </>
            ) : (
              <p>Everything unlocked!</p>
            )}
          </div>
        </div>
        <div className={styles.tabs} role="tablist" aria-label="Accessories" ref={tabs}>
          {slots.map((id, i) => (
            <button
              type="button"
              role="tab"
              key={id}
              id={"wear-" + id}
              aria-selected={slot === id}
              aria-controls="outfit-options"
              tabIndex={slot === id ? 0 : -1}
              onClick={() => select(id)}
              onKeyDown={(event) => {
                if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return
                event.preventDefault()
                const j = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - i
                select(slots[j])
                tabs.current?.querySelectorAll("button")[j]?.focus()
              }}
            >
              {id === "headwear" ? "Headwear" : "Neckwear"}
            </button>
          ))}
        </div>
        <div className={styles.options} role="tabpanel" id="outfit-options" aria-labelledby={"wear-" + slot}>
          {options.map((item) => (
            <button
              type="button"
              key={slot + item.id}
              aria-label={names[item.id]}
              aria-pressed={outfit[slot] === item.id}
              aria-describedby={item.id + "-cost"}
              disabled={save.isPending}
              onClick={() => {
                save.reset()
                setDraft({ headwear: outfit.headwear, neckwear: outfit.neckwear, [slot]: item.id })
              }}
            >
              <MochiAvatar
                pose="hello"
                headwear={slot === "headwear" ? item.id : "none"}
                neckwear={slot === "neckwear" ? item.id : "none"}
              />
              <strong>{names[item.id]}</strong>
              <span id={item.id + "-cost"}>
                {item.points > points ? (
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
          ))}
        </div>
        <details className={styles.earn}>
          <summary>How to earn points</summary>
          <p>
            Finish a vocabulary, kanji, reading or grammar set. Each answer earns 1 point, plus 1 for getting
            it right. Each word you find in a saved Word Builder game earns 2.
          </p>
          <p>
            Free course vocabulary counts too. Points unlock items permanently. Trying on or wearing an item
            costs nothing.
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
          disabled={!!locked.length || save.isPending || !changed}
          onClick={() => save.mutate(outfit, { onSuccess: () => setDraft(undefined) })}
        >
          {save.isPending ? "Saving…" : "Save outfit"}
        </button>
      </div>
    </>
  )
}

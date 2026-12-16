"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useRef, useState } from "react"
import { ArrowRight, Check, Shirt, ShoppingBag, Star } from "lucide-react"
import { AudioPlayer } from "@/components/vocabulary/audio-player"
import { useStudySound } from "@/components/study/sound-toggle"
import { AccessoryTabs } from "./accessory-tabs"
import { AccessoryIcon, MochiAvatar, SceneArt } from "./mochi-avatar"
import { names, slots, useMochi, type StoreItem, type Rewards, type Outfit } from "./mochi-rewards"
import styles from "./mochi-store.module.css"

const japanese: Partial<Record<StoreItem["id"], readonly [string, string?]>> = {
  sprout: ["芽", "め"],
  riceball: ["おにぎり"],
  beret: ["ベレー帽", "ベレーぼう"],
  chef: ["コック帽", "コックぼう"],
  frog: ["かえる"],
  straw: ["麦わら帽子", "むぎわらぼうし"],
  wizard: ["魔法使い", "まほうつかい"],
  fox: ["狐のお面", "きつねのおめん"],
  bandana: ["バンダナ"],
  sailor: ["水兵", "すいへい"],
  camera: ["カメラ"],
  lucky: ["お守り", "おまもり"],
  cape: ["マント"],
  wings: ["翼", "つばさ"],
  chick: ["ひよこ"],
  teru: ["てるてる坊主", "てるてるぼうず"],
  fish: ["金魚", "きんぎょ"],
  bunny: ["うさぎ"],
  firefly: ["蛍", "ほたる"],
  dragon: ["竜", "りゅう"],
  fuji: ["富士山", "ふじさん"],
  sakura_river: ["川辺の桜", "かわべのさくら"],
  bamboo: ["竹林", "ちくりん"],
  lanterns: ["提灯", "ちょうちん"],
  seaside: ["海辺", "うみべ"],
  star_festival: ["七夕", "たなばた"],
}

function points(value: number) {
  return value.toLocaleString("en") + (value === 1 ? " point" : " points")
}

function StarIcon() {
  return <Star aria-hidden strokeWidth={1.8} size={18} fill="var(--sun)" color="var(--ink)" />
}

type View = {
  selected?: StoreItem["id"]
  slot: keyof Outfit
  result?: "bought" | "equipped" | "removed" | "confirm" | "failed" | "unsaved"
}

function Shop({ data }: { data: Rewards }) {
  const { save, buy, customize } = useMochi()
  const play = useStudySound()
  const category = useSearchParams().get("category")
  const [view, setView] = useState<View>({ slot: "headwear" })
  const preview = useRef<HTMLElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const action = useRef<HTMLButtonElement>(null)
  const slot = slots.find((id) => id === category && data.items.some((item) => item.slot === id)) ?? view.slot
  const { selected, result } = slot === view.slot ? view : {}
  const stock = data.items
    .filter((i) => i.kind === "shop" && i.slot === slot)
    .sort((a, b) => a.points - b.points)
  const item = stock.find((i) => i.id === (selected ?? data[slot])) ?? stock[0]
  const busy = save.isPending || buy.isPending
  const wearing = item && item.id === data[slot]
  const removed = result === "removed" && !wearing
  const remaining = item && data.points - item.points
  const missing = -remaining
  const word = item && japanese[item.id]
  const confirm = result === "confirm" && !item?.owned && missing <= 0
  const label = item && names[item.id]
  const trying = { ...data, [slot]: removed ? data[slot] : item?.id }
  const update = (result: View["result"]) => {
    setView({ slot, selected: item.id, result })
    requestAnimationFrame(() =>
      (result === "confirm" ? cancel : action).current?.focus({ preventScroll: true }),
    )
  }
  const purchase = () => {
    if (!confirm || busy) return
    buy.mutate(item.id, {
      onSuccess: () => {
        update("bought")
        play("purchase")
      },
      onError: () => {
        update("failed")
        play("error")
      },
    })
  }
  const equip = () => {
    if (!item.owned || busy) return
    save.mutate(
      {
        headwear: data.headwear,
        neckwear: data.neckwear,
        friend: data.friend,
        scene: data.scene,
        [slot]: wearing ? "none" : item.id,
      },
      {
        onSuccess: () => {
          update(wearing ? "removed" : "equipped")
          play("equip")
        },
        onError: () => {
          update("unsaved")
          play("error")
        },
      },
    )
  }
  function dismiss() {
    update(undefined)
  }
  return (
    <>
      <div className={styles.top}>
        <h1>Mochi store</h1>
        <div className={styles.wallet}>
          <button type="button" title="Wardrobe" onClick={customize}>
            <Shirt aria-hidden size={19} />
            <span>Wardrobe</span>
          </button>
          <output aria-label="Available points">
            <StarIcon />
            {points(data.points)}
          </output>
        </div>
      </div>
      <div className={styles.shop}>
        {item && (
          <section
            ref={preview}
            className={styles.preview}
            aria-label="Fitting room"
            onKeyDown={(e) => {
              if (e.key === "Escape" && confirm && !busy) dismiss()
            }}
          >
            <div className={styles.sky}>
              <MochiAvatar
                pose={result === "bought" || result === "equipped" ? "cheer" : "hello"}
                headwear={trying.headwear}
                neckwear={trying.neckwear}
                friend={trying.friend}
                scene={trying.scene}
                alt={removed ? "Mochi without " + label : "Mochi with " + label}
              />
            </div>
            <div className={styles.offer}>
              <div aria-live="polite" aria-atomic>
                <h2>{label}</h2>
                {word && (
                  <div className={styles.pronounce}>
                    <p lang="ja">{word.join(" · ")}</p>
                    <AudioPlayer text={word[1] ?? word[0]} audioPath={`/lessons/mochi-${item.id}.mp3`} />
                  </div>
                )}
              </div>
              <div className={styles.actions}>
                {item.owned ? (
                  <>
                    <p role="status" className={styles.owned}>
                      <Check aria-hidden size={17} />
                      {wearing ? "Equipped" : result === "bought" ? "Added to wardrobe" : "In wardrobe"}
                    </p>
                    <button ref={action} type="button" disabled={busy} onClick={equip}>
                      {save.isPending ? "Saving…" : (wearing ? "Remove " : "Equip ") + label}
                    </button>
                  </>
                ) : missing > 0 ? (
                  <>
                    <p>
                      {missing.toLocaleString("en")} more {missing === 1 ? "point" : "points"} needed
                    </p>
                    <Link href="/study/courses">
                      Earn points <ArrowRight aria-hidden size={17} />
                    </Link>
                  </>
                ) : confirm ? (
                  <>
                    <p role="status">
                      Spend {points(item.points)}? You’ll have {points(remaining)} left.
                    </p>
                    <button type="button" onClick={purchase} disabled={busy}>
                      {buy.isPending ? "Buying…" : "Confirm purchase"}
                    </button>
                    <button
                      type="button"
                      className={styles.cancel}
                      ref={cancel}
                      onClick={dismiss}
                      disabled={busy}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button type="button" ref={action} disabled={busy} onClick={() => update("confirm")}>
                    <ShoppingBag size={18} aria-hidden /> Buy for {points(item.points)}
                  </button>
                )}
                {result === "failed" && !item.owned && (
                  <p role="alert">Couldn’t confirm the purchase. Check your points and try again.</p>
                )}
                {result === "unsaved" && <p role="alert">Couldn’t save your outfit. Try again.</p>}
              </div>
            </div>
          </section>
        )}
        <section className={styles.catalog} aria-label="Store items">
          <AccessoryTabs
            className={styles.tabs}
            slot={slot}
            select={(slot) => {
              if (busy) return
              if (category !== null) {
                const url = new URL(window.location.href)
                url.searchParams.set("category", slot)
                window.history.replaceState(null, "", url)
              }
              setView({ slot })
            }}
            panel="catalog"
          />
          <div
            className={styles.grid}
            data-slot={slot}
            id="catalog"
            role="tabpanel"
            aria-labelledby={"catalog-" + slot}
          >
            {stock.map((i) => (
              <button
                type="button"
                key={i.id}
                aria-label={names[i.id]}
                aria-pressed={item === i}
                aria-describedby={"price-" + i.id}
                disabled={busy}
                onClick={() => {
                  setView({ slot, selected: i.id })
                  const stage = preview.current
                  if (
                    stage &&
                    stage.getBoundingClientRect().top <
                      (stage.closest("main")?.getBoundingClientRect().top ?? 0)
                  )
                    stage.scrollIntoView({ block: "start" })
                }}
              >
                {i.slot === "scene" ? (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 640 448"
                    preserveAspectRatio="xMidYMid slice"
                    className={styles.scene}
                  >
                    <SceneArt scene={i.id} />
                  </svg>
                ) : (
                  <AccessoryIcon id={i.id} className={styles.icon} />
                )}
                <strong>{names[i.id]}</strong>
                <span id={"price-" + i.id}>
                  {i.owned ? (
                    <>
                      <Check size={15} aria-hidden />
                      {data[i.slot] === i.id ? "Equipped" : "Owned"}
                    </>
                  ) : (
                    <>
                      <StarIcon />
                      {i.points} pts
                    </>
                  )}
                </span>
              </button>
            ))}
            {!item && <p>No items available.</p>}
          </div>
          <details className={styles.earn}>
            <summary>How to earn points</summary>
            <p>
              Each correct answer in a saved vocabulary, kanji, reading or grammar set earns one point. Each
              valid word in a saved Word Builder game earns one too.
            </p>
            <p>
              You’ve earned {points(data.lifetime_points)} so far. Purchases are yours to keep. Your total
              still counts toward wardrobe milestones.
            </p>
            <Link href="/study/courses">
              Practice with free courses <ArrowRight aria-hidden size={16} />
            </Link>
          </details>
        </section>
      </div>
    </>
  )
}

export function MochiStore() {
  const { query } = useMochi()
  return (
    <div className={styles.store}>
      {query.data ? (
        <Shop data={query.data} />
      ) : (
        <>
          <h1>Mochi store</h1>
          {query.isError || query.isPaused ? (
            <div className={styles.actions}>
              <p role="alert">Couldn’t load the store.</p>
              <button type="button" onClick={() => query.refetch()}>
                Try again
              </button>
            </div>
          ) : (
            <p role="status">Loading your wardrobe…</p>
          )}
        </>
      )}
    </div>
  )
}

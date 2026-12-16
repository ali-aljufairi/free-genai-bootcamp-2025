import { useRef } from "react"
import { type Outfit, slots, slotTitles, useMochi } from "./mochi-rewards"

type Props = {
  panel: string
  className: string
  slot: keyof Outfit
  select: (slot: keyof Outfit) => void
}

export function AccessoryTabs({ panel, className, slot, select }: Props) {
  const tabs = useRef<HTMLDivElement>(null)
  const { query } = useMochi()
  const available = slots.filter((slot) => query.data?.items.some((item) => item.slot === slot))
  return (
    <div className={className} role="tablist" aria-label="Accessories" ref={tabs}>
      {available.map((id, i) => (
        <button
          type="button"
          role="tab"
          key={id}
          id={panel + "-" + id}
          aria-selected={slot === id}
          aria-controls={panel}
          tabIndex={slot === id ? 0 : -1}
          onClick={() => select(id)}
          onKeyDown={(event) => {
            const n = available.length
            const next = { ArrowLeft: (i + n - 1) % n, ArrowRight: (i + 1) % n, Home: 0, End: n - 1 }
            if (!Object.hasOwn(next, event.key)) return
            event.preventDefault()
            const j = next[event.key as keyof typeof next]
            select(available[j])
            tabs.current?.querySelectorAll("button")[j]?.focus()
          }}
        >
          {slotTitles[id]}
        </button>
      ))}
    </div>
  )
}

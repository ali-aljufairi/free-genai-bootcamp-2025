import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowRight, Search } from "lucide-react"
import { coachDestination, coachPageLabel, coachPageNames, type CoachPage } from "@/lib/coach"
import styles from "./coach.module.css"

const keywords: Partial<Record<CoachPage, string>> = {
  dashboard: "dashboard progress history scores streak calendar",
  study: "activities pinned recent favorites shortcuts reorder",
  words: "words",
  vocabulary: "dictionary search words",
  reference: "grammar reference search",
  groups: "collections saved words favorites",
  review: "due reviews srs spaced repetition",
  hiragana: "beginner vowels kana",
  learning: "daily target goal review JLPT level timezone translations english language",
  practice: "audio study sounds mute volume defaults",
  billing: "payment subscription invoice cancel",
  account: "profile display name sign in",
  writing: "writing drawing strokes",
  tutor: "chat teacher AI",
  conversation: "voice speak companion scenarios",
  speech: "speech pronunciation picture",
  planner: "plan email",
}

const common: CoachPage[] = ["study", "review", "groups", "learning", "practice", "dashboard"]

export function CoachNavigation({
  onNavigate,
  shortcuts,
}: {
  onNavigate: () => void
  shortcuts: CoachPage[]
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const toggle = useRef<HTMLButtonElement>(null)
  const terms = query.trim().toLowerCase().split(/\s+/)
  const results = query.trim()
    ? coachPageNames.filter((page) => {
        const text = (coachPageLabel(page) + " " + (keywords[page] ?? "")).toLowerCase()
        return terms.every((term) => text.includes(term))
      })
    : [...new Set([...shortcuts, ...common])].slice(0, 6)

  function visit(page: CoachPage) {
    setOpen(false)
    setQuery("")
    toggle.current?.focus()
    onNavigate()
    router.push(coachDestination(page).href)
  }

  return (
    <div
      className={styles.find}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open && !event.nativeEvent.isComposing) {
          event.stopPropagation()
          setOpen(false)
          toggle.current?.focus()
        }
      }}
    >
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls="coach-pages"
        onClick={() => setOpen(!open)}
      >
        Find a page
        <Search aria-hidden size={18} />
      </button>
      <div id="coach-pages" hidden={!open}>
        {open && (
          <>
            <input
              type="search"
              aria-label="Find a Sorami page"
              placeholder="Search lessons or settings"
              maxLength={80}
              ref={(element) => {
                if (element && document.activeElement === toggle.current) element.focus()
              }}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing && results.length === 1)
                  visit(results[0])
              }}
            />
            {results.map((page) => (
              <button key={page} type="button" onClick={() => visit(page)}>
                {coachPageLabel(page)}
                <ArrowRight aria-hidden size={16} />
              </button>
            ))}
            {!results.length && <p role="status">No pages found. Try a shorter search.</p>}
          </>
        )}
      </div>
    </div>
  )
}

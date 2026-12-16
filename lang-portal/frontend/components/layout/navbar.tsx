"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { StudyLink } from "@/components/study-session/study-link"
import { usePathname, useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { UserButton, useAuth } from "@clerk/nextjs"
import { ArrowRight, Moon, Search, Sun, X } from "lucide-react"
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts"
import { lessons } from "@/lib/intro-lessons"
import { useMochi } from "@/components/coach/mochi-rewards"
import { Notifications } from "./notifications"
import { SoundToggle } from "@/components/study/sound-toggle"
import Logo from "@/components/ui/Logo"
import { newStudySessionPath } from "@/lib/study-session-path"
import { studyOptions } from "@/components/study-session/constants"
import styles from "./shell.module.css"

const visitor = [
  ["Lessons", "/learn"],
  ["Study tools", "/study"],
  ["Pricing", "/pricing"],
]
const member = [
  ["Today", "/dashboard", "home progress stats dashboard"],
  ["Study", "/study", "activities practice tools"],
  ["Review", "/srs-review", "srs due cards spaced repetition 復習 ふくしゅう"],
  ["Vocabulary", "/vocabulary", "vocab list words dictionary library 語彙 単語 たんご"],
  ["Grammar", "/grammar", "patterns library 文法 ぶんぽう"],
  ["Groups", "/groups", "saved lists favorites collections library"],
]

const practiceKeywords: Record<string, string> = {
  words: "vocab words 単語",
  kanji: "漢字 かんじ",
  grammar: "文法 ぶんぽう",
  reading: "読解 どっかい",
  drawing: "draw write strokes 書き方",
  speech: "speaking pronunciation microphone",
  "companion-study": "companion voice speaking 会話",
  chat: "messages 質問",
  agent: "lesson planning",
}

type NavbarProps = {
  coachOpen: boolean
  onCoachToggle: () => void
  onNavigate: () => void
  expanded: boolean
  mobile: boolean
  commandsOpen: boolean
  onCommandsChange: (open: boolean) => void
  onSidebarToggle: () => void
}

export default function Navbar({
  coachOpen,
  onCoachToggle,
  onNavigate,
  expanded,
  mobile,
  commandsOpen,
  onCommandsChange,
  onSidebarToggle,
}: NavbarProps) {
  const { isSignedIn, userId } = useAuth()
  const { customize } = useMochi()
  const shortcuts = useKeyboardShortcuts()
  const { resolvedTheme, setTheme } = useTheme()
  const pathname = usePathname()
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [highlight, setHighlight] = useState(0)
  const toggle = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)
  const panel = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const commands = useRef<HTMLDivElement>(null)
  const toggleLabel = expanded ? "Collapse sidebar" : "Expand sidebar"
  const open = useCallback(
    (show: boolean) => {
      setQuery("")
      setHighlight(0)
      onCommandsChange(show)
    },
    [onCommandsChange],
  )
  const appearance = () => setTheme(resolvedTheme === "dark" ? "light" : "dark")
  function navigate(url: string) {
    onNavigate()
    router.push(url)
  }
  function study(type: string, session: boolean) {
    navigate(session ? newStudySessionPath(type) : "/study/" + type)
  }
  const pages = isSignedIn
    ? [
        ...member,
        ["Settings", "/settings", "account profile preferences"],
        ["Learning preferences", "/settings/learning", "settings language JLPT level daily goal"],
        ["Practice settings", "/settings/practice"],
        ["Billing", "/settings/billing", "settings subscription trial code redeem"],
        ["Free lessons", "/learn"],
        ["My learning goal", "/onboarding"],
        ["Flashcards", "/study/flashcards"],
        ["Courses", "/study/courses"],
        ["Plans", "/pricing", "pricing"],
      ]
    : [...visitor, ["Sign in", "/sign-in"], ["Create account", "/sign-up"]]
  const terms = query.trim().toLowerCase().split(/\s+/)
  const actions = [
    ...pages.map(([title, url, keywords]) => ({ title, keywords, run: () => navigate(url) })),

    ...(isSignedIn
      ? [
          { title: coachOpen ? "Close Ask Mochi" : "Ask Mochi", run: onCoachToggle },
          { title: "Customize Mochi", run: customize },
        ]
      : []),
    ...(isSignedIn && !mobile ? [{ title: toggleLabel, run: onSidebarToggle }] : []),
    { title: "Take a tour", run: () => navigate("/?tour=welcome") },
    { title: "Switch light or dark theme", run: appearance },
    ...lessons.map(({ name, slug, heading }) => ({
      title: name + " · " + heading,
      keywords: "lesson " + slug,
      run: () => navigate("/learn/" + slug),
    })),
    ...studyOptions.map((option) => ({
      keywords: practiceKeywords[option.type],
      title: "Practice · " + option.title,
      run: () => study(option.type, "session" in option),
    })),
  ].filter((action) => {
    const text = (action.title + " " + ("keywords" in action ? (action.keywords ?? "") : "")).toLowerCase()
    return terms.every((term) => text.includes(term))
  })
  const selected = Math.min(highlight, Math.max(0, actions.length - 1))
  const closeSearch = useCallback(() => {
    open(false)
    returnFocus.current = true
  }, [open])

  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented || e.altKey) return
      if (isSignedIn && (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "m") {
        e.preventDefault()
        open(false)
        onCoachToggle()
        return
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault()
        if (e.repeat) return
        if (commandsOpen) closeSearch()
        else open(true)
      }
      if (e.key === "Escape" && commandsOpen) {
        e.preventDefault()
        if (input.current?.value) {
          setQuery("")
          setHighlight(0)
          input.current.focus()
        } else closeSearch()
      }
    }
    document.addEventListener("keydown", handle)
    return () => document.removeEventListener("keydown", handle)
  }, [open, closeSearch, commandsOpen, isSignedIn, onCoachToggle])

  useEffect(() => {
    if (!commandsOpen) {
      if (returnFocus.current) toggle.current?.focus({ preventScroll: true })
      returnFocus.current = false
      return
    }
    const dismiss = (event: Event) => {
      if (!(event.target instanceof Node)) return
      if (!toggle.current?.contains(event.target) && !panel.current?.contains(event.target)) open(false)
    }
    input.current?.focus()
    document.addEventListener("click", dismiss)
    document.addEventListener("focusin", dismiss)
    return () => {
      document.removeEventListener("click", dismiss)
      document.removeEventListener("focusin", dismiss)
    }
  }, [commandsOpen, open])
  useEffect(() => {
    commands.current?.children[selected]?.scrollIntoView({ block: "nearest" })
  }, [selected, query])
  const execute = (index: number) => {
    const action = actions[index]
    if (action) {
      open(false)
      action.run()
    }
  }
  const account = isSignedIn ? (
    <>
      <Notifications key={userId} onNavigate={onNavigate} />
      <SoundToggle />
      <UserButton />
    </>
  ) : (
    <>
      <StudyLink className={styles.login} href="/sign-in" onClick={() => open(false)}>
        Sign in
      </StudyLink>
      <StudyLink className={styles.signup} href="/sign-up" onClick={() => open(false)}>
        Sign up
      </StudyLink>
    </>
  )
  const active = (url: string) =>
    pathname === url || pathname.startsWith(url + "/") ? ("page" as const) : undefined
  return (
    <header className={styles.header} data-member={isSignedIn || undefined}>
      <div className={styles.bar} hidden={commandsOpen}>
        {(!isSignedIn || mobile) && (
          <StudyLink
            className={styles.brand}
            href="/"
            onClick={() => open(false)}
            onNavigate={onNavigate}
            aria-label="Sorami 空見 home"
          >
            <Logo width={42} height={42} />
            <span>Sorami</span>
            <small lang="ja">空見</small>
          </StudyLink>
        )}
        {!isSignedIn && (
          <nav aria-label="Main navigation" className={styles.nav}>
            {visitor.map(([title, url]) => (
              <StudyLink
                eager={pathname !== url}
                key={url}
                href={url}
                aria-current={active(url)}
                onClick={() => open(false)}
                onNavigate={onNavigate}
              >
                {title}
              </StudyLink>
            ))}
          </nav>
        )}
        <div className={styles.tools}>
          <button
            type="button"
            className={styles.commands}
            title={`Search Sorami (${shortcuts.search})`}
            aria-label="Search actions"
            aria-controls={commandsOpen ? "command-panel" : undefined}
            aria-keyshortcuts="Meta+K Control+K"
            aria-expanded={commandsOpen}
            ref={toggle}
            onClick={() => open(!commandsOpen)}
          >
            <Search size={18} aria-hidden />
            <span className={styles.searchLabel}>Search Sorami</span>
            <kbd aria-hidden="true">{shortcuts.search}</kbd>
          </button>
          <button
            type="button"
            className={styles.theme}
            aria-label="Switch light or dark theme"
            title={resolvedTheme === "dark" ? "Use light theme" : "Use dark theme"}
            onClick={appearance}
          >
            <Sun size={19} />
            <Moon size={19} />
          </button>
          {account}
        </div>
      </div>
      {commandsOpen && (
        <div className={styles.palette} id="command-panel" ref={panel}>
          <div>
            <Search aria-hidden size={19} />
            <input
              ref={input}
              aria-label="Search destinations and activities"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={query}
              placeholder="Find a lesson or tool"
              onChange={(e) => {
                setQuery(e.target.value)
                setHighlight(0)
              }}
              role="combobox"
              aria-expanded="true"
              aria-controls="actions"
              aria-activedescendant={actions.length ? "command-" + selected : undefined}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === "Enter") {
                  e.preventDefault()
                  execute(selected)
                }
                if (actions.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
                  e.preventDefault()
                  setHighlight(
                    (selected + (e.key === "ArrowDown" ? 1 : -1) + actions.length) % actions.length,
                  )
                }
              }}
            />
            <button type="button" aria-label="Close search" title="Close search" onClick={closeSearch}>
              <kbd aria-hidden="true">Esc</kbd>
              <X size={20} aria-hidden />
            </button>
          </div>
          <div role="listbox" aria-label="Actions" id="actions" tabIndex={-1} ref={commands}>
            {actions.map(({ title }, index) => (
              <button
                role="option"
                type="button"
                id={"command-" + index}
                aria-selected={selected === index}
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onPointerMove={(event) => {
                  if (event.pointerType === "mouse" && selected !== index) setHighlight(index)
                }}
                key={title}
                onClick={() => execute(index)}
              >
                {title}
                <ArrowRight size={16} />
              </button>
            ))}
          </div>
          {!actions.length && <p role="status">No matches. Try “kanji” or “lesson”.</p>}
        </div>
      )}
    </header>
  )
}

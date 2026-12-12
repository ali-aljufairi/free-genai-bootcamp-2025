"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { UserButton, useAuth } from "@clerk/nextjs"
import { ArrowRight, Moon, Search, Sun, X } from "lucide-react"
import { useMochi } from "@/components/coach/mochi-rewards"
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
  ["Today", "/dashboard"],
  ["Study", "/study"],
  ["Review", "/srs-review"],
  ["Vocabulary", "/vocabulary"],
  ["Grammar", "/grammar"],
  ["Groups", "/groups"],
]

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
  const { isSignedIn } = useAuth()
  const { customize } = useMochi()
  const { resolvedTheme, setTheme } = useTheme()
  const pathname = usePathname()
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [highlight, setHighlight] = useState(0)
  const toggle = useRef<HTMLButtonElement>(null)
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
        ["Settings", "/settings"],
        ["Free lessons", "/learn"],
        ["My learning goal", "/onboarding"],
        ["Flashcards", "/study/flashcards"],
        ["Courses", "/study/courses"],
        ["Plans", "/pricing"],
      ]
    : [...visitor, ["Sign in", "/sign-in"], ["Create account", "/sign-up"]]
  const actions = [
    ...pages.map(([title, url]) => ({ title, run: () => navigate(url) })),
    ...(isSignedIn
      ? [
          { title: coachOpen ? "Close Ask Mochi" : "Ask Mochi", run: onCoachToggle },
          { title: "Customize Mochi", run: customize },
        ]
      : []),
    ...(isSignedIn && !mobile ? [{ title: toggleLabel, run: onSidebarToggle }] : []),
    { title: "Take a tour", run: () => navigate("/?tour=welcome") },
    { title: "Switch light or dark theme", run: appearance },
    ...studyOptions.map((option) => ({
      title: "Practice · " + option.title,
      run: () => study(option.type, "session" in option),
    })),
  ].filter((x) => x.title.toLowerCase().includes(query.trim().toLowerCase()))

  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (
        isSignedIn &&
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === "m" &&
        !e.isComposing
      ) {
        e.preventDefault()
        open(false)
        onCoachToggle()
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        open(!commandsOpen)
      }
      if (e.key === "Escape" && commandsOpen) {
        open(false)
        toggle.current?.focus()
      }
    }
    document.addEventListener("keydown", handle)
    if (commandsOpen) input.current?.focus()
    return () => document.removeEventListener("keydown", handle)
  }, [open, commandsOpen, isSignedIn, onCoachToggle])
  useEffect(() => {
    commands.current?.children[highlight]?.scrollIntoView({ block: "nearest" })
  }, [highlight])
  const execute = (index: number) => {
    const action = actions[index]
    if (action) {
      open(false)
      action.run()
    }
  }
  const account = isSignedIn ? (
    <>
      <SoundToggle />
      <UserButton />
    </>
  ) : (
    <>
      <Link className={styles.login} href="/sign-in" onClick={() => open(false)}>
        Sign in
      </Link>
      <Link className={styles.signup} href="/sign-up" onClick={() => open(false)}>
        Sign up
      </Link>
    </>
  )
  const active = (url: string) =>
    pathname === url || pathname.startsWith(url + "/") ? ("page" as const) : undefined
  return (
    <header className={styles.header} data-member={isSignedIn || undefined}>
      <div className={styles.bar}>
        {(!isSignedIn || mobile) && (
          <Link
            className={styles.brand}
            href="/"
            onClick={() => open(false)}
            onNavigate={onNavigate}
            aria-label="Sorami 空見 home"
          >
            <Logo width={42} height={42} />
            Sorami<small lang="ja">空見</small>
          </Link>
        )}
        {!isSignedIn && (
          <nav aria-label="Main navigation" className={styles.nav}>
            {visitor.map(([title, url]) => (
              <Link
                key={url}
                href={url}
                aria-current={active(url)}
                onClick={() => open(false)}
                onNavigate={onNavigate}
              >
                {title}
              </Link>
            ))}
          </nav>
        )}
        <div className={styles.tools}>
          <button
            type="button"
            className={styles.commands}
            title="Search actions (⌘K)"
            aria-label={isSignedIn ? undefined : "Search actions"}
            aria-keyshortcuts="Meta+K Control+K"
            aria-expanded={commandsOpen}
            ref={toggle}
            onClick={() => open(!commandsOpen)}
          >
            <Search size={19} />
            {isSignedIn && (
              <span className={styles.searchLabel}>
                Search actions <kbd aria-hidden="true">⌘K</kbd>
              </span>
            )}
          </button>
          <button
            type="button"
            className={styles.theme}
            aria-label="Switch light or dark theme"
            onClick={appearance}
          >
            <Sun size={19} />
            <Moon size={19} />
          </button>
          {account}
        </div>
      </div>
      {commandsOpen && (
        <div className={styles.palette}>
          <div>
            <Search aria-hidden size={19} />
            <input
              ref={input}
              aria-label="Search destinations and activities"
              value={query}
              placeholder="Find a lesson, tool or page"
              onChange={(e) => {
                setQuery(e.target.value)
                setHighlight(0)
              }}
              role="combobox"
              aria-expanded="true"
              aria-controls="actions"
              aria-activedescendant={actions.length ? "command-" + highlight : undefined}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === "Enter") {
                  e.preventDefault()
                  execute(highlight)
                }
                if (actions.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
                  e.preventDefault()
                  setHighlight(
                    (highlight + (e.key === "ArrowDown" ? 1 : -1) + actions.length) % actions.length,
                  )
                }
              }}
            />
            <button aria-label="Close search" onClick={() => open(false)}>
              <X size={20} />
            </button>
          </div>
          <div role="listbox" aria-label="Actions" id="actions" ref={commands}>
            {actions.map(({ title }, index) => (
              <button
                role="option"
                type="button"
                id={"command-" + index}
                aria-selected={highlight === index}
                key={title}
                onClick={() => execute(index)}
              >
                {title}
                <ArrowRight size={16} />
              </button>
            ))}
            {!actions.length && <p>No matches. Try “kanji” or “lesson”.</p>}
          </div>
        </div>
      )}
    </header>
  )
}

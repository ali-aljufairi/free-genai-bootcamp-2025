"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import * as z from "zod"
import {
  BookMarked,
  BookOpen,
  BookOpenText,
  CalendarDays,
  ChevronDown,
  Compass,
  Folder,
  History,
  House,
  Languages,
  Layers,
  Library,
  ListChecks,
  MessagesSquare,
  PanelLeftOpen,
  PanelLeftClose,
  ReceiptText,
  Repeat2,
  Settings,
  SlidersHorizontal,
  Star,
  type LucideIcon,
} from "lucide-react"
import { useStudyPreference } from "@/stores/study-preferences"
import { studyOptions } from "@/components/study-session/constants"
import { ActivityLink } from "@/components/study-session/shortcuts"
import { useAuth } from "@clerk/nextjs"
import { useQueryClient } from "@tanstack/react-query"
import { useApiClient } from "@/hooks/useApiClient"
import { useSubscription } from "@/components/subscription/subscription-gate"
import { groupsQuery, coursesQuery } from "@/hooks/api/study-queries"
import { grammarListQuery } from "@/hooks/api/useGrammar"
import { wordPageQuery } from "@/hooks/api/useWord"
import { canPrefetchStudy, StudyLink } from "@/components/study-session/study-link"
import { useStudyShortcuts } from "@/stores/study-shortcuts"
import Logo from "@/components/ui/Logo"
import styles from "./study-navigation.module.css"

type Entry = { title: string; path: string; icon: LucideIcon }
type Group = { shortcut?: boolean; compact: boolean; title: string; icon: LucideIcon; children: ReactNode }

const primary: Entry[] = [
  { title: "Today", path: "/dashboard", icon: CalendarDays },
  { title: "Study", path: "/study", icon: Compass },
  { title: "Review", path: "/srs-review", icon: Repeat2 },
]
const practice = studyOptions.filter((option) => !option.session)
const tools = studyOptions.filter((option) => option.session)
const flashcards = { title: "Flashcards", path: "/study/flashcards", icon: BookMarked }
const references: Entry[] = [
  { title: "Vocabulary", path: "/vocabulary", icon: Languages },
  { title: "Grammar", path: "/grammar", icon: BookOpenText },
  { title: "Groups", path: "/groups", icon: Folder },
]
const courses: Entry[] = [
  { title: "Courses", path: "/study/courses", icon: ListChecks },
  { title: "Free lessons", path: "/learn", icon: BookOpen },
]
const library = [...references, ...courses]
const mobileLibrary = [...references, flashcards, ...courses]
const preferences = [
  { title: "Learning goals", path: "/onboarding", icon: SlidersHorizontal },
  { title: "Settings", path: "/settings", icon: Settings },
]
const sizes = ["(max-width: 965px)", "(max-width: 1199px)"]
const preference = z.enum(["auto", "expanded", "rail"])

function watchSize(update: () => void) {
  const queries = sizes.map((size) => window.matchMedia(size))
  for (const query of queries) query.addEventListener("change", update)
  return () => {
    for (const query of queries) query.removeEventListener("change", update)
  }
}

function viewport() {
  return window.matchMedia(sizes[0]).matches
    ? "mobile"
    : window.matchMedia(sizes[1]).matches
      ? "compact"
      : "desktop"
}

export function useStudyNavigation() {
  const size = useSyncExternalStore(watchSize, viewport, () => "desktop")
  const [mode, save] = useStudyPreference("sidebar", preference, "auto")
  const mobile = size === "mobile"
  const expanded = mode === "auto" ? size === "desktop" : mode === "expanded"
  return { mobile, expanded, toggle: () => save(expanded ? "rail" : "expanded") }
}

function matches(pathname: string, path: string) {
  return pathname === path || (path !== "/study" && pathname.startsWith(path + "/"))
}

function Destination({ entry, onNavigate }: { entry: Entry; onNavigate: () => void }) {
  const path = usePathname()
  const active = matches(path, entry.path) ? ("page" as const) : undefined
  const contents = (
    <>
      <entry.icon size={18} strokeWidth={1.8} aria-hidden />
      <span>{entry.title}</span>
    </>
  )
  return (
    <StudyLink href={entry.path} eager={!active} aria-current={active} onClick={onNavigate}>
      {contents}
    </StudyLink>
  )
}

function LibraryLinks({ entries, onNavigate }: { entries: Entry[]; onNavigate: () => void }) {
  const { isSignedIn, userId } = useAuth()
  const { isLoaded, hasActiveSubscription } = useSubscription()
  const cache = useQueryClient()
  const client = useApiClient()

  useEffect(() => {
    if (!isSignedIn || !userId || !canPrefetchStudy()) return
    void cache.prefetchQuery(groupsQuery(client, userId))
    void cache.prefetchQuery(coursesQuery(client, userId))
    if (!isLoaded || !hasActiveSubscription) return
    void cache.prefetchQuery(wordPageQuery(client, userId))
    void cache.prefetchQuery(grammarListQuery(client, userId))
  }, [cache, client, isSignedIn, userId, isLoaded, hasActiveSubscription])

  return entries.map((entry) => <Destination key={entry.path} entry={entry} onNavigate={onNavigate} />)
}

function Section({ title, icon: Icon, children, compact, shortcut }: Group) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (compact) setOpen(false)
  }, [compact])
  const visible = !compact && open
  return (
    <div
      className={shortcut ? styles.group + " " + styles.shortcuts : styles.group}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !visible) return
        event.stopPropagation()
        setOpen(false)
        trigger.current?.focus()
      }}
    >
      <button
        className={styles.section}
        ref={trigger}
        aria-controls={id}
        aria-expanded={visible}
        type="button"
        onClick={() => setOpen((value) => !value)}
      >
        <Icon size={19} strokeWidth={1.8} aria-hidden />
        <span>{title}</span>
        <ChevronDown className={styles.arrow} size={15} aria-hidden />
      </button>
      <div id={id} role="group" aria-label={title} hidden={!visible} className={styles.links}>
        {visible && children}
      </div>
    </div>
  )
}

type Props = { rail: boolean; onNavigate: () => void; onToggle: () => void }

export function StudyNavigation({ rail, onNavigate, onToggle }: Props) {
  const { pinned, recent } = useStudyShortcuts()
  const [peek, setPeek] = useState(false)
  const sidebar = useRef<HTMLDivElement>(null)
  const home = useRef<HTMLAnchorElement>(null)
  const compact = rail && !peek
  const Icon = rail ? PanelLeftOpen : PanelLeftClose
  const label = rail ? "Expand sidebar" : "Collapse sidebar"
  useEffect(() => {
    if (!peek) return
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !sidebar.current?.contains(event.target)) setPeek(false)
    }
    document.addEventListener("pointerdown", dismiss)
    return () => document.removeEventListener("pointerdown", dismiss)
  }, [peek])
  function navigate() {
    if (rail) setPeek(false)
    onNavigate()
  }
  return (
    <div
      className={styles.sidebar}
      data-sidebar=""
      data-peek={(rail && peek) || undefined}
      ref={sidebar}
      data-compact={compact || undefined}
      onPointerEnter={(event) => {
        if (rail && event.pointerType !== "touch") setPeek(true)
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "touch" && !sidebar.current?.querySelector(":focus-visible")) setPeek(false)
      }}
      onPointerDown={() => {
        if (rail) setPeek(true)
      }}
      onFocus={(event) => {
        if (rail && event.target.matches(":focus-visible")) setPeek(true)
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPeek(false)
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && peek) {
          event.stopPropagation()
          home.current?.focus()
          setPeek(false)
        } else if (rail && event.key === "Tab") setPeek(true)
      }}
    >
      <div className={styles.identity}>
        <Link
          prefetch={false}
          ref={home}
          className={styles.brand}
          href="/"
          onClick={navigate}
          aria-label="Sorami 空見 home"
        >
          <Logo width={42} height={42} />
          <span>Sorami</span>
        </Link>
        <button
          type="button"
          className={styles.toggle}
          title={label}
          aria-label={label}
          aria-controls="study-navigation"
          aria-expanded={!rail}
          onClick={(event) => {
            if (!rail && event.detail === 0) home.current?.focus()
            setPeek(false)
            onToggle()
          }}
        >
          <Icon size={20} strokeWidth={1.8} aria-hidden />
        </button>
      </div>
      <nav aria-label="Study navigation" id="study-navigation" className={styles.navigation}>
        {primary.map((entry) => (
          <Destination key={entry.path} entry={entry} onNavigate={navigate} />
        ))}
        <Section compact={compact} title="Practice" icon={Layers}>
          {practice.map(({ type, title }) => (
            <ActivityLink
              key={type}
              type={type}
              label={type === "word-builder" ? title : title + " practice"}
              onNavigate={navigate}
            />
          ))}
          <Destination entry={flashcards} onNavigate={navigate} />
        </Section>
        <Section compact={compact} title="Tutor & tools" icon={MessagesSquare}>
          {tools.map(({ type }) => (
            <ActivityLink key={type} type={type} onNavigate={navigate} />
          ))}
        </Section>
        <Section compact={compact} title="Library" icon={Library}>
          <LibraryLinks entries={library} onNavigate={navigate} />
        </Section>
        {pinned.length > 0 && (
          <Section shortcut compact={compact} title="Pinned" icon={Star}>
            {pinned.map((type) => (
              <ActivityLink key={type} type={type} shortcut onNavigate={navigate} />
            ))}
          </Section>
        )}
        {recent.length > 0 && (
          <Section shortcut compact={compact} title="Recent" icon={History}>
            {recent.map((type) => (
              <ActivityLink key={type} type={type} shortcut onNavigate={navigate} />
            ))}
          </Section>
        )}
        <div className={styles.lower}>
          {preferences.map((entry) => (
            <Destination key={entry.path} entry={entry} onNavigate={navigate} />
          ))}
        </div>
      </nav>
    </div>
  )
}

const visitorDock: Entry[] = [
  { title: "Home", path: "/", icon: House },
  { title: "Lessons", path: "/learn", icon: BookOpen },
  { title: "Study", path: "/study", icon: Compass },
  { title: "Pricing", path: "/pricing", icon: ReceiptText },
]

export function MobileDock({ member, onNavigate }: { member: boolean; onNavigate: () => void }) {
  const path = usePathname()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const dock = useRef<HTMLElement>(null)
  const inLibrary = member && mobileLibrary.some((item) => matches(path, item.path))

  useEffect(() => {
    if (!open) return
    const dismiss = (event: Event) => {
      if (!(event.target instanceof Node) || !dock.current?.contains(event.target)) setOpen(false)
    }
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      setOpen(false)
      trigger.current?.focus()
    }
    document.addEventListener("keydown", close)
    document.addEventListener("pointerdown", dismiss)
    document.addEventListener("focusin", dismiss)
    window.addEventListener("popstate", dismiss)
    return () => {
      document.removeEventListener("keydown", close)
      document.removeEventListener("pointerdown", dismiss)
      document.removeEventListener("focusin", dismiss)
      window.removeEventListener("popstate", dismiss)
    }
  }, [open])

  function navigate() {
    setOpen(false)
    onNavigate()
  }
  const tab = ({ path: href, title, icon: Icon }: Entry) => {
    const current =
      href === "/study" ? !inLibrary && (path === href || path.startsWith("/study/")) : matches(path, href)
    return (
      <StudyLink
        key={href}
        href={href}
        eager={path !== href}
        onClick={navigate}
        aria-current={current && !open ? "page" : undefined}
      >
        <Icon aria-hidden size={21} strokeWidth={1.8} />
        {title}
      </StudyLink>
    )
  }
  return (
    <nav className={styles.dock} aria-label={member ? "Study navigation" : "Main navigation"} ref={dock}>
      {(member ? primary : visitorDock).map(tab)}
      {member && (
        <>
          <button
            type="button"
            aria-controls="library-links"
            aria-expanded={open}
            ref={trigger}
            aria-current={inLibrary ? "true" : undefined}
            onClick={() => {
              onNavigate()
              setOpen(!open)
            }}
          >
            <Library aria-hidden size={21} strokeWidth={1.8} />
            Library
          </button>
          <div id="library-links" className={styles.library} hidden={!open}>
            {open && <LibraryLinks entries={mobileLibrary} onNavigate={navigate} />}
          </div>
          {tab(preferences[1])}
        </>
      )}
    </nav>
  )
}

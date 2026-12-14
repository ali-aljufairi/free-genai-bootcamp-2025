"use client"

import { type ReactNode, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { LearnerMochi } from "@/components/coach/mochi-rewards"
import { ArrowLeft, ArrowRight, Loader2, RotateCw, Search, X } from "lucide-react"
import { changeFilters, changePage } from "./library-navigation"
import styles from "./library.module.css"

const glosses = { vocabulary: "単語帳", grammar: "文法", groups: "グループ" }

const sections = {
  vocabulary: "Vocabulary",
  grammar: "Grammar",
  groups: "Groups",
}

export function LibraryHeader({
  current,
  children,
}: {
  current: keyof typeof sections
  children?: ReactNode
}) {
  return (
    <header>
      <div className={styles.heading}>
        <h1 className={styles.title}>
          {sections[current]}
          <span className={styles.gloss} lang="ja" aria-hidden="true">
            {glosses[current]}
          </span>
        </h1>
        {children}
      </div>
      <nav className={styles.tabs} aria-label="Library">
        {Object.entries(sections).map(([key, label]) => (
          <Link key={key} href={`/${key}`} aria-current={current === key ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
    </header>
  )
}

export function LibrarySearch({ value, label }: { value: string; label: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState(value)
  const [previous, setPrevious] = useState(value)
  const [composing, setComposing] = useState(false)
  if (previous !== value) {
    setPrevious(value)
    setDraft(value)
  }

  useEffect(() => {
    if (composing || draft === value) return
    const timer = window.setTimeout(() => {
      changeFilters({ q: draft }, true)
    }, 240)
    return () => window.clearTimeout(timer)
  }, [composing, draft, value])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.key !== "/" ||
        event.repeat ||
        event.defaultPrevented ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.isComposing ||
        document.querySelector('[role="dialog"]') ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable ||
            event.target.closest(
              "input, select, textarea, [role=combobox], [role=textbox], [role=searchbox]",
            )))
      )
        return
      event.preventDefault()
      input.current?.focus()
      input.current?.select()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [])

  function clear() {
    setDraft("")
    changeFilters({ q: null }, true)
    input.current?.focus()
  }

  return (
    <div className={styles.search} role="search">
      <Search size={19} aria-hidden />
      <input
        ref={input}
        type="search"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="search"
        placeholder={label}
        aria-label={label}
        aria-keyshortcuts="/"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={() => setComposing(false)}
        onKeyDown={(event) => {
          if (composing || event.nativeEvent.isComposing) return
          if (event.key === "Escape" && draft) {
            event.preventDefault()
            event.stopPropagation()
            clear()
          }
          if (event.key === "Enter") changeFilters({ q: draft }, true)
        }}
      />
      {draft ? (
        <button type="button" aria-label="Clear search" onClick={clear} className={styles.icon}>
          <X size={17} aria-hidden />
        </button>
      ) : (
        <kbd aria-hidden="true">/</kbd>
      )}
    </div>
  )
}

export const levels = ["N5", "N4", "N3", "N2", "N1"]

export function LevelFilters({
  selected,
  onChange,
  multiple = false,
}: {
  selected: string[]
  onChange: (levels: string[]) => void
  multiple?: boolean
}) {
  const all = !selected.length || selected.length === levels.length
  return (
    <div
      className={styles.levels + " " + styles.jlpt}
      role="group"
      aria-label={multiple ? "JLPT levels, select one or more" : "JLPT level"}
    >
      <button type="button" aria-pressed={all} onClick={() => onChange([])}>
        All
      </button>
      {levels.map((level) => (
        <button
          type="button"
          key={level}
          aria-pressed={!all && selected.includes(level)}
          onClick={() =>
            onChange(
              !multiple || all
                ? [level]
                : selected.includes(level)
                  ? selected.filter((item) => item !== level)
                  : [...selected, level],
            )
          }
        >
          {level}
        </button>
      ))}
    </div>
  )
}

export function Pagination({ page, pages }: { page: number; pages: number }) {
  if (pages < 2) return null
  return (
    <div className={styles.pagination} role="group" aria-label="Result pages">
      <button
        type="button"
        aria-label="Previous page"
        className={styles.icon}
        disabled={page <= 1}
        onClick={() => changePage(page - 1)}
      >
        <ArrowLeft size={19} aria-hidden />
      </button>
      <span aria-live="polite">
        Page {page.toLocaleString()} of {pages.toLocaleString()}
      </span>
      <button
        type="button"
        aria-label="Next page"
        className={styles.icon}
        disabled={page >= pages}
        onClick={() => changePage(page + 1)}
      >
        <ArrowRight size={19} aria-hidden />
      </button>
    </div>
  )
}

export function LibraryLoading({ label = "Loading library…" }: { label?: string }) {
  return (
    <div className={styles.state} role="status">
      <Loader2 className="motion-safe:animate-spin text-primary" aria-hidden />
      {label}
    </div>
  )
}

export function LibraryState({
  title,
  children,
  retry,
}: {
  title: string
  children?: ReactNode
  retry?: () => void
}) {
  return (
    <div className={styles.state} role={retry ? "alert" : "status"}>
      <LearnerMochi pose="think" width={104} height={90} alt="" />
      <h2>{title}</h2>
      {children}
      {retry && (
        <button type="button" className={styles.action} onClick={retry}>
          <RotateCw size={16} aria-hidden /> Try again
        </button>
      )}
    </div>
  )
}

export function InlineError({ children, retry }: { children: ReactNode; retry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 py-2 text-sm text-destructive" role="alert">
      {children}
      <button type="button" className={styles.action} onClick={retry}>
        Try again
      </button>
    </div>
  )
}

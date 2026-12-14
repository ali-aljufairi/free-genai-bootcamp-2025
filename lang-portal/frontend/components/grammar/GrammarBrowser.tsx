"use client"

import { useFuriganaMode } from "@/components/study/furigana"
import { useLessonTopic } from "@/components/coach/lesson-context"
import { useEffect } from "react"
import Link from "next/link"
import { useAuth } from "@clerk/nextjs"
import { useQueryClient } from "@tanstack/react-query"
import { useApiClient } from "@/hooks/useApiClient"
import { grammarDetailQuery, useGrammarList } from "@/hooks/api/useGrammar"
import {
  LibraryHeader,
  LibraryLoading,
  LibrarySearch,
  LibraryState,
  LevelFilters,
  levels,
  Pagination,
} from "@/components/vocabulary/library-controls"
import { changeFilters, useClampPage, useLibraryPage } from "@/components/vocabulary/library-navigation"
import styles from "@/components/vocabulary/library.module.css"
import { GrammarCard } from "./GrammarCard"

const PAGE_SIZE = 24

export function GrammarBrowser() {
  const { userId } = useAuth()
  const query = useGrammarList()
  const cache = useQueryClient()
  const client = useApiClient()
  const readings = useFuriganaMode() !== "off"
  const { params, page } = useLibraryPage()
  const data = query.data ?? []
  const selected = levels.filter((level) => params.get("levels")?.split(",").includes(level))
  const rawStatus = params.get("status")
  const status = rawStatus === "learned" || rawStatus === "new" ? rawStatus : ""
  const search = params.get("q") ?? ""
  const needle = search.trim().normalize("NFKC").toLowerCase()
  const matching = data.filter((point) => {
    if (selected.length && !selected.includes(point.level)) return false
    if (status && !!point.is_learned !== (status === "learned")) return false
    return (
      !needle ||
      [point.key, point.base_form, point.structure].some((field) =>
        field?.normalize("NFKC").toLowerCase().includes(needle),
      )
    )
  })
  const learned = data.filter((point) => point.is_learned).length
  const available = levels.filter((level) => data.some((point) => point.level === level))
  const hasFilters = !!search || !!status || !!selected.length
  const pages = Math.ceil(matching.length / PAGE_SIZE)
  const slice = matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const ready = query.isSuccess && !query.isPaused
  useLessonTopic(
    ready && slice.length
      ? slice
          .slice(0, 6)
          .map((point) => point.key)
          .join("、")
      : undefined,
  )
  const suffix = params.size ? `?${params}` : ""
  const returnKey = `sorami:grammar:${userId}`
  useClampPage(page, ready ? pages : undefined)

  useEffect(() => {
    if (!ready || !userId || page > Math.max(1, pages)) return
    const frame = requestAnimationFrame(() => {
      try {
        const raw = sessionStorage.getItem(returnKey)
        if (!raw) return
        sessionStorage.removeItem(returnKey)
        const place = JSON.parse(raw)
        if (place.suffix !== suffix) return
        const anchor =
          document.getElementById(`point-${place.id}`) ??
          document.querySelectorAll<HTMLElement>("[data-grammar-row]")[
            Math.min(place.index, slice.length - 1)
          ]
        if (!anchor) return
        anchor.focus({ preventScroll: true })
        const main = anchor.closest("main")
        if (main && Number.isFinite(place.top))
          main.scrollBy(0, anchor.getBoundingClientRect().top - place.top)
        else anchor.scrollIntoView({ block: "center" })
      } catch {}
    })
    return () => cancelAnimationFrame(frame)
  }, [ready, userId, page, pages, slice.length, suffix, returnKey])

  function rememberPosition(id: number, index: number) {
    const top = document.getElementById(`point-${id}`)?.getBoundingClientRect().top
    try {
      sessionStorage.setItem(returnKey, JSON.stringify({ suffix, id, index, top }))
    } catch {}
  }

  return (
    <div className={styles.library}>
      <LibraryHeader current="grammar">
        {ready && data.length > 0 && (
          <div className="flex flex-wrap items-baseline gap-x-2 text-muted-foreground">
            <strong className="text-2xl font-semibold tracking-tight text-primary">
              {learned.toLocaleString()}
            </strong>
            <span>
              of {data.length.toLocaleString()} learned · {Math.round((learned / data.length) * 100)}%
            </span>
          </div>
        )}
      </LibraryHeader>
      <div className={styles.toolbar}>
        <LibrarySearch label="Search grammar patterns" value={search} />
        <div className={styles.controls}>
          <LevelFilters
            selected={selected}
            multiple
            onChange={(values) => changeFilters({ levels: values.join(",") })}
          />
          <select
            className={styles.field}
            aria-label="Learning status"
            value={status}
            onChange={(event) => changeFilters({ status: event.target.value })}
          >
            <option value="">All statuses</option>
            <option value="new">Not learned</option>
            <option value="learned">Learned</option>
          </select>
        </div>
      </div>
      <div id="library-results" tabIndex={-1} className={styles.summary}>
        <div className={styles.actions}>
          <span role="status">
            {ready ? (
              <>
                <strong>{matching.length.toLocaleString()}</strong> grammar{" "}
                {matching.length === 1 ? "point" : "points"}
              </>
            ) : (
              "Grammar"
            )}
          </span>
          {ready && available.length > 0 && available.length < levels.length && (
            <Link
              className="inline-flex min-h-11 items-center text-sm underline underline-offset-4 hover:text-primary"
              href="/settings/learning"
            >
              Available levels · {available.join(", ")}
            </Link>
          )}
          {hasFilters && (
            <button
              type="button"
              className={styles.action}
              onClick={() => changeFilters({ levels: null, status: null, q: null })}
            >
              Clear filters
            </button>
          )}
        </div>
        {ready && <Pagination page={page} pages={pages} />}
      </div>
      {query.isError || query.isPaused ? (
        <LibraryState title="Couldn’t load grammar points" retry={query.refetch} />
      ) : !ready || page > Math.max(1, pages) ? (
        <LibraryLoading label="Loading grammar…" />
      ) : !slice.length ? (
        <LibraryState title={hasFilters ? "No matching grammar points" : "No grammar points available"}>
          {hasFilters && data.length > 0 ? (
            <p>Try another pattern or clear the filters to see all available grammar points.</p>
          ) : (
            <>
              <p>Grammar covers your JLPT level and the levels leading up to it.</p>
              <Link className={styles.action} href="/settings/learning">
                Check my JLPT level
              </Link>
            </>
          )}
        </LibraryState>
      ) : (
        <>
          <ul aria-label="Grammar points">
            {slice.map((point, index) => (
              <GrammarCard
                key={point.id}
                point={point}
                suffix={suffix}
                onIntent={() => {
                  if (userId) void cache.prefetchQuery(grammarDetailQuery(client, userId, point.id, readings))
                }}
                onNavigate={() => rememberPosition(point.id, index)}
              />
            ))}
          </ul>
          <Pagination page={page} pages={pages} />
        </>
      )}
    </div>
  )
}

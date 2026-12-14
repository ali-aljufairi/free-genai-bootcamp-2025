"use client"

import { useState } from "react"
import { SlidersHorizontal, X } from "lucide-react"
import { PARTS_OF_SPEECH, PART_OF_SPEECH_LABELS } from "@/types/pos-enum"
import type { LibraryGroup } from "@/hooks/api/useGroup"
import type { useVocabularyBrowserState } from "@/hooks/useVocabularyBrowserState"
import { changeFilters } from "./library-navigation"
import { LevelFilters, LibrarySearch } from "./library-controls"
import styles from "./library.module.css"

function toggle<T>(values: T[], item: T) {
  return values.includes(item) ? values.filter((value) => value !== item) : [...values, item]
}

export function GroupChoices({
  groups,
  selected,
  saved = [],
  onChange,
}: {
  groups: LibraryGroup[]
  selected: number[]
  saved?: number[]
  onChange: (selected: number[]) => void
}) {
  const [search, setSearch] = useState("")
  const matching = groups.filter((group) => group.name.toLowerCase().includes(search.trim().toLowerCase()))
  return (
    <div className="min-w-0">
      {groups.length > 5 && (
        <input
          type="search"
          className={styles.field}
          aria-label="Search groups"
          placeholder="Search groups"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      <div className="max-h-52 overflow-y-auto overscroll-contain">
        {matching.map((group) => (
          <label
            key={group.id}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 py-1.5 pr-3 text-base wrap-anywhere"
          >
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-primary"
              disabled={saved.includes(group.id)}
              checked={saved.includes(group.id) || selected.includes(group.id)}
              onChange={() => onChange(toggle(selected, group.id))}
            />
            {group.name}
            {saved.includes(group.id) && <span className="ml-auto text-sm text-muted-foreground">Saved</span>}
          </label>
        ))}
        {!matching.length && (
          <p className="py-3 text-sm text-muted-foreground">
            {groups.length ? "No matching groups." : "Create a group to organize your vocabulary."}
          </p>
        )}
      </div>
    </div>
  )
}

export function VocabularyFilters({
  browser,
  groups,
}: {
  browser: ReturnType<typeof useVocabularyBrowserState>
  groups: LibraryGroup[]
}) {
  const [open, setOpen] = useState(false)
  const { filters, selectedGroups, setType, setGroups, clearFilters } = browser
  const {
    search,
    contentType,
    jlpt,
    partOfSpeech = [],
    correctCountMin,
    hasKanji,
    onyomi,
    kunyomi,
    sortBy,
  } = filters
  const labels = [
    ...selectedGroups.map((id) => ({
      name: groups.find((group) => group.id === id)?.name ?? `Group ${id}`,
      clear: () => setGroups(toggle(selectedGroups, id)),
    })),
    ...partOfSpeech.map((pos) => ({
      name: PART_OF_SPEECH_LABELS[pos],
      clear: () => changeFilters({ pos: toggle(partOfSpeech, pos).join(",") }),
    })),
    ...(correctCountMin !== undefined
      ? [
          {
            name: correctCountMin ? "Answered correctly" : "No correct answers",
            clear: () => changeFilters({ correct: null }),
          },
        ]
      : []),
    ...(hasKanji ? [{ name: "Contains kanji", clear: () => changeFilters({ script: null }) }] : []),
    ...(onyomi ? [{ name: "On’yomi", clear: () => changeFilters({ on: null }) }] : []),
    ...(kunyomi ? [{ name: "Kun’yomi", clear: () => changeFilters({ kun: null }) }] : []),
    ...(sortBy ? [{ name: "Kanji frequency", clear: () => changeFilters({ sort: null }) }] : []),
  ]

  return (
    <>
      <div className={styles.toolbar}>
        <LibrarySearch value={search ?? ""} label="Search Japanese or English" />
        <div className={styles.controls}>
          <div className={styles.levels} role="group" aria-label="Vocabulary type">
            {(["words", "kanji", "both"] as const).map((type) => (
              <button
                type="button"
                key={type}
                className="capitalize"
                aria-pressed={contentType === type}
                onClick={() => setType(type)}
              >
                {type}
              </button>
            ))}
          </div>
          <LevelFilters
            selected={jlpt ? [`N${jlpt}`] : []}
            onChange={([level]) => changeFilters({ jlpt: level?.slice(1) })}
          />
          <button
            type="button"
            className={styles.action}
            aria-controls="vocabulary-filters"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <SlidersHorizontal size={17} aria-hidden /> Filters{labels.length ? ` (${labels.length})` : ""}
          </button>
        </div>
      </div>
      <div id="vocabulary-filters" hidden={!open}>
        <div className="grid gap-5 border-y border-border py-5 sm:grid-cols-2 lg:grid-cols-3">
          <fieldset className="min-w-0">
            <legend className={styles.kicker}>Groups</legend>
            {groups.length > 1 && (
              <p className="my-2 text-sm text-muted-foreground">Match all selected groups.</p>
            )}
            <GroupChoices groups={groups} selected={selectedGroups} onChange={setGroups} />
          </fieldset>
          {contentType !== "kanji" && (
            <fieldset className="min-w-0 lg:col-span-2">
              <legend className={styles.kicker}>Words</legend>
              <div className="flex flex-wrap items-center gap-x-6 py-2">
                <label className="flex min-h-11 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={!!hasKanji}
                    onChange={() => changeFilters({ script: hasKanji ? null : "kanji" })}
                  />
                  Contains kanji
                </label>
                <select
                  className={styles.field + " max-w-60"}
                  aria-label="Word progress"
                  value={correctCountMin ?? ""}
                  onChange={(event) => changeFilters({ correct: event.target.value })}
                >
                  <option value="">All progress</option>
                  <option value="0">No correct answers yet</option>
                  <option value="1">Answered correctly</option>
                </select>
              </div>
              <div className="mt-2 text-sm text-muted-foreground">Part of speech</div>
              <div role="group" aria-label="Part of speech" className={styles.levels}>
                <button
                  type="button"
                  aria-pressed={!partOfSpeech.length}
                  onClick={() => changeFilters({ pos: null })}
                >
                  All
                </button>
                {PARTS_OF_SPEECH.map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    aria-pressed={partOfSpeech.includes(pos)}
                    onClick={() => changeFilters({ pos: toggle(partOfSpeech, pos).join(",") })}
                  >
                    {PART_OF_SPEECH_LABELS[pos]}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {contentType !== "words" && (
            <fieldset className="min-w-0">
              <legend className={styles.kicker}>Kanji</legend>
              <div className="flex flex-wrap gap-x-6 py-2">
                <label className="flex min-h-11 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={!!onyomi}
                    onChange={() => changeFilters({ on: onyomi ? null : 1 })}
                  />
                  On’yomi
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={!!kunyomi}
                    onChange={() => changeFilters({ kun: kunyomi ? null : 1 })}
                  />
                  Kun’yomi
                </label>
              </div>
              <select
                className={styles.field}
                value={sortBy ?? ""}
                aria-label="Sort kanji"
                onChange={(event) => changeFilters({ sort: event.target.value })}
              >
                <option value="">Default order</option>
                <option value="frequency">Most frequent first</option>
              </select>
            </fieldset>
          )}
        </div>
      </div>
      {(labels.length > 0 || search || jlpt || browser.invalidGroup) && (
        <div className={styles.actions}>
          {labels.map(({ name, clear }, index) => (
            <button
              type="button"
              key={`${index}-${name}`}
              className="inline-flex min-h-11 max-w-full items-center gap-2 text-sm font-medium hover:text-primary"
              aria-label={`Remove filter ${name}`}
              onClick={clear}
            >
              {name} <X className="shrink-0" size={15} aria-hidden />
            </button>
          ))}
          <button type="button" className={styles.action} onClick={clearFilters}>
            Clear filters
          </button>
        </div>
      )}
    </>
  )
}

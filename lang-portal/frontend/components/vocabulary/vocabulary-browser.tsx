"use client"

import { useLessonTopic } from "@/components/coach/lesson-context"
import Link from "next/link"
import { useAuth } from "@clerk/nextjs"
import { ArrowRight } from "lucide-react"
import { entryTerm, useVocabularyBrowser } from "@/hooks/api/useVocabularyBrowser"
import { useVocabularyBrowserState } from "@/hooks/useVocabularyBrowserState"
import { useGroups, useUserProfile } from "@/hooks/api/useGroup"
import { VocabularyFilters } from "./vocabulary-filter-sidebar"
import { VocabularyGrid } from "./vocabulary-grid"
import { GroupEditor } from "./group-editor"
import { InlineError, LibraryHeader, LibraryLoading, LibraryState, Pagination } from "./library-controls"
import { positiveInteger, updateLibraryParams, useClampPage } from "./library-navigation"
import styles from "./library.module.css"

export function VocabularyBrowser() {
  const { userId } = useAuth()
  const browser = useVocabularyBrowserState()
  const { filters, invalidGroup, selectedGroups } = browser
  const { page } = filters
  const groupQuery = useGroups()
  const groups = groupQuery.data ?? []
  const profile = useUserProfile()
  const target = groups.find((group) => group.id === positiveInteger(browser.target))
  const groupsReady = groupQuery.isSuccess && !groupQuery.isPaused
  const needsGroups = selectedGroups.length > 0 || invalidGroup
  const unknownGroup = invalidGroup || selectedGroups.some((id) => !groups.some((group) => group.id === id))
  const enabled = !needsGroups || (groupsReady && !unknownGroup)
  const result = useVocabularyBrowser(filters, enabled)
  const ready = enabled && !result.isError && !result.isLoading
  useLessonTopic(
    ready && result.items.length ? result.items.slice(0, 6).map(entryTerm).join("、") : undefined,
  )
  useClampPage(page, ready ? result.totalPages : undefined)
  const activeGroup = selectedGroups.length === 1 && groups.find((group) => group.id === selectedGroups[0])
  const groupError = groupQuery.isError || groupQuery.isPaused
  const favoriteError = profile.isError || profile.isPaused

  return (
    <div className={styles.library} key={userId}>
      <LibraryHeader current="vocabulary">{groupsReady && <GroupEditor groups={groups} />}</LibraryHeader>
      {browser.target && groupsReady && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2">
          {target ? (
            <>
              <p>
                Use the folder button to add items to <strong>{target.name}</strong>.
              </p>
              <Link href={`/groups?group=${target.id}`} className={styles.action}>
                Done <ArrowRight size={17} aria-hidden />
              </Link>
            </>
          ) : (
            <>
              <p role="alert">That group is unavailable.</p>
              <button
                className={styles.action}
                type="button"
                onClick={() => updateLibraryParams({ addTo: null })}
              >
                Dismiss
              </button>
            </>
          )}
        </div>
      )}
      <VocabularyFilters browser={browser} groups={groups} />
      {groupError && !needsGroups && (
        <InlineError retry={groupQuery.refetch}>Couldn’t load your groups.</InlineError>
      )}
      {favoriteError && <InlineError retry={profile.refetch}>Favorites are unavailable.</InlineError>}

      <div id="library-results" className={styles.summary} tabIndex={-1}>
        <div className={styles.actions}>
          <span role="status">
            {ready ? (
              <>
                <strong>{result.total.toLocaleString()}</strong> {result.total === 1 ? "entry" : "entries"}
              </>
            ) : (
              "Vocabulary"
            )}
          </span>
          {activeGroup && (
            <Link className={styles.action} href={`/groups?group=${activeGroup.id}`}>
              Manage group <ArrowRight size={16} aria-hidden />
            </Link>
          )}
        </div>
        {ready && <Pagination page={page} pages={result.totalPages} />}
      </div>

      {needsGroups && groupError ? (
        <LibraryState title="Couldn’t load your groups" retry={groupQuery.refetch} />
      ) : needsGroups && !groupsReady ? (
        <LibraryLoading label="Loading groups…" />
      ) : unknownGroup ? (
        <LibraryState title="Group unavailable">
          <p>This group isn’t available in your library.</p>
          <Link href="/groups" className={styles.action}>
            View my groups <ArrowRight size={16} aria-hidden />
          </Link>
        </LibraryState>
      ) : result.isError ? (
        <LibraryState title="Couldn’t load vocabulary" retry={result.retry} />
      ) : result.isLoading || page > Math.max(1, result.totalPages) ? (
        <LibraryLoading label="Loading vocabulary…" />
      ) : !result.items.length ? (
        <LibraryState title="No matching entries">
          {activeGroup && !activeGroup.word_count && !activeGroup.kanji_count ? (
            <p>This group is empty. Browse vocabulary and use the folder button to add items.</p>
          ) : (
            <p>Try a different search, level or vocabulary type.</p>
          )}
          <button className={styles.action} type="button" onClick={browser.clearFilters}>
            Browse all words
          </button>
        </LibraryState>
      ) : (
        <>
          <VocabularyGrid
            items={result.items}
            groups={groups}
            groupsReady={groupsReady}
            favoritesReady={groupsReady && !!profile.data && !favoriteError}
            target={target}
            favoriteId={profile.favoriteGroupId}
            selectedGroups={selectedGroups}
          />
          <Pagination page={page} pages={result.totalPages} />
        </>
      )}
    </div>
  )
}

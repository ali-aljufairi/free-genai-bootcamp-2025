"use client"

import Link from "next/link"
import { useState } from "react"
import { useAuth } from "@clerk/nextjs"
import { ArrowLeft, ArrowRight, Folder, Loader2, MinusCircle, Plus, Star, Trash2 } from "lucide-react"
import {
  type LibraryGroup,
  useDeleteGroup,
  useGroups,
  useSetFavoriteGroup,
  useUserProfile,
} from "@/hooks/api/useGroup"
import { entryTerm, useVocabularyBrowser } from "@/hooks/api/useVocabularyBrowser"
import { useVocabularyActions } from "@/hooks/api/useVocabularyActions"
import { GroupEditor } from "@/components/vocabulary/group-editor"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  InlineError,
  LibraryHeader,
  LibraryLoading,
  LibrarySearch,
  LibraryState,
  Pagination,
} from "@/components/vocabulary/library-controls"
import {
  changeFilters,
  positiveInteger,
  useClampPage,
  useLibraryPage,
} from "@/components/vocabulary/library-navigation"
import styles from "@/components/vocabulary/library.module.css"

export function GroupsBrowser() {
  const { isLoaded, isSignedIn, userId } = useAuth()
  const query = useGroups()
  const groups = query.data ?? []
  const { params } = useLibraryPage()
  const id = positiveInteger(params.get("group"))
  const selected = groups.find((group) => group.id === id)
  const search = params.get("q") ?? ""
  const term = search.trim().toLowerCase()
  const filtered = groups.filter(
    (group) => group.name.toLowerCase().includes(term) || group.description?.toLowerCase().includes(term),
  )
  const profile = useUserProfile()
  const favorite = useSetFavoriteGroup()
  const deletion = useDeleteGroup()
  const unavailable = profile.isError || profile.isPaused

  function favoriteButton(group: LibraryGroup) {
    const active = profile.favoriteGroupId === group.id
    const label = active ? "Clear favorite group" : "Set as favorite group"
    return (
      <button
        type="button"
        title={label}
        aria-label={`${label} · ${group.name}`}
        aria-pressed={active}
        className={styles.icon}
        disabled={!profile.data || unavailable || favorite.isPending}
        onClick={() => favorite.mutate(active ? null : group.id)}
      >
        {favorite.isPending && (favorite.variables ?? profile.favoriteGroupId) === group.id ? (
          <Loader2 size={19} className="motion-safe:animate-spin" aria-hidden />
        ) : (
          <Star size={20} fill={active ? "var(--sun)" : "none"} aria-hidden />
        )}
      </button>
    )
  }

  if (!isLoaded) return <LibraryLoading />
  if (!isSignedIn)
    return (
      <LibraryState title="Sign in to see your groups">
        <Link href="/sign-in?redirect_url=%2Fgroups" className={styles.button}>
          Sign in
        </Link>
      </LibraryState>
    )

  return (
    <div className={styles.library} key={userId}>
      <LibraryHeader current="groups">
        {query.isSuccess && (
          <GroupEditor groups={groups} onSave={(group) => changeFilters({ group: group.id, q: null })} />
        )}
      </LibraryHeader>
      {unavailable && <InlineError retry={profile.refetch}>Couldn’t load your favorite group.</InlineError>}
      {query.isError || query.isPaused ? (
        <LibraryState title="Couldn’t load your groups" retry={query.refetch} />
      ) : query.isLoading ? (
        <LibraryLoading label="Loading groups…" />
      ) : selected ? (
        <>
          <Link href="/groups" className={styles.action + " mt-3"}>
            <ArrowLeft size={16} aria-hidden />
            All groups
          </Link>
          <div className={styles.heading}>
            <h2 className="min-w-0 text-3xl font-semibold tracking-tight">{selected.name}</h2>
            <div className="flex items-center">
              {favoriteButton(selected)}
              <GroupEditor group={selected} groups={groups} />
              <Link className={styles.button + " ml-2"} href={`/vocabulary?addTo=${selected.id}&type=both`}>
                <Plus size={17} aria-hidden /> Add items
              </Link>
            </div>
          </div>
          {selected.description && (
            <p className="mt-2 max-w-prose whitespace-pre-wrap text-muted-foreground">
              {selected.description}
            </p>
          )}
          <GroupMembers key={selected.id} group={selected} />
          <DeleteGroupDialog key={`delete-${selected.id}`} group={selected} deletion={deletion} />
        </>
      ) : params.has("group") ? (
        <LibraryState title="Group unavailable">
          <Link className={styles.action} href="/groups">
            View my groups <ArrowRight size={17} aria-hidden />
          </Link>
        </LibraryState>
      ) : !groups.length ? (
        <LibraryState title="Create your first group">
          <p>Collect words and kanji for a lesson, a trip or a JLPT level.</p>
        </LibraryState>
      ) : (
        <>
          <div className={styles.toolbar}>
            <LibrarySearch label="Search groups" value={search} />
            <p className="max-w-prose text-sm text-muted-foreground">
              Star a group to save vocabulary there with one tap.
            </p>
          </div>
          <div className={styles.summary} role="status">
            <span>
              <strong>{filtered.length}</strong> {filtered.length === 1 ? "group" : "groups"}
            </span>
          </div>
          {!filtered.length ? (
            <LibraryState title="No matching groups">
              <button type="button" className={styles.action} onClick={() => changeFilters({ q: null })}>
                Clear search
              </button>
            </LibraryState>
          ) : (
            <ul>
              {filtered.map((group) => (
                <li
                  key={group.id}
                  className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-border py-4 sm:py-5"
                >
                  <Link
                    href={`/vocabulary?group=${group.id}`}
                    className="group flex min-w-0 flex-[1_1_18rem] items-start gap-4"
                  >
                    <Folder aria-hidden className="mt-1 size-6 shrink-0 text-primary" strokeWidth={1.7} />
                    <div className="min-w-0">
                      <h2 className="text-xl font-semibold tracking-tight group-hover:text-primary">
                        {group.name}
                      </h2>
                      {group.description && (
                        <p className="mt-1 max-w-prose text-muted-foreground">{group.description}</p>
                      )}
                      <p className="mt-1 text-sm text-muted-foreground">
                        {group.word_count} {group.word_count === 1 ? "word" : "words"} · {group.kanji_count}{" "}
                        kanji
                      </p>
                    </div>
                  </Link>
                  <div className="ml-auto flex items-center">
                    {favoriteButton(group)}
                    <GroupEditor group={group} groups={groups} />
                    <Link
                      className={styles.action + " ml-3"}
                      href={`/groups?group=${group.id}`}
                      aria-label={`Manage ${group.name}`}
                    >
                      Manage <ArrowRight size={17} aria-hidden />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

function DeleteGroupDialog({
  group,
  deletion,
}: {
  group: LibraryGroup
  deletion: ReturnType<typeof useDeleteGroup>
}) {
  const [open, setOpen] = useState(false)
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (deletion.isPending || deletion.isPaused) return
        deletion.reset()
        setOpen(next)
      }}
    >
      <AlertDialogTrigger asChild>
        <button type="button" className={styles.action + " mt-5 text-destructive!"}>
          <Trash2 size={17} aria-hidden /> Delete group
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-h-[90dvh] w-[min(30rem,92vw)] overflow-y-auto rounded-sm shadow-none">
        <AlertDialogTitle>Delete {group.name}?</AlertDialogTitle>
        <AlertDialogDescription>Your words, kanji and study progress will be kept.</AlertDialogDescription>
        {deletion.isError && (
          <p role="alert" className="text-sm text-destructive">
            Couldn’t delete this group. Try again.
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <AlertDialogCancel className="mt-0" disabled={deletion.isPending || deletion.isPaused}>
            Cancel
          </AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={deletion.isPending || deletion.isPaused}
            onClick={() =>
              deletion.mutate(group.id, {
                onSuccess: () => {
                  const url = new URL(window.location.href)
                  if (
                    url.pathname === "/groups" &&
                    positiveInteger(url.searchParams.get("group")) === group.id
                  ) {
                    changeFilters({ group: null, q: null }, true)
                  }
                },
              })
            }
          >
            {deletion.isPending ? "Deleting…" : "Delete group"}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function GroupMembers({ group }: { group: LibraryGroup }) {
  const { params, page } = useLibraryPage()
  const search = params.get("q") ?? ""
  const result = useVocabularyBrowser({ contentType: "both", selectedGroups: [group.id], search, page })
  const { remove } = useVocabularyActions()
  const ready = !result.isLoading && !result.isError
  useClampPage(page, ready ? result.totalPages : undefined)

  return (
    <>
      <div className={styles.toolbar}>
        <LibrarySearch label="Search this group" value={search} />
        <Link className={styles.action} href={`/vocabulary?group=${group.id}`}>
          Browse in vocabulary <ArrowRight size={17} aria-hidden />
        </Link>
      </div>
      <div className={styles.summary} id="library-results" tabIndex={-1}>
        <span role="status">
          {ready ? (
            <>
              <strong>{result.total}</strong> {result.total === 1 ? "item" : "items"}
            </>
          ) : (
            "Group items"
          )}
        </span>
        {ready && <Pagination page={page} pages={result.totalPages} />}
      </div>
      {remove.isError && (
        <p role="alert" className="py-3 text-destructive">
          Couldn’t confirm removal. Check the list and try again.
        </p>
      )}
      {result.isError ? (
        <LibraryState title="Couldn’t load group items" retry={result.retry} />
      ) : result.isLoading || page > Math.max(1, result.totalPages) ? (
        <LibraryLoading label="Loading group items…" />
      ) : !result.items.length ? (
        <LibraryState title={search.trim() ? "No matching items" : "This group is empty"}>
          {search.trim() ? (
            <button type="button" className={styles.action} onClick={() => changeFilters({ q: null })}>
              Clear search
            </button>
          ) : (
            <p>Use Add items to choose words and kanji from your library.</p>
          )}
        </LibraryState>
      ) : (
        <>
          <ul>
            {result.items.map((entry) => {
              const term = entryTerm(entry)
              const meaning =
                entry.kind === "word"
                  ? entry.item.english
                  : Array.isArray(entry.item.meanings)
                    ? entry.item.meanings.join(", ")
                    : entry.item.meanings
              const deleting =
                remove.isPending &&
                remove.variables.entry.kind === entry.kind &&
                remove.variables.entry.item.id === entry.item.id
              return (
                <li
                  key={`${entry.kind}-${entry.item.id}`}
                  className="flex items-center justify-between gap-4 border-b border-border py-4"
                >
                  <div className="grid min-w-0 flex-1 items-center gap-x-5 gap-y-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                    <div className="flex flex-wrap items-baseline gap-x-3">
                      <span className={styles.term} lang="ja">
                        {term}
                      </span>
                      {entry.kind === "word" && entry.item.kana !== term && (
                        <span lang="ja">{entry.item.kana}</span>
                      )}
                    </div>
                    <div>
                      <span className={styles.kicker + " mr-3"}>{entry.kind}</span>
                      {meaning}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={styles.action}
                    aria-label={`Remove ${term} from ${group.name}`}
                    disabled={remove.isPending}
                    onClick={() => remove.mutate({ groupId: group.id, entry })}
                  >
                    {deleting ? (
                      <Loader2 size={19} className="motion-safe:animate-spin" aria-hidden />
                    ) : (
                      <MinusCircle size={19} aria-hidden />
                    )}
                    <span className="hidden sm:inline">Remove</span>
                  </button>
                </li>
              )
            })}
          </ul>
          <Pagination page={page} pages={result.totalPages} />
        </>
      )}
    </>
  )
}

"use client"

import { useState } from "react"
import { FolderPlus, Loader2, Star } from "lucide-react"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import type { LibraryGroup } from "@/hooks/api/useGroup"
import { type UnifiedItem, entryTerm } from "@/hooks/api/useVocabularyBrowser"
import { useVocabularyActions } from "@/hooks/api/useVocabularyActions"
import { VocabularyCard } from "./vocabulary-card"
import { GroupChoices } from "./vocabulary-filter-sidebar"
import { GroupEditor } from "./group-editor"
import styles from "./library.module.css"

function AssignGroups({
  entry,
  groups,
  onDone,
  destination,
}: {
  destination?: LibraryGroup
  entry: UnifiedItem
  groups: LibraryGroup[]
  onDone: () => void
}) {
  const { add } = useVocabularyActions()
  const [selected, setSelected] = useState<number[]>(() =>
    destination && !entry.item.group_ids.includes(destination.id) ? [destination.id] : [],
  )
  const pending = selected.filter((id) => !entry.item.group_ids.includes(id))
  const [failed, setFailed] = useState(false)
  return (
    <>
      <DialogTitle className="pr-8 text-2xl">Add to groups</DialogTitle>
      <DialogDescription className="wrap-anywhere">
        Choose groups for{" "}
        <strong className="text-foreground" lang="ja">
          {entryTerm(entry)}
        </strong>
        .
      </DialogDescription>
      <fieldset className="min-w-0" disabled={add.isPending}>
        <legend className="sr-only">Destination groups</legend>
        <GroupChoices
          groups={groups}
          selected={pending}
          saved={entry.item.group_ids}
          onChange={setSelected}
        />
      </fieldset>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          Some changes failed. Only unsaved groups will be retried.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <GroupEditor
          groups={groups}
          onSave={(group) => setSelected((previous) => [...new Set([...previous, group.id])])}
        />
        <div className={styles.actions}>
          <DialogClose asChild>
            <button type="button" className={styles.action}>
              Cancel
            </button>
          </DialogClose>
          <button
            type="button"
            className={styles.button}
            disabled={!pending.length || add.isPending}
            onClick={() =>
              add.mutate(
                { entry, groupIds: pending },
                {
                  onSuccess: (failures) => {
                    if (!failures.length) onDone()
                    else {
                      setSelected(failures)
                      setFailed(true)
                    }
                  },
                },
              )
            }
          >
            {add.isPending ? "Saving…" : `Add (${pending.length})`}
          </button>
        </div>
      </div>
    </>
  )
}

function GroupPicker({
  entry,
  groups,
  disabled,
  destination,
}: {
  entry: UnifiedItem
  groups: LibraryGroup[]
  disabled: boolean
  destination?: LibraryGroup
}) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          title={destination ? `Add to ${destination.name}` : "Add to groups"}
          className={styles.icon}
          disabled={disabled}
          aria-label={`Add ${entryTerm(entry)} to groups`}
        >
          <FolderPlus size={19} aria-hidden />
        </button>
      </DialogTrigger>
      <DialogContent
        className="max-h-[90dvh] w-[min(30rem,92vw)] overflow-y-auto rounded-none shadow-none sm:rounded-none"
        overlayClassName="bg-black/35"
      >
        <AssignGroups entry={entry} groups={groups} destination={destination} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

export function VocabularyGrid({
  items,
  groups,
  groupsReady,
  favoritesReady,
  favoriteId,
  target,
}: {
  target?: LibraryGroup
  items: UnifiedItem[]
  groups: LibraryGroup[]
  groupsReady: boolean
  favoritesReady: boolean
  favoriteId: number | null
}) {
  const { favorite } = useVocabularyActions()
  const favoriteGroup = groups.find((group) => group.id === favoriteId)
  const counts = new Map<string, number>()
  const identity = (entry: UnifiedItem) =>
    entry.kind === "word"
      ? JSON.stringify([
          entryTerm(entry),
          entry.item.kana,
          entry.item.english,
          entry.item.jlpt,
          entry.item.part_of_speech,
        ])
      : String(entry.item.id)
  for (const entry of items) counts.set(identity(entry), (counts.get(identity(entry)) ?? 0) + 1)
  const destination = favoriteGroup?.name ?? "Favorites"
  return (
    <ul aria-label="Vocabulary">
      {items.map((entry) => {
        const term = entryTerm(entry)
        const key = `${entry.kind}-${entry.item.id}`
        const inFavorites = favoriteGroup && entry.item.group_ids.includes(favoriteGroup.id)
        const saving =
          favorite.isPending &&
          favorite.variables.item.id === entry.item.id &&
          favorite.variables.kind === entry.kind
        const label = inFavorites ? `Saved to ${destination}` : `Save to ${destination}`
        return (
          <VocabularyCard key={key} entry={entry} distinguish={(counts.get(identity(entry)) ?? 0) > 1}>
            <button
              type="button"
              className={styles.icon}
              disabled={!favoritesReady || inFavorites || favorite.isPending}
              title={label}
              aria-label={`${label} · ${term}`}
              onClick={() => favorite.mutate(entry)}
            >
              {saving ? (
                <Loader2 size={19} className="motion-safe:animate-spin" aria-hidden />
              ) : (
                <Star size={19} fill={inFavorites ? "var(--sun)" : "none"} aria-hidden />
              )}
            </button>
            <GroupPicker entry={entry} groups={groups} disabled={!groupsReady} destination={target} />
          </VocabularyCard>
        )
      })}
    </ul>
  )
}

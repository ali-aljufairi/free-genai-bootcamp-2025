"use client"

import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { type LibraryGroup, useSaveGroup } from "@/hooks/api/useGroup"
import styles from "./library.module.css"

export function GroupEditor({
  group,
  groups,
  onSave,
}: {
  group?: LibraryGroup
  groups: LibraryGroup[]
  onSave?: (group: LibraryGroup) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {group ? (
          <button type="button" className={styles.icon} aria-label={`Edit ${group.name}`} title="Edit group">
            <Pencil size={17} aria-hidden />
          </button>
        ) : (
          <button type="button" className={styles.button}>
            <Plus size={18} aria-hidden />
            New group
          </button>
        )}
      </DialogTrigger>
      <DialogContent
        className="max-h-[90dvh] w-[min(30rem,92vw)] overflow-y-auto rounded-none shadow-none sm:rounded-none"
        overlayClassName="bg-black/35"
      >
        <DialogTitle className="pr-8 text-2xl tracking-tight">
          {group ? "Edit group" : "New group"}
        </DialogTitle>
        <DialogDescription>
          {group
            ? "Change the name or description without affecting the items in this group."
            : "Keep words and kanji together for a lesson or topic."}
        </DialogDescription>
        <GroupForm
          key={group?.id}
          group={group}
          groups={groups}
          onSave={(saved) => {
            setOpen(false)
            onSave?.(saved)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function GroupForm({
  group,
  groups,
  onSave,
}: {
  group?: LibraryGroup
  groups: LibraryGroup[]
  onSave: (group: LibraryGroup) => void
}) {
  const [name, setName] = useState(group?.name ?? "")
  const [description, setDescription] = useState(group?.description ?? "")
  const save = useSaveGroup()
  const bytes = new TextEncoder()
  const problem = groups.some((item) => item.id !== group?.id && item.name === name.trim())
    ? "A group with this name already exists."
    : bytes.encode(name.trim()).length > 100
      ? "Please shorten the group name."
      : bytes.encode(description.trim()).length > 500
        ? "Please shorten the description."
        : null
  const disabled = !name.trim() || !!problem || save.isPending

  return (
    <form
      className="grid min-w-0 gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!disabled)
          save.mutate(
            { id: group?.id, name: name.trim(), description: description.trim() },
            { onSuccess: onSave },
          )
      }}
    >
      <label className="grid gap-1.5 font-medium">
        Name
        <input
          className={styles.field}
          required
          value={name}
          disabled={save.isPending}
          onChange={(event) => setName(event.target.value)}
          placeholder="JLPT N5 verbs"
        />
      </label>
      <label className="grid gap-1.5 font-medium">
        Description (optional)
        <textarea
          className={styles.field}
          rows={3}
          value={description}
          disabled={save.isPending}
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>
      {(problem || save.isError) && (
        <p className="text-sm text-destructive" role="alert">
          {problem || "Couldn’t save this group. Check the name and try again."}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-4">
        <DialogClose asChild>
          <button type="button" className={styles.action}>
            Cancel
          </button>
        </DialogClose>
        <button className={styles.button} type="submit" disabled={disabled}>
          {save.isPending ? "Saving…" : group ? "Save changes" : "Create group"}
        </button>
      </div>
    </form>
  )
}

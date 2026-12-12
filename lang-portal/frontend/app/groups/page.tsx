"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useCreateGroup, useUpdateGroup, useGroups, useUserProfile, useRemoveWordFromGroup } from "@/hooks/api/useGroup"
import { useWords } from "@/hooks/api/useWord"
import { useQueryClient } from "@tanstack/react-query"
import { Skeleton } from "@/components/ui/skeleton"
import { Star, Plus, Search, X } from "lucide-react"
import { Tag } from "@/components/vocabulary/vocabulary-row"

export default function GroupsPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { data: groups, isLoading, refetch } = useGroups()
  const { createGroup, isLoading: creating } = useCreateGroup()
  const { updateGroup, isLoading: updating } = useUpdateGroup()
  const { mutateAsync: removeWordFromGroup } = useRemoveWordFromGroup()
  const { favoriteGroupId } = useUserProfile()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [searchQuery, setSearchQuery] = useState("")
  const [editingGroup, setEditingGroup] = useState<number | null>(null)
  const [editName, setEditName] = useState("")
  const [editDescription, setEditDescription] = useState("")
  const [wordSearchQuery, setWordSearchQuery] = useState("")

  // Fetch words for the group being edited
  const { data: groupWordsData } = useWords({
    group_id: editingGroup || undefined,
    useSearch: true,
  })
  const groupWords = groupWordsData?.items

  // Filter words based on search query
  const filteredWords = useMemo(() => {
    if (!groupWords) return []
    if (!wordSearchQuery.trim()) return groupWords

    const query = wordSearchQuery.toLowerCase().trim()
    return groupWords.filter((word: any) => {
      const kanji = word.kanji?.toLowerCase() || ""
      const kana = word.kana?.toLowerCase() || ""
      const english = word.english?.toLowerCase() || ""
      const romaji = word.romaji?.toLowerCase() || ""

      return kanji.includes(query) ||
             kana.includes(query) ||
             english.includes(query) ||
             romaji.includes(query)
    })
  }, [groupWords, wordSearchQuery])

  const filteredGroups = useMemo(() => {
    if (!groups || !searchQuery.trim()) return groups || []
    const query = searchQuery.toLowerCase().trim()
    return groups.filter((g: any) =>
      g.name?.toLowerCase().includes(query) ||
      g.description?.toLowerCase().includes(query)
    )
  }, [groups, searchQuery])

  const resetCreateForm = () => {
    setName("")
    setDescription("")
  }

  const handleCreateOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) resetCreateForm()
  }

  const onCreate = async () => {
    if (!name.trim()) return
    await createGroup({ name: name.trim(), description: description.trim() || undefined })
    setOpen(false)
    resetCreateForm()
    refetch()
  }

  const onEdit = (group: any) => {
    setEditingGroup(group.id)
    setEditName(group.name)
    setEditDescription(group.description || "")
    setWordSearchQuery("")
  }

  const closeEditor = () => {
    setEditingGroup(null)
    setEditName("")
    setEditDescription("")
    setWordSearchQuery("")
  }

  const onSaveEdit = async () => {
    if (!editingGroup || !editName.trim()) return
    await updateGroup({
      groupId: editingGroup,
      name: editName.trim(),
      description: editDescription.trim() || undefined
    })
    closeEditor()
    refetch()
  }

  const handleRemoveWord = async (wordId: number) => {
    if (!editingGroup) return
    await removeWordFromGroup({ groupId: editingGroup, wordId })
    queryClient.invalidateQueries({ queryKey: ['words'] })
    refetch()
  }

  const hasGroups = !isLoading && !!groups && groups.length > 0

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight">Groups</h1>
        <p className="text-muted-foreground">Organize vocabulary into study groups.</p>
      </div>

      <section className="glass-card overflow-hidden rounded-md border border-border">
        {/* Toolbar */}
        <div className="flex items-center gap-2 border-b border-border p-3">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Search groups"
              placeholder="Search groups..."
              className="h-9 pl-8"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              disabled={!hasGroups}
            />
          </div>
          <Popover open={open} onOpenChange={handleCreateOpenChange}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 shrink-0" aria-label="New group">
                <Plus className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">New group</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-4" align="end">
              <div className="space-y-3">
                <h2 className="text-sm font-medium">New group</h2>
                <div className="space-y-1.5">
                  <Label htmlFor="name" className="text-xs text-muted-foreground">Name</Label>
                  <Input
                    id="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. JLPT N5 Verbs"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && name.trim()) {
                        onCreate();
                      }
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="desc" className="text-xs text-muted-foreground">Description</Label>
                  <Input
                    id="desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Optional"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && name.trim()) {
                        onCreate();
                      }
                    }}
                  />
                </div>
                <Button size="sm" onClick={onCreate} disabled={!name.trim() || creating} className="w-full">
                  {creating ? "Creating..." : "Create group"}
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        </div>

        {/* List */}
        {isLoading ? (
          <ul aria-busy="true" aria-label="Loading groups">
            {Array.from({ length: 5 }).map((_, i) => (
              <li key={i} className="space-y-2 border-b border-border px-4 py-3 last:border-b-0">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-24" />
              </li>
            ))}
          </ul>
        ) : !groups || groups.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-muted-foreground">
            No groups yet. Create your first group.
          </div>
        ) : filteredGroups.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-muted-foreground">
            No groups match your search.
          </div>
        ) : (
          <ul>
            {filteredGroups.map((g: any) => {
              const isFavorite = favoriteGroupId === g.id;
              const isEditing = editingGroup === g.id;
              const wordCount = g.word_count ?? g.wordCount ?? 0;
              const kanjiCount = g.kanji_count ?? g.kanjiCount ?? 0;
              const totalCount = wordCount + kanjiCount;
              const countLabel = totalCount === 0
                ? "No items"
                : [
                    wordCount > 0 ? `${wordCount} ${wordCount === 1 ? 'word' : 'words'}` : null,
                    kanjiCount > 0 ? `${kanjiCount} kanji` : null,
                  ].filter(Boolean).join(" · ");

              return (
                <li key={g.id} className="border-b border-border last:border-b-0">
                  <div className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => router.push(`/vocabulary?group=${g.id}`)}
                          className="truncate text-left font-medium underline-offset-4 hover:underline"
                        >
                          {g.name}
                        </button>
                        {isFavorite && (
                          <Star className="h-3.5 w-3.5 shrink-0 fill-foreground text-foreground" aria-label="Favorite group" />
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {countLabel}
                        {g.description && <span> · {g.description}</span>}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 shrink-0 px-2 text-xs text-muted-foreground hover:text-foreground"
                      aria-expanded={isEditing}
                      onClick={() => (isEditing ? closeEditor() : onEdit(g))}
                    >
                      {isEditing ? "Close" : "Edit"}
                    </Button>
                  </div>

                  {/* Inline editor: stays in the same container, no modal */}
                  {isEditing && (
                    <div
                      className="space-y-4 border-t border-border px-4 py-4"
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') closeEditor()
                      }}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="edit-name" className="text-xs text-muted-foreground">Name</Label>
                          <Input
                            id="edit-name"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder="e.g. JLPT N5 Verbs"
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && editName.trim()) {
                                onSaveEdit();
                              }
                            }}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="edit-desc" className="text-xs text-muted-foreground">Description</Label>
                          <Input
                            id="edit-desc"
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            placeholder="Optional"
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && editName.trim()) {
                                onSaveEdit();
                              }
                            }}
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <h3 className="text-xs font-medium text-muted-foreground">
                            Words ({filteredWords.length}{wordSearchQuery && groupWords ? ` of ${groupWords.length}` : ""})
                          </h3>
                          {groupWords && groupWords.length > 0 && (
                            <div className="relative w-48">
                              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                              <Input
                                type="search"
                                aria-label="Search words in group"
                                placeholder="Search words..."
                                className="h-8 pl-8 text-sm"
                                value={wordSearchQuery}
                                onChange={(e) => setWordSearchQuery(e.target.value)}
                              />
                            </div>
                          )}
                        </div>

                        {groupWords && groupWords.length > 0 ? (
                          filteredWords.length > 0 ? (
                            <ul className="max-h-64 divide-y divide-border overflow-y-auto border-y border-border">
                              {filteredWords.map((word: any) => (
                                <li key={word.id} className="flex items-center gap-3 py-2">
                                  <div className="flex min-w-0 flex-1 items-baseline gap-2">
                                    {word.kanji && <span className="shrink-0 text-base">{word.kanji}</span>}
                                    {word.kana && <span className="truncate text-sm text-muted-foreground">{word.kana}</span>}
                                    {word.english && (
                                      <span className="hidden truncate text-sm text-foreground/80 sm:block">
                                        {word.english.split(',')[0]}
                                      </span>
                                    )}
                                  </div>
                                  {word.jlpt != null && <Tag>N{word.jlpt}</Tag>}
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                                    aria-label="Remove from group"
                                    onClick={() => handleRemoveWord(word.id)}
                                  >
                                    <X className="h-4 w-4" />
                                  </Button>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="py-4 text-center text-sm text-muted-foreground">No words match your search.</p>
                          )
                        ) : (
                          <p className="py-4 text-center text-sm text-muted-foreground">
                            No words in this group yet. Add words from the vocabulary page.
                          </p>
                        )}
                      </div>

                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={closeEditor}>
                          Cancel
                        </Button>
                        <Button size="sm" onClick={onSaveEdit} disabled={!editName.trim() || updating}>
                          {updating ? "Saving..." : "Save"}
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useVocabularyBrowserState } from "@/hooks/useVocabularyBrowserState";
import { useCreateGroup, useGroups } from "@/hooks/api/useGroup";
import { VocabularyFilterSidebar } from "./vocabulary-filter-sidebar";
import { VocabularyGrid } from "./vocabulary-grid";

const contentTypes = [
  { value: "words", label: "Words" },
  { value: "kanji", label: "Kanji" },
  { value: "both", label: "Both" },
] as const;

function NewGroup() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const { mutate, isLoading } = useCreateGroup();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="rounded-full">
          <Plus aria-hidden="true" /> New group
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100%-2rem)] rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-medium">Create a group</DialogTitle>
          <DialogDescription>Save words and kanji together for later practice.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim() || isLoading) return;
            mutate({ name: name.trim(), description: description.trim() || undefined }, {
              onSuccess() {
                setOpen(false);
                setName("");
                setDescription("");
              },
            });
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="group-name">Name</Label>
            <Input id="group-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Train travel" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="group-description">Description (optional)</Label>
            <Input id="group-description" value={description} onChange={(event) => setDescription(event.target.value)} />
          </div>
          <Button type="submit" className="w-full rounded-full" disabled={!name.trim() || isLoading}>
            {isLoading ? "Creating…" : "Create group"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function VocabularyBrowser() {
  const state = useVocabularyBrowserState();
  const { filters, setSearch, setContentType, setPage } = state;
  const { data } = useGroups();
  const groups = useMemo(() => data?.map(({ id, name }) => ({ id: Number(id), name })) ?? [], [data]);
  const groupParam = useSearchParams().get("group");
  const selectedGroups = useMemo(() => (groupParam ?? "").split(",").map(Number)
    .filter((id) => Number.isSafeInteger(id) && id > 0), [groupParam]);

  function selectGroups(ids: number[]) {
    const url = new URL(window.location.href);
    if (ids.length) url.searchParams.set("group", ids.join(","));
    else url.searchParams.delete("group");
    window.history.replaceState(null, "", url);
    setPage(1);
  }

  function clearFilters() {
    setSearch("");
    setContentType("words");
    state.setHasKanji(undefined);
    state.setPartOfSpeech([]);
    state.setJlpt(undefined);
    state.setCorrectCountMin(undefined);
    state.setOnyomi(undefined);
    state.setKunyomi(undefined);
    state.setSortBy("default");
    if (groupParam) selectGroups([]);
  }

  const activeFilters = [
    selectedGroups.length > 0,
    filters.jlpt != null,
    filters.hasKanji,
    filters.partOfSpeech?.length,
    filters.correctCountMin != null,
    filters.onyomi,
    filters.kunyomi,
    filters.sortBy === "frequency",
  ].filter(Boolean).length;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="font-display text-4xl font-medium tracking-tight sm:text-5xl">Vocabulary</h1>
          <span lang="ja" className="text-base tracking-widest text-sea">語彙</span>
        </div>
        <NewGroup />
      </header>

      <Card className="glass-card overflow-hidden rounded-2xl">
        <div className="space-y-4 border-b p-4 sm:p-6">
          <div className="flex gap-2 sm:gap-3">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                type="search"
                aria-label="Search vocabulary"
                placeholder="Search vocabulary"
                value={filters.search ?? ""}
                onChange={(event) => setSearch(event.target.value)}
                className="h-11 rounded-xl bg-card pl-10"
              />
            </div>
            <VocabularyFilterSidebar
              state={state}
              groups={groups}
              selectedGroups={selectedGroups}
              onSelectGroups={selectGroups}
              activeFilters={activeFilters}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="group" aria-label="Vocabulary type" className="flex gap-1 sm:gap-2">
              {contentTypes.map(({ value, label }) => (
                <Button
                  key={value}
                  size="sm"
                  variant={filters.contentType === value ? "default" : "ghost"}
                  aria-pressed={filters.contentType === value}
                  className="rounded-full sm:px-4"
                  onClick={() => {
                    if (filters.contentType !== value) setContentType(value);
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>
            {(filters.search || activeFilters > 0 || filters.contentType !== "words") && (
              <button type="button" className="py-2 text-sm font-medium text-sea hover:underline" onClick={clearFilters}>
                Clear filters
              </button>
            )}
          </div>
          {selectedGroups.length > 0 && (
            <p className="text-sm wrap-anywhere text-muted-foreground">
              In {groups.filter(({ id }) => selectedGroups.includes(id)).map(({ name }) => name).join(", ") || "selected groups"}
            </p>
          )}
        </div>
        <VocabularyGrid
          key={JSON.stringify({ ...filters, page: undefined, selectedGroups })}
          filters={{ ...filters, selectedGroups }}
          setPage={setPage}
          groups={groups}
        />
      </Card>
    </div>
  );
}

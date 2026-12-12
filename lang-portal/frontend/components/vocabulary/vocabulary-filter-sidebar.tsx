"use client";

import { SlidersHorizontal } from "lucide-react";
import type { UseVocabularyBrowserStateReturn } from "@/hooks/useVocabularyBrowserState";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { GroupMultiSelect } from "@/components/ui/group-multi-select";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

interface VocabularyFilterSidebarProps {
  state: UseVocabularyBrowserStateReturn;
  groups: Array<{ id: number; name: string }>;
  selectedGroups: number[];
  onSelectGroups: (ids: number[]) => void;
  activeFilters: number;
}

const partsOfSpeech = ["noun", "verb", "adjective", "adverb", "particle", "prefix", "suffix", "expression"];
const progressOptions = [
  { value: undefined, label: "All" },
  { value: 0, label: "Not studied" },
  { value: 1, label: "Studied" },
];

export function VocabularyFilterSidebar({
  state,
  groups,
  selectedGroups,
  onSelectGroups,
  activeFilters,
}: VocabularyFilterSidebarProps) {
  const { filters } = state;
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          className="h-11 shrink-0 rounded-xl bg-card px-3 sm:px-5"
          aria-label={activeFilters ? `Filters, ${activeFilters} active` : "Filters"}
        >
          <SlidersHorizontal className="text-sea" aria-hidden="true" />
          <span className="hidden sm:inline">Filters</span>
          {activeFilters > 0 && <span className="font-medium text-sea">{activeFilters}</span>}
        </Button>
      </SheetTrigger>
      <SheetContent className="flex w-full max-w-sm flex-col gap-0 p-0">
        <SheetHeader className="border-b px-5 py-5 text-left">
          <SheetTitle className="font-display text-2xl font-medium">Filters</SheetTitle>
          <SheetDescription>Refine the vocabulary you want to study.</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 text-sm">
          <fieldset>
            <legend className="mb-2 font-medium">JLPT level</legend>
            <div className="grid grid-cols-6 gap-1">
              {[undefined, 5, 4, 3, 2, 1].map((level) => (
                <Button
                  key={level ?? "all"}
                  variant={filters.jlpt === level ? "default" : "outline"}
                  aria-pressed={filters.jlpt === level}
                  className="px-1"
                  onClick={() => state.setJlpt(level)}
                >
                  {level ? `N${level}` : "All"}
                </Button>
              ))}
            </div>
          </fieldset>

          {groups.length > 0 && (
            <fieldset>
              <legend className="mb-2 font-medium">Groups</legend>
              <GroupMultiSelect
                groups={groups}
                selectedGroups={selectedGroups}
                onSelectionChange={onSelectGroups}
                placeholder="All groups"
              />
            </fieldset>
          )}

          {filters.contentType !== "kanji" && (
            <>
              <fieldset>
                <legend className="mb-2 font-medium">Part of speech</legend>
                <div className="grid grid-cols-2 gap-1.5">
                  <Button
                    variant={filters.partOfSpeech?.length ? "outline" : "default"}
                    aria-pressed={!filters.partOfSpeech?.length}
                    className="col-span-2"
                    onClick={() => state.setPartOfSpeech([])}
                  >
                    All types
                  </Button>
                  {partsOfSpeech.map((part) => {
                    const selected = !!filters.partOfSpeech?.includes(part);
                    return (
                      <Button
                        key={part}
                        variant={selected ? "default" : "outline"}
                        aria-pressed={selected}
                        className="capitalize"
                        onClick={() => state.togglePartOfSpeech(part)}
                      >
                        {part}
                      </Button>
                    );
                  })}
                </div>
                <label className="mt-2 flex cursor-pointer items-center gap-2 py-2">
                  <Checkbox
                    checked={!!filters.hasKanji}
                    onCheckedChange={(checked) => state.setHasKanji(checked === true || undefined)}
                  />
                  Only words with kanji
                </label>
              </fieldset>

              <fieldset>
                <legend className="mb-2 font-medium">Study progress</legend>
                <div className="grid grid-cols-[1fr_1.5fr_1fr] gap-1.5">
                  {progressOptions.map(({ value, label }) => (
                    <Button
                      key={label}
                      variant={filters.correctCountMin === value ? "default" : "outline"}
                      aria-pressed={filters.correctCountMin === value}
                      className="px-1"
                      onClick={() => state.setCorrectCountMin(value)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </fieldset>
            </>
          )}

          {filters.contentType !== "words" && (
            <fieldset>
              <legend className="font-medium">Kanji readings</legend>
              <label className="flex cursor-pointer items-center gap-2 py-2">
                <Checkbox
                  checked={!!filters.onyomi}
                  onCheckedChange={(checked) => state.setOnyomi(checked === true || undefined)}
                />
                On’yomi <span lang="ja" className="text-sea">音読み</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 py-2">
                <Checkbox
                  checked={!!filters.kunyomi}
                  onCheckedChange={(checked) => state.setKunyomi(checked === true || undefined)}
                />
                Kun’yomi <span lang="ja" className="text-sea">訓読み</span>
              </label>
            </fieldset>
          )}

          <div className="space-y-2">
            <Label htmlFor="vocab-sort">Sort by</Label>
            <Select value={filters.sortBy} onValueChange={(value) => state.setSortBy(value === "frequency" ? "frequency" : "default")}>
              <SelectTrigger id="vocab-sort"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="default">Default</SelectItem>
                <SelectItem value="frequency">Kanji frequency</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="border-t p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <SheetClose asChild>
            <Button className="w-full rounded-full">Show results</Button>
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}

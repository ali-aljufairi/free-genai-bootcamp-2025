"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Plus, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useVocabularyBrowser } from "@/hooks/api/useVocabularyBrowser";
import type { ContentType, UnifiedItem } from "@/hooks/api/useVocabularyBrowser";
import { useVocabularyBrowserState } from "@/hooks/useVocabularyBrowserState";
import { useAddToGroup, useAddToFavorites } from "@/hooks/api/useVocabularyActions";
import { useGroups, useCreateGroup, useUserProfile } from "@/hooks/api/useGroup";
import { VocabularyFilterSidebar } from "./vocabulary-filter-sidebar";
import { VocabularyGrid } from "./vocabulary-grid";

const CONTENT_TABS: { value: ContentType; label: string }[] = [
  { value: "words", label: "Words" },
  { value: "kanji", label: "Kanji" },
  { value: "both", label: "Both" },
];

const getItemKey = (entry: UnifiedItem) => `${entry.kind}-${entry.item?.id ?? "unknown"}`;

const appendUniqueItems = (current: UnifiedItem[], incoming: UnifiedItem[]) => {
  if (incoming.length === 0) return current;

  const seen = new Set(current.map(getItemKey));
  const merged = [...current];

  for (const item of incoming) {
    const key = getItemKey(item);
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }

  return merged;
};

export function VocabularyBrowser() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDesc, setNewGroupDesc] = useState("");
  const [visibleItems, setVisibleItems] = useState<UnifiedItem[]>([]);
  const [selectedGroups, setSelectedGroups] = useState<number[]>([]);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const filtersKeyRef = useRef<string | null>(null);
  const lastSyncedPageRef = useRef(0);
  const lastItemsSignatureRef = useRef<string | null>(null);
  const isRequestingMoreRef = useRef(false);
  const lastProcessedGroupRef = useRef<number | undefined>(undefined);

  // Browser state and filters
  const {
    filters,
    page,
    setPage,
    setSearch,
    setContentType,
    setHasKanji,
    togglePartOfSpeech,
    setPartOfSpeech,
    setJlpt,
    setCorrectCountMin,
    setOnyomi,
    setKunyomi,
    setSortBy,
    setGroup,
  } = useVocabularyBrowserState();

  // Read group from URL params on mount
  useEffect(() => {
    const groupParam = searchParams.get('group');
    if (groupParam) {
      const groupId = parseInt(groupParam, 10);
      if (!isNaN(groupId) && lastProcessedGroupRef.current !== groupId) {
        lastProcessedGroupRef.current = groupId;
        setGroup(groupId);
        setSelectedGroups([groupId]);
      }
    } else if (lastProcessedGroupRef.current !== undefined) {
      lastProcessedGroupRef.current = undefined;
      setGroup(undefined);
      setSelectedGroups([]);
    }
  }, [searchParams, setGroup]);

  // Toggle group selection
  const handleToggleGroup = useCallback((groupId: number) => {
    setSelectedGroups(prev => {
      if (prev.includes(groupId)) {
        return prev.filter(id => id !== groupId);
      } else {
        return [...prev, groupId];
      }
    });
  }, []);

  // Set selected groups directly (for multi-select component)
  const handleSetSelectedGroups = useCallback((ids: number[]) => {
    setSelectedGroups(ids);
  }, []);

  // Update filters to use selectedGroups
  const filtersWithGroups = useMemo(() => ({
    ...filters,
    group: selectedGroups.length > 0 ? selectedGroups[0] : filters.group, // For backward compatibility
    selectedGroups: selectedGroups.length > 0 ? selectedGroups : undefined,
  }), [filters, selectedGroups]);

  // Data fetching
  const { items, isLoading, total, hasMore } = useVocabularyBrowser(filtersWithGroups);
  const filterSignature = useMemo(
    () =>
      JSON.stringify({
        search: filters.search || "",
        contentType: filters.contentType,
        hasKanji: filters.hasKanji ?? null,
        partOfSpeech: filters.partOfSpeech || [],
        jlpt: filters.jlpt ?? null,
        correctCountMin: filters.correctCountMin ?? null,
        onyomi: filters.onyomi ?? null,
        kunyomi: filters.kunyomi ?? null,
        sortBy: filters.sortBy ?? "default",
        group: filters.group ?? null,
        selectedGroups: selectedGroups.sort((a, b) => a - b), // Sort for consistent comparison
      }),
    [
      filters.search,
      filters.contentType,
      filters.hasKanji,
      filters.partOfSpeech,
      filters.jlpt,
      filters.correctCountMin,
      filters.onyomi,
      filters.kunyomi,
      filters.sortBy,
      filters.group,
      selectedGroups,
    ]
  );

  // Actions
  const { addToFavorites } = useAddToFavorites();
  const addToGroupMutation = useAddToGroup();
  const { data: groups } = useGroups();
  const { createGroup, isLoading: creatingGroup } = useCreateGroup();
  const { favoriteGroupId } = useUserProfile();

  // Transform groups to match VocabularyGrid's expected type (id: number)
  const transformedGroups = useMemo(() => {
    return groups?.map(g => ({ id: parseInt(g.id, 10), name: g.name })) ?? undefined;
  }, [groups]);

  const handleAddToFavorites = useCallback(async (itemId: number, type: 'word' | 'kanji') => {
    await addToFavorites(itemId, type);
  }, [addToFavorites]);

  const hasActiveFilters = useMemo(() => {
    return !!(
      filters.search ||
      filters.hasKanji !== undefined ||
      (filters.partOfSpeech && filters.partOfSpeech.length > 0) ||
      filters.jlpt !== undefined ||
      filters.correctCountMin !== undefined ||
      filters.onyomi !== undefined ||
      filters.kunyomi !== undefined ||
      filters.sortBy !== 'default' ||
      filters.group !== undefined ||
      selectedGroups.length > 0
    );
  }, [filters, selectedGroups.length]);

  const handleClearAllFilters = useCallback(() => {
    setSearch("");
    setContentType("words");
    setHasKanji(undefined);
    setPartOfSpeech([]);
    setJlpt(undefined);
    setCorrectCountMin(undefined);
    setOnyomi(undefined);
    setKunyomi(undefined);
    setSortBy('default');
    setGroup(undefined);
    setSelectedGroups([]);
    lastProcessedGroupRef.current = undefined;
    
    const params = new URLSearchParams(searchParams.toString());
    params.delete('group');
    const newSearch = params.toString();
    const newUrl = newSearch ? `${pathname}?${newSearch}` : pathname;
    router.replace(newUrl);
  }, [setSearch, setContentType, setHasKanji, setPartOfSpeech, setJlpt, setCorrectCountMin, setOnyomi, setKunyomi, setSortBy, setGroup, searchParams, pathname, router]);

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) return;
    try {
      await createGroup({ name: newGroupName.trim(), description: newGroupDesc.trim() || undefined });
      setIsCreateOpen(false);
      setNewGroupName("");
      setNewGroupDesc("");
    } catch (error) {
    }
  };

  const handleAddToGroup = (groupId: number, itemId: number, type: "word" | "kanji") => {
    addToGroupMutation.mutate(
      { groupId, itemId, type },
      {
        onSuccess: () => {
          const groupName = (groups || []).find((g) => parseInt(g.id, 10) === groupId)?.name;
          toast.success("Added to group", { description: groupName });
        },
      }
    );
  };

  useEffect(() => {
    if (filtersKeyRef.current !== filterSignature) {
      filtersKeyRef.current = filterSignature;
      lastSyncedPageRef.current = 0;
      lastItemsSignatureRef.current = null;
      isRequestingMoreRef.current = false;
      setVisibleItems([]);
    }
  }, [filterSignature]);

  useEffect(() => {
    if (isLoading) return;

    const itemsSignature =
      items.length > 0 ? items.map(getItemKey).join("|") : "empty";
    const alreadySynced =
      lastSyncedPageRef.current === page &&
      lastItemsSignatureRef.current === itemsSignature;

    if (alreadySynced) {
      return;
    }

    setVisibleItems((prev) =>
      page === 1 ? items : appendUniqueItems(prev, items)
    );
    lastSyncedPageRef.current = page;
    lastItemsSignatureRef.current = itemsSignature;
    isRequestingMoreRef.current = false;
  }, [items, page, isLoading]);

  const loadNextPage = useCallback(() => {
    if (!hasMore || isLoading || isRequestingMoreRef.current) return;
    isRequestingMoreRef.current = true;
    setPage(page + 1);
  }, [hasMore, isLoading, page, setPage]);

  useEffect(() => {
    if (!hasMore) {
      isRequestingMoreRef.current = false;
    }
  }, [hasMore]);

  useEffect(() => {
    if (!hasMore) return;
    const node = loadMoreRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (first.isIntersecting) {
          loadNextPage();
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadNextPage, visibleItems.length]);

  const resolvedTotalCount = Math.max(visibleItems.length, total ?? 0);

  return (
    <section className="glass-card overflow-hidden rounded-md border border-border">
      {/* Toolbar: search, filters, group creation */}
      <div className="flex items-center gap-2 border-b border-border p-3">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search vocabulary"
            placeholder="Search vocabulary..."
            className="h-9 pl-8"
            value={filters.search || ""}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <VocabularyFilterSidebar
          contentType={filters.contentType}
          hasKanji={filters.hasKanji}
          partOfSpeech={filters.partOfSpeech || []}
          jlpt={filters.jlpt}
          correctCountMin={filters.correctCountMin}
          onyomi={filters.onyomi}
          kunyomi={filters.kunyomi}
          sortBy={filters.sortBy || 'default'}
          group={filters.group}
          groups={transformedGroups}
          selectedGroups={selectedGroups}
          onToggleGroup={handleToggleGroup}
          onSetSelectedGroups={handleSetSelectedGroups}
          onContentTypeChange={setContentType}
          onHasKanjiChange={setHasKanji}
          onTogglePartOfSpeech={togglePartOfSpeech}
          onSetPartOfSpeech={setPartOfSpeech}
          onJlptChange={setJlpt}
          onCorrectCountMinChange={setCorrectCountMin}
          onOnyomiChange={setOnyomi}
          onKunyomiChange={setKunyomi}
          onSortByChange={setSortBy}
          onGroupChange={setGroup}
        />
        <Popover open={isCreateOpen} onOpenChange={setIsCreateOpen}>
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
                <Label htmlFor="gname" className="text-xs text-muted-foreground">Name</Label>
                <Input
                  id="gname"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="e.g. JLPT N5 Verbs"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newGroupName.trim()) {
                      handleCreateGroup();
                    }
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gdesc" className="text-xs text-muted-foreground">Description</Label>
                <Input
                  id="gdesc"
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  placeholder="Optional"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newGroupName.trim()) {
                      handleCreateGroup();
                    }
                  }}
                />
              </div>
              <Button
                size="sm"
                className="w-full"
                onClick={handleCreateGroup}
                disabled={!newGroupName.trim() || creatingGroup}
              >
                {creatingGroup ? "Creating..." : "Create group"}
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {/* Content type tabs: text with an underline, no fills */}
      <div className="flex items-center gap-5 border-b border-border px-4">
        <div role="tablist" aria-label="Content type" className="flex gap-5">
          {CONTENT_TABS.map((tab) => {
            const active = filters.contentType === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setContentType(tab.value)}
                className={cn(
                  "-mb-px h-10 border-b-2 text-sm transition-colors",
                  active
                    ? "border-foreground font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleClearAllFilters}
            className="ml-auto text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      <VocabularyGrid
        items={visibleItems}
        isLoading={isLoading}
        groups={transformedGroups}
        onAddToGroup={handleAddToGroup}
        onAddToFavorites={handleAddToFavorites}
        searchTerm={filters.search}
        favoriteGroupId={favoriteGroupId}
        currentFilterGroupId={filters.group}
      />

      {visibleItems.length > 0 && (
        <>
          {hasMore && <div ref={loadMoreRef} className="h-px" aria-hidden="true" />}
          <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            <span>
              Showing {visibleItems.length} of {resolvedTotalCount || visibleItems.length}
            </span>
            {hasMore ? (
              <span className="flex items-center gap-2">
                {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {isLoading ? "Loading more..." : "Scroll to load more"}
              </span>
            ) : (
              <span>End of list</span>
            )}
          </div>
        </>
      )}
    </section>
  );
}

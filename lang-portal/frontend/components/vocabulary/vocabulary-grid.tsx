"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useUserProfile } from "@/hooks/api/useGroup";
import { useAddToGroup, useAddToFavorites } from "@/hooks/api/useVocabularyActions";
import { useVocabularyBrowser, type UnifiedItem, type VocabularyBrowserFilters } from "@/hooks/api/useVocabularyBrowser";
import { VocabularyCard } from "./vocabulary-card";

interface VocabularyGridProps {
  filters: VocabularyBrowserFilters;
  setPage: (page: number) => void;
  groups: Array<{ id: number; name: string }>;
}

function itemKey(entry: UnifiedItem) {
  return `${entry.kind}-${entry.item.id}`;
}

function appendUniqueItems(previous: UnifiedItem[], incoming: UnifiedItem[]) {
  if (!previous.length) return incoming;
  const seen = new Set(previous.map(itemKey));
  return [...previous, ...incoming.filter((entry) => !seen.has(itemKey(entry)))];
}

export function VocabularyGrid({ filters, setPage, groups }: VocabularyGridProps) {
  const { items, isLoading, total, hasMore, page } = useVocabularyBrowser(filters);
  const { favoriteGroupId } = useUserProfile();
  const { addToFavorites } = useAddToFavorites();
  const { mutate } = useAddToGroup();
  const [previous, setPrevious] = useState<UnifiedItem[]>([]);
  const loadMoreRef = useRef<HTMLButtonElement>(null);

  // Keep completed pages when advancing. Changing the filters remounts this list.
  const visible = page === 1 ? items : appendUniqueItems(previous, items);
  const inFavorites = !!favoriteGroupId && !!filters.selectedGroups?.includes(favoriteGroupId);

  function handleAddToGroup(groupId: number, itemId: number, type: "word" | "kanji") {
    mutate({ groupId, itemId, type }, {
      onSuccess: () => {
        toast.success("Added to group", { description: groups.find((group) => group.id === groupId)?.name });
      },
    });
  }

  function loadNextPage() {
    if (!hasMore || isLoading) return;
    setPrevious(visible);
    setPage(page + 1);
  }

  useEffect(() => {
    const button = loadMoreRef.current;
    if (!button || !hasMore || isLoading || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) button.click();
    }, { rootMargin: "200px" });
    observer.observe(button);
    return () => observer.disconnect();
  }, [hasMore, isLoading, page]);

  if (isLoading && page === 1) {
    return (
      <div role="status" className="space-y-5 p-6">
        <span className="sr-only">Loading vocabulary</span>
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-14" />)}
      </div>
    );
  }

  if (!visible.length && !hasMore) {
    return (
      <div role="status" className="space-y-2 px-4 py-14 text-center">
        <p className="font-display text-2xl font-medium">No vocabulary found</p>
        <p className="text-sm text-muted-foreground">
          {filters.selectedGroups?.length
            ? "Check your group selection or try another vocabulary type."
            : "Try a different search or adjust your filters."}
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="flex items-center justify-between border-b bg-secondary/45 px-4 py-3 text-sm text-muted-foreground sm:px-6">
        <p role="status" className="tabular-nums">
          {visible.length}
          {filters.contentType !== "both" && total > visible.length && ` of ${total}`}
          {visible.length === 1 && total <= 1 ? " entry" : " entries"}
        </p>
        {filters.jlpt && <span>JLPT N{filters.jlpt}</span>}
      </div>
      <ul className="divide-y">
        {visible.map((item) => (
          <VocabularyCard
            key={itemKey(item)}
            item={item}
            groups={groups}
            onAddToGroup={handleAddToGroup}
            onAddToFavorites={addToFavorites}
            inFavorites={inFavorites}
          />
        ))}
      </ul>
      {(hasMore || isLoading) && (
        <div className="flex justify-center border-t p-4">
          <Button ref={loadMoreRef} variant="ghost" onClick={loadNextPage} disabled={isLoading}>
            {isLoading ? <><Loader2 className="animate-spin" /> Loading more…</> : "Load more"}
          </Button>
        </div>
      )}
    </>
  );
}

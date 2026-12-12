"use client";

import { Skeleton } from "@/components/ui/skeleton";
import type { UnifiedItem } from "@/hooks/api/useVocabularyBrowser";
import { VOCAB_COLUMNS, VOCAB_ROW_BASE, VocabularyRow } from "./vocabulary-row";

interface VocabularyGridProps {
  items: UnifiedItem[];
  isLoading: boolean;
  groups?: Array<{ id: number; name: string }>;
  onAddToGroup?: (groupId: number, itemId: number, type: "word" | "kanji") => void;
  onAddToFavorites?: (itemId: number, type: "word" | "kanji") => void;
  searchTerm?: string;
  favoriteGroupId?: number | null;
  currentFilterGroupId?: number | null;
}

function ListHeader() {
  return (
    <div
      className={`hidden border-b border-border px-4 py-2 text-xs font-medium text-muted-foreground md:grid md:items-center md:gap-x-4 ${VOCAB_COLUMNS}`}
      aria-hidden="true"
    >
      <span>Kanji</span>
      <span>Reading</span>
      <span>Meaning</span>
      <span>Part of speech</span>
      <span>JLPT</span>
      <span className="text-right">Actions</span>
    </div>
  );
}

export function VocabularyGrid({
  items,
  isLoading,
  groups,
  onAddToGroup,
  onAddToFavorites,
  searchTerm,
  favoriteGroupId,
  currentFilterGroupId,
}: VocabularyGridProps) {
  if (isLoading && items.length === 0) {
    return (
      <div>
        <ListHeader />
        <ul aria-busy="true" aria-label="Loading vocabulary">
          {Array.from({ length: 8 }).map((_, i) => (
            <li key={i} className={`${VOCAB_ROW_BASE} ${VOCAB_COLUMNS} border-b border-border py-3 last:border-b-0`}>
              <Skeleton className="h-4 w-12" />
              <Skeleton className="hidden h-4 w-20 md:block" />
              <Skeleton className="hidden h-4 w-3/4 md:block" />
              <Skeleton className="hidden h-4 w-14 md:block" />
              <Skeleton className="hidden h-4 w-8 md:block" />
              <Skeleton className="col-start-2 h-6 w-20 justify-self-end md:col-start-auto" />
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1 px-4 py-12 text-center">
        <p className="text-sm font-medium">No vocabulary found</p>
        <p className="text-sm text-muted-foreground">
          {currentFilterGroupId
            ? "This group is empty. Add words or kanji to get started."
            : searchTerm
            ? "Try adjusting your search terms."
            : "Try changing filters to see content."}
        </p>
      </div>
    );
  }

  return (
    <div>
      <ListHeader />
      <ul>
        {items.map((item, idx) => (
          <VocabularyRow
            key={`${item.kind}-${item.item.id}-${idx}`}
            item={item}
            groups={groups}
            onAddToGroup={onAddToGroup}
            onAddToFavorites={onAddToFavorites}
            favoriteGroupId={favoriteGroupId}
            currentFilterGroupId={currentFilterGroupId}
          />
        ))}
      </ul>
    </div>
  );
}

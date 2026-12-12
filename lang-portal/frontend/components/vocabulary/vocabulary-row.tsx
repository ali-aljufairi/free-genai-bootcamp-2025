"use client";

import { useState } from "react";
import { ExternalLink, FolderPlus, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { UnifiedItem } from "@/hooks/api/useVocabularyBrowser";
import { AudioPlayer } from "./audio-player";

/** Column template shared by the list header and every row (desktop only). */
export const VOCAB_COLUMNS =
  "md:grid-cols-[5.5rem_8rem_minmax(0,1fr)_6.5rem_3.25rem_8.5rem]";

/** Mobile: summary + actions. Desktop: the six columns in VOCAB_COLUMNS. */
export const VOCAB_ROW_BASE =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 md:gap-x-4";

type GroupOption = { id: number; name: string };

interface VocabularyRowProps {
  item: UnifiedItem;
  groups?: GroupOption[];
  onAddToGroup?: (groupId: number, itemId: number, type: "word" | "kanji") => void;
  onAddToFavorites?: (itemId: number, type: "word" | "kanji") => void;
  favoriteGroupId?: number | null;
  currentFilterGroupId?: number | null;
}

/** Outlined, not filled. Small radius, hairline border. */
export function Tag({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-sm border border-border px-1.5 text-xs leading-5 text-muted-foreground",
        className
      )}
    >
      {children}
    </span>
  );
}

const formatMeanings = (value: unknown, limit = 6): string => {
  if (Array.isArray(value)) return value.slice(0, limit).join(", ");
  return String(value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, limit)
    .join(", ");
};

interface RowData {
  id: number;
  kind: "word" | "kanji";
  primary: string;
  reading: string;
  meaning: string;
  pos?: string;
  jlpt?: number | null;
  audioPath?: string | null;
  audioText: string;
  lookupTerm: string;
}

function toRowData(item: UnifiedItem): RowData {
  if (item.kind === "word") {
    const word = item.item as any;
    const kanji = word.kanji ?? word.japanese ?? word.kana ?? "";
    return {
      id: word.id,
      kind: "word",
      primary: kanji,
      reading: word.kana || word.romaji || "",
      meaning: formatMeanings(word.english),
      pos: word.parts?.type || undefined,
      jlpt: word.jlpt,
      audioPath: word.audio_path,
      audioText: word.kana || kanji,
      lookupTerm: kanji,
    };
  }

  const kanji = item.item as any;
  return {
    id: kanji.id,
    kind: "kanji",
    primary: kanji.character ?? "",
    reading: [kanji.onyomi, kanji.kunyomi].filter(Boolean).join(" / "),
    meaning: formatMeanings(kanji.meanings),
    pos: undefined,
    jlpt: kanji.jlpt,
    audioPath: kanji.audio_path,
    audioText: kanji.character ?? "",
    lookupTerm: kanji.character ?? "",
  };
}

/** Pending group picks stay in the menu until the user confirms with one action. */
function RowGroupMenu({
  groups,
  itemId,
  kind,
  onAddToGroup,
}: {
  groups: GroupOption[];
  itemId: number;
  kind: "word" | "kanji";
  onAddToGroup?: VocabularyRowProps["onAddToGroup"];
}) {
  const [pending, setPending] = useState<number[]>([]);

  const toggle = (groupId: number) =>
    setPending((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId]
    );

  const commit = () => {
    pending.forEach((groupId) => onAddToGroup?.(groupId, itemId, kind));
    setPending([]);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label="Add to group"
          disabled={groups.length === 0}
        >
          <FolderPlus className={cn("h-4 w-4", pending.length > 0 && "text-foreground")} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-72 w-56 overflow-y-auto">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Add to group
        </DropdownMenuLabel>
        {groups.map((group) => (
          <DropdownMenuCheckboxItem
            key={group.id}
            checked={pending.includes(group.id)}
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={() => toggle(group.id)}
          >
            {group.name}
          </DropdownMenuCheckboxItem>
        ))}
        {pending.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={commit} className="font-medium">
              Add to {pending.length} {pending.length === 1 ? "group" : "groups"}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function VocabularyRow({
  item,
  groups = [],
  onAddToGroup,
  onAddToFavorites,
  favoriteGroupId,
  currentFilterGroupId,
}: VocabularyRowProps) {
  const row = toRowData(item);
  const isFavorited = !!favoriteGroupId && currentFilterGroupId === favoriteGroupId;

  return (
    <li className={cn(VOCAB_ROW_BASE, VOCAB_COLUMNS, "py-2.5 border-b border-border last:border-b-0 transition-colors hover:bg-muted/40")}>
      {/* Mobile: stacked summary */}
      <div className="min-w-0 md:hidden">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-lg leading-tight">{row.primary}</span>
          {row.reading && (
            <span className="truncate text-sm text-muted-foreground">{row.reading}</span>
          )}
        </div>
        {row.meaning && <p className="mt-0.5 line-clamp-2 text-sm text-foreground/80">{row.meaning}</p>}
        {(row.pos || row.jlpt != null) && (
          <div className="mt-1 flex gap-1.5">
            {row.pos && <Tag>{row.pos}</Tag>}
            {row.jlpt != null && <Tag>N{row.jlpt}</Tag>}
          </div>
        )}
      </div>

      {/* Desktop: columns matching the header */}
      <div className="hidden min-w-0 truncate text-lg md:block">{row.primary}</div>
      <div className="hidden min-w-0 truncate text-sm text-muted-foreground md:block">{row.reading}</div>
      <div className="hidden min-w-0 truncate text-sm text-foreground/80 md:block" title={row.meaning}>
        {row.meaning}
      </div>
      <div className="hidden min-w-0 md:block">{row.pos && <Tag>{row.pos}</Tag>}</div>
      <div className="hidden md:block">{row.jlpt != null && <Tag>N{row.jlpt}</Tag>}</div>

      {/* Actions: same on every breakpoint */}
      <div className="col-start-2 row-start-1 flex items-center justify-end gap-0.5 md:col-start-auto md:row-start-auto">
        <AudioPlayer
          audioPath={row.audioPath}
          text={row.audioText}
          className="h-8 w-8 text-muted-foreground hover:text-foreground"
        />
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label={isFavorited ? "Remove from favorites" : "Add to favorites"}
          aria-pressed={isFavorited}
          onClick={() => onAddToFavorites?.(row.id, row.kind)}
        >
          <Star
            className={cn(
              "h-4 w-4",
              isFavorited ? "fill-foreground text-foreground" : "text-muted-foreground"
            )}
          />
        </Button>
        <RowGroupMenu groups={groups} itemId={row.id} kind={row.kind} onAddToGroup={onAddToGroup} />
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-foreground"
          aria-label="Look up on Jisho"
          title="Look up on Jisho"
          onClick={() =>
            window.open(`https://jisho.org/search/${encodeURIComponent(row.lookupTerm)}`, "_blank")
          }
        >
          <ExternalLink className="h-4 w-4" />
        </Button>
      </div>
    </li>
  );
}

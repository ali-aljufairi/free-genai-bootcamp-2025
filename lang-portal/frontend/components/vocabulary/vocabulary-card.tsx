"use client";

import { useId, useState } from "react";
import { ArrowUpRight, FolderPlus, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GroupMultiSelect } from "@/components/ui/group-multi-select";
import type { UnifiedItem } from "@/hooks/api/useVocabularyBrowser";
import type { Kanji, Word } from "@/types/api";
import { AudioPlayer } from "./audio-player";

interface VocabularyCardProps {
  item: UnifiedItem;
  groups: Array<{ id: number; name: string }>;
  onAddToGroup: (groupId: number, itemId: number, type: "word" | "kanji") => void;
  onAddToFavorites: (itemId: number, type: "word" | "kanji") => void;
  inFavorites: boolean;
}

function meaningPreview(value: string[] | string | undefined) {
  const meanings = Array.isArray(value) ? value : (value ?? "").split(",");
  return meanings.map((part) => part.trim()).filter(Boolean).slice(0, 6).join(", ");
}

export function VocabularyCard({ item, groups, onAddToGroup, onAddToFavorites, inFavorites }: VocabularyCardProps) {
  const [choosingGroups, setChoosingGroups] = useState(false);
  const [selectedGroups, setSelectedGroups] = useState<number[]>([]);
  const groupPickerId = useId();
  const word: Word | undefined = item.kind === "word" ? item.item : undefined;
  const kanji: Kanji | undefined = item.kind === "kanji" ? item.item : undefined;
  const term = word?.kanji || word?.japanese || word?.kana || kanji?.character || "";
  const meaning = meaningPreview(word?.english || kanji?.meanings || kanji?.heisig_en);
  const partOfSpeech = word?.parts?.type || word?.part_of_speech;
  const level = item.item.jlpt;

  function addToGroups() {
    selectedGroups.forEach((id) => onAddToGroup(id, item.item.id, item.kind));
    setSelectedGroups([]);
    setChoosingGroups(false);
  }

  return (
    <li className="px-4 py-5 transition-colors [contain-intrinsic-size:auto_7rem] [content-visibility:auto] hover:bg-secondary/30 sm:px-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-3 wrap-anywhere lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] lg:items-center lg:gap-x-8">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2">
            <h2 lang="ja" className="text-2xl leading-relaxed font-medium">{term}</h2>
            <AudioPlayer audioPath={item.item.audio_path} text={word?.kana || term} className="shrink-0" />
          </div>
          {word && (
            <div className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
              {word.kana && word.kana !== term && <span lang="ja">{word.kana}</span>}
              {word.romaji && <span lang="ja-Latn">{word.romaji}</span>}
            </div>
          )}
          {kanji && (
            <div lang="ja" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              {kanji.onyomi && <span><span className="mr-1 font-medium text-sea">音</span>{kanji.onyomi}</span>}
              {kanji.kunyomi && <span><span className="mr-1 font-medium text-sea">訓</span>{kanji.kunyomi}</span>}
            </div>
          )}
        </div>
        <div className="col-span-2 min-w-0 space-y-1 lg:col-span-1">
          {meaning && <p className="leading-relaxed">{meaning}</p>}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {level != null && level > 0 && <span className="font-medium text-sea">JLPT N{level}</span>}
            {kanji && <span>Kanji</span>}
            {partOfSpeech && <span className="first-letter:uppercase">{partOfSpeech}</span>}
          </div>
        </div>

        <div className="col-start-2 row-start-1 -mr-2 flex items-center text-muted-foreground lg:col-start-3">
          <Button
            aria-label={inFavorites ? `${term} is in favorites` : `Add ${term} to favorites`}
            title={inFavorites ? "In favorites" : "Add to favorites"}
            variant="ghost"
            size="icon"
            className="rounded-full disabled:opacity-100"
            disabled={inFavorites}
            onClick={() => onAddToFavorites(item.item.id, item.kind)}
          >
            <Star aria-hidden="true" className={inFavorites ? "fill-vermilion text-vermilion" : ""} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full aria-expanded:bg-secondary aria-expanded:text-sea"
            aria-label={`Add ${term} to a group`}
            title="Add to a group"
            aria-controls={choosingGroups ? groupPickerId : undefined}
            aria-expanded={choosingGroups}
            onClick={() => setChoosingGroups(!choosingGroups)}
          >
            <FolderPlus aria-hidden="true" />
          </Button>
          <Button asChild variant="ghost" size="icon" className="rounded-full">
            <a
              href={`https://jisho.org/search/${encodeURIComponent(term)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Look up ${term} on Jisho (opens in a new tab)`}
              title="Look up on Jisho"
            >
              <ArrowUpRight aria-hidden="true" />
            </a>
          </Button>
        </div>
      </div>

      {choosingGroups && (
        <div id={groupPickerId} className="mt-4 flex flex-wrap items-center justify-end gap-2">
          {groups.length ? (
            <>
              <div className="min-w-0 flex-1 sm:max-w-xs">
                <GroupMultiSelect
                  groups={groups}
                  selectedGroups={selectedGroups}
                  onSelectionChange={setSelectedGroups}
                  placeholder="Choose groups"
                />
              </div>
              <Button onClick={addToGroups} disabled={!selectedGroups.length}>
                {selectedGroups.length ? `Add (${selectedGroups.length})` : "Add"}
              </Button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Use “New group” above to create your first group.</p>
          )}
        </div>
      )}
    </li>
  );
}

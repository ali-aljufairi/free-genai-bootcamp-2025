"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Filter } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ContentType } from "@/hooks/api/useVocabularyBrowser";
import { GroupMultiSelect } from "@/components/ui/group-multi-select";

interface VocabularyFilterSidebarProps {
    contentType: ContentType;
    hasKanji: boolean | undefined;
    partOfSpeech: string[];
    jlpt: number | undefined;
    correctCountMin: number | undefined;
    onyomi: boolean | undefined;
    kunyomi: boolean | undefined;
    sortBy: 'frequency' | 'default';
    group: number | undefined;
    groups?: Array<{ id: number; name: string }>;
    onContentTypeChange: (type: ContentType) => void;
    onHasKanjiChange: (hasKanji: boolean | undefined) => void;
    onTogglePartOfSpeech: (pos: string) => void;
    onSetPartOfSpeech: (pos: string[]) => void;
    onJlptChange: (jlpt: number | undefined) => void;
    onCorrectCountMinChange: (count: number | undefined) => void;
    onOnyomiChange: (onyomi: boolean | undefined) => void;
    onKunyomiChange: (kunyomi: boolean | undefined) => void;
    onSortByChange: (sort: 'frequency' | 'default') => void;
    onGroupChange: (group: number | undefined) => void;
    selectedGroups?: number[];
    onToggleGroup: (groupId: number) => void;
    onSetSelectedGroups?: (ids: number[]) => void;
}

/** Outline-only option: selected is shown by a stronger border and text, never a fill. */
const optionClass = (active: boolean) =>
    cn(
        "h-7 rounded-sm text-xs font-normal",
        active ? "border-foreground text-foreground font-medium" : "text-muted-foreground"
    );

const sectionTitle = "text-xs font-medium text-muted-foreground";

const checkboxRow = "flex cursor-pointer items-center gap-2 py-1 text-xs";

const FilterContent = ({
    contentType,
    hasKanji,
    partOfSpeech,
    jlpt,
    correctCountMin,
    onyomi,
    kunyomi,
    sortBy,
    groups = [],
    onHasKanjiChange,
    onTogglePartOfSpeech,
    onSetPartOfSpeech,
    onJlptChange,
    onCorrectCountMinChange,
    onOnyomiChange,
    onKunyomiChange,
    onSortByChange,
    selectedGroups = [],
    onToggleGroup,
    onSetSelectedGroups,
}: Omit<VocabularyFilterSidebarProps, 'onContentTypeChange' | 'group' | 'onGroupChange'>) => {
    const jlptLevels = [1, 2, 3, 4, 5];

    const partsOfSpeech = [
        { value: 'noun', label: 'Noun' },
        { value: 'verb', label: 'Verb' },
        { value: 'adjective', label: 'Adj' },
        { value: 'adverb', label: 'Adv' },
        { value: 'particle', label: 'Particle' },
        { value: 'prefix', label: 'Prefix' },
        { value: 'suffix', label: 'Suffix' },
        { value: 'expression', label: 'Expr' },
    ];

    return (
        <div className="space-y-4">
            <div className="space-y-1.5">
                <h3 className={sectionTitle}>Sort by</h3>
                <Select value={sortBy} onValueChange={(v) => onSortByChange(v as 'frequency' | 'default')}>
                    <SelectTrigger className="h-7 text-xs">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="default">Default</SelectItem>
                        <SelectItem value="frequency">Frequency</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            {groups.length > 0 && (
                <div className="space-y-1.5">
                    <h3 className={sectionTitle}>Groups</h3>
                    <GroupMultiSelect
                        groups={groups}
                        selectedGroups={selectedGroups || []}
                        onSelectionChange={(ids) => {
                            // Use direct setter if available, otherwise fall back to toggling
                            if (onSetSelectedGroups) {
                                onSetSelectedGroups(ids);
                            } else {
                                const currentIds = new Set(selectedGroups || []);
                                const newIds = new Set(ids);

                                currentIds.forEach(id => {
                                    if (!newIds.has(id)) {
                                        onToggleGroup(id);
                                    }
                                });

                                newIds.forEach(id => {
                                    if (!currentIds.has(id)) {
                                        onToggleGroup(id);
                                    }
                                });
                            }
                        }}
                        placeholder="Filter by groups..."
                        variant="outline"
                        size="sm"
                    />
                </div>
            )}

            <div className="space-y-1.5">
                <h3 className={sectionTitle}>JLPT level</h3>
                <div className="grid grid-cols-6 gap-1">
                    <Button variant="outline" size="sm" onClick={() => onJlptChange(undefined)} className={optionClass(jlpt === undefined)}>
                        All
                    </Button>
                    {jlptLevels.map((level) => (
                        <Button
                            key={level}
                            variant="outline"
                            size="sm"
                            onClick={() => onJlptChange(level)}
                            className={optionClass(jlpt === level)}
                        >
                            N{level}
                        </Button>
                    ))}
                </div>
            </div>

            {contentType !== 'kanji' && (
                <>
                    <div className="space-y-1.5">
                        <h3 className={sectionTitle}>Options</h3>
                        <label className={checkboxRow}>
                            <Checkbox
                                checked={hasKanji === true}
                                onCheckedChange={(v) => onHasKanjiChange(v ? true : undefined)}
                                className="h-4 w-4"
                            />
                            <span>Has kanji</span>
                        </label>
                    </div>

                    <div className="space-y-1.5">
                        <h3 className={sectionTitle}>Part of speech</h3>
                        <div className="grid grid-cols-4 gap-1">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => onSetPartOfSpeech([])}
                                className={cn(optionClass(partOfSpeech.length === 0), "col-span-4")}
                            >
                                All types
                            </Button>
                            {partsOfSpeech.map((pos) => (
                                <Button
                                    key={pos.value}
                                    variant="outline"
                                    size="sm"
                                    onClick={() => onTogglePartOfSpeech(pos.value)}
                                    className={optionClass(partOfSpeech.includes(pos.value))}
                                >
                                    {pos.label}
                                </Button>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <h3 className={sectionTitle}>Study progress</h3>
                        <div className="grid grid-cols-3 gap-1">
                            <Button variant="outline" size="sm" onClick={() => onCorrectCountMinChange(undefined)} className={optionClass(correctCountMin === undefined)}>
                                All
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => onCorrectCountMinChange(0)} className={optionClass(correctCountMin === 0)}>
                                Not studied
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => onCorrectCountMinChange(1)}
                                className={optionClass(correctCountMin !== undefined && correctCountMin >= 1)}
                            >
                                Studied
                            </Button>
                        </div>
                    </div>
                </>
            )}

            {contentType !== 'words' && (
                <div className="space-y-1.5">
                    <h3 className={sectionTitle}>Reading</h3>
                    <div>
                        <label className={checkboxRow}>
                            <Checkbox
                                checked={onyomi === true}
                                onCheckedChange={(v) => onOnyomiChange(v ? true : undefined)}
                                className="h-4 w-4"
                            />
                            <span>Onyomi</span>
                        </label>
                        <label className={checkboxRow}>
                            <Checkbox
                                checked={kunyomi === true}
                                onCheckedChange={(v) => onKunyomiChange(v ? true : undefined)}
                                className="h-4 w-4"
                            />
                            <span>Kunyomi</span>
                        </label>
                    </div>
                </div>
            )}
        </div>
    );
};

export function VocabularyFilterSidebar({
    contentType,
    hasKanji,
    partOfSpeech,
    jlpt,
    correctCountMin,
    onyomi,
    kunyomi,
    sortBy,
    groups,
    selectedGroups,
    onToggleGroup,
    onSetSelectedGroups,
    onHasKanjiChange,
    onTogglePartOfSpeech,
    onSetPartOfSpeech,
    onJlptChange,
    onCorrectCountMinChange,
    onOnyomiChange,
    onKunyomiChange,
    onSortByChange,
}: VocabularyFilterSidebarProps) {
    const [isMobileOpen, setIsMobileOpen] = useState(false);
    const [isDesktopOpen, setIsDesktopOpen] = useState(false);

    const content = (
        <FilterContent
            contentType={contentType}
            hasKanji={hasKanji}
            partOfSpeech={partOfSpeech}
            jlpt={jlpt}
            correctCountMin={correctCountMin}
            onyomi={onyomi}
            kunyomi={kunyomi}
            sortBy={sortBy}
            groups={groups}
            selectedGroups={selectedGroups}
            onToggleGroup={onToggleGroup}
            onSetSelectedGroups={onSetSelectedGroups}
            onHasKanjiChange={onHasKanjiChange}
            onTogglePartOfSpeech={onTogglePartOfSpeech}
            onSetPartOfSpeech={onSetPartOfSpeech}
            onJlptChange={onJlptChange}
            onCorrectCountMinChange={onCorrectCountMinChange}
            onOnyomiChange={onOnyomiChange}
            onKunyomiChange={onKunyomiChange}
            onSortByChange={onSortByChange}
        />
    );

    return (
        <>
            {/* Mobile: docked-style sheet from the left; never a blocking dialog */}
            <Sheet open={isMobileOpen} onOpenChange={setIsMobileOpen}>
                <SheetTrigger asChild>
                    <Button variant="outline" size="icon" className="h-9 w-9 md:hidden" aria-label="Filters">
                        <Filter className="h-4 w-4" />
                    </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-80 overflow-y-auto">
                    <SheetHeader>
                        <SheetTitle>Filters</SheetTitle>
                    </SheetHeader>
                    <div className="mt-6">{content}</div>
                </SheetContent>
            </Sheet>

            {/* Desktop: popover anchored to the toolbar */}
            <Popover open={isDesktopOpen} onOpenChange={setIsDesktopOpen}>
                <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="hidden h-9 md:flex">
                        <Filter className="mr-2 h-4 w-4" />
                        Filters
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="max-h-[70vh] w-80 overflow-y-auto p-4" align="start">
                    <h2 className="mb-3 text-sm font-medium">Filters</h2>
                    {content}
                </PopoverContent>
            </Popover>
        </>
    );
}

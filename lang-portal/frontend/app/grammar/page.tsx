"use client";

import { useState, useMemo, useEffect } from "react";
import { useGrammarList } from "@/hooks/api/useGrammar";
import { useUserProfile } from "@/hooks/api/useGroup";
import { GrammarRow } from "@/components/grammar/GrammarRow";
import { GrammarTextTab } from "@/components/grammar/GrammarTextTab";
import { Skeleton } from "@/components/ui/skeleton";
import { SubscriptionGate } from "@/components/subscription/subscription-gate";
import { Search, X } from "lucide-react";

const JLPT_LEVELS = ["N5", "N4", "N3", "N2", "N1"] as const;
type JLPTLevel = typeof JLPT_LEVELS[number];

// Convert numeric JLPT level (1-5) to level strings (N1-N5)
// Level 5 = N5, Level 4 = N4, etc.
// Returns user's level and all levels below (e.g., level 4 returns ["N4", "N5"])
function getLevelsForUserLevel(userLevel: number): JLPTLevel[] {
  // userLevel: 5 = N5, 4 = N4, 3 = N3, 2 = N2, 1 = N1
  // Validate userLevel
  if (userLevel < 1 || userLevel > 5) {
    return ["N5"]; // Default to N5 if invalid
  }

  // JLPT_LEVELS = ["N5", "N4", "N3", "N2", "N1"]
  // For userLevel 5 (N5): want ["N5"] → slice from index 0, take 1
  // For userLevel 4 (N4): want ["N4", "N5"] → slice from index 0, take 2
  // For userLevel 3 (N3): want ["N3", "N4", "N5"] → slice from index 0, take 3
  // Pattern: start at index 0, take (6 - userLevel) items
  const numLevels = 6 - userLevel;
  return JLPT_LEVELS.slice(0, numLevels) as JLPTLevel[];
}

const STATUS_OPTIONS: { label: string; value: boolean | undefined }[] = [
  { label: "All", value: undefined },
  { label: "Not learned", value: false },
  { label: "Learned", value: true },
];

export default function GrammarPage() {
  const { data, isLoading, error } = useGrammarList();
  const { data: userProfile, isLoading: isLoadingProfile } = useUserProfile();
  const [searchQuery, setSearchQuery] = useState("");
  const [learningStatusFilter, setLearningStatusFilter] = useState<boolean | undefined>(undefined);

  // Initialize selected levels based on user's JLPT level
  const defaultLevels = useMemo(() => {
    const userLevel = userProfile?.settings?.current_jlpt_level;
    if (userLevel && typeof userLevel === "number") {
      return getLevelsForUserLevel(userLevel);
    }
    // Default to N5 if user level not available
    return ["N5"];
  }, [userProfile?.settings?.current_jlpt_level]);

  const [selectedLevels, setSelectedLevels] = useState<Set<JLPTLevel>>(
    () => new Set(defaultLevels as JLPTLevel[])
  );

  // Update selected levels when user profile loads
  useEffect(() => {
    if (defaultLevels.length > 0 && !isLoadingProfile) {
      setSelectedLevels(new Set(defaultLevels as JLPTLevel[]));
    }
  }, [defaultLevels, isLoadingProfile]);

  // Filter grammar points based on search, level, and learning status
  const filteredData = useMemo(() => {
    if (!data) return [];

    return data.filter((grammarPoint) => {
      // Level filter
      if (!selectedLevels.has(grammarPoint.level as JLPTLevel)) {
        return false;
      }

      // Learning status filter
      if (learningStatusFilter !== undefined) {
        const isLearned = grammarPoint.is_learned ?? false;
        if (learningStatusFilter !== isLearned) {
          return false;
        }
      }

      // Search filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        return (
          grammarPoint.key.toLowerCase().includes(query) ||
          grammarPoint.base_form.toLowerCase().includes(query) ||
          (grammarPoint.structure &&
            grammarPoint.structure.toLowerCase().includes(query))
        );
      }

      return true;
    });
  }, [data, searchQuery, selectedLevels, learningStatusFilter]);

  // Calculate progress
  const progress = useMemo(() => {
    if (!data) return { learned: 0, total: 0, percentage: 0 };
    const learned = data.filter((gp) => gp.is_learned).length;
    const total = data.length;
    return {
      learned,
      total,
      percentage: total > 0 ? Math.round((learned / total) * 100) : 0,
    };
  }, [data]);

  const toggleLevel = (level: JLPTLevel) => {
    setSelectedLevels((prev) => {
      const next = new Set(prev);
      if (next.has(level)) {
        next.delete(level);
      } else {
        next.add(level);
      }
      // Ensure at least one level is selected
      if (next.size === 0) {
        return new Set([level]);
      }
      return next;
    });
  };

  const selectAllLevels = () => {
    setSelectedLevels(new Set(JLPT_LEVELS));
  };

  const clearSearch = () => {
    setSearchQuery("");
  };

  const isFiltered =
    searchQuery.trim() !== "" ||
    selectedLevels.size < JLPT_LEVELS.length ||
    learningStatusFilter !== undefined;

  return (
    <SubscriptionGate feature="Grammar Browser">
      <section className="glass-card rounded-sm border border-border hover:!transform-none hover:!shadow-none hover:before:!opacity-0">
        {/* Heading and progress */}
        <header className="border-b border-border px-5 py-5 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Grammar Points</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Your JLPT level and below by default. Select more levels to explore further.
              </p>
            </div>
            {!isLoading && data && data.length > 0 && (
              <div className="w-full sm:w-48">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-muted-foreground">Learned</span>
                  <span className="tabular-nums">
                    {progress.learned} / {progress.total}
                  </span>
                </div>
                <div className="mt-2 h-0.5 w-full bg-border" aria-hidden="true">
                  <div
                    className="h-full bg-primary transition-[width] duration-500"
                    style={{ width: `${progress.percentage}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Search and filters */}
        <div className="border-b border-border px-5 sm:px-6">
          <div className="relative py-3">
            <Search
              className="pointer-events-none absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Search grammar points"
              placeholder="Search by grammar point, base form, or structure"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 w-full border-0 border-b border-border bg-transparent pl-7 pr-8 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear search"
                className="absolute right-0 top-1/2 -translate-y-1/2 p-1 text-muted-foreground transition-colors hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter by JLPT level"
            className="flex flex-wrap items-center gap-x-5 border-t border-border"
          >
            <span className="w-14 text-xs uppercase tracking-wider text-muted-foreground">Level</span>
            {JLPT_LEVELS.map((level) => (
              <GrammarTextTab
                key={level}
                active={selectedLevels.has(level)}
                onClick={() => toggleLevel(level)}
              >
                {level}
              </GrammarTextTab>
            ))}
            <button
              type="button"
              onClick={selectAllLevels}
              className="-mb-px ml-auto py-2 text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              All levels
            </button>
          </div>

          <div
            role="group"
            aria-label="Filter by learning status"
            className="flex flex-wrap items-center gap-x-5 border-t border-border"
          >
            <span className="w-14 text-xs uppercase tracking-wider text-muted-foreground">Status</span>
            {STATUS_OPTIONS.map((option) => (
              <GrammarTextTab
                key={option.label}
                active={learningStatusFilter === option.value}
                onClick={() => setLearningStatusFilter(option.value)}
              >
                {option.label}
              </GrammarTextTab>
            ))}
          </div>
        </div>

        {/* Result count */}
        {!isLoading && !error && data && (
          <div className="border-b border-border px-5 py-2.5 text-xs text-muted-foreground sm:px-6">
            Showing {filteredData.length} of {data.length} grammar point
            {data.length !== 1 ? "s" : ""}
          </div>
        )}

        {/* List */}
        {isLoading && (
          <div>
            {[...Array(6)].map((_, i) => (
              <div key={i} className="border-b border-border px-5 py-4 last:border-b-0 sm:px-6">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="mt-2 h-4 w-64 max-w-full" />
              </div>
            ))}
          </div>
        )}

        {error && (
          <p role="alert" className="px-5 py-6 text-sm text-destructive sm:px-6">
            Failed to load grammar points. Please try again later.
          </p>
        )}

        {!isLoading && !error && data && (
          <>
            {filteredData.length === 0 ? (
              <p className="px-5 py-6 text-sm text-muted-foreground sm:px-6">
                {isFiltered
                  ? "No grammar points match your filters. Try adjusting your search, level, or status."
                  : "No grammar points found for your current JLPT level."}
              </p>
            ) : (
              <ul>
                {filteredData.map((grammarPoint) => (
                  <li key={grammarPoint.id} className="border-b border-border last:border-b-0">
                    <GrammarRow grammarPoint={grammarPoint} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </SubscriptionGate>
  );
}

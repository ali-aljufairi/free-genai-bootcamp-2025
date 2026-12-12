"use client";

import { useMemo, useState } from "react";
import { AlertCircle, Search } from "lucide-react";
import { useGrammarList } from "@/hooks/api/useGrammar";
import { useUserProfile } from "@/hooks/api/useGroup";
import { GrammarCard } from "@/components/grammar/GrammarCard";
import { SubscriptionGate } from "@/components/subscription/subscription-gate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

const JLPT_LEVELS = ["N5", "N4", "N3", "N2", "N1"] as const;
type JLPTLevel = (typeof JLPT_LEVELS)[number];

function GrammarBrowser() {
  const { data, isLoading, error } = useGrammarList();
  const { data: profile, isLoading: loadingProfile } = useUserProfile();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [chosenLevels, setChosenLevels] = useState<JLPTLevel[] | null>(null);
  const currentLevel = profile?.settings?.current_jlpt_level ?? 5;
  const levels = useMemo(() => {
    // A learner's own selection takes precedence over later profile refreshes.
    if (chosenLevels) return chosenLevels;
    return JLPT_LEVELS.slice(0, currentLevel >= 1 && currentLevel <= 5 ? 6 - currentLevel : 1);
  }, [chosenLevels, currentLevel]);

  const results = useMemo(() => {
    const query = search.trim().toLowerCase();
    return data.filter((point) => {
      if (!levels.includes(point.level as JLPTLevel)) return false;
      if (status !== "all" && Boolean(point.is_learned) !== (status === "learned")) return false;
      return !query || [point.key, point.base_form, point.structure].some((field) =>
        field?.toLowerCase().includes(query)
      );
    });
  }, [data, search, status, levels]);

  const learned = useMemo(() => data.filter((point) => point.is_learned).length, [data]);
  const percentage = data.length ? Math.round((learned / data.length) * 100) : 0;
  const loading = isLoading || (loadingProfile && !chosenLevels);

  function toggleLevel(level: JLPTLevel) {
    if (!levels.includes(level)) setChosenLevels([...levels, level]);
    else if (levels.length > 1) setChosenLevels(levels.filter((item) => item !== level));
  }

  function clearFilters() {
    setSearch("");
    setChosenLevels([...JLPT_LEVELS]);
    setStatus("all");
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="font-display text-4xl font-medium tracking-tight sm:text-5xl">Grammar</h1>
          <span lang="ja" className="text-base tracking-widest text-sea">文法</span>
        </div>
        {!isLoading && !error && data.length > 0 && (
          <div className="w-full space-y-2 sm:w-56">
            <div className="flex justify-between gap-3 text-sm tabular-nums">
              <span>{learned} of {data.length} learned</span>
              <span className="font-medium text-sea">{percentage}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
              <div className="h-full rounded-full bg-sea" style={{ width: `${percentage}%` }} />
            </div>
          </div>
        )}
      </header>

      <Card className="glass-card overflow-hidden rounded-2xl">
        <div className="space-y-4 border-b p-4 sm:p-6">
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-0 basis-full sm:flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                type="search"
                aria-label="Search grammar, base forms or structures"
                placeholder="Search grammar or structure"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="h-11 rounded-xl bg-card pl-10"
              />
            </div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger aria-label="Learning status" className="h-11 rounded-xl bg-card sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All progress</SelectItem>
                <SelectItem value="new">Not learned</SelectItem>
                <SelectItem value="learned">Learned</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div role="group" aria-label="JLPT levels" className="flex flex-wrap items-center gap-1 sm:gap-2">
            <span className="mr-1 hidden text-sm text-muted-foreground sm:block">JLPT</span>
            <Button
              size="sm"
              variant={levels.length === JLPT_LEVELS.length ? "default" : "ghost"}
              className="min-w-9 rounded-full px-2 sm:px-4"
              aria-pressed={levels.length === JLPT_LEVELS.length}
              aria-label="Select all levels"
              onClick={() => setChosenLevels([...JLPT_LEVELS])}
            >
              All
            </Button>
            {JLPT_LEVELS.map((level) => (
              <Button
                key={level}
                size="sm"
                variant={levels.includes(level) ? "default" : "ghost"}
                aria-pressed={levels.includes(level)}
                className="min-w-9 rounded-full px-2 sm:px-4"
                onClick={() => toggleLevel(level)}
              >
                {level}
              </Button>
            ))}
          </div>
        </div>

        {error ? (
          <p role="alert" className="flex items-center justify-center gap-2 p-8 text-vermilion">
            <AlertCircle className="size-4 shrink-0" />
            Grammar points couldn’t load. Please try again later.
          </p>
        ) : loading ? (
          <div role="status" className="space-y-5 p-6">
            <span className="sr-only">Loading grammar points</span>
            {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-14" />)}
          </div>
        ) : results.length ? (
          <>
            <div className="flex justify-between gap-3 border-b bg-secondary/45 px-4 py-3 text-sm text-muted-foreground sm:px-6">
              <p role="status">{results.length} of {data.length} grammar {data.length === 1 ? "point" : "points"}</p>
              {(search || status !== "all" || (chosenLevels && levels.length < JLPT_LEVELS.length)) && (
                <button type="button" className="font-medium text-sea hover:underline" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
            </div>
            <ul className="divide-y">
              {results.map((point) => <GrammarCard key={point.id} grammarPoint={point} />)}
            </ul>
          </>
        ) : (
          <div className="space-y-3 px-4 py-14 text-center">
            <p role="status" className="text-muted-foreground">
              {data.length ? "No grammar points match your filters." : "No grammar points are available yet."}
            </p>
            {data.length > 0 && <Button variant="outline" onClick={clearFilters}>Show all grammar points</Button>}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function GrammarPage() {
  return (
    <SubscriptionGate feature="Grammar Browser">
      <GrammarBrowser />
    </SubscriptionGate>
  );
}

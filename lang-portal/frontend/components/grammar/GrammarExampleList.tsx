"use client";

import { useState } from "react";
import type { GrammarExample, GrammarReading } from "@/hooks/api/useGrammar";
import { Checkbox } from "@/components/ui/checkbox";
import { GrammarReadingDisplay } from "./GrammarReadingDisplay";

interface GrammarExampleListProps {
  examples: GrammarExample[];
  readings?: GrammarReading[];
}

export function GrammarExampleList({ examples, readings }: GrammarExampleListProps) {
  const [showReadings, setShowReadings] = useState(true);
  const [showEnglish, setShowEnglish] = useState(true);

  return (
    <section className="grid gap-2 px-5 py-6 sm:px-8 lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-8 lg:px-10">
      <div>
        <h2 className="font-display text-2xl font-medium tracking-tight">Examples</h2>
        <div className="mt-2 flex flex-wrap gap-x-5 text-sm lg:flex-col">
          {!!readings?.length && (
            <label className="flex cursor-pointer items-center gap-2 py-2">
              <Checkbox checked={showReadings} onCheckedChange={(checked) => setShowReadings(checked === true)} />
              Furigana
            </label>
          )}
          {examples.some((example) => example.english) && (
            <label className="flex cursor-pointer items-center gap-2 py-2">
              <Checkbox checked={showEnglish} onCheckedChange={(checked) => setShowEnglish(checked === true)} />
              English
            </label>
          )}
        </div>
      </div>
      <ol className="max-w-prose divide-y">
        {examples.map((example, index) => (
          <li key={example.id} className="flex items-baseline gap-3 py-4 first:pt-0 last:pb-0 sm:gap-5">
            <span aria-hidden="true" className="shrink-0 text-xs font-medium text-sea tabular-nums">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="min-w-0 space-y-1">
              <p lang="ja" className="text-xl leading-[2] [&_rt]:text-sea">
                {showReadings && readings?.length ? (
                  <GrammarReadingDisplay readings={readings} text={example.japanese} />
                ) : example.japanese}
              </p>
              {showEnglish && example.english && <p className="text-muted-foreground">{example.english}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

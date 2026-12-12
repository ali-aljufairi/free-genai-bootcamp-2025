"use client";

import { GrammarExample, GrammarReading } from "@/hooks/api/useGrammar";
import { GrammarReadingDisplay } from "./GrammarReadingDisplay";

interface GrammarExampleListProps {
  examples: GrammarExample[];
  readings?: GrammarReading[];
}

// Examples are typeset as a ruled list: Japanese with furigana, English beneath.
export function GrammarExampleList({ examples, readings }: GrammarExampleListProps) {
  if (!examples || examples.length === 0) {
    return null;
  }

  return (
    <ul>
      {examples.map((example) => (
        <li
          key={example.id}
          className="border-b border-border py-4 first:pt-0 last:border-b-0 last:pb-0"
        >
          <p
            lang="ja"
            className="text-lg leading-[2.1] [font-feature-settings:'palt'] [line-break:strict]"
          >
            {readings && readings.length > 0 ? (
              <GrammarReadingDisplay readings={readings} text={example.japanese} />
            ) : (
              example.japanese
            )}
          </p>
          {example.english && (
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {example.english}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

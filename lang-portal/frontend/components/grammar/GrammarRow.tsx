"use client";

import { GrammarPoint } from "@/hooks/api/useGrammar";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

interface GrammarRowProps {
  grammarPoint: GrammarPoint;
}

// One ruled row in the grammar list. Japanese is marked lang="ja" so the
// browser picks CJK glyphs and line-breaking rules.
export function GrammarRow({ grammarPoint }: GrammarRowProps) {
  const { id, key, base_form, level, structure, is_learned } = grammarPoint;

  return (
    <Link
      href={`/grammar/${id}`}
      className="group flex items-start gap-4 px-5 py-3.5 transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none sm:px-6"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span lang="ja" className="text-lg font-medium text-foreground group-hover:underline group-hover:underline-offset-4">
            {key}
          </span>
          {base_form !== key && (
            <span lang="ja" className="text-sm text-muted-foreground">
              ({base_form})
            </span>
          )}
        </div>
        {structure && (
          <p lang="ja" className="mt-0.5 truncate text-sm text-muted-foreground">
            {structure}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-3 pt-1 text-xs text-muted-foreground">
        {is_learned && (
          <span className="inline-flex items-center gap-1 text-foreground">
            <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>Learned</span>
          </span>
        )}
        <span className="w-6 text-right font-medium tabular-nums text-foreground">{level}</span>
      </div>
    </Link>
  );
}

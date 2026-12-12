import Link from "next/link";
import { CheckCircle2, ChevronRight } from "lucide-react";
import type { GrammarPoint } from "@/hooks/api/useGrammar";

export function GrammarCard({ grammarPoint }: { grammarPoint: GrammarPoint }) {
  const { id, level, key, base_form, structure, is_learned } = grammarPoint;
  return (
    <li className="[contain-intrinsic-size:auto_5.75rem] [content-visibility:auto]">
      <Link
        href={`/grammar/${id}`}
        prefetch={false}
        className="group flex items-center gap-3 px-4 py-5 transition-colors hover:bg-secondary/45 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:gap-6 sm:px-6"
      >
        <span className="shrink-0 text-sm font-semibold text-sea">{level}</span>
        <div className="grid min-w-0 flex-1 items-center gap-1 wrap-anywhere lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-8">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <span lang="ja" className="text-xl font-medium leading-relaxed group-hover:text-sea sm:text-2xl">{key}</span>
            {base_form && base_form !== key && (
              <span lang="ja" className="text-sm text-muted-foreground">{base_form}</span>
            )}
          </div>
          {structure && <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground sm:text-base">{structure}</p>}
        </div>
        {is_learned && (
          <span className="flex items-center gap-1.5 text-sm font-medium text-sea">
            <CheckCircle2 className="size-4" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Learned</span>
          </span>
        )}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-sea" aria-hidden="true" />
      </Link>
    </li>
  );
}

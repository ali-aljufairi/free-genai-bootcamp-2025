"use client";

import { useState } from "react";
import { GrammarPointDetail, useMarkGrammarAsLearned } from "@/hooks/api/useGrammar";
import { Button } from "@/components/ui/button";
import { GrammarExampleList } from "./GrammarExampleList";
import { GrammarSection } from "./GrammarSection";
import { Loader2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

interface GrammarDetailProps {
  grammarPoint: GrammarPointDetail;
}

export function GrammarDetail({ grammarPoint }: GrammarDetailProps) {
  const [isMarking, setIsMarking] = useState(false);
  const [isMarked, setIsMarked] = useState(grammarPoint.is_learned || false);
  const { markAsLearned } = useMarkGrammarAsLearned();

  const handleMarkAsLearned = async () => {
    setIsMarking(true);
    try {
      await markAsLearned(grammarPoint.id);
      setIsMarked(true);
      toast.success("Grammar point marked as learned!", {
        description: "This grammar point has been added to your SRS review schedule.",
      });
    } catch (error) {
      toast.error("Failed to mark as learned", {
        description: "Please try again later.",
      });
    } finally {
      setIsMarking(false);
    }
  };

  const { details } = grammarPoint;

  return (
    <>
      {/* Header: pattern, reading, level and action */}
      <header className="border-b border-border px-5 py-6 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              JLPT {grammarPoint.level}
            </p>
            <h1 lang="ja" className="mt-1.5 text-3xl font-semibold leading-tight tracking-tight [font-feature-settings:'palt'] [line-break:strict]">
              {grammarPoint.key}
            </h1>
            {grammarPoint.base_form !== grammarPoint.key && (
              <p lang="ja" className="mt-1 text-base text-muted-foreground [font-feature-settings:'palt']">
                {grammarPoint.base_form}
              </p>
            )}
          </div>
          <Button
            onClick={handleMarkAsLearned}
            disabled={isMarking || isMarked}
            variant={isMarked ? "outline" : "default"}
            className="rounded-sm"
          >
            {isMarking ? (
              <>
                <Loader2 className="animate-spin" />
                Marking…
              </>
            ) : isMarked ? (
              <>
                <CheckCircle2 />
                Marked as learned
              </>
            ) : (
              "Mark as learned"
            )}
          </Button>
        </div>

        {grammarPoint.structure && (
          <div className="mt-6">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Structure</p>
            <p lang="ja" className="mt-1.5 text-lg leading-relaxed [font-feature-settings:'palt'] [line-break:strict]">
              {grammarPoint.structure}
            </p>
          </div>
        )}
      </header>

      {details?.meaning && (
        <GrammarSection title="Meaning">
          <p className="text-base leading-relaxed">{details.meaning}</p>
        </GrammarSection>
      )}

      {details?.notes && (
        <GrammarSection title="Notes">
          <p className="whitespace-pre-wrap text-base leading-relaxed">{details.notes}</p>
        </GrammarSection>
      )}

      {details?.caution && details.caution.length > 0 && (
        <GrammarSection title="Caution">
          <ul className="space-y-2 border-l-2 border-destructive pl-4 text-base leading-relaxed">
            {details.caution.map((caution, index) => (
              <li key={index}>{caution}</li>
            ))}
          </ul>
        </GrammarSection>
      )}

      {details?.fun_fact && (
        <GrammarSection title="Fun fact">
          <p className="text-base leading-relaxed text-muted-foreground">{details.fun_fact}</p>
        </GrammarSection>
      )}

      {grammarPoint.examples && grammarPoint.examples.length > 0 && (
        <GrammarSection title="Examples">
          <GrammarExampleList
            examples={grammarPoint.examples}
            readings={grammarPoint.readings}
          />
        </GrammarSection>
      )}
    </>
  );
}

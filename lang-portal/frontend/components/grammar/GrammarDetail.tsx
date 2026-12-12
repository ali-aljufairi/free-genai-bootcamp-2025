"use client";

import { useState, type ReactNode } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { type GrammarPointDetail, useMarkGrammarAsLearned } from "@/hooks/api/useGrammar";
import { Button } from "@/components/ui/button";
import { GrammarExampleList } from "./GrammarExampleList";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid items-baseline gap-2 px-5 py-6 sm:px-8 lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-8 lg:px-10">
      <h2 className="font-display text-2xl font-medium tracking-tight">{title}</h2>
      <div className="max-w-prose leading-relaxed whitespace-pre-line">{children}</div>
    </section>
  );
}

export function GrammarDetail({ grammarPoint }: { grammarPoint: GrammarPointDetail }) {
  const [isMarking, setIsMarking] = useState(false);
  const [saved, setSaved] = useState(false);
  const { markAsLearned } = useMarkGrammarAsLearned();
  const { id, key, base_form, level, structure, details, examples, readings } = grammarPoint;
  const learned = saved || grammarPoint.is_learned;

  async function handleMarkAsLearned() {
    setIsMarking(true);
    try {
      await markAsLearned(id);
      setSaved(true);
      toast.success("Marked as learned", { description: "Added to your review schedule." });
    } catch {
      toast.error("Couldn’t save your progress. Please try again.");
    } finally {
      setIsMarking(false);
    }
  }

  return (
    <article className="divide-y wrap-anywhere">
      <header className="flex flex-wrap items-center justify-between gap-5 bg-secondary/45 px-5 py-7 sm:p-8 lg:p-10">
        <div className="min-w-0 space-y-2">
          <p className="text-xs font-semibold tracking-widest text-sea">JLPT {level}</p>
          <h1 lang="ja" className="text-3xl leading-snug font-medium sm:text-5xl">{key}</h1>
          {base_form && base_form !== key && (
            <p lang="ja" className="text-lg text-muted-foreground">{base_form}</p>
          )}
        </div>
        <Button
          onClick={handleMarkAsLearned}
          disabled={isMarking || learned}
          variant={learned ? "outline" : "default"}
          className="h-11 rounded-full px-5 disabled:opacity-90"
        >
          {isMarking ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
          {isMarking ? "Saving…" : learned ? "Learned" : "Mark as learned"}
        </Button>
      </header>

      {details?.meaning && <Section title="Meaning">{details.meaning}</Section>}
      {structure && <Section title="Structure"><p className="text-lg font-medium text-sea">{structure}</p></Section>}
      {!!examples?.length && <GrammarExampleList examples={examples} readings={readings} />}
      {details?.notes && <Section title="Notes">{details.notes}</Section>}
      {!!details?.caution?.length && (
        <Section title="Watch out">
          <ul className="list-disc space-y-2 pl-5 marker:text-vermilion">
            {details.caution.map((caution, index) => <li key={index}>{caution}</li>)}
          </ul>
        </Section>
      )}
      {details?.fun_fact && <Section title="Did you know?">{details.fun_fact}</Section>}
    </article>
  );
}

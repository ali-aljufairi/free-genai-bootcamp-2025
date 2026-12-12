"use client";

import { cn } from "@/lib/utils";

interface GrammarTextTabProps {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}

// Text tab with a 2px underline for the active state. No fills, no pills.
export function GrammarTextTab({ active, onClick, children, className }: GrammarTextTabProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "-mb-px border-b-2 px-0 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        active
          ? "border-primary font-medium text-foreground"
          : "border-transparent text-muted-foreground hover:text-foreground",
        className
      )}
    >
      {children}
    </button>
  );
}

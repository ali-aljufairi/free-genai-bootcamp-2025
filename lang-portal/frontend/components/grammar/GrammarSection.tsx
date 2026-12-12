import { cn } from "@/lib/utils";

interface GrammarSectionProps {
  title: string;
  children: React.ReactNode;
  className?: string;
}

// One section inside the single grammar container, divided by a hairline.
export function GrammarSection({ title, children, className }: GrammarSectionProps) {
  return (
    <section
      className={cn(
        "border-b border-border px-5 py-5 sm:px-6 [&:last-child]:border-b-0",
        className
      )}
    >
      <h2 className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {title}
      </h2>
      {children}
    </section>
  );
}

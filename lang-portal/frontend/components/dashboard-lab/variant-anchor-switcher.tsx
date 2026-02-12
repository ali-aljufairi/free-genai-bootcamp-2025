"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  DASHBOARD_VARIANTS,
  getDashboardVariantById,
  isDashboardVariantId,
  type DashboardVariantId,
} from "@/lib/dashboard-lab/variant-registry";

interface SetActiveVariantOptions {
  updateHash?: boolean;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }

  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function VariantAnchorSwitcher() {
  const [activeVariantId, setActiveVariantId] = useState<DashboardVariantId>(DASHBOARD_VARIANTS[0].id);

  const setActiveVariant = useCallback((variantId: DashboardVariantId, options?: SetActiveVariantOptions) => {
    const shouldUpdateHash = options?.updateHash ?? false;

    setActiveVariantId((currentVariantId) => {
      if (currentVariantId === variantId) {
        return currentVariantId;
      }

      return variantId;
    });

    if (shouldUpdateHash && typeof window !== "undefined") {
      const nextHash = `#${variantId}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, "", nextHash);
      }
    }
  }, []);

  const jumpToVariant = useCallback(
    (variantId: DashboardVariantId) => {
      const target = document.getElementById(variantId);
      if (!target) {
        return;
      }

      target.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      });

      setActiveVariant(variantId, { updateHash: true });
    },
    [setActiveVariant],
  );

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const hash = window.location.hash.replace("#", "");
    if (!hash || !isDashboardVariantId(hash)) {
      return;
    }

    setActiveVariant(hash, { updateHash: false });
  }, [setActiveVariant]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const sections = DASHBOARD_VARIANTS
      .map((variant) => document.getElementById(variant.id))
      .filter((element): element is HTMLElement => element instanceof HTMLElement);

    if (sections.length === 0) {
      return;
    }

    if (typeof window.IntersectionObserver === "function") {
      const observer = new IntersectionObserver(
        (entries) => {
          const visibleEntries = entries.filter((entry) => entry.isIntersecting);
          if (visibleEntries.length === 0) {
            return;
          }

          const bestEntry = visibleEntries
            .slice()
            .sort((a, b) => {
              if (a.intersectionRatio !== b.intersectionRatio) {
                return b.intersectionRatio - a.intersectionRatio;
              }

              return Math.abs(a.boundingClientRect.top) - Math.abs(b.boundingClientRect.top);
            })[0];

          const candidateId = bestEntry.target.id;
          if (isDashboardVariantId(candidateId)) {
            setActiveVariant(candidateId, { updateHash: true });
          }
        },
        {
          root: null,
          rootMargin: "-30% 0px -45% 0px",
          threshold: [0.2, 0.35, 0.5, 0.75],
        },
      );

      sections.forEach((section) => observer.observe(section));

      return () => {
        observer.disconnect();
      };
    }

    const findNearestVariant = () => {
      let nearestId: DashboardVariantId | null = null;
      let nearestDistance = Number.POSITIVE_INFINITY;

      sections.forEach((section) => {
        const sectionId = section.id;
        if (!isDashboardVariantId(sectionId)) {
          return;
        }

        const distance = Math.abs(section.getBoundingClientRect().top - 120);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestId = sectionId;
        }
      });

      if (nearestId) {
        setActiveVariant(nearestId, { updateHash: true });
      }
    };

    const onScroll = () => {
      findNearestVariant();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    findNearestVariant();

    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  }, [setActiveVariant]);

  const activeVariant = useMemo(() => getDashboardVariantById(activeVariantId), [activeVariantId]);

  return (
    <div className="fixed right-4 z-50 bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] md:bottom-6 md:right-6">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            className="glass-card h-11 gap-2 border-blue-500/30 bg-background/95 px-3 shadow-lg focus-visible:ring-2"
            aria-label="Switch dashboard design section"
          >
            <Compass className="h-4 w-4" />
            <span className="text-xs font-medium uppercase tracking-wide">Design</span>
            <Badge variant="secondary" className="ml-1">
              {activeVariant.shortLabel}
            </Badge>
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" side="top" className="w-80">
          <DropdownMenuLabel>Jump to dashboard design</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {DASHBOARD_VARIANTS.map((variant) => {
            const isActive = variant.id === activeVariantId;

            return (
              <DropdownMenuItem
                key={variant.id}
                onSelect={() => jumpToVariant(variant.id)}
                aria-current={isActive ? "true" : undefined}
                className={cn("items-start gap-2 py-2", isActive && "bg-accent")}
              >
                <Check className={cn("mt-0.5 h-4 w-4", isActive ? "opacity-100" : "opacity-0")} />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium">{variant.title}</p>
                  <p className="text-xs text-muted-foreground">{variant.description}</p>
                </div>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

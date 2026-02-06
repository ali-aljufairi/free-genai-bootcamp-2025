"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Loader2, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/components/ui/use-mobile";
import { useUserSettingsStore } from "@/stores/user-settings-store";
import { cn } from "@/lib/utils";
import {
  type DictionaryEntry,
  lookupHighlightedText,
  type HighlightLookupResult,
} from "@/services/selection-lookup";

type AnchorPoint = {
  x: number;
  y: number;
};

type ViewportSize = {
  width: number;
  height: number;
};

type LookupStage = "idle" | "preview" | "loading" | "ready" | "error";

const MAX_SELECTED_CHARS = 48;
const VIEWPORT_MARGIN = 12;
const DESKTOP_PANEL_WIDTH = 380;
const PREVIEW_PANEL_WIDTH = 280;
const DESKTOP_MAX_PANEL_HEIGHT = 560;
const DESKTOP_MIN_PANEL_HEIGHT = 220;
const PANEL_ANCHOR_GAP = 12;
const LOOKUP_DEBOUNCE_MS = 280;
const MOBILE_MAX_HEIGHT_RATIO = 0.56;
const SELECTION_ANCHOR_DIVERGENCE_THRESHOLD = 140;

const jlptLevelColors: Record<string, string> = {
  N5: "bg-blue-500/10 text-blue-600 border-blue-500/20 dark:bg-blue-500/20 dark:text-blue-300",
  N4: "bg-green-500/10 text-green-600 border-green-500/20 dark:bg-green-500/20 dark:text-green-300",
  N3: "bg-yellow-500/10 text-yellow-600 border-yellow-500/20 dark:bg-yellow-500/20 dark:text-yellow-300",
  N2: "bg-orange-500/10 text-orange-600 border-orange-500/20 dark:bg-orange-500/20 dark:text-orange-300",
  N1: "bg-red-500/10 text-red-600 border-red-500/20 dark:bg-red-500/20 dark:text-red-300",
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function normalizeSelectedText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function isInsideIgnoredElement(container: Node | null): boolean {
  if (!container) {
    return true;
  }

  const element =
    container.nodeType === Node.ELEMENT_NODE
      ? (container as Element)
      : container.parentElement;

  if (!element) {
    return true;
  }

  return Boolean(
    element.closest(
      "input, textarea, [contenteditable='true'], [data-no-text-highlight-assistant='true']"
    )
  );
}

function getEntryPrimaryText(entry: DictionaryEntry): string {
  return entry.word ?? entry.reading ?? entry.slug;
}

function getEntrySecondaryText(entry: DictionaryEntry): string | null {
  if (entry.word && entry.reading && entry.word !== entry.reading) {
    return entry.reading;
  }

  if (!entry.word && entry.reading) {
    return entry.reading;
  }

  return null;
}

function getEntryMeanings(entry: DictionaryEntry): string {
  if (!Array.isArray(entry.meanings) || entry.meanings.length === 0) {
    return "";
  }
  return entry.meanings.slice(0, 4).join(", ");
}

function getJlptLabel(raw: string | undefined): string | null {
  if (!raw) {
    return null;
  }

  const normalized = raw.toUpperCase();
  const match = normalized.match(/N[1-5]/);
  return match ? match[0] : null;
}

function getRangeAnchor(range: Range): AnchorPoint | null {
  const rects = Array.from(range.getClientRects()).filter((rect) => rect.width > 0 || rect.height > 0);
  if (rects.length > 0) {
    const target = rects[rects.length - 1];
    return {
      x: target.left + target.width / 2,
      y: target.bottom,
    };
  }

  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    return null;
  }

  return {
    x: rect.left + rect.width / 2,
    y: rect.bottom,
  };
}

function getFocusAnchor(selection: Selection): AnchorPoint | null {
  const focusNode = selection.focusNode;
  if (!focusNode) {
    return null;
  }

  try {
    const focusRange = document.createRange();
    const maxOffset =
      focusNode.nodeType === Node.TEXT_NODE
        ? (focusNode.textContent?.length ?? 0)
        : focusNode.childNodes.length;
    const focusOffset = Math.min(selection.focusOffset, maxOffset);

    focusRange.setStart(focusNode, focusOffset);
    focusRange.setEnd(focusNode, focusOffset);

    const rects = focusRange.getClientRects();
    if (rects.length > 0) {
      const target = rects[0];
      return {
        x: target.left,
        y: target.bottom,
      };
    }

    const rect = focusRange.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0 || rect.left !== 0 || rect.top !== 0) {
      return {
        x: rect.left,
        y: rect.bottom,
      };
    }
  } catch {
    return null;
  }

  return null;
}

function getAnchorFromSelection(selection: Selection, range: Range): AnchorPoint | null {
  const focusAnchor = getFocusAnchor(selection);
  const rangeAnchor = getRangeAnchor(range);

  if (focusAnchor && rangeAnchor) {
    const dx = Math.abs(focusAnchor.x - rangeAnchor.x);
    const dy = Math.abs(focusAnchor.y - rangeAnchor.y);
    if (dx > SELECTION_ANCHOR_DIVERGENCE_THRESHOLD || dy > SELECTION_ANCHOR_DIVERGENCE_THRESHOLD) {
      return rangeAnchor;
    }
    return focusAnchor;
  }

  return focusAnchor ?? rangeAnchor;
}

export function GlobalTextHighlightAssistant() {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const isEnabled = useUserSettingsStore((state) => state.textHighlightAssistantEnabled);

  const [selectionText, setSelectionText] = useState("");
  const [anchor, setAnchor] = useState<AnchorPoint | null>(null);
  const [lookupStage, setLookupStage] = useState<LookupStage>("idle");
  const [lookupResult, setLookupResult] = useState<HighlightLookupResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [viewport, setViewport] = useState<ViewportSize>({ width: 0, height: 0 });
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const lookupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeLookupIdRef = useRef(0);

  const clearPendingLookup = useCallback(() => {
    if (!lookupTimerRef.current) {
      return;
    }
    clearTimeout(lookupTimerRef.current);
    lookupTimerRef.current = null;
  }, []);

  const clearAll = useCallback(() => {
    clearPendingLookup();
    activeLookupIdRef.current += 1;
    setSelectionText("");
    setAnchor(null);
    setLookupStage("idle");
    setLookupResult(null);
    setErrorMessage(null);
  }, [clearPendingLookup]);

  const updateViewport = useCallback(() => {
    setViewport({
      width: window.innerWidth,
      height: window.innerHeight,
    });
  }, []);

  const runLookup = useCallback(
    async (text: string, requestId: number) => {
      setLookupStage("loading");
      setErrorMessage(null);

      try {
        const result = await queryClient.fetchQuery({
          queryKey: ["text-highlight-lookup", text],
          queryFn: () => lookupHighlightedText(text),
          staleTime: 1000 * 60 * 30,
          gcTime: 1000 * 60 * 60 * 6,
        });

        if (requestId !== activeLookupIdRef.current) {
          return;
        }

        setLookupResult(result);
        setLookupStage("ready");
      } catch {
        if (requestId !== activeLookupIdRef.current) {
          return;
        }
        setErrorMessage("No dictionary result found for this selection.");
        setLookupResult(null);
        setLookupStage("error");
      }
    },
    [queryClient]
  );

  const scheduleLookup = useCallback(
    (text: string) => {
      clearPendingLookup();
      const requestId = activeLookupIdRef.current + 1;
      activeLookupIdRef.current = requestId;

      lookupTimerRef.current = setTimeout(() => {
        lookupTimerRef.current = null;
        void runLookup(text, requestId);
      }, LOOKUP_DEBOUNCE_MS);
    },
    [clearPendingLookup, runLookup]
  );

  const captureSelection = useCallback(() => {
    if (!isEnabled) {
      clearAll();
      return;
    }

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      clearAll();
      return;
    }

    const normalizedText = normalizeSelectedText(selection.toString());
    if (!normalizedText || normalizedText.length > MAX_SELECTED_CHARS) {
      clearAll();
      return;
    }

    const range = selection.getRangeAt(0);
    if (isInsideIgnoredElement(range.commonAncestorContainer)) {
      clearAll();
      return;
    }

    const anchorPoint = getAnchorFromSelection(selection, range);
    if (!anchorPoint) {
      return;
    }

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    if (
      anchorPoint.x < -8 ||
      anchorPoint.x > viewportWidth + 8 ||
      anchorPoint.y < -8 ||
      anchorPoint.y > viewportHeight + 8
    ) {
      clearAll();
      return;
    }

    const sameSelection = normalizedText === selectionText;
    const anchorHasMoved =
      !anchor ||
      Math.abs(anchor.x - anchorPoint.x) > 12 ||
      Math.abs(anchor.y - anchorPoint.y) > 12;

    if (!sameSelection || anchorHasMoved) {
      setAnchor(anchorPoint);
    }

    if (sameSelection) {
      if (lookupStage === "error") {
        setLookupStage("preview");
        setErrorMessage(null);
        setLookupResult(null);
        scheduleLookup(normalizedText);
      }
      return;
    }

    setSelectionText(normalizedText);
    setLookupStage("preview");
    setLookupResult(null);
    setErrorMessage(null);
    scheduleLookup(normalizedText);
  }, [anchor, clearAll, isEnabled, lookupStage, scheduleLookup, selectionText]);

  useEffect(() => {
    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, [updateViewport]);

  useEffect(() => {
    setPortalTarget(document.body);
  }, []);

  useEffect(() => {
    clearAll();
  }, [pathname, clearAll]);

  useEffect(() => {
    if (!isEnabled) {
      clearAll();
    }
  }, [isEnabled, clearAll]);

  useEffect(() => {
    if (!isEnabled) {
      return;
    }

    let frameId: number | null = null;
    const scheduleCapture = () => {
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }

      frameId = window.requestAnimationFrame(() => {
        frameId = null;
        captureSelection();
      });
    };

    document.addEventListener("selectionchange", scheduleCapture);

    return () => {
      document.removeEventListener("selectionchange", scheduleCapture);
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [captureSelection, isEnabled]);

  useEffect(() => {
    if (!isEnabled) {
      return;
    }

    let frameId: number | null = null;
    const onScroll = () => {
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }

      frameId = window.requestAnimationFrame(() => {
        frameId = null;
        captureSelection();
      });
    };

    window.addEventListener("scroll", onScroll, true);

    return () => {
      window.removeEventListener("scroll", onScroll, true);
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [captureSelection, isEnabled]);

  useEffect(() => {
    if (!isEnabled) {
      return;
    }

    const isPanelVisible = lookupStage !== "idle" && Boolean(anchor && selectionText);
    if (!isPanelVisible) {
      return;
    }

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) {
        return;
      }

      if (panelRef.current?.contains(target)) {
        return;
      }

      clearAll();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        clearAll();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [anchor, clearAll, isEnabled, lookupStage, selectionText]);

  useEffect(() => {
    return () => {
      clearPendingLookup();
      activeLookupIdRef.current += 1;
    };
  }, [clearPendingLookup]);

  const panelStyle = useMemo(() => {
    if (!anchor || viewport.width === 0 || viewport.height === 0) {
      return undefined;
    }

    const isCompact = lookupStage === "preview" || lookupStage === "loading";

    if (isMobile) {
      const mobileWidth = Math.min(viewport.width - VIEWPORT_MARGIN * 2, 360);
      const left = clamp(
        anchor.x - mobileWidth / 2,
        VIEWPORT_MARGIN,
        viewport.width - VIEWPORT_MARGIN - mobileWidth
      );

      const mobileMaxHeight = Math.min(
        360,
        Math.floor(viewport.height * MOBILE_MAX_HEIGHT_RATIO)
      );
      const preferredTop =
        anchor.y > viewport.height * 0.55
          ? anchor.y - mobileMaxHeight - 12
          : anchor.y + 10;
      const top = clamp(
        preferredTop,
        VIEWPORT_MARGIN,
        viewport.height - VIEWPORT_MARGIN - mobileMaxHeight
      );

      return {
        width: `${mobileWidth}px`,
        left: `${left}px`,
        top: `${top}px`,
        maxHeight: `${mobileMaxHeight}px`,
      };
    }

    const desiredWidth = isCompact ? PREVIEW_PANEL_WIDTH : DESKTOP_PANEL_WIDTH;
    const width = Math.min(desiredWidth, viewport.width - VIEWPORT_MARGIN * 2);
    const left = clamp(
      anchor.x - width / 2,
      VIEWPORT_MARGIN,
      viewport.width - VIEWPORT_MARGIN - width
    );
    const fullViewportMaxHeight = viewport.height - VIEWPORT_MARGIN * 2;
    const desktopMaxHeight = Math.min(DESKTOP_MAX_PANEL_HEIGHT, fullViewportMaxHeight);
    const belowTop = anchor.y + PANEL_ANCHOR_GAP;
    const availableBelow = viewport.height - VIEWPORT_MARGIN - belowTop;
    const aboveBottom = anchor.y - PANEL_ANCHOR_GAP;
    const availableAbove = aboveBottom - VIEWPORT_MARGIN;
    const shouldPlaceAbove = availableBelow < DESKTOP_MIN_PANEL_HEIGHT && availableAbove > availableBelow;
    const availableOnSide = shouldPlaceAbove ? availableAbove : availableBelow;
    const maxHeight = Math.max(
      Math.min(DESKTOP_MIN_PANEL_HEIGHT, desktopMaxHeight),
      Math.min(desktopMaxHeight, availableOnSide)
    );
    const top = shouldPlaceAbove
      ? anchor.y - maxHeight - PANEL_ANCHOR_GAP
      : anchor.y + PANEL_ANCHOR_GAP;

    return {
      width: `${width}px`,
      left: `${left}px`,
      top: `${top}px`,
      maxHeight: `${Math.floor(maxHeight)}px`,
    };
  }, [anchor, isMobile, lookupStage, viewport.height, viewport.width]);

  const bestMatch = lookupResult?.bestMatch ?? null;
  const alternatives = lookupResult?.alternatives ?? [];
  const bestMatchJlpt = getJlptLabel(bestMatch?.jlpt?.[0]);
  const alternativeDisplayLimit = isMobile ? 2 : 3;

  const promoteAlternativeToBest = useCallback((entry: DictionaryEntry) => {
    setLookupResult((current) => {
      if (!current) {
        return current;
      }

      const allEntries = [current.bestMatch, ...current.alternatives].filter(
        Boolean
      ) as DictionaryEntry[];
      const picked = allEntries.find((item) => item.id === entry.id);
      if (!picked) {
        return current;
      }

      const nextAlternatives = allEntries.filter((item) => item.id !== picked.id);
      return {
        ...current,
        bestMatch: picked,
        alternatives: nextAlternatives,
      };
    });
  }, []);

  const showPanel = Boolean(isEnabled && selectionText && anchor && lookupStage !== "idle");
  const showPreview = lookupStage === "preview";
  const showLoading = lookupStage === "loading";
  const showResolvedContent = lookupStage === "ready" || lookupStage === "error";
  const panelInlineStyle = panelStyle ? { ...panelStyle, transform: "none" } : undefined;

  if (!showPanel) {
    return null;
  }

  if (!portalTarget) {
    return null;
  }

  return createPortal(
    <div
      ref={panelRef}
      className="glass-card fixed z-[120] overflow-y-auto rounded-lg border border-blue-300/50 bg-slate-900/85 text-card-foreground shadow-[0_0_0_1px_rgba(59,130,246,0.18),0_12px_36px_rgba(15,23,42,0.45)]"
      style={panelInlineStyle}
      data-no-text-highlight-assistant="true"
    >
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Selected Text
            </p>
            <p className="truncate text-base font-semibold">{selectionText}</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0"
            data-no-text-highlight-assistant="true"
            onClick={clearAll}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {showPreview && (
          <div className="rounded-md border border-border/60 bg-muted/25 p-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Preview
            </p>
            <p className="mt-1 truncate text-sm font-medium">{selectionText}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Preparing dictionary lookup...
            </p>
          </div>
        )}

        {showLoading && (
          <div className="flex items-center gap-2 rounded-md border border-border/60 bg-muted/30 p-3 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            Looking up dictionary entries...
          </div>
        )}

        {showResolvedContent && errorMessage && (
          <div className="rounded-md border border-border/60 bg-muted/30 p-3 text-sm text-muted-foreground">
            {errorMessage}
          </div>
        )}

        {showResolvedContent && !errorMessage && (
          <div className="space-y-3">
            {bestMatch && (
              <section className="space-y-2 border-t border-border/60 pt-3">
                <div className="flex items-center gap-2">
                  <Badge
                    className="border-blue-500/40 bg-blue-500/15 text-blue-200 shadow-[0_0_12px_rgba(59,130,246,0.25)]"
                    variant="outline"
                  >
                    Best Match
                  </Badge>
                  {bestMatch.isCommon && (
                    <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
                      Common
                    </Badge>
                  )}
                  {bestMatchJlpt && (
                    <Badge
                      variant="outline"
                      className={cn(
                        "font-semibold",
                        jlptLevelColors[bestMatchJlpt] || "border-blue-500/20 bg-blue-500/10 text-blue-200"
                      )}
                    >
                      JLPT {bestMatchJlpt}
                    </Badge>
                  )}
                </div>
                <p className="text-lg font-semibold">{getEntryPrimaryText(bestMatch)}</p>
                {getEntrySecondaryText(bestMatch) && (
                  <p className="text-sm text-muted-foreground">
                    {getEntrySecondaryText(bestMatch)}
                  </p>
                )}
                {getEntryMeanings(bestMatch) && (
                  <p className="text-sm">{getEntryMeanings(bestMatch)}</p>
                )}
                {bestMatch.partsOfSpeech.length > 0 && (
                  <p className="text-xs uppercase text-muted-foreground">
                    {bestMatch.partsOfSpeech.slice(0, 2).join(" • ")}
                  </p>
                )}
              </section>
            )}

            {alternatives.length > 0 && (
              <section className="space-y-2 border-t border-border/60 pt-3">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                  More Results
                </p>
                <div className="space-y-2">
                  {alternatives.slice(0, alternativeDisplayLimit).map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      className="w-full rounded-md border border-border/60 bg-muted/20 p-2 text-left transition-all hover:border-blue-400/40 hover:bg-blue-500/10"
                      data-no-text-highlight-assistant="true"
                      onClick={() => promoteAlternativeToBest(entry)}
                    >
                      <p className="text-sm font-medium">{getEntryPrimaryText(entry)}</p>
                      {getEntrySecondaryText(entry) && (
                        <p className="text-xs text-muted-foreground">
                          {getEntrySecondaryText(entry)}
                        </p>
                      )}
                      {getEntryMeanings(entry) && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {getEntryMeanings(entry)}
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {!bestMatch && (
              <div className="rounded-md border border-border/60 bg-muted/30 p-3 text-sm text-muted-foreground">
                No matching dictionary result found.
              </div>
            )}
          </div>
        )}

      </div>
    </div>,
    portalTarget
  );
}

"use client";

import { useQueryClient } from "@tanstack/react-query";
import { BookOpenText, ExternalLink, Loader2, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useIsMobile } from "@/components/ui/use-mobile";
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

const MAX_SELECTED_CHARS = 48;
const VIEWPORT_MARGIN = 12;
const DESKTOP_PANEL_WIDTH = 380;
const PANEL_ESTIMATED_HEIGHT = 340;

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

export function GlobalTextHighlightAssistant() {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();

  const [selectionText, setSelectionText] = useState("");
  const [anchor, setAnchor] = useState<AnchorPoint | null>(null);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<HighlightLookupResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [viewport, setViewport] = useState<ViewportSize>({ width: 0, height: 0 });

  const panelRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const suppressSelectionUpdateRef = useRef(false);

  const clearAll = useCallback(() => {
    setSelectionText("");
    setAnchor(null);
    setIsPanelOpen(false);
    setIsLoading(false);
    setLookupResult(null);
    setErrorMessage(null);
  }, []);

  const updateViewport = useCallback(() => {
    setViewport({
      width: window.innerWidth,
      height: window.innerHeight,
    });
  }, []);

  const captureSelection = useCallback(() => {
    if (suppressSelectionUpdateRef.current) {
      suppressSelectionUpdateRef.current = false;
      return;
    }

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      if (!isPanelOpen) {
        setSelectionText("");
        setAnchor(null);
        setLookupResult(null);
        setErrorMessage(null);
      }
      return;
    }

    const normalizedText = normalizeSelectedText(selection.toString());
    if (!normalizedText || normalizedText.length > MAX_SELECTED_CHARS) {
      if (!isPanelOpen) {
        setSelectionText("");
        setAnchor(null);
        setLookupResult(null);
        setErrorMessage(null);
      }
      return;
    }

    const range = selection.getRangeAt(0);
    if (isInsideIgnoredElement(range.commonAncestorContainer)) {
      if (!isPanelOpen) {
        setSelectionText("");
        setAnchor(null);
      }
      return;
    }

    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      return;
    }

    setSelectionText(normalizedText);
    setAnchor({
      x: rect.left + rect.width / 2,
      y: rect.bottom,
    });
    setIsPanelOpen(false);
    setLookupResult(null);
    setErrorMessage(null);
  }, [isPanelOpen]);

  const handleExplain = useCallback(async () => {
    if (!selectionText || isLoading) {
      return;
    }

    setIsPanelOpen(true);
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const result = await queryClient.fetchQuery({
        queryKey: ["text-highlight-lookup", selectionText],
        queryFn: () => lookupHighlightedText(selectionText),
        staleTime: 1000 * 60 * 30,
        gcTime: 1000 * 60 * 60 * 6,
      });

      setLookupResult(result);
    } catch {
      setErrorMessage("No dictionary result found for this selection.");
      setLookupResult(null);
    } finally {
      setIsLoading(false);
    }
  }, [selectionText, isLoading, queryClient]);

  useEffect(() => {
    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, [updateViewport]);

  useEffect(() => {
    clearAll();
  }, [pathname, clearAll]);

  useEffect(() => {
    const scheduleCapture = () => {
      window.requestAnimationFrame(captureSelection);
    };

    const onPointerUp = () => scheduleCapture();
    const onKeyUp = (event: KeyboardEvent) => {
      if (
        event.key === "Shift" ||
        event.key.startsWith("Arrow") ||
        event.key === "Meta" ||
        event.key === "Control"
      ) {
        scheduleCapture();
      }
    };

    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("keyup", onKeyUp);

    return () => {
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("keyup", onKeyUp);
    };
  }, [captureSelection]);

  useEffect(() => {
    if (!isPanelOpen) {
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

      if (triggerRef.current?.contains(target)) {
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
  }, [isPanelOpen, clearAll]);

  const triggerStyle = useMemo(() => {
    if (!anchor || viewport.width === 0 || viewport.height === 0) {
      return undefined;
    }

    const left = clamp(
      anchor.x,
      VIEWPORT_MARGIN + 56,
      viewport.width - VIEWPORT_MARGIN - 56
    );
    const top = clamp(
      anchor.y + 8,
      VIEWPORT_MARGIN,
      viewport.height - VIEWPORT_MARGIN - 40
    );

    return {
      left: `${left}px`,
      top: `${top}px`,
    };
  }, [anchor, viewport.height, viewport.width]);

  const panelStyle = useMemo(() => {
    if (!anchor || viewport.width === 0 || viewport.height === 0) {
      return undefined;
    }

    if (isMobile) {
      return {
        left: `${VIEWPORT_MARGIN}px`,
        right: `${VIEWPORT_MARGIN}px`,
        bottom: `${VIEWPORT_MARGIN}px`,
        maxHeight: `${viewport.height - VIEWPORT_MARGIN * 2}px`,
      };
    }

    const width = Math.min(
      DESKTOP_PANEL_WIDTH,
      viewport.width - VIEWPORT_MARGIN * 2
    );
    const left = clamp(
      anchor.x - width / 2,
      VIEWPORT_MARGIN,
      viewport.width - VIEWPORT_MARGIN - width
    );

    const preferredTop =
      anchor.y > viewport.height * 0.6
        ? anchor.y - PANEL_ESTIMATED_HEIGHT - 28
        : anchor.y + 44;
    const top = clamp(
      preferredTop,
      VIEWPORT_MARGIN,
      viewport.height - VIEWPORT_MARGIN - PANEL_ESTIMATED_HEIGHT
    );

    return {
      width: `${width}px`,
      left: `${left}px`,
      top: `${top}px`,
      maxHeight: `${viewport.height - VIEWPORT_MARGIN * 2}px`,
    };
  }, [anchor, isMobile, viewport.height, viewport.width]);

  const bestMatch = lookupResult?.bestMatch ?? null;
  const alternatives = lookupResult?.alternatives ?? [];

  const showTrigger = Boolean(selectionText && anchor && !isPanelOpen);
  const showPanel = Boolean(anchor && isPanelOpen);

  if (!showTrigger && !showPanel) {
    return null;
  }

  return (
    <>
      {showTrigger && triggerStyle && (
        <Button
          ref={triggerRef}
          size="sm"
          className="fixed z-[120] h-8 rounded-full bg-blue-600 px-3 text-xs text-white shadow-lg hover:bg-blue-500"
          style={triggerStyle}
          data-no-text-highlight-assistant="true"
          onMouseDown={(event) => {
            event.preventDefault();
            suppressSelectionUpdateRef.current = true;
          }}
          onClick={handleExplain}
        >
          <BookOpenText className="mr-1 h-3.5 w-3.5" />
          Explain
        </Button>
      )}

      {showPanel && panelStyle && (
        <Card
          ref={panelRef}
          className="glass-card fixed z-[120] overflow-y-auto border-blue-300/40"
          style={panelStyle}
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

            {isLoading && (
              <div className="flex items-center gap-2 rounded-md border border-border/60 bg-muted/30 p-3 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" />
                Looking up dictionary entries...
              </div>
            )}

            {!isLoading && errorMessage && (
              <div className="rounded-md border border-border/60 bg-muted/30 p-3 text-sm text-muted-foreground">
                {errorMessage}
              </div>
            )}

            {!isLoading && !errorMessage && (
              <div className="space-y-3">
                {bestMatch && (
                  <section className="space-y-2 border-t border-border/60 pt-3">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">Best Match</Badge>
                      {bestMatch.isCommon && <Badge variant="outline">Common</Badge>}
                      {bestMatch.jlpt.slice(0, 1).map((level) => (
                        <Badge key={level} variant="outline">
                          {level.toUpperCase()}
                        </Badge>
                      ))}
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
                      {alternatives.slice(0, 3).map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          className="w-full rounded-md border border-border/60 bg-muted/20 p-2 text-left transition-colors hover:bg-muted/35"
                          data-no-text-highlight-assistant="true"
                          onClick={() => window.open(entry.url, "_blank", "noopener,noreferrer")}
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

            <div className="border-t border-border/60 pt-3">
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                data-no-text-highlight-assistant="true"
                onClick={() =>
                  window.open(
                    `https://jisho.org/search/${encodeURIComponent(selectionText)}`,
                    "_blank",
                    "noopener,noreferrer"
                  )
                }
              >
                <ExternalLink className="mr-2 h-3.5 w-3.5" />
                Open Full Jisho Search
              </Button>
              <p className="mt-2 text-center text-[11px] text-muted-foreground">
                Powered by Jisho.org
              </p>
            </div>
          </div>
        </Card>
      )}
    </>
  );
}

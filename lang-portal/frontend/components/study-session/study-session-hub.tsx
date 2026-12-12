"use client"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ChevronRight } from "lucide-react"
import { useIsMobile } from "@/hooks/use-mobile"
import { useCallback, useEffect, useRef } from 'react'
import { useSidebar } from "@/hooks/use-sidebar"
import { studyOptions, ENABLED_FEATURES } from "./constants"
import { createSwapy } from 'swapy'
import { useSortedStudyOptions, useStudyCardOrderStore } from '@/stores/study-card-order-store'
import { navigateWithTransition } from '@/lib/view-transitions'
import type { Swapy, SwapEvent } from '@/types/swapy'

/**
 * Study Session Hub
 *
 * A flat list of study modes separated by hairlines. Rows can be reordered
 * by drag on desktop; the order is persisted in the study card order store.
 */
export function StudySessionHub() {
  const router = useRouter()
  const isMobile = useIsMobile()
  const { setIsExpanded } = useSidebar()

  // Swapy refs for drag-and-drop reordering
  const containerRef = useRef<HTMLUListElement>(null)
  const swapyInstance = useRef<Swapy | null>(null)

  // Sorted by the user's preferred order
  const sortedStudyOptions = useSortedStudyOptions()

  // Prefetch study routes on the client only
  useEffect(() => {
    studyOptions.forEach(option => {
      router.prefetch(`/study/${option.type}`)
    })
  }, [router])

  // Swapy reordering. Disabled on mobile to avoid conflicts with scrolling.
  useEffect(() => {
    if (isMobile === true || isMobile === undefined) {
      return;
    }

    if (containerRef.current && sortedStudyOptions.length > 0) {
      const timer = setTimeout(() => {
        if (containerRef.current) {
          swapyInstance.current = createSwapy(containerRef.current, {
            animation: 'dynamic',
            swapMode: 'drop',
            dragAxis: 'y',
          });

          swapyInstance.current.onSwap((event: SwapEvent) => {
            const newOrder = event.newSlotItemMap.asArray.map((item) => item.item);
            const typeOrder = newOrder.map(itemId => itemId.replace('item-', ''));
            const { setCardOrder } = useStudyCardOrderStore.getState();
            setCardOrder(typeOrder);
          });
        }
      }, 100);

      return () => {
        clearTimeout(timer);
        if (swapyInstance.current) {
          swapyInstance.current.destroy();
        }
      };
    }
  }, [sortedStudyOptions, isMobile]);

  /**
   * Start a study session with view transitions
   */
  const startSession = useCallback(async (type: string, disabled?: boolean) => {
    try {
      setIsExpanded(false)

      if (disabled || !ENABLED_FEATURES.has(type)) {
        toast.error("Feature disabled during database migration")
        return
      }

      if (type === "words" || type === "kanji" || type === "grammar" || type === "reading" || type === "word-builder") {
        await navigateWithTransition(router, `/study/${type}`, {
          transitionName: 'page',
        })
        return
      }

      if (type === "chat") {
        const sessionId = `chat-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
        await navigateWithTransition(router, `/study/chat/${sessionId}`, {
          transitionName: 'page',
        })
        return
      }

      if (type === "agent") {
        const sessionId = `agent-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
        await navigateWithTransition(router, `/study/agent/${sessionId}`, {
          transitionName: 'page',
        })
        return
      }

      if (type === "drawing") {
        const sessionId = `drawing-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
        await navigateWithTransition(router, `/study/drawing/${sessionId}`, {
          transitionName: 'page',
        })
        return
      }

      if (type === "speech") {
        const sessionId = `speech-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
        await navigateWithTransition(router, `/study/speech/${sessionId}`, {
          transitionName: 'page',
        })
        return
      }

      if (type === "companion-study") {
        const sessionId = `companion-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
        await navigateWithTransition(router, `/study/companion-study/${sessionId}`, {
          transitionName: 'page',
        })
        return
      }

      toast.error("This feature is temporarily disabled due to database migration")
    } catch (error) {
      console.error('Failed to create session:', error)
      toast.error("Failed to start session")
    }
  }, [router, setIsExpanded])

  return (
    <ul
      ref={containerRef}
      className="divide-y divide-border"
    >
      {sortedStudyOptions.map((option) => {
        const enabled = ENABLED_FEATURES.has(option.type)
        return (
          <li key={option.type} data-swapy-slot={`slot-${option.type}`}>
            <div data-swapy-item={`item-${option.type}`} id={`study-card-${option.type}`}>
              <button
                type="button"
                onClick={() => startSession(option.type, !enabled)}
                aria-disabled={!enabled}
                className="group flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-disabled:opacity-50 sm:px-6"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center text-muted-foreground">
                  {option.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-foreground">{option.title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{option.description}</span>
                  {!enabled && (
                    <span className="mt-1 block text-xs text-muted-foreground">Temporarily disabled</span>
                  )}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

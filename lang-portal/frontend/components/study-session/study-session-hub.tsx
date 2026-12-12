"use client"

import { useEffect, useEffectEvent, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowDown, ArrowRight, ArrowUp, ArrowUpDown, Check, GripVertical } from "lucide-react"
import { toast } from "sonner"
import { createSwapy } from "swapy"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useIsMobile } from "@/hooks/use-mobile"
import { useSidebar } from "@/hooks/use-sidebar"
import { navigateWithTransition } from "@/lib/view-transitions"
import { useSortedStudyOptions, useStudyCardOrderStore } from "@/stores/study-card-order-store"
import type { StudyOption } from "./constants"

function studyPath({ type, sessionPrefix }: StudyOption) {
  if (!sessionPrefix) return `/study/${type}`

  const id = `${sessionPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
  return `/study/${type}/${id}`
}

export function StudySessionHub() {
  const router = useRouter()
  const isMobile = useIsMobile()
  const setIsExpanded = useSidebar((state) => state.setIsExpanded)
  const options = useSortedStudyOptions()
  const setCardOrder = useStudyCardOrderStore((state) => state.setCardOrder)
  const [editing, setEditing] = useState(false)
  const [announcement, setAnnouncement] = useState("")
  const listRef = useRef<HTMLOListElement>(null)

  function moveActivity(from: number, to: number) {
    // Saved orders may predate some activities. Move within the visible list.
    const order = options.map((option) => option.type)
    const [type] = order.splice(from, 1)
    order.splice(to, 0, type)
    setCardOrder(order)
    setAnnouncement(`${options[from].title} moved to position ${to + 1} of ${order.length}.`)
  }

  const moveOnDrop = useEffectEvent(moveActivity)

  useEffect(() => {
    if (!editing || isMobile !== false || !listRef.current) return

    const swapy = createSwapy(listRef.current, {
      animation: "none",
      swapMode: "drop",
      dragAxis: "y",
      autoScrollOnDrag: true,
    })
    swapy.onBeforeSwap(({ fromSlot, toSlot }) => {
      // Let React move the keyed rows so keyboard and drag ordering stay in sync.
      moveOnDrop(Number(fromSlot), Number(toSlot))
      return false
    })
    return () => swapy.destroy()
  }, [editing, isMobile])

  async function startSession(option: StudyOption) {
    setIsExpanded(false)
    try {
      await navigateWithTransition(router, studyPath(option), { transitionName: "page" })
    } catch {
      toast.error("Couldn’t open that activity. Please try again.")
    }
  }

  return (
    <Card className="glass-card divide-y overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between gap-3 bg-secondary/50 px-5 py-4 sm:px-8">
        <h2 className="text-lg font-semibold">Activities</h2>
        <Button
          type="button"
          size="sm"
          variant={editing ? "default" : "ghost"}
          className="rounded-full"
          aria-controls="study-activities"
          onClick={() => setEditing(!editing)}
        >
          {editing ? <Check aria-hidden="true" /> : <ArrowUpDown aria-hidden="true" />}
          {editing ? "Done" : "Reorder"}
        </Button>
      </div>

      {editing && (
        <div className="px-5 py-3 text-sm text-muted-foreground sm:px-8">
          <span className="hidden md:inline">Drag the handles or use the arrows to move activities.</span>
          <span className="md:hidden">Use the arrows to move activities.</span>
          <span className="sr-only" role="status">{announcement}</span>
        </div>
      )}

      <ol ref={listRef} id="study-activities" className="divide-y">
        {options.map((option, index) => (
          <li
            key={option.type}
            id={`study-card-${option.type}`}
            data-swapy-slot={editing ? index : undefined}
            className="transition-none hover:transform-none data-swapy-highlighted:bg-secondary"
          >
            {editing ? (
              <div
                data-swapy-item={option.type}
                className="flex items-center gap-3 px-4 py-3 hover:cursor-auto active:cursor-auto data-swapy-dragging:bg-card data-swapy-dragging:shadow-md sm:px-6"
              >
                <span
                  data-swapy-handle
                  aria-hidden="true"
                  className="hidden size-11 shrink-0 cursor-grab touch-none place-items-center text-muted-foreground active:cursor-grabbing md:grid"
                >
                  <GripVertical className="size-5" />
                </span>
                <span className="flex-1 font-medium">{option.title}</span>
                <div className="flex">
                  {[-1, 1].map((delta) => {
                    const target = index + delta
                    const canMove = target >= 0 && target < options.length
                    const Icon = delta === -1 ? ArrowUp : ArrowDown
                    return (
                      <Button
                        key={delta}
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-11 rounded-full aria-disabled:opacity-30"
                        aria-label={`Move ${option.title} ${delta === -1 ? "up" : "down"}`}
                        aria-disabled={!canMove}
                        onClick={(event) => {
                          if (!canMove) return
                          const button = event.currentTarget
                          moveActivity(index, target)
                          requestAnimationFrame(() => button.focus())
                        }}
                      >
                        <Icon aria-hidden="true" />
                      </Button>
                    )
                  })}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => startSession(option)}
                className="group flex w-full cursor-pointer items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-secondary/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:gap-8 sm:px-8 sm:py-5"
              >
                <span lang="ja" className="shrink-0 font-serif text-xl tracking-wider text-sea sm:text-2xl">
                  {option.japanese}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{option.title}</span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-muted-foreground">
                    {option.description}
                  </span>
                </span>
                {index === 0 ? (
                  <span className="flex shrink-0 items-center gap-2 rounded-full bg-primary p-2 text-sm font-medium text-primary-foreground sm:px-5 sm:py-2.5">
                    <span className="hidden sm:inline">Start</span>
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </span>
                ) : (
                  <ArrowRight aria-hidden="true" className="mx-1.5 size-5 shrink-0 text-sea motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
                )}
              </button>
            )}
          </li>
        ))}
      </ol>
    </Card>
  )
}

import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from "react"

type Point = { x: number; y: number }
const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max))

export function useFloatingWindow(open: boolean) {
  const panel = useRef<HTMLElement>(null)
  const position = useRef<Point | null>(null)
  const drag = useRef<(Point & { id: number }) | null>(null)

  function place(point: Point | null) {
    const box = panel.current
    const space = box?.parentElement
    if (!box || !space) return
    if (!point) {
      position.current = null
      box.style.removeProperty("left")
      box.style.removeProperty("top")
      return
    }
    const x = clamp(point.x, space.clientWidth - box.offsetWidth)
    const y = clamp(
      point.y,
      space.clientHeight - box.offsetHeight - (parseFloat(box.style.getPropertyValue("--keyboard")) || 0),
    )
    box.style.left = x + "px"
    box.style.top = y + "px"
    position.current = { x, y }
  }

  useLayoutEffect(() => {
    const box = panel.current
    const area = box?.parentElement
    if (!open || !area || !box) return
    const viewport = window.visualViewport
    function resize() {
      if (!area || !box) return
      const overlap = viewport
        ? Math.max(0, area.getBoundingClientRect().bottom - viewport.height - viewport.offsetTop)
        : 0
      box.style.setProperty("--keyboard", overlap + "px")
      place(position.current)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(area)
    observer.observe(box)
    viewport?.addEventListener("resize", resize)
    viewport?.addEventListener("scroll", resize)
    resize()
    return () => {
      observer.disconnect()
      viewport?.removeEventListener("resize", resize)
      viewport?.removeEventListener("scroll", resize)
      drag.current = null
    }
  }, [open])

  function start(event: PointerEvent<HTMLDivElement>) {
    const box = panel.current
    if (!box || !event.isPrimary || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      id: event.pointerId,
      x: event.clientX - box.offsetLeft,
      y: event.clientY - box.offsetTop,
    }
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return
    place({ x: event.clientX - drag.current.x, y: event.clientY - drag.current.y })
  }
  function key(event: KeyboardEvent<HTMLDivElement>) {
    const box = panel.current
    if (!box) return
    const step = event.shiftKey ? 80 : 20
    const delta: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    }
    if (event.key === "Home") place(null)
    else if (Object.hasOwn(delta, event.key))
      place({ x: box.offsetLeft + delta[event.key].x, y: box.offsetTop + delta[event.key].y })
    else return
    event.preventDefault()
  }
  return {
    panel,
    handle: {
      tabIndex: 0,
      role: "group",
      "aria-label": "Move Mochi window with arrow keys. Home resets its position.",
      onPointerDown: start,
      onPointerMove: move,
      onLostPointerCapture: () => {
        drag.current = null
      },
      onDoubleClick: () => place(null),
      onKeyDown: key,
    },
  }
}

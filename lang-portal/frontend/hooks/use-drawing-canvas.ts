"use client"

import { useRef, useState, type PointerEvent } from "react"

type Point = { x: number; y: number }
type Stroke = { erase: boolean; points: Point[] }

function position({ currentTarget: canvas, clientX, clientY }: PointerEvent<HTMLCanvasElement>) {
  const bounds = canvas.getBoundingClientRect()
  return {
    x: ((clientX - bounds.left) * canvas.width) / bounds.width,
    y: ((clientY - bounds.top) * canvas.height) / bounds.height,
  }
}

function segment(context: CanvasRenderingContext2D, from: Point, to: Point, erase: boolean) {
  context.globalCompositeOperation = erase ? "destination-out" : "source-over"
  context.lineWidth = erase ? 44 : 9
  context.strokeStyle = "#10213c"
  context.lineCap = "round"
  context.beginPath()
  context.moveTo(from.x, from.y)
  context.lineTo(to.x, to.y)
  context.stroke()
}

export function useDrawingCanvas(disabled: boolean, onEdit: () => void) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const paths = useRef<Stroke[]>([])
  const pointer = useRef<number | null>(null)
  const [drawing, setDrawing] = useState(false)
  const [erase, setErase] = useState(false)
  const [hasStrokes, setHasStrokes] = useState(false)

  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (disabled || event.button !== 0 || pointer.current !== null) return
    const context = event.currentTarget.getContext("2d")
    if (!context || (erase && !paths.current.length)) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pointer.current = event.pointerId
    const point = position(event)
    paths.current.push({ erase, points: [point] })
    segment(context, point, point, erase)
    onEdit()
    setHasStrokes(true)
    setDrawing(true)
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    if (pointer.current !== event.pointerId) return
    const path = paths.current.at(-1)
    const context = event.currentTarget.getContext("2d")
    if (!path || !context) return
    const point = position(event)
    segment(context, path.points[path.points.length - 1], point, path.erase)
    path.points.push(point)
  }

  function end(event: PointerEvent<HTMLCanvasElement>) {
    if (pointer.current !== event.pointerId) return
    pointer.current = null
    setDrawing(false)
  }

  function undo(clear = false) {
    const context = canvas.current?.getContext("2d")
    if (!context || disabled || drawing) return
    if (clear) paths.current = []
    else paths.current.pop()
    context.clearRect(0, 0, context.canvas.width, context.canvas.height)
    for (const { points, erase } of paths.current) {
      points.forEach((point, index) => segment(context, points[Math.max(0, index - 1)], point, erase))
    }
    setHasStrokes(paths.current.length > 0)
    if (!paths.current.length) setErase(false)
    onEdit()
  }

  function exportInk() {
    const source = canvas.current
    const context = source?.getContext("2d")
    if (!source || !context) throw new Error("Drawing unavailable")
    const { width, height } = source
    const pixels = context.getImageData(0, 0, width, height).data
    if (!pixels.some((channel, index) => index % 4 === 3 && channel > 128)) return null
    const output = document.createElement("canvas")
    output.width = width
    output.height = height
    const image = output.getContext("2d")
    if (!image) throw new Error("Image export unavailable")
    image.fillStyle = "white"
    image.fillRect(0, 0, width, height)
    image.drawImage(source, 0, 0)
    return output.toDataURL("image/png").split(",")[1]
  }

  return {
    props: {
      ref: canvas,
      onPointerDown: start,
      onPointerMove: move,
      onPointerUp: end,
      onPointerCancel: end,
      onLostPointerCapture: end,
    },
    hasStrokes,
    drawing,
    erase,
    setErase,
    undo,
    exportInk,
  }
}

import { useId, useRef, useState, type ReactNode } from "react"
import { Highlighter, Undo2 } from "lucide-react"
import * as z from "zod"
import { useStudyPreference } from "@/stores/study-preferences"

const ranges = z.array(z.tuple([z.int().nonnegative(), z.int().positive()])).max(100)
type SelectionRange = z.infer<typeof ranges>[number]

// Multiple questions can share a passage. Keep only a fingerprint and offsets on this device.
function passageKey(text: string) {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619)
  return "highlights-" + text.length + "-" + (hash >>> 0).toString(36)
}

function selectedRange(passage: HTMLElement | null): SelectionRange | undefined {
  const selection = window.getSelection()
  if (!passage || !selection?.rangeCount || selection.isCollapsed) return
  const range = selection.getRangeAt(0)
  if (!passage.contains(range.commonAncestorContainer)) return

  const offset = (node: Node, index: number) => {
    const prefix = document.createRange()
    prefix.selectNodeContents(passage)
    prefix.setEnd(node, index)
    const fragment = prefix.cloneContents()
    fragment.querySelectorAll("rt").forEach((rt) => rt.remove())
    for (const blank of fragment.querySelectorAll<HTMLElement>("[data-blank]")) {
      blank.textContent = blank.dataset.blank ?? ""
    }
    return fragment.textContent.length
  }
  return [offset(range.startContainer, range.startOffset), offset(range.endContainer, range.endOffset)]
}

export function usePassageHighlights(text: string) {
  const [saved, save] = useStudyPreference(passageKey(text), ranges, [])
  const [message, setMessage] = useState("")
  const [temporary, setTemporary] = useState(false)
  const [validSelection, setValidSelection] = useState(false)
  const passage = useRef<HTMLParagraphElement>(null)
  const editor = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const title = useId()
  const marks = saved.slice().sort(([a], [b]) => a - b)

  function paint(base = 0) {
    if (!marks.length) return
    return (value: string, offset: number) => {
      const from = base + offset
      const parts: ReactNode[] = []
      let cursor = 0
      for (const [start, end] of marks) {
        if (start >= from + value.length) break
        if (end <= from + cursor || end <= start) continue
        const left = Math.max(cursor, start - from)
        const right = Math.min(value.length, end - from)
        parts.push(value.slice(cursor, left))
        parts.push(
          <mark key={left} className="bg-[var(--sun)] text-[var(--ink)]">
            {value.slice(left, right)}
          </mark>,
        )
        cursor = right
      }
      return parts.length ? [...parts, value.slice(cursor)] : value
    }
  }

  function highlight(range?: SelectionRange) {
    if (!range || !text.slice(...range).trim()) {
      setValidSelection(false)
      editor.current?.showModal()
      field.current?.setSelectionRange(0, 0)
      field.current?.focus()
      return
    }
    editor.current?.close()
    window.getSelection()?.removeAllRanges()
    if (saved.length >= 100) {
      setMessage("Undo a highlight before adding more.")
      return
    }
    const persisted = save([...saved.filter(([start, end]) => start !== range[0] || end !== range[1]), range])
    setTemporary(!persisted)
    setMessage(persisted ? "Highlight saved on this device." : "Highlight available until reload.")
  }

  const controls = (
    <div className="flex flex-wrap items-center gap-x-4 text-sm">
      <button
        type="button"
        className="inline-flex min-h-11 items-center gap-2 font-medium text-primary hover:underline"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => highlight(selectedRange(passage.current))}
      >
        <Highlighter size={17} aria-hidden /> Highlight
      </button>
      {!!saved.length && (
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 text-primary hover:underline"
          onClick={() => {
            setTemporary(!save(saved.slice(0, -1)))
            setMessage("Last highlight removed.")
          }}
        >
          <Undo2 size={16} aria-hidden /> Undo highlight
        </button>
      )}
      <span role="status" className={temporary || saved.length >= 100 ? "text-muted-foreground" : "sr-only"}>
        {message}
      </span>
      <dialog
        ref={editor}
        aria-labelledby={title}
        className="m-auto w-[min(38rem,92vw)] space-y-3 border border-border bg-card p-4 text-base text-foreground backdrop:bg-black/50"
      >
        <h3 className="text-lg font-semibold" id={title}>
          Select text to highlight
        </h3>
        <p>Drag to select text or use Shift and the arrow keys. Highlights stay on this device.</p>
        <textarea
          aria-label="Passage text"
          lang="ja"
          ref={field}
          value={text}
          aria-readonly="true"
          inputMode="none"
          spellCheck={false}
          onBeforeInput={(event) => event.preventDefault()}
          onChange={() => setValidSelection(false)}
          onSelect={(event) => {
            const input = event.currentTarget
            setValidSelection(!!text.slice(input.selectionStart, input.selectionEnd).trim())
          }}
          className="block h-[min(14rem,35dvh)] w-full border border-input p-2 leading-loose"
        />
        <div className="flex flex-wrap items-center gap-x-5">
          <button
            type="button"
            className="action disabled:opacity-60"
            disabled={!validSelection}
            onClick={() => {
              const input = field.current
              if (input) highlight([input.selectionStart, input.selectionEnd])
            }}
          >
            Highlight selection
          </button>
          <button type="button" className="min-h-11 text-primary" onClick={() => editor.current?.close()}>
            Cancel
          </button>
        </div>
      </dialog>
    </div>
  )
  return { passage, paint, controls }
}

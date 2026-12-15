import { ArrowUp, Square } from "lucide-react"
import { useRef, type RefObject } from "react"
import { availableModels, type TutorModel } from "@/ai/config"
import styles from "./chat.module.css"

interface ChatInputProps {
  field: RefObject<HTMLTextAreaElement | null>
  value: string
  onChange: (value: string) => void
  onSend: () => void
  onStop: () => void
  busy: boolean
  disabled: boolean
  model: TutorModel
  onModelChange: (model: TutorModel) => void
}

export function ChatInput({
  field,
  value,
  onChange,
  onSend,
  onStop,
  busy,
  disabled,
  model,
  onModelChange,
}: ChatInputProps) {
  const composing = useRef(false)
  return (
    <form
      className={`${styles.rail} shrink-0 border-t bg-card`}
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy && !disabled && value.trim()) onSend()
      }}
    >
      <div className={`${styles.column} pt-3 pb-1 sm:pt-4`}>
        <div className="flex items-end gap-2 border border-input bg-background p-2 focus-within:border-primary focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
          <textarea
            ref={field}
            aria-label="Message the tutor"
            placeholder="Ask in Japanese or English…"
            rows={2}
            value={value}
            disabled={disabled}
            className="min-h-12 min-w-0 flex-1 resize-none px-1 text-base leading-6 outline-none placeholder:text-muted-foreground"
            onChange={(event) => onChange(event.target.value)}
            onCompositionStart={() => {
              composing.current = true
            }}
            onCompositionEnd={() => {
              composing.current = false
            }}
            onKeyDown={(event) => {
              if (
                event.key !== "Enter" ||
                event.shiftKey ||
                composing.current ||
                event.nativeEvent.isComposing ||
                event.nativeEvent.keyCode === 229
              )
                return
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }}
          />
          {busy ? (
            <button
              type="button"
              aria-label="Stop response"
              title="Stop response"
              onClick={onStop}
              className="grid size-11 shrink-0 place-items-center bg-foreground text-background hover:bg-destructive hover:text-destructive-foreground"
            >
              <Square aria-hidden className="size-4 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send message"
              title="Send message"
              disabled={!value.trim() || disabled}
              className="grid size-11 shrink-0 place-items-center bg-primary text-primary-foreground hover:opacity-90 disabled:bg-muted disabled:text-muted-foreground"
            >
              <ArrowUp className="size-6" aria-hidden />
            </button>
          )}
        </div>
        <div className="flex min-h-11 items-center justify-between gap-2 text-sm text-muted-foreground">
          <label className="flex min-w-0 items-center gap-1">
            Response style
            <select
              className="min-h-11 min-w-0 truncate bg-card font-medium text-foreground"
              value={model}
              disabled={disabled || busy}
              onChange={(event) => onModelChange(event.target.value as TutorModel)}
            >
              {availableModels.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <span className="hidden sm:inline">Shift + Enter for a new line</span>
        </div>
      </div>
    </form>
  )
}

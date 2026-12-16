import { useEffect, useRef, useState, type ReactNode } from "react"
import { Mic, Square } from "lucide-react"
import { AudioPlayer } from "@/components/vocabulary/audio-player"
import styles from "@/components/vocabulary/library.module.css"
import type { GrammarExample } from "@/hooks/api/useGrammar"

function ShadowRecording() {
  const [phase, setPhase] = useState<"idle" | "opening" | "recording">("idle")
  const [url, setUrl] = useState("")
  const [error, setError] = useState("")
  const current = useRef<AbortController | null>(null)
  const stop = useRef<() => void>(undefined)

  useEffect(() => () => current.current?.abort(), [])

  async function record() {
    current.current?.abort()
    const request = new AbortController()
    current.current = request
    const signal = request.signal
    setError("")
    setUrl("")
    setPhase("opening")
    try {
      if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) {
        throw new Error("unsupported")
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const release = () => stream.getTracks().forEach((track) => track.stop())
      if (signal.aborted) {
        release()
        return
      }
      signal.addEventListener("abort", release)
      const recorder = new MediaRecorder(stream)
      const chunks: Blob[] = []
      recorder.ondataavailable = (event) => chunks.push(event.data)
      recorder.onerror = () => {
        if (signal.aborted) return
        request.abort()
        setPhase("idle")
        setError("Recording stopped unexpectedly. Try again.")
      }
      recorder.onstop = () => {
        release()
        clearTimeout(timer)
        if (signal.aborted) return
        setPhase("idle")
        const blob = new Blob(chunks, { type: recorder.mimeType })
        if (!blob.size) {
          setError("No audio captured. Try again.")
          return
        }
        const recording = URL.createObjectURL(blob)
        signal.addEventListener("abort", () => URL.revokeObjectURL(recording))
        setUrl(recording)
      }
      recorder.start()
      stop.current = () => {
        if (recorder.state === "recording") recorder.stop()
      }
      const timer = setTimeout(stop.current, 30_000)
      signal.addEventListener("abort", () => clearTimeout(timer))
      setPhase("recording")
    } catch {
      if (signal.aborted) return
      request.abort()
      setError("Couldn’t start recording. Check browser support and microphone permissions.")
      setPhase("idle")
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        Optional recording stays on this device for this sentence. Up to 30 seconds.
      </p>
      {phase === "recording" ? (
        <button type="button" className={styles.action} onClick={() => stop.current?.()}>
          <Square size={16} fill="currentColor" aria-hidden /> Stop recording
        </button>
      ) : (
        <button type="button" className={styles.action} onClick={record} disabled={phase === "opening"}>
          <Mic size={18} aria-hidden />
          {phase === "opening" ? "Waiting for microphone…" : url ? "Record again" : "Record my voice"}
        </button>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {url && <audio src={url} controls aria-label="Play your recording" className="w-full max-w-md" />}
    </div>
  )
}

function spelling(text: string) {
  return text.normalize("NFKC").replace(/[\s\p{P}]/gu, "")
}

function Sentence({
  example,
  shadow,
  children,
}: {
  example: GrammarExample
  shadow: boolean
  children: ReactNode
}) {
  const [answer, setAnswer] = useState("")
  const [shown, setShown] = useState(shadow)
  return (
    <>
      <div className="flex items-center gap-3">
        <AudioPlayer text={example.japanese} className="bg-secondary" />
        <p>
          {shadow
            ? "Listen once, then replay and speak just behind the voice. Match the rhythm and pauses."
            : "Listen and type the sentence in Japanese. Spaces and punctuation are ignored."}
        </p>
      </div>
      {!shadow && (
        <label className="block font-medium">
          What did you hear?
          <textarea
            lang="ja"
            rows={2}
            className="mt-1 block w-full resize-y rounded-sm border border-input bg-card p-2 text-lg"
            value={answer}
            onChange={(event) => {
              setShown(false)
              setAnswer(event.target.value)
            }}
          />
        </label>
      )}
      <button type="button" className={styles.action} aria-expanded={shown} onClick={() => setShown(!shown)}>
        {shown ? "Hide sentence" : !shadow && spelling(answer) ? "Check spelling" : "Show sentence"}
      </button>
      <div role="status">
        {shown && (
          <>
            {!shadow && spelling(answer) && (
              <strong>
                {spelling(answer) === spelling(example.japanese)
                  ? "Your spelling matches."
                  : "The spelling differs. Compare your answer with the example."}
              </strong>
            )}
            {children}
          </>
        )}
      </div>
      {shadow && <ShadowRecording />}
    </>
  )
}

export function SentencePractice({
  examples,
  shadow,
  renderExample,
}: {
  examples: GrammarExample[]
  shadow: boolean
  renderExample: (example: GrammarExample) => ReactNode
}) {
  const [index, setIndex] = useState(0)
  const example = examples[index] ?? examples[0]
  return (
    <div className="min-w-0 space-y-3">
      <p className={styles.kicker} aria-live="polite">
        Sentence {index + 1} of {examples.length}
      </p>
      <Sentence key={example.id} example={example} shadow={shadow}>
        {renderExample(example)}
      </Sentence>
      {examples.length > 1 && (
        <div className="flex flex-wrap justify-between gap-2 border-t border-border">
          <button
            type="button"
            className={styles.action}
            disabled={!index}
            onClick={() => setIndex(index - 1)}
          >
            Previous sentence
          </button>
          <button
            type="button"
            className={styles.action}
            onClick={() => setIndex((index + 1) % examples.length)}
          >
            {index + 1 === examples.length ? "Start over" : "Next sentence"}
          </button>
        </div>
      )}
    </div>
  )
}

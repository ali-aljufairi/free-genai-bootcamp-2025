import { useId, useLayoutEffect, useRef, type Ref } from "react"
import { ReadingText } from "@/components/study/furigana"
import { usePassageHighlights } from "./passage-highlights"

const blanks = /[[［]\s*([0-9０-９]+)\s*[\]］]/gu

export function PassageQuestion({
  text,
  stem,
  title,
  position,
}: {
  text: string
  stem: string
  title: Ref<HTMLHeadingElement>
  position?: { current: number; total: number }
}) {
  const id = useId()
  const { passage, paint, controls } = usePassageHighlights(text)
  const scroller = useRef<HTMLDivElement>(null)
  const marker = useRef<HTMLElement>(null)
  // Issued question text identifies the blank, independent of its position in the session.
  const numbers = new Set(Array.from(stem.normalize("NFKC").matchAll(blanks), (match) => match[1]))
  const matching = Array.from(text.matchAll(blanks)).filter((match) =>
    numbers.has(match[1].normalize("NFKC")),
  )
  const target = matching.length === 1 ? matching[0] : undefined
  const number = target?.[1].normalize("NFKC")

  function showTarget(focus = false) {
    const passage = scroller.current
    const blank = marker.current
    if (!passage || !blank) return
    const offset = blank.getBoundingClientRect().top - passage.getBoundingClientRect().top
    passage.scrollTop += offset - passage.clientHeight / 3
    if (focus) blank.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    if (window.matchMedia("(width < 1024px)").matches) showTarget()
  }, [text, stem])

  return (
    <>
      <div className="min-w-0 space-y-2 lg:col-start-2 lg:row-start-1">
        {position && (
          <p className="text-sm font-medium text-muted-foreground">
            Passage question {position.current} of {position.total}
          </p>
        )}
        {target && (
          <div className="flex flex-wrap items-center gap-x-4 text-sm">
            <strong>Answer blank [{number}]</strong>
            <a
              href={`#${id}`}
              className="inline-flex min-h-11 items-center text-primary underline underline-offset-4"
              onClick={(event) => {
                event.preventDefault()
                showTarget(true)
              }}
            >
              Show in passage
            </a>
          </div>
        )}
        <h2
          ref={title}
          tabIndex={-1}
          className="text-xl leading-relaxed font-semibold wrap-anywhere whitespace-pre-line outline-none sm:text-2xl"
          lang="ja"
        >
          {target && stem.normalize("NFKC").replace(/\s/g, "") === `[${number}]` ? (
            <span className="sr-only" lang="en">
              Answer blank [{number}]
            </span>
          ) : (
            <ReadingText text={stem} />
          )}
        </h2>
      </div>
      <div className="min-w-0 lg:sticky lg:top-4 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start">
        {controls}
        <div
          ref={scroller}
          role="region"
          aria-label="Passage"
          tabIndex={0}
          className="max-h-[min(10rem,24dvh)] min-w-0 overflow-auto overscroll-contain border border-border px-3 py-2 lg:max-h-[max(14rem,calc(100dvh-21rem))] lg:px-5 lg:py-3"
        >
          <p ref={passage} className="leading-[2] wrap-anywhere whitespace-pre-line sm:text-lg" lang="ja">
            {target ? (
              <>
                <ReadingText text={text.slice(0, target.index)} renderText={paint()} />
                <mark
                  id={id}
                  ref={marker}
                  data-blank={target[0]}
                  tabIndex={-1}
                  className="inline-block border-2 border-primary bg-background px-1 leading-normal font-semibold text-foreground"
                >
                  <span className="sr-only" lang="en">
                    Target blank{" "}
                  </span>
                  [{number}]
                </mark>
                <ReadingText
                  text={text.slice(target.index + target[0].length)}
                  renderText={paint(target.index + target[0].length)}
                />
              </>
            ) : (
              <ReadingText text={text} renderText={paint()} />
            )}
          </p>
        </div>
      </div>
    </>
  )
}

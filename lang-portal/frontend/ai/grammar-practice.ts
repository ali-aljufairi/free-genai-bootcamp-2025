import type { TextStreamPart, ToolSet } from "ai"

const marker = "【練習】"

function exercise(line: string) {
  const match =
    /^([ぁ-んァ-ヶ一-龯々ー、。「」！？]*)〔([ぁ-んァ-ヶ一-龯々ー]{1,20})〕([ぁ-んァ-ヶ一-龯々ー、。「」！？]*[。！？])$/.exec(
      line,
    )
  if (!match) return ""
  const [, before, answer, after] = match
  if (!/[ぁ-んァ-ヶ一-龯]/.test(before + after)) return ""
  if (/^[はがをにでへもと]$/.test(answer) && (!before || before.endsWith(answer) || after.startsWith(answer)))
    return ""
  return (
    "\n\n### Practice\n\nFill in the blank.\n\n" +
    before +
    "＿＿＿" +
    after +
    "\n\n**One possible answer**\n\n" +
    before +
    "**" +
    answer +
    "**" +
    after
  )
}

type Part = TextStreamPart<ToolSet>

export function grammarPractice() {
  const pending = new Map<string, string>()
  return new TransformStream<Part, Part>({
    transform(part, controller) {
      if (part.type === "text-delta") {
        const text = (pending.get(part.id) ?? "") + part.text
        const start = text.indexOf(marker)
        const end = start >= 0 ? start : Math.max(0, text.length - marker.length + 1)
        if (end) controller.enqueue({ ...part, text: text.slice(0, end) })
        pending.set(part.id, text.length - end > 512 ? marker + "!" : text.slice(end))
        return
      }
      if (part.type === "text-end") {
        const tail = pending.get(part.id) ?? ""
        pending.delete(part.id)
        const text = tail.startsWith(marker) ? exercise(tail.slice(marker.length).trim()) : tail
        if (text) controller.enqueue({ type: "text-delta", id: part.id, text })
      }
      controller.enqueue(part)
    },
  })
}

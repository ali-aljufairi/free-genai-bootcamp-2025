export function formatVerbGloss(english: string): string {
  const glosses: string[] = []
  let depth = 0
  let start = 0
  // Commas inside usage notes belong to the same sense.
  for (let index = 0; index < english.length; index++) {
    const mark = english[index]
    if (mark === "(" || mark === "[") depth++
    else if (mark === ")" || mark === "]") depth = Math.max(0, depth - 1)
    else if (mark === "," && depth === 0) {
      glosses.push(english.slice(start, index).trim())
      start = index + 1
    }
  }
  glosses.push(english.slice(start).trim())

  const formatted: string[] = []
  for (const gloss of glosses) {
    const previous = formatted.at(-1)
    if (gloss && previous === `to ${gloss}`) continue
    if (previous && gloss === `to ${previous}`) formatted[formatted.length - 1] = gloss
    else formatted.push(gloss)
  }
  return formatted.length === glosses.length ? english : formatted.join(", ")
}

import type { Preferences } from "./preferences"
import type { Subject } from "./session"

export function reviewDefaults(subject: Subject, saved: Preferences): Preferences {
  const words = subject === "words"
  return {
    ...saved,
    useSRS: true,
    questionType: "all",
    automaticReview: words || subject === "kanji",
    course: null,
    unit: null,
    group: null,
    parts: [],
    otherLevels: [],
    show: words ? [true, true, false, false, false] : [true, false, false, false],
    ask: words ? [false, false, false, true, false] : [false, false, false, true],
  }
}

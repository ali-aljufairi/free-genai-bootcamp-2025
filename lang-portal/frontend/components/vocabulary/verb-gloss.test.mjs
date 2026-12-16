import assert from "node:assert/strict"
import { test } from "node:test"
import { formatVerbGloss } from "./verb-gloss.ts"

for (const [word, gloss, expected] of [
  [
    "食べる",
    "to eat, eat, to live on, live on, to live off, live off, to subsist on, subsist on",
    "to eat, to live on, to live off, to subsist on",
  ],
  ["諦める", "to give up, give up, to abandon, abandon", "to give up, to abandon"],
  [
    "越す",
    "cross over, to cross over, to go across, go across, to exceed, to move house",
    "to cross over, to go across, to exceed, to move house",
  ],
  [
    "modifiers and context",
    "to eat slowly, eat, to live on (food, income), live on, to cross (a border), cross (a street)",
    "to eat slowly, eat, to live on (food, income), live on, to cross (a border), cross (a street)",
  ],
  [
    "commas inside notes and nonadjacent glosses",
    "to eat (compare to eat, eat, and to dine), to eat, to consume, eat",
    "to eat (compare to eat, eat, and to dine), to eat, to consume, eat",
  ],
]) {
  test("Vocabulary verb gloss · " + word, () => {
    assert.equal(formatVerbGloss(gloss), expected)
  })
}

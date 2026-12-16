import { test } from "node:test"
import assert from "node:assert/strict"
import { formatStructure } from "../components/grammar/structure.ts"
import { begin } from "../components/study/practice/session.ts"

test("grammar patterns preserve inline annotations and separate notes", () => {
  const text =
    "Giver(*)は(1) + Object(*)をあげるRecipient(*)にあげる (*) Giver, Recipient and Object are Nouns (1) が"
  assert.equal(formatStructure(text).split("\n").length, 4)
  assert.equal(formatStructure("Noun + へ"), "Noun + へ")
})
test("feedback separates translation, source choices and rationale", async () => {
  const item = {
    id: 1,
    question_text: "空",
    answers: ["a", "b"],
    correct_index: 0,
    explanation: "<i>Translation</i><div>1. a</div><div>2. b</div>###<p>■Explanation</p>Text (i)",
  }
  const api = { grammar: { start: async () => ({ id: 1, questions: [item] }) } }
  const run = await begin(api, { subject: "grammar", settings: {} })
  assert.equal(run.prompts[0].explanation, "Translation\n1. a\n2. b\nExplanation\nText")
})

import assert from "node:assert/strict"
import test from "node:test"
import { grammarPractice } from "../ai/grammar-practice.ts"
import { tableBreaks } from "../components/ui/table-breaks.ts"

async function stream(text) {
  const transform = grammarPractice()
  const writer = transform.writable.getWriter()
  const output = Array.fromAsync(transform.readable)
  for (const token of text) await writer.write({ type: "text-delta", id: "example", text: token })
  await writer.write({ type: "text-end", id: "example" })
  await writer.close()
  return (await output).map((part) => part.text ?? "").join("")
}

test("a split marker yields one practice and self-check from the same sentence", async () => {
  const output = await stream("A sample.\n【練習】田中さんは日本語〔が〕上手です。")
  assert.match(output, /田中さんは日本語＿＿＿上手です。/)
  assert.match(output, /田中さんは日本語\*\*が\*\*上手です。/)
  assert.doesNotMatch(output, /【練習】/)
})

test("malformed or conflicting exercises leave the explanation intact", async () => {
  for (const line of [
    "日本語〔が〕が上手です。",
    "日本語〔が〕上手です。\n彼が上手です。",
    "〔は〕",
    "ここ〔に〕猫〔が〕います。",
    "日本語＿＿が上手です。",
  ]) {
    assert.equal(await stream("Example.【練習】" + line), "Example.")
  }
  assert.equal(await stream("No exercise."), "No exercise.")
})

test("only plain HTML breaks inside table cells are promoted", () => {
  const html = (value) => ({ type: "html", value })
  const nodes = [
    html("<br>"),
    html("<BR />"),
    html("<br/>"),
    html("<br onclick='x'>"),
    html("<img>"),
    { type: "inlineCode", value: "<br>" },
  ]
  const outside = html("<br>")
  const root = { type: "root", children: [outside, { type: "tableCell", children: nodes }] }
  tableBreaks()(root, {})
  assert.deepEqual(
    nodes.map((node) => node.type),
    ["break", "break", "break", "html", "html", "inlineCode"],
  )
  assert.equal(root.children[0].type, "html")
})

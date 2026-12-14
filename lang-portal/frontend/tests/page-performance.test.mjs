import assert from "node:assert/strict"
import test from "node:test"
import { pageTimings, pageLabel } from "../lib/page-performance.ts"

test("performance labels never expose unknown paths, query values, or learner IDs", () => {
  assert.equal(pageLabel("/dashboard/learning"), "/dashboard/learning")
  assert.equal(pageLabel("/study/chat/session-private"), "/study/chat/[id]")
  assert.equal(pageLabel("/grammar/42"), "/grammar/[id]")
  assert.equal(pageLabel("/learn/jlpt-n1"), "/learn/[course]")
  assert.equal(pageLabel("/sign-in/factor-one"), "/auth")
  for (const path of [
    "/study/unlisted/private",
    "/groups?name=private",
    "/learner/private",
    "/settings/private",
  ]) {
    assert.equal(pageLabel(path), "/other")
  }
})

test("count one foreground sample per visit and ignore stale or cancelled transitions", () => {
  const timing = pageTimings()
  timing.start("/learn", 0, "pageload")
  assert.deepEqual(timing.finish("/learn", 600), {
    ms: 600,
    attributes: { kind: "pageload", page: "/learn", over_budget: false },
  })
  assert.equal(timing.finish("/learn", 700), undefined)
  timing.start("/dashboard", 700, "navigation")
  timing.start("/study/agent/private", 710, "navigation")
  assert.equal(timing.finish("/dashboard", 760), undefined)
  assert.deepEqual(timing.finish("/study/agent/private", 1311), {
    ms: 601,
    attributes: { kind: "navigation", page: "/study/agent/[id]", over_budget: true },
  })
  timing.start("/pricing", 1570, "navigation")
  timing.cancel()
  assert.equal(timing.finish("/pricing", 1680), undefined)
})

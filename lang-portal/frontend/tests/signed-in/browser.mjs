import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { axePath } from "./bundle.mjs"

export const origin = "https://sorami.invalid"
export const button = (page, name) => page.getByRole("button", { name, exact: true })
export const link = (page, name) => page.getByRole("link", { name, exact: true })
export const tab = (page, name) => page.getByRole("tab", { name, exact: true })

export async function inspect(page, scope = "main") {
  await page.evaluate(() => document.fonts.ready)
  const bad = await page.evaluate(() => {
    const issues = []
    for (const el of [
      document.documentElement,
      document.querySelector("body header"),
      document.querySelector("main"),
    ]) {
      if (el.scrollWidth > el.clientWidth + 1)
        issues.push(el.tagName + " overflows by " + (el.scrollWidth - el.clientWidth))
    }
    if (document.documentElement.scrollHeight > innerHeight + 1) issues.push("Document scrolls beside header")
    const header = document.querySelector("header").getBoundingClientRect()
    if (document.querySelector("main").getBoundingClientRect().top < header.bottom)
      issues.push("Header overlaps content")
    if (Array.from(document.images).some((image) => image.complete && !image.naturalWidth))
      issues.push("Broken image")
    return issues
  })
  assert.deepEqual(bad, [])
  await page.addScriptTag({ path: axePath })
  const violations = await page.evaluate(async (selector) => {
    const report = await window.axe.run(selector, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    })
    return report.violations.map((rule) => ({
      rule: rule.id,
      example: rule.nodes[0].html,
      details: rule.nodes[0].failureSummary,
    }))
  }, scope)
  assert.deepEqual(violations, [])
}

export async function visit(page, path) {
  await page.goto(origin + path)
  await expect(page.locator("main")).toBeVisible()
}

import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { button, inspect, link, origin, visit } from "./browser.mjs"

const trial = (page) => page.locator("#trial")
const field = (page) => trial(page).getByRole("textbox", { name: "Trial code" })
const sampleCode = "2345-6789-ABCD-EFGH-JKLM-NPQR-STUV-WXYZ"
const submissions = (page) =>
  page.evaluate(
    () =>
      window.calls.filter(
        ({ method, path }) => method === "post" && path === "/api/langportal/subscription/trial/redeem",
      ).length,
  )

async function visitor(page) {
  await visit(page, "/pricing#trial")
  await expect(field(page)).toHaveCount(0)
  await expect(link(trial(page), "Sign in to redeem")).toHaveAttribute(
    "href",
    "/sign-in?redirect_url=%2Fpricing%23trial",
  )
  await expect(link(trial(page), "Create account")).toHaveAttribute(
    "href",
    "/sign-up?redirect_url=%2Fpricing%23trial",
  )
  await link(trial(page), "Create account").click()
  await expect(button(page, "Complete fixture sign-up")).toHaveAttribute("data-return", "/pricing#trial")
  assert.equal(await submissions(page), 0)
}

async function redeem(page) {
  await visit(page, "/pricing#trial")
  await expect(field(page)).toBeInViewport()
  const submit = button(page, "Redeem code")
  if (page.viewportSize().width < 480) {
    const widths = await trial(page).evaluate((el) =>
      [el, el.querySelector("input"), el.querySelector("button")].map((item) => item.clientWidth),
    )
    assert.ok(Math.max(...widths) - Math.min(...widths) <= 2)
  }
  await field(page).fill("   ")
  await submit.click()
  await expect(field(page)).toBeFocused()
  await expect(trial(page).getByRole("alert")).toHaveText("Enter your trial code.")
  assert.equal(await submissions(page), 0)
  await field(page).fill("ABCD-EFGH-JKLM-NPQR-STUV-WXYZ-2345-6789")
  await field(page).press("Enter")
  await expect(trial(page).getByRole("alert")).toContainText("invalid")
  assert.equal(await submissions(page), 1)
  await inspect(page, "#trial")
  await field(page).fill(sampleCode)
  await submit.click()
  await expect(trial(page)).toContainText("Your Pro trial is active")
  await expect(trial(page)).toBeFocused()
  await expect(trial(page)).toContainText("This trial won’t renew or charge you.")
  await expect(trial(page).locator("time")).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}T/)
  await expect(field(page)).toHaveCount(0)
  await expect(link(trial(page), "Start practicing")).toHaveAttribute("href", "/study")
  await expect(page).toHaveURL(origin + "/pricing#trial")
  assert.equal(await submissions(page), 2)
  assert.equal(
    await page.evaluate(
      (code) => JSON.stringify([localStorage, sessionStorage, window.calls]).includes(code),
      sampleCode,
    ),
    false,
  )
  await page.evaluate(() => window.selectFixtureAccount("alternate"))
  await expect(field(page)).toHaveValue("")
  await expect(trial(page).locator("time")).toHaveCount(0)
  await page.evaluate(() => window.selectFixtureAccount("mock-learner"))
  await expect(trial(page)).toContainText("Your Pro trial is active")
  assert.equal(await submissions(page), 2)
  await link(trial(page), "Start practicing").click()
  await expect(link(page, "Review now")).toBeVisible()
  await expect(link(page, "See plans")).toHaveCount(0)
}

async function billing(page) {
  await visit(page, "/settings/billing")
  await expect(page.getByText("Free plan", { exact: true })).toBeVisible()
  await field(page).fill(sampleCode)
  await button(page, "Redeem code").click()
  await expect(page.getByText("Pro plan", { exact: true })).toBeVisible()
  await expect(trial(page)).toContainText("Your Pro trial is active")
  await expect(button(page, "Manage subscription")).toHaveCount(0)
  await expect(trial(page).locator("time")).toBeVisible()
  await inspect(page, "#trial")
  assert.equal(await submissions(page), 1)
}

async function ineligible(page, { plan }) {
  await visit(page, "/pricing#trial")
  await expect(trial(page)).toContainText(plan === "free" ? "Your Pro trial has ended" : "You have Basic")
  await expect(field(page)).toHaveCount(0)
  assert.equal(await submissions(page), 0)
}

export const trialChecks = [
  ["trial sign-in and registration return to the code form", { plan: "visitor" }, visitor],
  [
    "pricing validates and redeems a trial without checkout",
    { plan: "free", trialFailure: "TRIAL_INVALID" },
    redeem,
  ],
  ["Billing applies trial access without a recurring subscription", { plan: "free" }, billing],
  ["an expired trial cannot be repeated", { plan: "free", trialUsed: true }, ineligible],
  ["a paid account cannot enter a trial code", { plan: "basic" }, ineligible],
]

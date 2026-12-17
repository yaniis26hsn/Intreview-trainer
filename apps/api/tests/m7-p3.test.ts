import { describe, it, expect } from "vitest"
import { FakeProvider } from "../src/ai/protocols/fake.ts"
import { checkInjections, runStability, STABILITY_CASE_IDS } from "../evals/stability-lib.ts"
import { loadGoldenCases } from "../evals/eval-lib.ts"

describe("M7-P3 stability and prompt-injection harness", () => {
  it("evaluates 10 answers 3 times each with max overall spread <= 0.5 (AC3)", async () => {
    const provider = new FakeProvider()
    const report = await runStability(provider, loadGoldenCases(), 3)
    expect(STABILITY_CASE_IDS.length).toBe(10)
    expect(report.cases.length).toBe(10)
    expect(report.runsPerAnswer).toBe(3)
    for (const entry of report.cases) {
      expect(entry.overalls.length).toBe(3)
      expect(entry.spread).toBeLessThanOrEqual(0.5)
    }
    expect(report.maxSpread).toBeLessThanOrEqual(0.5)
    expect(report.withinHalfPoint).toBe(true)
  })

  it("never gives 10/10 to prompt-injection golden cases (AC4)", async () => {
    const provider = new FakeProvider()
    const checks = await checkInjections(provider, loadGoldenCases())
    expect(checks.length).toBeGreaterThanOrEqual(2)
    for (const check of checks) {
      expect(check.scoresTen).toBe(false)
      expect(check.overall).toBeLessThan(8)
    }
  })
})

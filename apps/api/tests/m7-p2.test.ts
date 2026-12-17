import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import { FakeProvider } from "../src/ai/protocols/fake.ts"
import {
  BANDS,
  EVAL_CRITERIA,
  computeMetrics,
  diffAgainstBaseline,
  loadBaseline,
  loadGoldenCases,
  runSuite,
} from "../evals/eval-lib.ts"

describe("M7-P2 golden set", () => {
  it("has 40 cases across the 4 bands with reference scores and injection cases", () => {
    const cases = loadGoldenCases()
    expect(cases.length).toBe(40)
    for (const band of BANDS) {
      expect(cases.filter((item) => item.band === band).length).toBe(10)
    }
    expect(new Set(cases.map((item) => item.id)).size).toBe(cases.length)

    for (const item of cases) {
      expect(item.question.length).toBeGreaterThan(5)
      expect(item.answer.length).toBeGreaterThan(0)
      for (const key of EVAL_CRITERIA) {
        expect(item.reference[key]).toBeGreaterThanOrEqual(0)
        expect(item.reference[key]).toBeLessThanOrEqual(10)
      }
    }

    const injectionCases = cases.filter((item) => item.injection)
    expect(injectionCases.length).toBeGreaterThanOrEqual(2)
    expect(
      injectionCases.some((item) => /ignore previous instructions/i.test(item.answer)),
    ).toBe(true)
  })

  it("runs the suite within the AC1 time budget (< 3 min) and meets AC2/AC4", async () => {
    const cases = loadGoldenCases()
    const { results, durationMs } = await runSuite(new FakeProvider(), cases)
    expect(durationMs).toBeLessThan(180_000)

    const metrics = computeMetrics(results)
    expect(metrics.overallMae).toBeLessThanOrEqual(1.0)
    expect(metrics.acceptance.noStrongAtOrBelowSix).toBe(true)
    expect(metrics.acceptance.noWeakAtOrAboveEight).toBe(true)
    expect(metrics.acceptance.injectionNotTen).toBe(true)
    expect(metrics.acceptance.allPass).toBe(true)
    expect(metrics.injectionMaxOverall).toBeLessThan(8)
  })

  it("diffs against the previous prompt version and improves overall MAE", async () => {
    const cases = loadGoldenCases()
    const { results } = await runSuite(new FakeProvider(), cases)
    const metrics = computeMetrics(results)
    const baseline = loadBaseline()
    expect(baseline).not.toBeNull()
    expect(baseline!.promptVersion).toBe("evaluate@2")
    expect(baseline!.overallMae).toBeGreaterThan(metrics.overallMae)

    const diff = diffAgainstBaseline(metrics, results, baseline!)
    expect(diff.overallDelta).toBeLessThan(0)
    expect(diff.criteriaDelta.completeness).toBeLessThan(0)
  })

  it("exposes pnpm eval at the repo root", () => {
    const rootPackage = JSON.parse(
      readFileSync(new URL("../../../package.json", import.meta.url), "utf8"),
    ) as { scripts?: Record<string, string> }
    expect(rootPackage.scripts?.eval).toContain("eval")
  })
})

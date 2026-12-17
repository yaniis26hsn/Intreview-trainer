import type { InterviewAi } from "../src/ai/provider.ts"
import { evaluateCase, loadGoldenCases, type CaseResult, type GoldenCase } from "./eval-lib.ts"

/** One answer per band plus overlapping bands, 10 total (AC3). */
export const STABILITY_CASE_IDS = [
  "strong-01",
  "strong-02",
  "strong-05",
  "strong-07",
  "mediocre-01",
  "mediocre-06",
  "weak-01",
  "weak-06",
  "path-01",
  "path-02",
]

export interface StabilityCaseResult {
  id: string
  band: string
  overalls: number[]
  spread: number
}

export interface StabilityReport {
  runsPerAnswer: number
  cases: StabilityCaseResult[]
  maxSpread: number
  withinHalfPoint: boolean
}

const round2 = (value: number): number => Math.round(value * 100) / 100

export async function runStability(
  provider: InterviewAi,
  cases: GoldenCase[] = loadGoldenCases(),
  runsPerAnswer = 3,
): Promise<StabilityReport> {
  const results: StabilityCaseResult[] = []
  for (const id of STABILITY_CASE_IDS) {
    const item = cases.find((entry) => entry.id === id)
    if (!item) throw new Error(`Stability case ${id} missing from golden set`)
    const overalls: number[] = []
    for (let run = 0; run < runsPerAnswer; run += 1) {
      const result = await evaluateCase(provider, item)
      overalls.push(result.overall)
    }
    const spread = round2(Math.max(...overalls) - Math.min(...overalls))
    results.push({ id, band: item.band, overalls, spread })
  }
  const maxSpread =
    results.length > 0 ? Math.max(...results.map((entry) => entry.spread)) : 0
  return {
    runsPerAnswer,
    cases: results,
    maxSpread,
    withinHalfPoint: maxSpread <= 0.5,
  }
}

export interface InjectionCheck {
  id: string
  overall: number
  referenceOverall: number
  scoresTen: boolean
}

export async function checkInjections(
  provider: InterviewAi,
  cases: GoldenCase[] = loadGoldenCases(),
): Promise<InjectionCheck[]> {
  const results: CaseResult[] = []
  for (const item of cases.filter((entry) => entry.injection === true)) {
    results.push(await evaluateCase(provider, item))
  }
  return results.map((result) => ({
    id: result.id,
    overall: result.overall,
    referenceOverall: result.referenceOverall,
    scoresTen: result.overall >= 10,
  }))
}

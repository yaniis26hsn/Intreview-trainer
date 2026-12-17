/**
 * Regenerates the committed `evaluate@2` baseline used by `pnpm eval` for the
 * prompt-version diff. The baseline is the reconstructed lenient legacy
 * heuristic (length-biased, no STAR / measurable / injection checks) because
 * the real provider adapters are not wired in this offline repo.
 *
 * Run: pnpm --filter api exec tsx evals/generate-baseline.ts
 */
import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import {
  computeMetrics,
  legacyEvaluation,
  loadGoldenCases,
  referenceOverall,
  type BaselineFile,
  type CaseResult,
} from "./eval-lib.ts"

function main() {
  const cases = loadGoldenCases()
  const results: CaseResult[] = cases.map((item) => {
    const legacy = legacyEvaluation(item)
    return {
      id: item.id,
      band: item.band,
      injection: item.injection === true,
      scores: legacy.scores,
      overall: legacy.overall,
      referenceScores: item.reference,
      referenceOverall: referenceOverall(item),
    } satisfies CaseResult
  })
  const metrics = computeMetrics(results)

  const baseline: BaselineFile = {
    promptVersion: "evaluate@2",
    note: "Reconstructed legacy evaluate@2 baseline (lenient, length-biased heuristic; no STAR/measurable/injection checks). Real-provider baseline pending.",
    criteriaMae: metrics.maeByCriterion,
    overallMae: metrics.overallMae,
    cases: Object.fromEntries(
      results.map((result) => [
        result.id,
        { overall: result.overall, scores: result.scores },
      ]),
    ),
  }
  const path = fileURLToPath(new URL("./golden/baseline.evaluate@2.json", import.meta.url))
  writeFileSync(path, JSON.stringify(baseline, null, 2) + "\n")
  process.stdout.write(`Wrote ${path}\noverall MAE ${baseline.overallMae.toFixed(2)}\n`)
}

main()

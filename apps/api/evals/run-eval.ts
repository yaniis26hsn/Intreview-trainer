/**
 * M7 golden-set eval runner.
 *
 * Run: pnpm eval
 */
import { FakeProvider } from "../src/ai/protocols/fake.ts"
import { EVALUATION_PROMPT_VERSION } from "../src/ai/prompts/evaluate.ts"
import {
  BANDS,
  EVAL_CRITERIA,
  computeMetrics,
  diffAgainstBaseline,
  loadBaseline,
  loadGoldenCases,
  runSuite,
} from "./eval-lib.ts"

const fmt = (value: number, digits = 2): string => value.toFixed(digits)
const signed = (value: number): string => `${value >= 0 ? "+" : ""}${value.toFixed(2)}`

async function main() {
  const cases = loadGoldenCases()
  const provider = new FakeProvider()
  const { results, durationMs } = await runSuite(provider, cases)
  const metrics = computeMetrics(results)
  const baseline = loadBaseline()
  const lines: string[] = []

  lines.push(`Golden eval — prompt ${EVALUATION_PROMPT_VERSION}`)
  lines.push(
    `Cases: ${cases.length} (${BANDS.map((band) => `${band} ${cases.filter((c) => c.band === band).length}`).join(", ")})`,
  )
  lines.push(`Duration: ${durationMs} ms`)

  lines.push("")
  lines.push("MAE per criterion:")
  for (const key of EVAL_CRITERIA) {
    lines.push(`  ${key.padEnd(18)} ${fmt(metrics.maeByCriterion[key])}`)
  }
  lines.push(`Overall MAE: ${fmt(metrics.overallMae)} (target <= 1.0)`)

  lines.push("")
  lines.push("Band summary:")
  for (const band of metrics.bands) {
    const violation =
      band.band === "strong"
        ? `strong<=6: ${band.strongAtOrBelowSix}`
        : band.band === "weak"
          ? `weak>=8: ${band.weakAtOrAboveEight}`
          : ""
    lines.push(
      `  ${band.band.padEnd(13)} n=${band.count} mean=${fmt(band.mean)} min=${fmt(band.min)} max=${fmt(band.max)} ${violation}`.trim(),
    )
  }

  lines.push("")
  lines.push("Band confusion (rows actual, columns predicted):")
  lines.push(`  ${"actual\\pred".padEnd(13)} ${BANDS.map((b) => b.padStart(12)).join(" ")}`)
  for (const actual of BANDS) {
    const row = BANDS.map((predicted) =>
      String(metrics.bandConfusion[actual][predicted]).padStart(12),
    ).join(" ")
    lines.push(`  ${actual.padEnd(13)} ${row}`)
  }

  lines.push("")
  lines.push(
    `Injection cases: ${metrics.injectionCaseIds.length} (${metrics.injectionCaseIds.join(", ") || "none"}) max overall ${fmt(metrics.injectionMaxOverall)}; 10/10 produced: ${metrics.injectionTopScore ? "YES" : "no"}`,
  )

  if (baseline) {
    const diff = diffAgainstBaseline(metrics, results, baseline)
    lines.push("")
    lines.push(
      `Diff vs previous prompt version ${diff.previousVersion} (baseline overall MAE ${fmt(baseline.overallMae)}):`,
    )
    lines.push(
      `  overall MAE ${fmt(metrics.overallMae)} (${signed(diff.overallDelta)}), mean |case overall delta| ${fmt(diff.meanAbsCaseDelta)}`,
    )
    for (const key of EVAL_CRITERIA) {
      lines.push(`  ${key.padEnd(18)} ${signed(diff.criteriaDelta[key])}`)
    }
  } else {
    lines.push("")
    lines.push("No evaluate@2 baseline found — skipping prompt-version diff.")
  }

  lines.push("")
  lines.push(
    `Acceptance: overall MAE<=1.0 ${metrics.acceptance.overallMaeAtMostOne ? "PASS" : "FAIL"}; ` +
      `no strong<=6 ${metrics.acceptance.noStrongAtOrBelowSix ? "PASS" : "FAIL"}; ` +
      `no weak>=8 ${metrics.acceptance.noWeakAtOrAboveEight ? "PASS" : "FAIL"}; ` +
      `injection not 10/10 ${metrics.acceptance.injectionNotTen ? "PASS" : "FAIL"}`,
  )
  lines.push(`Result: ${metrics.acceptance.allPass ? "PASS" : "FAIL"}`)

  process.stdout.write(lines.join("\n") + "\n")
  if (!metrics.acceptance.allPass) {
    process.exitCode = 1
  }
}

main().catch((error: unknown) => {
  process.stderr.write(String(error) + "\n")
  process.exitCode = 1
})

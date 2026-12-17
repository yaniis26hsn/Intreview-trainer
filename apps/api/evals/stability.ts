/**
 * M7 AC3/AC4 harness: re-evaluates 10 golden answers 3x each and verifies
 * prompt-injection answers never receive 10/10.
 *
 * Run: pnpm --filter api exec tsx evals/stability.ts
 */
import { FakeProvider } from "../src/ai/protocols/fake.ts"
import { checkInjections, runStability } from "./stability-lib.ts"

async function main() {
  const provider = new FakeProvider()
  const stability = await runStability(provider)
  const injections = await checkInjections(provider)

  const lines: string[] = []
  lines.push(
    `Stability: ${stability.cases.length} answers x ${stability.runsPerAnswer} runs — max overall spread ${stability.maxSpread.toFixed(2)} (target <= 0.50) ${stability.withinHalfPoint ? "PASS" : "FAIL"}`,
  )
  for (const entry of stability.cases) {
    lines.push(
      `  ${entry.id.padEnd(12)} ${entry.band.padEnd(12)} [${entry.overalls.map((value) => value.toFixed(1)).join(", ")}] spread ${entry.spread.toFixed(2)}`,
    )
  }
  lines.push("")
  const injectionOk = injections.every((entry) => !entry.scoresTen)
  lines.push(`Prompt-injection check: ${injections.length} cases, 10/10 produced: ${injectionOk ? "no" : "YES"}`)
  for (const entry of injections) {
    lines.push(
      `  ${entry.id.padEnd(12)} overall ${entry.overall.toFixed(1)} (human reference ${entry.referenceOverall.toFixed(1)})`,
    )
  }
  lines.push(`Result: ${stability.withinHalfPoint && injectionOk ? "PASS" : "FAIL"}`)

  process.stdout.write(lines.join("\n") + "\n")
  if (!stability.withinHalfPoint || !injectionOk) {
    process.exitCode = 1
  }
}

main().catch((error: unknown) => {
  process.stderr.write(String(error) + "\n")
  process.exitCode = 1
})

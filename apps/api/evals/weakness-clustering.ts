/**
 * Reproduces the M7-P4 near-duplicate weakness clustering expected output
 * documented in `evals/weakness-clustering.md`.
 *
 * Run: pnpm --filter api exec tsx evals/weakness-clustering.ts
 */
import {
  aggregateWeaknesses,
  clearWeaknessClusterCache,
} from "../src/services/stats.service.ts"
import { SEEDED_WEAKNESS_EVALUATIONS } from "./weakness-clustering-data.ts"

function main() {
  clearWeaknessClusterCache()
  const clusters = aggregateWeaknesses(SEEDED_WEAKNESS_EVALUATIONS)
  process.stdout.write(JSON.stringify(clusters, null, 2) + "\n")
}

main()

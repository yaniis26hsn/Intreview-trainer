import { describe, it, expect, beforeEach } from "vitest"
import {
  aggregateWeaknesses,
  clearWeaknessClusterCache,
  weaknessSimilarity,
  WEAKNESS_SIMILARITY_THRESHOLD,
} from "../src/services/stats.service.ts"
import {
  EXPECTED_CLUSTERS,
  SEEDED_WEAKNESS_EVALUATIONS,
} from "../evals/weakness-clustering-data.ts"

describe("M7-P4 near-duplicate weakness clustering", () => {
  beforeEach(() => {
    clearWeaknessClusterCache()
  })

  it("clusters the seeded dataset to the documented expected output (AC6)", () => {
    const clusters = aggregateWeaknesses(SEEDED_WEAKNESS_EVALUATIONS)
    expect(clusters).toEqual(EXPECTED_CLUSTERS)
  })

  it("keeps exact matches clustered as in M5", () => {
    const clusters = aggregateWeaknesses([
      { weaknesses: ["No measurable results", "Vague"] },
      { weaknesses: ["no measurable results.", "No trade-offs"] },
      { weaknesses: ["NO MEASURABLE RESULTS!"] },
    ])
    expect(clusters[0]).toEqual({ label: "No measurable results", count: 3 })
  })

  it("scores near-duplicates above the threshold and distinct weaknesses below it", () => {
    expect(weaknessSimilarity("No measurable results", "Lacks measurable result")).toBeGreaterThanOrEqual(
      WEAKNESS_SIMILARITY_THRESHOLD,
    )
    expect(weaknessSimilarity("No measurable results", "Lacks measurable outcome")).toBeGreaterThanOrEqual(
      WEAKNESS_SIMILARITY_THRESHOLD,
    )
    expect(weaknessSimilarity("No trade-offs", "No tradeoffs")).toBe(1)
    expect(weaknessSimilarity("Vague answer", "Too vague")).toBeGreaterThanOrEqual(
      WEAKNESS_SIMILARITY_THRESHOLD,
    )
    expect(weaknessSimilarity("No measurable results", "No concrete examples")).toBeLessThan(
      WEAKNESS_SIMILARITY_THRESHOLD,
    )
    expect(weaknessSimilarity("No trade-offs", "No measurement")).toBeLessThan(
      WEAKNESS_SIMILARITY_THRESHOLD,
    )
  })

  it("is deterministic and caches without leaking mutable results", () => {
    const first = aggregateWeaknesses(SEEDED_WEAKNESS_EVALUATIONS)
    first[0]!.count = 999
    const second = aggregateWeaknesses(SEEDED_WEAKNESS_EVALUATIONS)
    expect(second).toEqual(EXPECTED_CLUSTERS)
    expect(aggregateWeaknesses(SEEDED_WEAKNESS_EVALUATIONS)).toEqual(EXPECTED_CLUSTERS)
  })

  it("applies the top-5 limit across clusters and ignores blanks", () => {
    const clusters = aggregateWeaknesses(
      [
        {
          weaknesses: [
            "No examples",
            "No measurable results",
            "No trade-offs",
            "Too much filler",
            "Too vague",
            "Weak structure",
            "   ",
          ],
        },
        { weaknesses: ["No concrete example", "No measurable result"] },
      ],
      3,
    )
    expect(clusters).toHaveLength(3)
    expect(clusters[0]).toEqual({ label: "No examples", count: 2 })
    expect(clusters[1]).toEqual({ label: "No measurable results", count: 2 })
  })
})

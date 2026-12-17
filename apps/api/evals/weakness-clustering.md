# M7 Recurring Weakness Clustering (AC6)

M5 grouped weaknesses by exact normalised string (`No measurable results` = `no measurable results.`). M7 clusters **near-duplicates** so recurring weaknesses across interviews surface together in `/api/v1/stats`.

## Implementation (decision E-25)

The plan suggested a "small embedding pass, cached". New modules may not be installed, so the clustering is a deterministic local algorithm in `apps/api/src/services/stats.service.ts`:

- Normalise: lowercase, trim, collapse whitespace, strip trailing punctuation (M5 `normalizeWeakness`).
- Tokenise after removing generic/negation stopwords (`no`, `lacks`, `missing`, `too`, `much`, `answer`, ...), light suffix stemming, and small aliases (`outcome`/`impact` → `result`; `trade-offs`/`tradeoffs` → `tradeoff`).
- Similarity = `max(tokenOverlap, compactEditSimilarity)` where token overlap uses `max(Jaccard, 0.85 × containment)` and compact edit similarity is `1 − Levenshtein / maxLength` on alphanumeric-only strings.
- Greedy clustering in first-seen order with threshold **0.6**. The first-seen raw label is the cluster representative; every occurrence increments the count. Clusters are sorted by count desc then label asc and limited to 5.
- Cached in memory (max 100 entries) keyed by `limit` + the exact ordered normalised weakness list; `clearWeaknessClusterCache()` resets it for tests.

Similarity examples:

| Pair | Similarity | Same cluster? |
|---|---|---|
| `No measurable results` / `Lacks measurable result` | 0.85 (containment) | yes |
| `No measurable results` / `Lacks measurable outcome` | 0.85 (alias `outcome`→`result`) | yes |
| `No trade-offs` / `No tradeoffs` | 1.0 (compact edit distance 0) | yes |
| `Vague answer` / `Too vague` | 0.85 | yes |
| `No measurable results` / `No concrete examples` | ~0.2 | no |

## Expected output on the seed dataset (AC6)

Dataset: `apps/api/evals/weakness-clustering-data.ts` (9 evaluations, 18 weaknesses, 5 distinct recurring themes). Reproduce:

```
pnpm --filter api exec tsx evals/weakness-clustering.ts
```

Expected output (asserted in `tests/m7-p4.test.ts`):

```json
[
  { "label": "No measurable results", "count": 5 },
  { "label": "Vague answer", "count": 4 },
  { "label": "Missing concrete examples", "count": 3 },
  { "label": "No trade-offs", "count": 3 },
  { "label": "Too much filler", "count": 3 }
]
```

Mapping of the raw variants merged into each cluster:

| Cluster label | Variants merged |
|---|---|
| `No measurable results` (5) | `No measurable results` ×2, `No measurable result`, `Lacks measurable result`, `Lacks measurable outcome` |
| `Vague answer` (4) | `Vague answer` ×2, `Vague`, `Too vague` |
| `Missing concrete examples` (3) | `Missing concrete examples`, `No concrete example`, `Missing concrete example` |
| `No trade-offs` (3) | `No trade-offs`, `No tradeoffs`, `No trade-offs discussed` |
| `Too much filler` (3) | `Too much filler`, `Excessive filler language`, `Excessive filler` |

Unrelated one-off labels (e.g. `No concrete example` accidentally merging into measurable results) do not cluster: distinct themes stay separate, and the top-5 limit drops anything beyond the fifth cluster.

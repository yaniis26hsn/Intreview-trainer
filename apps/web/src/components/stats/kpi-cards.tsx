import type { ReactNode } from "react"
import { scoreBand } from "../../lib/dashboard.ts"

export interface KpiTotals {
  interviews: number
  completed: number
  averageScore: number | null
  bestScore: number | null
}

function ScoreValue({ score }: { score: number | null }) {
  if (score === null) {
    return <span className="text-2xl font-bold text-slate-500">—</span>
  }
  const band = scoreBand(score)
  return (
    <div>
      <span className={`text-2xl font-bold ${band.className}`}>
        {score.toFixed(1)}
        <span className="ml-1 text-sm font-medium text-slate-500">/ 10</span>
      </span>
      <p className={`mt-1 text-xs font-medium ${band.className}`}>
        <span aria-hidden="true">{band.symbol}</span> {band.label}
      </p>
    </div>
  )
}

function KpiCard({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
        {label}
      </p>
      <div className="mt-2">{children}</div>
    </div>
  )
}

export function KpiCards({ totals }: { totals: KpiTotals }) {
  return (
    <div
      className="grid grid-cols-2 md:grid-cols-4 gap-4"
      aria-label="Interview totals"
    >
      <KpiCard label="Interviews">
        <span className="text-2xl font-bold text-slate-900">{totals.interviews}</span>
      </KpiCard>
      <KpiCard label="Completed">
        <span className="text-2xl font-bold text-slate-900">{totals.completed}</span>
      </KpiCard>
      <KpiCard label="Average score">
        <ScoreValue score={totals.averageScore} />
      </KpiCard>
      <KpiCard label="Best score">
        <ScoreValue score={totals.bestScore} />
      </KpiCard>
    </div>
  )
}

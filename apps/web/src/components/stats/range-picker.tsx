import { STATS_RANGES, type StatsRange } from "../../lib/dashboard.ts"

const LABELS: Record<StatsRange, string> = {
  "30d": "30 days",
  "90d": "90 days",
  all: "All time",
}

export function RangePicker({
  range,
  onChange,
}: {
  range: StatsRange
  onChange: (_range: StatsRange) => void
}) {
  return (
    <div
      role="group"
      aria-label="Date range"
      className="inline-flex rounded-lg border border-slate-200 bg-white p-1"
    >
      {STATS_RANGES.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={range === value}
          onClick={() => onChange(value)}
          className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
            range === value
              ? "bg-primary text-primary-foreground font-medium"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          {LABELS[value]}
        </button>
      ))}
    </div>
  )
}

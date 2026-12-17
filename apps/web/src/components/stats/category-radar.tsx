import { CATEGORY_ORDER } from "../../lib/dashboard.ts"

const SIZE = 300
const CENTER = SIZE / 2
const RADIUS = 105

function pointFor(index: number, value: number) {
  const angle = (-Math.PI / 2) + (index * Math.PI) / 2
  const ratio = Math.min(10, Math.max(0, value)) / 10
  return {
    x: CENTER + Math.cos(angle) * RADIUS * ratio,
    y: CENTER + Math.sin(angle) * RADIUS * ratio,
  }
}

export function CategoryRadar({
  byCategory,
}: {
  byCategory: Record<string, number>
}) {
  const values = CATEGORY_ORDER.map((category) => byCategory[category] ?? 0)
  const polygon = values
    .map((value, index) => {
      const point = pointFor(index, value)
      return `${point.x},${point.y}`
    })
    .join(" ")

  return (
    <div className="flex flex-col md:flex-row md:items-center gap-4">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label="Average score by category"
        className="w-full max-w-[260px] h-auto shrink-0"
      >
        {[0.25, 0.5, 0.75, 1].map((ratio) => (
          <circle
            key={ratio}
            cx={CENTER}
            cy={CENTER}
            r={RADIUS * ratio}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="1"
          />
        ))}
        {CATEGORY_ORDER.map((category, index) => {
          const edge = pointFor(index, 10)
          return (
            <line
              key={category}
              x1={CENTER}
              y1={CENTER}
              x2={edge.x}
              y2={edge.y}
              stroke="#e2e8f0"
              strokeWidth="1"
            />
          )
        })}
        <polygon
          points={polygon}
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="2"
          className="text-primary"
        />
        {values.map((value, index) => {
          const point = pointFor(index, value)
          return (
            <circle
              key={CATEGORY_ORDER[index]}
              cx={point.x}
              cy={point.y}
              r="3.5"
              fill="currentColor"
              className="text-primary"
            />
          )
        })}
      </svg>

      <ul className="space-y-2 text-sm" aria-label="Category averages">
        {CATEGORY_ORDER.map((category, index) => (
          <li key={category} className="flex items-center gap-3">
            <span className="w-40 text-slate-600">{category}</span>
            <span className="w-24 h-2 rounded-full bg-slate-200 overflow-hidden">
              <span
                className="block h-2 rounded-full bg-primary"
                style={{ width: `${(values[index] ?? 0) * 10}%` }}
              />
            </span>
            <span className="font-medium text-slate-900 tabular-nums">
              {byCategory[category] !== undefined
                ? byCategory[category]!.toFixed(1)
                : "–"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

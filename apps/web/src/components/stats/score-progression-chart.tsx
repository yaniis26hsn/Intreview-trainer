import { useState } from "react"

export interface ProgressionPoint {
  date: string
  score: number
  interviewId: string
  jobTitle: string
  interviewType: string
}

const WIDTH = 600
const HEIGHT = 220
const PAD_X = 36
const PAD_Y = 24

export function ScoreProgressionChart({ points }: { points: ProgressionPoint[] }) {
  const [activeIndex, setActiveIndex] = useState(Math.max(0, points.length - 1))
  const clampedIndex = Math.min(activeIndex, Math.max(0, points.length - 1))
  const active = points[clampedIndex]

  const x = (index: number) =>
    PAD_X + (index * (WIDTH - 2 * PAD_X)) / Math.max(1, points.length - 1)
  const y = (score: number) =>
    HEIGHT - PAD_Y - (Math.min(10, Math.max(0, score)) / 10) * (HEIGHT - 2 * PAD_Y)

  const polyline = points.map((point, i) => `${x(i)},${y(point.score)}`).join(" ")

  return (
    <div>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="Score progression over completed interviews"
        className="w-full h-auto text-primary"
      >
        {[0, 5, 10].map((tick) => (
          <g key={tick}>
            <line
              x1={PAD_X}
              x2={WIDTH - PAD_X}
              y1={y(tick)}
              y2={y(tick)}
              stroke="#e2e8f0"
              strokeWidth="1"
            />
            <text
              x={PAD_X - 8}
              y={y(tick) + 4}
              textAnchor="end"
              fontSize="10"
              fill="#64748b"
            >
              {tick}
            </text>
          </g>
        ))}

        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          points={polyline}
        />

        {points.map((point, index) => {
          const isActive = index === clampedIndex
          return (
            <circle
              key={`${point.interviewId}-${index}`}
              data-testid={`progression-point-${index}`}
              cx={x(index)}
              cy={y(point.score)}
              r={isActive ? 6 : 4}
              tabIndex={0}
              role="button"
              aria-label={`${point.jobTitle}: ${point.score.toFixed(1)} on ${point.date}`}
              fill={isActive ? "currentColor" : "#ffffff"}
              stroke="currentColor"
              strokeWidth="2"
              className="cursor-pointer focus:outline-none focus:ring-2"
              onMouseEnter={() => setActiveIndex(index)}
              onFocus={() => setActiveIndex(index)}
            />
          )
        })}
      </svg>

      {active && (
        <div
          data-testid="progression-tooltip"
          className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
        >
          <span className="text-slate-700">
            <strong>{active.jobTitle}</strong> · {active.date} ·{" "}
            <span className="font-medium">{active.score.toFixed(1)} / 10</span>
          </span>
          <a
            href={`/interview/${active.interviewId}/report`}
            className="text-primary underline underline-offset-4"
          >
            View report
          </a>
        </div>
      )}
    </div>
  )
}

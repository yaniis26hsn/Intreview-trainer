export interface WeaknessItem {
  label: string
  count: number
}

export function WeaknessList({
  weaknesses,
  weakestLabel,
  practiceLink,
}: {
  weaknesses: WeaknessItem[]
  weakestLabel: string | null
  practiceLink: string
}) {
  if (weaknesses.length === 0) {
    return (
      <p className="text-sm text-slate-600">
        No recurring weaknesses yet. Complete more interviews to see patterns.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      {weakestLabel && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
          <span className="text-sm text-slate-700">
            Weakest area: <strong>{weakestLabel}</strong>
          </span>
          <a
            href={practiceLink}
            className="text-sm font-medium text-primary underline underline-offset-4"
          >
            Practise weakest area
          </a>
        </div>
      )}
      <ul className="space-y-3" aria-label="Common weaknesses">
        {weaknesses.map((weakness) => (
          <li
            key={weakness.label}
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <span className="text-sm text-slate-700">
              {weakness.label}{" "}
              <span className="text-xs font-semibold text-slate-500">
                ({weakness.count}×)
              </span>
            </span>
            <a
              href={practiceLink}
              className="text-xs font-medium text-primary underline underline-offset-4"
            >
              Practise this weakness
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

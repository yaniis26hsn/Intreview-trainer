import * as React from "react"
import { Button } from "./button.tsx"

export function EvaluationPanel({
  evaluation,
  onRetryEvaluation,
  isEvaluating,
}: {
  evaluation: {
    overallScore: number
    relevance: number
    clarity: number
    completeness: number
    structure: number
    communication: number
    technicalAccuracy?: number | null
    strengths: string[]
    weaknesses: string[]
    suggestions: string[]
    improvedAnswer: string
  }
  onRetryEvaluation: () => void
  isEvaluating: boolean
}) {
  const scoreColor = (score: number) => {
    if (score < 5) return "text-destructive"
    if (score < 7) return "text-warning"
    return "text-success"
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Feedback</h2>
        <div className="flex items-center gap-4 mt-2">
          <span className={`text-3xl font-bold ${scoreColor(evaluation.overallScore)}`}>
            {evaluation.overallScore.toFixed(1)}
          </span>
          <span className="text-slate-600">/ 10</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <ScoreRow label="Relevance" score={evaluation.relevance} />
        <ScoreRow label="Clarity" score={evaluation.clarity} />
        <ScoreRow label="Completeness" score={evaluation.completeness} />
        <ScoreRow label="Structure" score={evaluation.structure} />
        <ScoreRow label="Communication" score={evaluation.communication} />
        {evaluation.technicalAccuracy !== null && evaluation.technicalAccuracy !== undefined && (
          <ScoreRow label="Technical accuracy" score={evaluation.technicalAccuracy} />
        )}
      </div>

      <div className="grid grid-cols-1 gap-3">
        {evaluation.strengths.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-success uppercase tracking-wider">Strengths</h3>
            <ul className="list-disc list-inside text-sm text-slate-700 space-y-1">
              {evaluation.strengths.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        )}
        {evaluation.weaknesses.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-destructive uppercase tracking-wider">Weaknesses</h3>
            <ul className="list-disc list-inside text-sm text-slate-700 space-y-1">
              {evaluation.weaknesses.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        )}
        {evaluation.suggestions.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-primary uppercase tracking-wider">Suggestions</h3>
            <ul className="list-disc list-inside text-sm text-slate-700 space-y-1">
              {evaluation.suggestions.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <details className="border border-input rounded-lg p-4">
        <summary className="cursor-pointer font-medium text-sm">View improved answer</summary>
        <div className="mt-3 p-3 bg-slate-50 rounded border border-slate-200 text-sm text-slate-700">
          {evaluation.improvedAnswer}
        </div>
      </details>

      <div className="flex justify-end pt-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onRetryEvaluation}
          disabled={isEvaluating}
        >
          {isEvaluating ? "Re-evaluating…" : "Retry evaluation"}
        </Button>
      </div>
    </div>
  )
}

function ScoreRow({
  label,
  score,
}: {
  label: string
  score: number
}) {
  const color = (s: number) => {
    if (s < 5) return "text-destructive"
    if (s < 7) return "text-warning"
    return "text-success"
  }
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-sm text-slate-600">{label}</span>
      <span className={`font-medium ${color(score)}`}>{score.toFixed(1)}</span>
    </div>
  )
}

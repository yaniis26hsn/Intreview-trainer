import React, { useState, useEffect } from "react"
import { useParams, useNavigate } from "react-router"
import { Button } from "../components/ui/button.tsx"

interface ReportQuestion {
  id: string
  order: number
  content: string
  category: string
  difficulty: string
  answer: {
    id: string
    content: string
  } | null
  evaluation: {
    overallScore: number
    relevance: number
    clarity: number
    completeness: number
    structure: number
    communication: number
    technicalAccuracy: number | null
    strengths: string[]
    weaknesses: string[]
    suggestions: string[]
    improvedAnswer: string
    justifications?: Partial<Record<string, string>> | null
  } | null
}

interface ReportSummary {
  overallScore: number
  byCategory: Record<string, number>
  strongestAreas: string[]
  weakestAreas: string[]
  recommendations: string[]
  suggestedTopics: string[]
  closingMessage: string
}

interface ReportData {
  interview: {
    id: string
    jobTitle: string
    interviewType: string
    difficulty: string
    questionCount: number
    overallScore: number | null
    completedAt: string | null
  }
  summary: ReportSummary
  questions: ReportQuestion[]
}

function scoreColor(score: number): string {
  if (score < 5) return "text-destructive"
  if (score < 7) return "text-warning"
  return "text-success"
}

export function ReportPage() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [data, setData] = useState<ReportData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!id) {
      navigate("/")
      return
    }
    fetch(`/api/v1/interviews/${id}/report`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load report")
        return res.json()
      })
      .then((data: ReportData) => {
        setData(data)
        setLoading(false)
      })
      .catch(() => {
        navigate("/")
      })
  }, [id, navigate])

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div data-testid="loading-spinner" className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center">
          <h2 className="text-xl font-bold text-slate-900">Report not found</h2>
          <p className="text-muted-foreground mt-2">The interview report could not be loaded.</p>
          <Button onClick={() => navigate("/interview/new")} className="mt-6">
            Start a new interview
          </Button>
        </div>
      </div>
    )
  }

  const scoreColorClass = scoreColor(data.interview.overallScore ?? 0)

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      <div className="max-w-3xl mx-auto">
        <header className="flex items-center justify-between mb-6">
          <Button variant="ghost" size="sm" onClick={() => navigate(`/interview/${data.interview.id}`)}>
            ← Back to interview
          </Button>
        </header>

        {/* Score hero */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 mb-6 text-center">
          <h2 className="text-3xl font-bold text-slate-900 mb-2">Interview Complete</h2>
          <div className="flex items-center justify-center gap-4 mb-4">
            <span className={`text-6xl font-bold ${scoreColorClass}`}>
              {data.interview.overallScore?.toFixed(1)}
            </span>
            <span className="text-2xl text-muted-foreground">/ 10</span>
          </div>
          <p className="text-slate-600">
            {data.interview.jobTitle} • {data.interview.interviewType} • {data.interview.difficulty}
          </p>
        </div>

        {/* Summary */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">Summary</h3>
          <p className="text-slate-700 mb-4">{data.summary.closingMessage}</p>

          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs font-semibold text-slate-500 uppercase">Strongest areas</p>
              <ul className="list-disc list-inside text-sm text-slate-700 mt-1">
                {data.summary.strongestAreas.map((area, i) => (
                  <li key={i}>{area}</li>
                ))}
              </ul>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs font-semibold text-slate-500 uppercase">Areas to improve</p>
              <ul className="list-disc list-inside text-sm text-slate-700 mt-1">
                {data.summary.weakestAreas.map((area, i) => (
                  <li key={i}>{area}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="bg-slate-50 rounded-lg p-3">
            <p className="text-xs font-semibold text-slate-500 uppercase">Recommendations</p>
            <ul className="list-disc list-inside text-sm text-slate-700 mt-1">
              {data.summary.recommendations.map((rec, i) => (
                <li key={i}>{rec}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Category scores */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">Scores by category</h3>
          <div className="space-y-3">
            {Object.entries(data.summary.byCategory).map(([category, score]) => (
              <div key={category} className="flex items-center justify-between">
                <span className="text-sm text-slate-600">{category}</span>
                <div className="w-24 bg-slate-200 rounded-full h-2">
                  <div
                    className="bg-primary h-2 rounded-full transition-all duration-500"
                    style={{ width: `${(score / 10) * 100}%` }}
                  ></div>
                </div>
                <span className={`text-sm font-medium ${scoreColor(score)}`}>
                  {score.toFixed(1)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Question-by-question breakdown */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">Question-by-question</h3>
          <div className="space-y-4">
            {data.questions.map((q) => (
              <div key={q.id} className="border border-slate-200 rounded-lg p-4">
                <div className="flex justify-between items-start mb-2">
                  <span className="text-sm font-medium text-slate-900">Q{q.order}</span>
                  <span className={`text-xs font-medium ${scoreColor(q.evaluation?.overallScore ?? 0)}`}>
                    {q.evaluation?.overallScore?.toFixed(1) ?? "–"}/10
                  </span>
                </div>
                <p className="text-sm text-slate-700 mb-2">{q.content}</p>
                <p className="text-xs text-muted-foreground mb-2">
                  {q.category} • {q.difficulty}
                </p>
                {q.evaluation && (
                  <details className="border border-input rounded-lg p-3 mt-2">
                    <summary className="cursor-pointer font-medium text-sm">View feedback</summary>
                    <div className="mt-2 space-y-2">
                      {q.evaluation.justifications && (
                        <div>
                          <p className="text-xs font-semibold text-slate-500 uppercase">Why this score?</p>
                          <ul className="mt-1 space-y-1">
                            {(
                              [
                                ["relevance", "Relevance", q.evaluation.relevance],
                                ["clarity", "Clarity", q.evaluation.clarity],
                                ["completeness", "Completeness", q.evaluation.completeness],
                                ["structure", "Structure", q.evaluation.structure],
                                ["communication", "Communication", q.evaluation.communication],
                                ...(q.evaluation.technicalAccuracy !== null
                                  ? ([
                                      [
                                        "technicalAccuracy",
                                        "Technical accuracy",
                                        q.evaluation.technicalAccuracy,
                                      ],
                                    ] as const)
                                  : []),
                              ] as ReadonlyArray<readonly [string, string, number]>
                            ).map(([key, label, score]) => {
                              const justification = q.evaluation?.justifications?.[key]
                              if (!justification) return null
                              return (
                                <li key={key} className="text-xs text-slate-700">
                                  <span className="font-medium">
                                    {label} ({score.toFixed(1)}):
                                  </span>{" "}
                                  {justification}
                                </li>
                              )
                            })}
                          </ul>
                        </div>
                      )}
                      {q.evaluation.strengths.length > 0 && (
                        <>
                          <p className="text-xs font-semibold text-success uppercase">Strengths</p>
                          <ul className="list-disc list-inside text-xs text-slate-700 mt-1">
                            {q.evaluation.strengths.map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                          </ul>
                        </>
                      )}
                      {q.evaluation.weaknesses.length > 0 && (
                        <>
                          <p className="text-xs font-semibold text-destructive uppercase">Weaknesses</p>
                          <ul className="list-disc list-inside text-xs text-slate-700 mt-1">
                            {q.evaluation.weaknesses.map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                          </ul>
                        </>
                      )}
                      {q.evaluation.suggestions.length > 0 && (
                        <>
                          <p className="text-xs font-semibold text-primary uppercase">Suggestions</p>
                          <ul className="list-disc list-inside text-xs text-slate-700 mt-1">
                            {q.evaluation.suggestions.map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                          </ul>
                        </>
                      )}
                      <div className="mt-2">
                        <p className="text-xs font-semibold text-slate-500 uppercase">Improved answer</p>
                        <p className="text-sm text-slate-700 italic">
                          "{q.evaluation.improvedAnswer}"
                        </p>
                      </div>
                    </div>
                  </details>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 flex justify-end">
          <Button onClick={() => navigate("/interview/new")}>
            Start another interview
          </Button>
        </div>
      </div>
    </div>
  )
}

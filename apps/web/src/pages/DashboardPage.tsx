import { useCallback, useEffect, useState, type ReactNode } from "react"
import { useSearchParams } from "react-router"
import { KpiCards, type KpiTotals } from "../components/stats/kpi-cards.tsx"
import { RangePicker } from "../components/stats/range-picker.tsx"
import {
  ScoreProgressionChart,
  type ProgressionPoint,
} from "../components/stats/score-progression-chart.tsx"
import { CategoryRadar } from "../components/stats/category-radar.tsx"
import {
  WeaknessList,
  type WeaknessItem,
} from "../components/stats/weakness-list.tsx"
import {
  CATEGORY_ORDER,
  parseRangeParam,
  practiceHref,
  weakestCategory,
} from "../lib/dashboard.ts"

interface RecentInterview {
  id: string
  jobTitle: string
  interviewType: string
  difficulty: string
  status: string
  overallScore: number | null
  createdAt: string
  completedAt: string | null
}

interface StatsData {
  totals: KpiTotals
  byCategory: Record<string, number>
  progression: ProgressionPoint[]
  commonWeaknesses: WeaknessItem[]
  recentInterviews: RecentInterview[]
  range: "30d" | "90d" | "all"
}

function ProgressionTable({ points }: { points: ProgressionPoint[] }) {
  return (
    <table className="w-full text-sm text-left" aria-label="Score progression table">
      <thead>
        <tr className="border-b border-slate-200 text-slate-500">
          <th scope="col" className="py-2 pr-3 font-medium">Date</th>
          <th scope="col" className="py-2 pr-3 font-medium">Interview</th>
          <th scope="col" className="py-2 pr-3 font-medium">Score</th>
          <th scope="col" className="py-2 font-medium">Report</th>
        </tr>
      </thead>
      <tbody>
        {points.map((point, index) => (
          <tr
            key={`${point.interviewId}-${index}`}
            className="border-b border-slate-100"
          >
            <td className="py-2 pr-3 text-slate-600">{point.date}</td>
            <td className="py-2 pr-3 text-slate-900">{point.jobTitle}</td>
            <td className="py-2 pr-3 font-medium tabular-nums text-slate-900">
              {point.score.toFixed(1)}
            </td>
            <td className="py-2">
              <a
                href={`/interview/${point.interviewId}/report`}
                className="text-primary underline underline-offset-4"
              >
                View report
              </a>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function CategoryTable({ byCategory }: { byCategory: Record<string, number> }) {
  return (
    <table className="w-full text-sm text-left" aria-label="Category averages table">
      <thead>
        <tr className="border-b border-slate-200 text-slate-500">
          <th scope="col" className="py-2 pr-3 font-medium">Category</th>
          <th scope="col" className="py-2 font-medium">Average</th>
        </tr>
      </thead>
      <tbody>
        {CATEGORY_ORDER.map((category) => (
          <tr key={category} className="border-b border-slate-100">
            <td className="py-2 pr-3 text-slate-900">{category}</td>
            <td className="py-2 font-medium tabular-nums text-slate-900">
              {byCategory[category] !== undefined
                ? byCategory[category]!.toFixed(1)
                : "–"}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function ChartCard({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
      <h2 className="text-sm font-semibold text-slate-900 mb-3">{title}</h2>
      {children}
    </section>
  )
}

export function DashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const range = parseRangeParam(searchParams.get("range"))

  const [data, setData] = useState<StatsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<"auth" | "generic" | null>(null)
  const [showProgressionTable, setShowProgressionTable] = useState(false)
  const [showCategoryTable, setShowCategoryTable] = useState(false)

  const loadStats = useCallback(async (currentRange: string) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/v1/stats?range=${encodeURIComponent(currentRange)}`)
      if (res.status === 401) {
        setError("auth")
        setData(null)
        return
      }
      if (!res.ok) throw new Error("Failed to load stats")
      const json = (await res.json()) as StatsData
      setData(json)
    } catch {
      setError("generic")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadStats(range)
  }, [range, loadStats])

  const changeRange = (nextRange: string) => {
    setSearchParams({ range: nextRange })
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Progress Dashboard</h1>
            <p className="text-sm text-slate-600">
              See how your interview scores are trending and what to practise next.
            </p>
          </div>
          <RangePicker range={range} onChange={changeRange} />
        </div>

        {loading && !data && (
          <div className="flex justify-center py-12">
            <div
              data-testid="dashboard-loading"
              className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"
            />
          </div>
        )}

        {error === "auth" && (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
            <h2 className="text-lg font-bold text-slate-900">Sign in to see your dashboard</h2>
            <p className="text-sm text-slate-600 mt-2">
              Progress tracking is available to account holders. Sign in or create an account
              to track interviews across visits.
            </p>
            <a
              href="/interview/new"
              className="mt-4 inline-block text-sm text-primary underline underline-offset-4"
            >
              Or start a guest interview
            </a>
          </div>
        )}

        {error === "generic" && (
          <div
            role="alert"
            className="p-4 rounded-lg bg-white border border-destructive/20 text-sm text-destructive"
          >
            Couldn't load your stats.{" "}
            <button
              type="button"
              onClick={() => void loadStats(range)}
              className="underline underline-offset-4"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && data && data.totals.interviews === 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
            <h2 className="text-lg font-bold text-slate-900">No interviews yet</h2>
            <p className="text-sm text-slate-600 mt-2 max-w-lg mx-auto">
              Your dashboard starts telling a story after your first interview. Complete one
              interview and you'll see your scores, category strengths and weaknesses here —
              and watch them change over time.
            </p>
            <a
              href="/interview/new"
              className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              Start your first interview
            </a>
          </div>
        )}

        {data && !error && data.totals.interviews > 0 && (
          <>
            <KpiCards totals={data.totals} />

            <ChartCard title="Score progression">
              {data.progression.length >= 2 ? (
                <>
                  <div className="mb-2 flex justify-end">
                    <button
                      type="button"
                      aria-expanded={showProgressionTable}
                      onClick={() => setShowProgressionTable((value) => !value)}
                      className="text-xs font-medium text-primary underline underline-offset-4"
                    >
                      {showProgressionTable ? "Show chart" : "Show table view"}
                    </button>
                  </div>
                  {showProgressionTable ? (
                    <ProgressionTable points={data.progression} />
                  ) : (
                    <ScoreProgressionChart points={data.progression} />
                  )}
                </>
              ) : (
                <p className="text-sm text-slate-600">
                  {data.progression.length === 1
                    ? "Complete one more interview to see your score progression chart."
                    : "Complete an interview to start tracking your score progression."}
                </p>
              )}
            </ChartCard>

            <div className="grid gap-4 md:grid-cols-2">
              <ChartCard title="Category radar">
                {data.progression.length >= 2 ? (
                  <>
                    <div className="mb-2 flex justify-end">
                      <button
                        type="button"
                        aria-expanded={showCategoryTable}
                        onClick={() => setShowCategoryTable((value) => !value)}
                        className="text-xs font-medium text-primary underline underline-offset-4"
                      >
                        {showCategoryTable ? "Show chart" : "Show table view"}
                      </button>
                    </div>
                    {showCategoryTable ? (
                      <CategoryTable byCategory={data.byCategory} />
                    ) : (
                      <CategoryRadar byCategory={data.byCategory} />
                    )}
                  </>
                ) : (
                  <p className="text-sm text-slate-600">
                    Category averages appear once you have completed at least two interviews.
                  </p>
                )}
              </ChartCard>

              <ChartCard title="Common weaknesses">
                <WeaknessList
                  weaknesses={data.commonWeaknesses}
                  weakestLabel={weakestCategory(data.byCategory)}
                  practiceLink={practiceHref(data.byCategory)}
                />
              </ChartCard>
            </div>

            <ChartCard title="Recent interviews">
              {data.recentInterviews.length === 0 ? (
                <p className="text-sm text-slate-600">No recent interviews.</p>
              ) : (
                <ul className="space-y-2">
                  {data.recentInterviews.map((interview) => (
                    <li
                      key={interview.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <span className="text-sm text-slate-900">
                        <strong>{interview.jobTitle}</strong>{" "}
                        <span className="text-slate-500">
                          · {interview.interviewType} · {interview.difficulty} ·{" "}
                          {new Date(interview.createdAt).toLocaleDateString()}
                        </span>
                      </span>
                      <span className="flex items-center gap-3 text-sm">
                        <span className="font-medium tabular-nums text-slate-900">
                          {interview.status === "COMPLETED" && interview.overallScore !== null
                            ? `${interview.overallScore.toFixed(1)} / 10`
                            : interview.status === "COMPLETED"
                              ? "—"
                              : interview.status.replace(/_/g, " ").toLowerCase()}
                        </span>
                        {interview.status === "COMPLETED" ? (
                          <a
                            href={`/interview/${interview.id}/report`}
                            className="text-xs font-medium text-primary underline underline-offset-4"
                          >
                            View report
                          </a>
                        ) : (
                          <a
                            href={`/interview/${interview.id}`}
                            className="text-xs font-medium text-primary underline underline-offset-4"
                          >
                            Continue
                          </a>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </ChartCard>
          </>
        )}
      </div>
    </div>
  )
}

export default DashboardPage

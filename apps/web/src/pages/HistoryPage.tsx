import React, { useState, useEffect } from "react"
import { useNavigate } from "react-router"
import { Button } from "../components/ui/button.tsx"
import { InterviewProgress } from "../components/ui/interview-progress.tsx"

export interface InterviewListItem {
  id: string
  jobTitle: string
  interviewType: string
  difficulty: string
  questionCount: number
  status: string
  overallScore: number | null
  createdAt: string
  completedAt: string | null
}

export function HistoryPage() {
  const navigate = useNavigate()
  const [interviews, setInterviews] = useState<Array<InterviewListItem>>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)

  const loadMore = async () => {
    if (loadingMore || !hasMore) return
    setLoadingMore(true)
    try {
      const url = nextCursor
        ? `/api/v1/interviews?cursor=${encodeURIComponent(nextCursor)}`
        : "/api/v1/interviews"
      const res = await fetch(url)
      if (!res.ok) throw new Error("Failed to load interviews")
      const data = await res.json()
      setInterviews(prev => [...prev, ...data.items])
      setNextCursor(data.nextCursor)
      setHasMore(data.hasMore)
    } catch {
      setError("Failed to load interviews")
    } finally {
      setLoadingMore(false)
    }
  }

  const loadInitial = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/v1/interviews")
      if (!res.ok) throw new Error("Failed to load interviews")
      const data = await res.json()
      setInterviews(data.items || [])
      setNextCursor(data.nextCursor)
      setHasMore(data.hasMore)
    } catch {
      setError("Failed to load interviews")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadInitial()
  }, [])

  const handleRetry = () => {
    setError(null)
    setLoading(true)
    setInterviews([])
    setNextCursor(null)
    setHasMore(true)
    loadInitial()
  }

  if (loading && interviews.length === 0) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-slate-900">Interview History</h1>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded bg-danger/10 border border-destructive/20 text-destructive text-sm">
            {error}
            <button
              onClick={handleRetry}
              className="ml-2 text-xs text-primary underline underline-offset-4"
            >
              Retry
            </button>
          </div>
        )}

        {loading && interviews.length === 0 && (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        )}

        {!loading && interviews.length === 0 && !error && (
          <div className="text-center py-12">
            <div className="text-2xl">📭</div>
            <h2 className="text-lg font-bold text-slate-900 mt-2">No interviews yet</h2>
            <p className="text-slate-600 mt-2">
              Start your first interview to see your history here.
            </p>
            <a href="/interview/new" className="mt-4 inline-block btn-primary">
              Start a new interview
            </a>
          </div>
        )}

        {!loading && interviews.length > 0 && (
          <>
            <div className="space-y-3">
              {interviews.map((interview) => (
                <div
                  key={interview.id}
                  className="border border-slate-200 rounded-lg p-4 hover:border-primary/50 transition-colors cursor-pointer"
                  onClick={() =>
                    navigate(
                      interview.status === "COMPLETED"
                        ? `/interview/${interview.id}/report`
                        : `/interview/${interview.id}`,
                    )
                  }
                >
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-medium text-slate-900">{interview.jobTitle}</h3>
                    <span className={`
                      text-xs font-medium px-2 py-0.5 rounded-full
                      ${interview.status === "COMPLETED" ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-600"}
                    `}>
                      {interview.status.charAt(0).toUpperCase() + interview.status.slice(1)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm text-slate-600">{interview.interviewType} • {interview.difficulty}</span>
                    <span className="text-sm font-medium text-slate-900">
                      {interview.status === "COMPLETED" && interview.overallScore !== null ? `${interview.overallScore.toFixed(1)} / 10` : "—"}
                    </span>
                  </div>
                  <div className="mt-2">
                    <InterviewProgress answered={interview.questionCount} total={interview.questionCount} />
                    <div className="flex justify-between text-xs text-slate-500 mt-1">
                      <span>{new Date(interview.createdAt).toLocaleDateString()}</span>
                      {interview.status === "COMPLETED" ? (
                        <a
                          href={`/interview/${interview.id}/report`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-medium text-primary underline underline-offset-4"
                        >
                          View report
                        </a>
                      ) : (
                        <span>{interview.completedAt ? new Date(interview.completedAt).toLocaleDateString() : "In progress"}</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {hasMore && (
              <div className="mt-4">
                <Button onClick={loadMore} disabled={loadingMore} className="w-full">
                  {loadingMore ? "Loading more..." : "Load more interviews"}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default HistoryPage

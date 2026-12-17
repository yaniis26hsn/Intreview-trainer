import React, { useState, useEffect, useCallback } from "react"
import { useParams, useNavigate } from "react-router"
import { InterviewPage } from "../components/ui/interview-page.tsx"

export function InterviewRoom() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [question, setQuestion] = useState<{
    id: string
    content: string
    category: string
    difficulty: string
    order: number
  } | null>(null)
  const [answer, setAnswer] = useState("")
  const [evaluation, setEvaluation] = useState<{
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
    justifications?: Partial<Record<string, string>> | null
  } | null>(null)
  const [nextQuestion, setNextQuestion] = useState<{
    id: string
    content: string
    category: string
    difficulty: string
    order: number
  } | null>(null)
  const [interviewStatus, setInterviewStatus] = useState("IN_PROGRESS")
  const [progress, setProgress] = useState({ answered: 0, total: 0 })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isEvaluating, setIsEvaluating] = useState(false)
  const [interview, setInterview] = useState<{
    id: string
    jobTitle: string
    interviewType: string
    difficulty: string
    questionCount: number
  } | null>(null)

  useEffect(() => {
    if (!id) return
    fetch(`/api/v1/interviews/${id}`)
      .then((res) => res.json())
      .then((data) => {
        setInterview(data.interview)
        setQuestion(data.question)
        setProgress(data.progress || { answered: 0, total: data.interview.questionCount })
        setInterviewStatus(data.interviewStatus)
      })
      .catch(() => {
        navigate("/")
      })
  }, [id, navigate])

  const handleAnswerChange = useCallback((value: string) => {
    setAnswer(value)
  }, [])

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      if (!question || !interview) return

      setIsSubmitting(true)
      try {
        const res = await fetch(`/api/v1/interviews/${id}/answers`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ questionId: question.id, content: answer }),
        })
        const data = await res.json()
        if (!res.ok) {
          alert(data.error?.message || "Failed to submit answer")
          setIsSubmitting(false)
          return
        }

        setEvaluation(data.evaluation)
        setAnswer("")
        setProgress(data.progress)
        setInterviewStatus(data.interviewStatus)

        if (data.interviewStatus === "COMPLETED") {
          navigate(`/interview/${id}/report`)
          return
        }

        if (data.nextQuestion) {
          setNextQuestion(data.nextQuestion)
        }
      } catch {
        alert("Failed to submit answer")
      } finally {
        setIsSubmitting(false)
      }
    },
    [id, question, answer, interview, navigate]
  )

  const handleRetryEvaluation = useCallback(async () => {
    if (!question || !interview) return

    setIsEvaluating(true)
    try {
      const res = await fetch(
        `/api/v1/interviews/${id}/answers/${question.id}/retry-evaluation`,
        {
          method: "POST",
        }
      )
      const data = await res.json()
      if (!res.ok) {
        alert(data.error?.message || "Failed to retry evaluation")
        setIsEvaluating(false)
        return
      }
      setEvaluation(data.evaluation)
    } catch {
      alert("Failed to retry evaluation")
    } finally {
      setIsEvaluating(false)
    }
  }, [id, question, interview])

  const handleNextQuestion = useCallback(() => {
    if (!nextQuestion) return
    setQuestion(nextQuestion)
    setNextQuestion(null)
    setEvaluation(null)
  }, [nextQuestion])

  const handleSkipEvaluation = useCallback(() => {
    if (!nextQuestion) return
    setEvaluation(null)
    setQuestion(nextQuestion)
    setNextQuestion(null)
  }, [nextQuestion])

  if (!interview || !question) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div data-testid="loading-spinner" className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    )
  }

  return (
    <InterviewPage
      interview={interview}
      question={question}
      answer={answer}
      evaluation={evaluation}
      nextQuestion={nextQuestion}
      interviewStatus={interviewStatus}
      progress={progress}
      onAnswerChange={handleAnswerChange}
      onSubmit={handleSubmit}
      onNextQuestion={handleNextQuestion}
      onSkipEvaluation={handleSkipEvaluation}
      onRetryEvaluation={handleRetryEvaluation}
      isSubmitting={isSubmitting}
      isEvaluating={isEvaluating}
    />
  )
}

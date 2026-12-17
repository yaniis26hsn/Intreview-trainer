import React, { useState, useEffect, useCallback } from "react"
import { useParams, useNavigate } from "react-router"
import { InterviewPage } from "../components/ui/interview-page.tsx"
import {
  submitAnswerStream,
  type StreamEvaluation,
  type StreamNext,
} from "../lib/streaming.ts"

type QuestionState = {
  id: string
  content: string
  category: string
  difficulty: string
  order: number
}

type AnswerPayload = {
  answer?: { id: string; questionId: string; content: string; createdAt: string }
  evaluation: StreamEvaluation
  nextQuestion?: QuestionState | null
  interviewStatus: string
  progress: { answered: number; total: number }
}

export function InterviewRoom() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [question, setQuestion] = useState<QuestionState | null>(null)
  const [answer, setAnswer] = useState("")
  const [evaluation, setEvaluation] = useState<StreamEvaluation | null>(null)
  const [nextQuestion, setNextQuestion] = useState<QuestionState | null>(null)
  const [interviewStatus, setInterviewStatus] = useState("IN_PROGRESS")
  const [progress, setProgress] = useState({ answered: 0, total: 0 })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isEvaluating, setIsEvaluating] = useState(false)
  const [answerId, setAnswerId] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [needsRetry, setNeedsRetry] = useState(false)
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
      setNeedsRetry(false)
      setStatusMessage(null)
      let navigatedToReport = false

      const applyNext = (next: StreamNext) => {
        setNextQuestion(next.nextQuestion)
        setInterviewStatus(next.interviewStatus)
        setProgress(next.progress)
        if (next.interviewStatus === "COMPLETED" && !navigatedToReport) {
          navigatedToReport = true
          navigate(`/interview/${id}/report`)
        }
      }

      const applyPayload = (data: AnswerPayload) => {
        if (data.answer?.id) setAnswerId(data.answer.id)
        setEvaluation(data.evaluation)
        setAnswer("")
        setStatusMessage(null)
        setNeedsRetry(false)
        applyNext({
          nextQuestion: data.nextQuestion ?? null,
          interviewStatus: data.interviewStatus,
          progress: data.progress,
        })
      }

      const fallbackToNonStreaming = async () => {
        try {
          const res = await fetch(`/api/v1/interviews/${id}/answers`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ questionId: question.id, content: answer }),
          })
          const data = await res.json()
          if (!res.ok) {
            alert(data.error?.message || "Failed to submit answer")
            return
          }
          applyPayload(data as AnswerPayload)
        } catch {
          alert("Failed to submit answer")
        }
      }

      try {
        const result = await submitAnswerStream(
          `/api/v1/interviews/${id}/answers`,
          { questionId: question.id, content: answer },
          {
            onAck: (ack) => {
              if (typeof ack.answer?.id === "string") setAnswerId(ack.answer.id)
              if (ack.progress) setProgress(ack.progress)
              setAnswer("")
              setStatusMessage("Answer saved. Evaluating…")
            },
            onEvaluation: (nextEvaluation) => {
              setEvaluation(nextEvaluation)
              setStatusMessage(null)
            },
            onNext: applyNext,
            onDone: applyNext,
          },
        )

        if (result.kind === "fallback") {
          await fallbackToNonStreaming()
          return
        }

        if (result.kind === "json") {
          if (!result.ok) {
            const errorData = result.data as { error?: { message?: string } } | null
            alert(errorData?.error?.message || "Failed to submit answer")
            return
          }
          applyPayload(result.data as AnswerPayload)
          return
        }

        if (result.kind === "dropped") {
          if (result.answerId) {
            setAnswerId(result.answerId)
            setStatusMessage(
              result.evaluationReceived
                ? "Connection lost. Your answer and evaluation are saved."
                : "Connection lost. Your answer is saved — retry the evaluation.",
            )
            setNeedsRetry(!result.evaluationReceived)
          } else {
            setStatusMessage(
              "Connection lost. Your answer may be saved — reload the interview to continue.",
            )
          }
          return
        }

        if (result.kind === "error") {
          if (result.answerId) setAnswerId(result.answerId)
          if (result.code === "EVALUATION_FAILED") {
            setStatusMessage(
              "Evaluation failed. Your answer is saved — retry the evaluation.",
            )
            setNeedsRetry(true)
          } else {
            setStatusMessage(result.message)
          }
        }
      } finally {
        setIsSubmitting(false)
      }
    },
    [id, question, answer, interview, navigate],
  )

  const handleRetryEvaluation = useCallback(async () => {
    if (!id || !answerId) return

    setIsEvaluating(true)
    try {
      const res = await fetch(
        `/api/v1/interviews/${id}/answers/${answerId}/retry-evaluation`,
        {
          method: "POST",
        },
      )
      const data = await res.json()
      if (!res.ok) {
        setStatusMessage(data.error?.message || "Failed to retry evaluation")
        return
      }
      setEvaluation(data.evaluation)
      setStatusMessage(null)
      setNeedsRetry(false)
    } catch {
      setStatusMessage("Failed to retry evaluation")
    } finally {
      setIsEvaluating(false)
    }
  }, [id, answerId])

  const handleNextQuestion = useCallback(() => {
    if (!nextQuestion) return
    setQuestion(nextQuestion)
    setNextQuestion(null)
    setEvaluation(null)
    setAnswerId(null)
    setStatusMessage(null)
    setNeedsRetry(false)
  }, [nextQuestion])

  const handleSkipEvaluation = useCallback(() => {
    if (!nextQuestion) return
    setEvaluation(null)
    setQuestion(nextQuestion)
    setNextQuestion(null)
    setAnswerId(null)
    setStatusMessage(null)
    setNeedsRetry(false)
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
      statusMessage={statusMessage}
      needsRetry={needsRetry}
      canRetry={answerId !== null}
    />
  )
}

import * as React from "react"
import { InterviewProgress } from "./interview-progress.tsx"
import { QuestionCard } from "./question-card.tsx"
import { EvaluationPanel } from "./evaluation-panel.tsx"
import { Button } from "./button.tsx"

export function InterviewPage({
  interview,
  question,
  answer,
  evaluation,
  nextQuestion,
  interviewStatus,
  progress,
  onAnswerChange,
  onSubmit,
  onNextQuestion,
  isSubmitting,
}: {
  interview: {
    id: string
    jobTitle: string
    interviewType: string
    difficulty: string
    questionCount: number
  }
  question: {
    id: string
    content: string
    category: string
    difficulty: string
    order: number
  }
  answer: string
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
  } | null
  nextQuestion: {
    id: string
    content: string
    category: string
    difficulty: string
    order: number
  } | null
  interviewStatus: string
  progress: { answered: number; total: number }
  onAnswerChange: (_value: string) => void
  onSubmit: (_e: React.FormEvent) => void
  onNextQuestion: () => void
  isSubmitting: boolean
}) {
  const isComplete = interviewStatus === "COMPLETED"

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      <div className="max-w-2xl mx-auto">
        <header className="flex items-center justify-between mb-6">
          <Button variant="ghost" size="sm" onClick={() => {}}>
            ← Back
          </Button>
          <div className="text-right">
            <h1 className="text-lg font-bold text-slate-900">{interview.jobTitle}</h1>
            <p className="text-sm text-muted-foreground">
              {interview.interviewType} • {interview.difficulty}
            </p>
          </div>
        </header>

        <InterviewProgress
          answered={progress.answered}
          total={progress.total}
        />

        <main className="mt-6">
          {isComplete ? (
            <div className="text-center py-12">
              <h2 className="text-2xl font-bold text-slate-900">Interview complete!</h2>
              <p className="text-muted-foreground mt-2">
                You answered {progress.answered} of {progress.total} questions.
              </p>
              <Button onClick={() => {}} className="mt-6">
                View report
              </Button>
            </div>
          ) : (
            <div className="space-y-6">
              <QuestionCard
                question={question}
                onAnswerChange={onAnswerChange}
                onSubmit={onSubmit}
                answer={answer}
                isSubmitting={isSubmitting}
              />

              {evaluation && (
                <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
                  <EvaluationPanel evaluation={evaluation} />
                </div>
              )}

              {!evaluation && nextQuestion && (
                <div className="flex justify-end">
                  <Button onClick={onNextQuestion} className="w-auto">
                    Next question
                  </Button>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

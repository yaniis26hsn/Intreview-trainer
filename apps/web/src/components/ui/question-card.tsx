import * as React from "react"

export function QuestionCard({
  question,
  onAnswerChange,
  onSubmit,
  answer,
  isSubmitting,
}: {
  question: {
    id: string
    content: string
    category: string
    difficulty: string
    order: number
  }
  onAnswerChange: (_value: string) => void
  onSubmit: (_e: React.FormEvent) => void
  answer: string
  isSubmitting: boolean
}) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-primary uppercase tracking-wider">
          Question {question.order}
        </span>
        <span className="px-2 py-1 rounded bg-secondary text-secondary-foreground text-xs">
          {question.category}
        </span>
      </div>

      <div className="text-lg font-medium text-slate-900 leading-relaxed">
        {question.content}
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="relative">
          <textarea
            className="w-full h-48 rounded-lg border border-input bg-background px-4 py-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
            placeholder="Type your answer here..."
            value={answer}
            onChange={(e) => onAnswerChange(e.target.value)}
          />
          <div className="absolute bottom-1 right-2 text-xs text-muted-foreground">
            {answer.length} characters
          </div>
        </div>

        <p className="text-sm text-muted-foreground">
          Press Ctrl+Enter to submit your answer
        </p>

        <Button type="submit" disabled={isSubmitting || answer.trim().length < 20} className="w-full">
          {isSubmitting ? "Submitting..." : "Submit answer"}
        </Button>
      </form>
    </div>
  )
}

import { Button } from "./button.tsx"

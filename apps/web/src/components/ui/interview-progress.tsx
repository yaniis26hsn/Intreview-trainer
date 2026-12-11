import * as React from "react"

export function InterviewProgress({
  answered,
  total,
}: {
  answered: number
  total: number
}) {
  const percent = total === 0 ? 0 : Math.round((answered / total) * 100)
  return (
    <div className="w-full">
      <div className="flex justify-between text-xs text-slate-500 mb-2">
        <span>Question {Math.min(answered, total)} of {total}</span>
        <span>{percent}%</span>
      </div>
      <div className="w-full bg-slate-200 rounded-full h-2">
        <div
          className="bg-primary h-2 rounded-full transition-all duration-300"
          style={{ width: `${percent}%` }}
        ></div>
      </div>
    </div>
  )
}

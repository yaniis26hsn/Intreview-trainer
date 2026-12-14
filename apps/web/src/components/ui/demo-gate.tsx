import * as React from "react"
import { useNavigate } from "react-router"
import { Button } from "./button.tsx"

interface DemoGateProps {
  demoQuestionsUsed: number
  demoInterviewsUsed: number
  onConnect: () => void
}

export function DemoGate({
  demoQuestionsUsed,
  demoInterviewsUsed,
  onConnect,
}: DemoGateProps) {
  const navigate = useNavigate()
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-slate-200 p-8">
        <div className="text-center mb-8">
          <div className="text-3xl mb-3">🔒</div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Free Demo Complete</h2>
          <p className="text-slate-600">
            You've used all {demoQuestionsUsed} free demo questions. To keep practising,
            connect your own AI provider — your key, your budget, no markup.
          </p>
        </div>

        <div className="space-y-3 mb-8">
          <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
            <span className="text-sm text-slate-600">Demo questions used</span>
            <span className="text-sm font-medium">{demoQuestionsUsed} / 3</span>
          </div>
          <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
            <span className="text-sm text-slate-600">Demo interviews used</span>
            <span className="text-sm font-medium">{demoInterviewsUsed} / 1</span>
          </div>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Button onClick={onConnect} className="w-full">
              <span className="flex items-center justify-center gap-2">
                <span className="text-xl">🔗</span>
                Connect Provider
              </span>
            </Button>
            <button onClick={() => navigate("/providers")} className="w-full border border-input rounded-md px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
              Learn more about AI keys
            </button>
          </div>
        </div>

        <div className="mt-6 pt-6 border-t border-slate-200">
          <p className="text-xs text-slate-500 leading-relaxed">
            <strong>Free &amp; private option:</strong> Run Ollama locally on your machine for
            completely free, private interviews with no API key required.
          </p>
        </div>
      </div>
    </div>
  )
}

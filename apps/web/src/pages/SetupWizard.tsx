import React from "react"
import { useNavigate } from "react-router"
import { Button } from "../components/ui/button.tsx"
import { Input } from "../components/ui/input.tsx"
import { Select } from "../components/ui/select.tsx"
import { Label } from "../components/ui/label.tsx"

export function SetupWizard() {
  const navigate = useNavigate()

  const formData = {
    jobTitle: "Backend Engineer",
    experienceLevel: "MID" as const,
    interviewType: "GENERAL" as const,
    difficulty: "MEDIUM" as const,
    questionCount: 5,
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const res = await fetch("/api/v1/interviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(formData),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => null)
      if (err?.error?.code === "DEMO_LIMIT" || err?.error?.code === "DEMO_BUDGET_EXCEEDED") {
        navigate("/demo-gate")
        return
      }
      alert(err?.error?.message || "Failed to create interview")
      return
    }
    const data = await res.json()
    navigate(`/interview/${data.interview.id}`)
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-slate-200 p-8">
        <h1 className="text-2xl font-bold text-slate-900 mb-2">Start a mock interview</h1>
        <p className="text-slate-600 mb-8">Choose your role, level, and difficulty.</p>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <Label htmlFor="jobTitle">Target job title</Label>
            <Input id="jobTitle" placeholder="e.g. Backend Engineer" defaultValue="Backend Engineer" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Experience level</Label>
              <Select defaultValue="MID">
                <option value="STUDENT">Student</option>
                <option value="JUNIOR">Junior</option>
                <option value="MID">Mid-level</option>
                <option value="SENIOR">Senior</option>
                <option value="LEAD">Lead</option>
              </Select>
            </div>
            <div>
              <Label>Difficulty</Label>
              <Select defaultValue="MEDIUM">
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </Select>
            </div>
          </div>

          <div>
            <Label>Interview type</Label>
            <Select defaultValue="GENERAL">
              <option value="GENERAL">General</option>
              <option value="HR">HR</option>
              <option value="BEHAVIORAL">Behavioral</option>
              <option value="TECHNICAL">Technical</option>
              <option value="SITUATIONAL">Situational</option>
            </Select>
          </div>

          <div>
            <Label htmlFor="questionCount">Number of questions</Label>
            <Input
              id="questionCount"
              type="number"
              min="1"
              max="20"
              defaultValue="5"
            />
          </div>

          <Button type="submit" className="w-full">
            Start interview
          </Button>
        </form>

        <p className="mt-6 text-xs text-slate-500 text-center">
          No account needed. Your interview is saved to your browser.
        </p>
      </div>
    </div>
  )
}

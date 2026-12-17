import React, { useEffect, useState } from "react"
import { useNavigate, useSearchParams } from "react-router"
import { Button } from "../components/ui/button.tsx"
import { Input } from "../components/ui/input.tsx"
import { Label } from "../components/ui/label.tsx"

interface MetaOption {
  value: string
  label: string
}

interface InterviewTypeOption extends MetaOption {
  description: string
  exampleQuestion: string
  categories: string[]
}

interface DifficultyOption extends MetaOption {
  description: string
}

interface MetaConfig {
  questionCountRange: [number, number]
  interviewTypes: InterviewTypeOption[]
  difficulties: DifficultyOption[]
  experienceLevels: MetaOption[]
}

const SELECT_CLASS =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"

function pick<T extends { value: string }>(
  options: T[],
  current: string,
  preferred: string,
): string {
  if (options.some((option) => option.value === current)) return current
  if (options.some((option) => option.value === preferred)) return preferred
  return options[0]?.value ?? ""
}

interface CvOption {
  id: string
  fileName: string
  status: string
}

export function SetupWizard() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const prefillInterviewType = searchParams.get("interviewType")
  const prefillCvId = searchParams.get("cvId")
  const [config, setConfig] = useState<MetaConfig | null>(null)
  const [loadError, setLoadError] = useState(false)

  const [jobTitle, setJobTitle] = useState("Backend Engineer")
  const [experienceLevel, setExperienceLevel] = useState("")
  const [interviewType, setInterviewType] = useState("")
  const [difficulty, setDifficulty] = useState("")
  const [questionCount, setQuestionCount] = useState(5)
  const [cvs, setCvs] = useState<CvOption[]>([])
  const [cvId, setCvId] = useState(prefillCvId ?? "")

  useEffect(() => {
    let cancelled = false
    fetch("/api/v1/meta/config")
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load interview options")
        return res.json() as Promise<MetaConfig>
      })
      .then((data) => {
        if (cancelled) return
        setConfig(data)
        setExperienceLevel((prev) => pick(data.experienceLevels, prev, "MID"))
        setInterviewType((prev) => {
          if (data.interviewTypes.some((option) => option.value === prev)) return prev
          if (
            prefillInterviewType &&
            data.interviewTypes.some((option) => option.value === prefillInterviewType)
          ) {
            return prefillInterviewType
          }
          return pick(data.interviewTypes, prev, "GENERAL")
        })
        setDifficulty((prev) => pick(data.difficulties, prev, "MEDIUM"))
        const [min, max] = data.questionCountRange
        setQuestionCount((prev) => Math.min(Math.max(prev, min), max))
      })
      .catch(() => {
        if (!cancelled) setLoadError(true)
      })
    return () => {
      cancelled = true
    }
  }, [prefillInterviewType])

  useEffect(() => {
    let cancelled = false
    async function loadCvs() {
      try {
        const res = await fetch("/api/v1/cv")
        if (!res.ok) return
        const data = (await res.json()) as { items?: CvOption[] }
        if (cancelled) return
        const parsed = (data.items ?? []).filter((cv) => cv.status === "PARSED")
        setCvs(parsed)
        setCvId((prev) =>
          prev && parsed.some((cv) => cv.id === prev) ? prev : "",
        )
      } catch {
        // Guests or offline users simply don't get CV options.
      }
    }
    void loadCvs()
    return () => {
      cancelled = true
    }
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const res = await fetch("/api/v1/interviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jobTitle,
        experienceLevel,
        interviewType,
        difficulty,
        questionCount,
        ...(cvId ? { cvId } : {}),
      }),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => null)
      if (
        err?.error?.code === "DEMO_LIMIT" ||
        err?.error?.code === "DEMO_BUDGET_EXCEEDED" ||
        err?.error?.code === "PROVIDER_REQUIRED"
      ) {
        navigate("/demo-gate")
        return
      }
      alert(err?.error?.message || "Failed to create interview")
      return
    }
    const data = await res.json()
    navigate(`/interview/${data.interview.id}`)
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
          <h1 className="text-xl font-bold text-slate-900 mb-2">
            Couldn't load interview options
          </h1>
          <p className="text-slate-600">Refresh the page to try again.</p>
        </div>
      </div>
    )
  }

  if (!config) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div
          data-testid="loading-spinner"
          className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"
        />
      </div>
    )
  }

  const selectedType = config.interviewTypes.find(
    (type) => type.value === interviewType,
  )
  const selectedDifficulty = config.difficulties.find(
    (option) => option.value === difficulty,
  )
  const [minQuestions, maxQuestions] = config.questionCountRange

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-slate-200 p-8">
        <h1 className="text-2xl font-bold text-slate-900 mb-2">
          Start a mock interview
        </h1>
        <p className="text-slate-600 mb-8">
          Choose your role, level, and difficulty.
        </p>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <Label htmlFor="jobTitle">Target job title</Label>
            <Input
              id="jobTitle"
              placeholder="e.g. Backend Engineer"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="experienceLevel">Experience level</Label>
              <select
                id="experienceLevel"
                className={SELECT_CLASS}
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
              >
                {config.experienceLevels.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="difficulty">Difficulty</Label>
              <select
                id="difficulty"
                className={SELECT_CLASS}
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
              >
                {config.difficulties.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {selectedDifficulty && (
            <p className="-mt-3 text-xs text-slate-500">
              {selectedDifficulty.description}
            </p>
          )}

          <div>
            <Label htmlFor="interviewType">Interview type</Label>
            <select
              id="interviewType"
              className={SELECT_CLASS}
              value={interviewType}
              onChange={(e) => setInterviewType(e.target.value)}
            >
              {config.interviewTypes.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {selectedType && (
              <div className="mt-2 rounded-md bg-slate-50 border border-slate-200 p-3 text-sm">
                <p className="text-slate-700">{selectedType.description}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Example: {selectedType.exampleQuestion}
                </p>
              </div>
            )}
          </div>

          <div>
            <Label htmlFor="questionCount">Number of questions</Label>
            <Input
              id="questionCount"
              type="number"
              min={minQuestions}
              max={maxQuestions}
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
            />
          </div>

          <div>
            <Label htmlFor="cvSelect">CV (optional)</Label>
            <select
              id="cvSelect"
              className={SELECT_CLASS}
              value={cvId}
              onChange={(e) => setCvId(e.target.value)}
            >
              <option value="">No CV</option>
              {cvs.map((cv) => (
                <option key={cv.id} value={cv.id}>
                  {cv.fileName}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">
              With a CV attached, at least one in three questions references a real project or
              technology from it.{" "}
              <a href="/cv" className="text-primary underline underline-offset-4">
                Manage CVs
              </a>
            </p>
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

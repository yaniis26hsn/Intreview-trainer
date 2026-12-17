import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from "react"
import { Button } from "../components/ui/button.tsx"
import { Input } from "../components/ui/input.tsx"
import { Label } from "../components/ui/label.tsx"
import type { CvProfile } from "../../../../packages/shared/src/schemas/cv.schema.ts"

export const MAX_CV_BYTES = 5 * 1024 * 1024

export interface CvRecord {
  id: string
  fileName: string
  sizeBytes: number
  status: "UPLOADED" | "PARSED" | "FAILED" | string
  extracted: CvProfile | null
  error?: string
  createdAt: string
}

function emptyProfile(): CvProfile {
  return {
    education: [],
    experience: [],
    projects: [],
    skills: [],
    technologies: [],
    summaryLine: "Updated profile",
  }
}

function ChipEditor({
  label,
  values,
  onChange,
}: {
  label: string
  values: string[]
  onChange: (_next: string[]) => void
}) {
  const [draft, setDraft] = useState("")
  const inputId = `cv-chip-${label.toLowerCase().replace(/\s+/g, "-")}`

  const add = () => {
    const clean = draft.trim().replace(/\s+/g, " ")
    if (!clean) return
    if (!values.some((value) => value.toLowerCase() === clean.toLowerCase())) {
      onChange([...values, clean])
    }
    setDraft("")
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    add()
  }

  return (
    <div>
      <Label htmlFor={inputId}>{label}</Label>
      <div className="mt-2 flex flex-wrap gap-2" aria-label={`${label} chips`}>
        {values.length === 0 && (
          <span className="text-xs text-slate-500">No {label.toLowerCase()} yet.</span>
        )}
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-xs text-slate-700"
          >
            {value}
            <button
              type="button"
              aria-label={`Remove ${label === "Skills" ? "skill" : "technology"} ${value}`}
              className="rounded-full text-slate-500 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => onChange(values.filter((item) => item !== value))}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <form onSubmit={handleSubmit} className="mt-2 flex gap-2">
        <Input
          id={inputId}
          value={draft}
          placeholder={`Add ${label.toLowerCase()}`}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" variant="outline" size="sm">
          Add
        </Button>
      </form>
    </div>
  )
}

function CvProfileEditor({
  cv,
  onSave,
}: {
  cv: CvRecord
  onSave: (_id: string, _profile: CvProfile) => Promise<boolean>
}) {
  const [profile, setProfile] = useState<CvProfile>(cv.extracted ?? emptyProfile())
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    if (cv.extracted) setProfile(cv.extracted)
  }, [cv.extracted])

  const save = async () => {
    setSaving(true)
    setSaved(false)
    setSaveError(null)
    const ok = await onSave(cv.id, profile)
    setSaving(false)
    if (ok) {
      setSaved(true)
    } else {
      setSaveError("Couldn't save profile changes. Please try again.")
    }
  }

  return (
    <div className="mt-4 space-y-4">
      <p className="text-sm text-slate-700">{profile.summaryLine}</p>

      <div>
        <h3 className="text-sm font-semibold text-slate-900">Education</h3>
        {profile.education.length === 0 ? (
          <p className="text-sm text-slate-500">No education found.</p>
        ) : (
          <ul className="mt-1 space-y-1 text-sm text-slate-700">
            {profile.education.map((entry, index) => (
              <li key={`${entry.institution}-${index}`}>
                {entry.degree} — {entry.institution}
                {entry.years ? ` (${entry.years})` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="text-sm font-semibold text-slate-900">Experience</h3>
        {profile.experience.length === 0 ? (
          <p className="text-sm text-slate-500">No experience found.</p>
        ) : (
          <ul className="mt-1 space-y-1 text-sm text-slate-700">
            {profile.experience.map((entry, index) => (
              <li key={`${entry.company}-${index}`}>
                {entry.role} at {entry.company}
                {entry.period ? ` (${entry.period})` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="text-sm font-semibold text-slate-900">Projects</h3>
        {profile.projects.length === 0 ? (
          <p className="text-sm text-slate-500">No projects found.</p>
        ) : (
          <ul className="mt-1 space-y-1 text-sm text-slate-700">
            {profile.projects.map((project, index) => (
              <li key={`${project.name}-${index}`}>
                <span className="font-medium">{project.name}</span>
                {project.description ? ` — ${project.description}` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <ChipEditor
          label="Skills"
          values={profile.skills}
          onChange={(skills) => {
            setSaved(false)
            setProfile((prev) => ({ ...prev, skills }))
          }}
        />
        <ChipEditor
          label="Technologies"
          values={profile.technologies}
          onChange={(technologies) => {
            setSaved(false)
            setProfile((prev) => ({ ...prev, technologies }))
          }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save profile"}
        </Button>
        {saved && (
          <span role="status" className="text-xs text-green-700">
            Profile saved.
          </span>
        )}
        {saveError && (
          <span role="alert" className="text-xs text-red-700">
            {saveError}
          </span>
        )}
        <a
          href={`/interview/new?cvId=${encodeURIComponent(cv.id)}`}
          className="text-sm text-primary underline underline-offset-4"
        >
          Practise with this CV
        </a>
      </div>
    </div>
  )
}

function CvCard({
  cv,
  onDelete,
  onSave,
}: {
  cv: CvRecord
  onDelete: (_id: string) => void
  onSave: (_id: string, _profile: CvProfile) => Promise<boolean>
}) {
  return (
    <article
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      aria-label={`CV ${cv.fileName}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-900 break-all">{cv.fileName}</h2>
          <p className="text-xs text-slate-500">
            {(cv.sizeBytes / 1024).toFixed(0)} KB ·{" "}
            {cv.status === "PARSED"
              ? "Profile extracted"
              : cv.status === "FAILED"
                ? "Could not be read"
                : "Processing"}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`Delete ${cv.fileName}`}
          onClick={() => onDelete(cv.id)}
        >
          Delete
        </Button>
      </div>

      {cv.status === "FAILED" && (
        <div
          role="alert"
          className="mt-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          {cv.error ?? "We couldn't read this PDF. It may be a scanned image — please upload a text-based PDF."}
        </div>
      )}

      {cv.status === "PARSED" && cv.extracted && (
        <CvProfileEditor cv={cv} onSave={onSave} />
      )}
    </article>
  )
}

export function CvPage() {
  const [cvs, setCvs] = useState<CvRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [authRequired, setAuthRequired] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadCvs = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await fetch("/api/v1/cv")
      if (res.status === 401) {
        setAuthRequired(true)
        return
      }
      if (!res.ok) throw new Error("Failed to load CVs")
      const data = await res.json()
      setCvs(data.items ?? [])
    } catch {
      setLoadError("Failed to load CVs")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadCvs()
  }, [loadCvs])

  const uploadFile = useCallback(async (file: File | null | undefined) => {
    if (!file) return
    setUploadError(null)
    if (file.size > MAX_CV_BYTES) {
      setUploadError("CV files must be 5 MB or smaller.")
      return
    }
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      setUploadError("Only PDF CVs are accepted.")
      return
    }
    setUploading(true)
    try {
      const form = new FormData()
      form.append("file", file)
      const res = await fetch("/api/v1/cv", { method: "POST", body: form })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setUploadError(data?.error?.message ?? "Upload failed. Please try again.")
        return
      }
      setCvs((prev) => [data.cv as CvRecord, ...prev.filter((item) => item.id !== data.cv.id)])
    } catch {
      setUploadError("Upload failed. Check your connection and try again.")
    } finally {
      setUploading(false)
    }
  }, [])

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
    void uploadFile(event.dataTransfer.files?.[0])
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this CV? This also removes the stored file.")) return
    setActionError(null)
    try {
      const res = await fetch(`/api/v1/cv/${encodeURIComponent(id)}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Failed to delete CV")
      setCvs((prev) => prev.filter((item) => item.id !== id))
    } catch {
      setActionError("Couldn't delete this CV. Please try again.")
    }
  }

  const handleSave = async (id: string, profile: CvProfile): Promise<boolean> => {
    setActionError(null)
    try {
      const res = await fetch(`/api/v1/cv/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile }),
      })
      if (!res.ok) return false
      const data = await res.json()
      setCvs((prev) => prev.map((item) => (item.id === id ? (data.cv as CvRecord) : item)))
      return true
    } catch {
      return false
    }
  }

  if (authRequired) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
          <h1 className="text-xl font-bold text-slate-900 mb-2">Sign in to use CV interviews</h1>
          <p className="text-slate-600">
            CV storage is tied to your account. Sign in, then upload a PDF CV here.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">My CV</h1>
            <p className="text-slate-600">
              Upload a text-based PDF CV and review the profile used to ground your interview
              questions.
            </p>
          </div>
          <a href="/interview/new" className="text-sm text-primary underline underline-offset-4">
            Back to interview setup
          </a>
        </header>

        <section
          aria-label="Upload CV"
          onDragOver={(event) => {
            event.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
            isDragging ? "border-primary bg-primary/5" : "border-slate-300 bg-white"
          }`}
        >
          <p className="text-sm text-slate-700">
            Drag and drop your PDF CV here, or choose a file.
          </p>
          <p className="mt-1 text-xs text-slate-500">PDF only, up to 5 MB.</p>
          <input
            ref={fileInputRef}
            id="cv-file"
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0]
              void uploadFile(file)
              event.target.value = ""
            }}
          />
          <Button
            type="button"
            className="mt-4"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploading ? "Uploading & parsing…" : "Choose PDF"}
          </Button>
          {uploading && (
            <p role="status" className="mt-3 text-sm text-slate-600">
              Uploading and extracting your CV profile…
            </p>
          )}
          {uploadError && (
            <p role="alert" className="mt-3 text-sm text-red-700">
              {uploadError}
            </p>
          )}
        </section>

        {actionError && (
          <p role="alert" className="text-sm text-red-700">
            {actionError}
          </p>
        )}

        {loading && (
          <div
            data-testid="cv-loading"
            className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"
          />
        )}

        {loadError && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {loadError}{" "}
            <button type="button" className="underline" onClick={() => void loadCvs()}>
              Retry
            </button>
          </div>
        )}

        {!loading && !loadError && cvs.length === 0 && (
          <p className="text-sm text-slate-600 text-center">
            No CVs yet. Upload your first PDF above.
          </p>
        )}

        <div className="space-y-4">
          {cvs.map((cv) => (
            <CvCard key={cv.id} cv={cv} onDelete={handleDelete} onSave={handleSave} />
          ))}
        </div>
      </div>
    </div>
  )
}

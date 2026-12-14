import React, { useState, useEffect } from "react"
import { Button } from "../components/ui/button.tsx"
import { ProviderCard } from "../components/ui/provider-card.tsx"
import { ProviderForm } from "../components/ui/provider-setup.tsx"

export function ProvidersPage() {
  const [providers, setProviders] = useState<Array<any>>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [testingId, setTestingId] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<{ providerId: string; ok: boolean; latencyMs: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Form state
  const [preset, setPreset] = useState("OPENROUTER")
  const [label, setLabel] = useState("")
  const [apiKey, setApiKey] = useState("")
  const [model, setModel] = useState("")
  const [baseUrl, setBaseUrl] = useState("")
  const [baseUrlVisible, setBaseUrlVisible] = useState(false)

  useEffect(() => {
    loadProviders()
  }, [])

  async function loadProviders() {
    try {
      const res = await fetch("/api/v1/providers", {
        headers: { "Content-Type": "application/json" },
      })
      if (!res.ok) throw new Error("Failed to load providers")
      const data = await res.json()
      setProviders(data.items || [])
    } catch {
      setError("Failed to load providers")
    } finally {
      setLoading(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setTestingId(null)
    setTestResult(null)

    try {
      const body: any = {
        preset,
        label,
        apiKey,
        model,
        baseUrl: baseUrlVisible ? baseUrl : undefined,
      }

      if (editingId) {
        const res = await fetch(`/api/v1/providers/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ label, model, baseUrl: baseUrlVisible ? baseUrl : undefined, apiKey }),
        })
        if (!res.ok) throw new Error("Failed to update provider")
      } else {
        const res = await fetch("/api/v1/providers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
        if (!res.ok) throw new Error("Failed to create provider")
      }

      setShowForm(false)
      setEditingId(null)
      setPreset("OPENROUTER")
      setLabel("")
      setApiKey("")
      setModel("")
      setBaseUrl("")
      setBaseUrlVisible(false)
      await loadProviders()
    } catch {
      setError("Failed to save provider")
    }
  }

  async function handleTest(id: string) {
    setTestingId(id)
    setTestResult(null)
    try {
      const res = await fetch(`/api/v1/providers/${id}/test`, {
        method: "POST",
      })
      const data = await res.json()
      setTestResult({
        providerId: id,
        ok: res.ok,
        latencyMs: data.latencyMs ?? 0,
      })
    } catch {
      setTestResult({ providerId: id, ok: false, latencyMs: 0 })
    } finally {
      setTestingId(null)
    }
  }

  async function handleSetDefault(id: string) {
    try {
      const res = await fetch(`/api/v1/providers/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDefault: true }),
      })
      if (!res.ok) throw new Error("Failed to set default")
      await loadProviders()
    } catch {
      setError("Failed to set default provider")
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this provider? Interviews using it will keep their history but won't be able to retry evaluations.")) return
    try {
      const res = await fetch(`/api/v1/providers/${id}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error("Failed to delete provider")
      await loadProviders()
    } catch {
      setError("Failed to delete provider")
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      <div className="max-w-3xl mx-auto">
        <header className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">AI Providers</h1>
            <p className="text-slate-600 text-sm">
              Connect your AI provider to run interviews. Your API key is encrypted and stored securely.
            </p>
          </div>
          <Button onClick={() => setShowForm(true)} className="w-full">
            Add Provider
          </Button>
        </header>

        {error && (
          <div className="mb-4 p-3 rounded bg-danger/10 border border-destructive/20 text-destructive text-sm">
            {error}
          </div>
        )}

        {showForm && (
          <div className="mb-6 bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <h3 className="font-semibold text-slate-900 mb-4">
              {editingId ? "Edit Provider" : "Add Provider"}
            </h3>
            <ProviderForm
              preset={preset}
              label={label}
              apiKey={apiKey}
              model={model}
              baseUrl={baseUrl}
              baseUrlVisible={baseUrlVisible}
              onPresetChange={setPreset}
              onLabelChange={setLabel}
              onApiKeyChange={setApiKey}
              onModelChange={setModel}
              onBaseUrlChange={setBaseUrl}
              onToggleBaseUrl={() => setBaseUrlVisible(!baseUrlVisible)}
              _onTest={() => handleTest(editingId || "")}
              isTesting={testingId !== null}
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
              <Button onClick={handleSubmit}>
                {editingId ? "Save Changes" : "Add Provider"}
              </Button>
            </div>
          </div>
        )}

        <div className="space-y-3">
          {providers.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-slate-600">No providers configured yet.</p>
              <Button onClick={() => setShowForm(true)}>Add your first provider</Button>
            </div>
          ) : (
            providers.map((p) => (
              <ProviderCard
                key={p.id}
                provider={p}
                onTest={() => handleTest(p.id)}
                onSetDefault={handleSetDefault}
                onDelete={handleDelete}
                isTesting={testingId === p.id}
              />
            ))
          )}
        </div>

        {testResult && (
          <div className={`mt-4 p-3 rounded ${testResult.ok ? "bg-success/10 border border-success/20 text-success" : "bg-destructive/10 border border-destructive/20 text-destructive"}`}>
            {testResult.ok ? (
              <>
                <span className="text-success font-semibold">✓ Connected</span>
                <span className="text-sm text-slate-500 ml-2">({testResult.latencyMs}ms)</span>
              </>
            ) : (
              <span className="text-destructive font-semibold">✗ Connection failed</span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

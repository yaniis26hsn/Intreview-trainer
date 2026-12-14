import * as React from "react"
import { Button } from "./button.tsx"

export function ProviderCard({
  provider,
  onTest,
  onSetDefault,
  onDelete,
  isTesting,
}: {
  provider: {
    id: string
    label: string
    preset: string
    protocol: string
    baseUrl: string | null
    model: string
    keyLast4: string
    isDefault: boolean
    lastTestOk: boolean | null
    lastTestedAt: string | null
    lastUsedAt: string | null
  }
  onTest: (_id: string) => void
  onSetDefault: (_id: string) => void
  onDelete: (_id: string) => void
  isTesting: boolean
}) {
  const presetIcons: Record<string, string> = {
    OPENROUTER: "🔀",
    OPENAI: "🤖",
    ANTHROPIC: "🧠",
    GROQ: "⚡",
    GEMINI: "✨",
    OLLAMA: "🦙",
    CUSTOM: "🔧",
  }

  return (
    <div className="border border-input rounded-lg p-4 mb-3 flex items-start gap-3">
      <div className="flex-shrink-0 text-2xl">{presetIcons[provider.preset] || "🔧"}</div>
      <div className="flex-1">
        <div className="flex items-baseline gap-2">
          <h3 className="font-semibold text-slate-900">{provider.label}</h3>
          {provider.isDefault && (
            <span className="text-xs font-medium bg-success text-success-foreground px-2 py-0.5 rounded">
              Default
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500">
          {provider.preset} &nbsp;•&nbsp; {provider.model}
        </p>
        <p className="text-xs text-slate-500">
          Key ending in <span className="font-mono">{provider.keyLast4}</span>
        </p>
        <div className="flex items-center gap-2 mt-2">
          <span className={`text-xs font-medium ${provider.lastTestOk === true ? "text-success" : provider.lastTestOk === false ? "text-destructive" : "text-slate-500"}`}>
            {provider.lastTestOk === true ? "✓ Connected" : provider.lastTestOk === false ? "✗ Failed" : "⚪ Not tested"}
          </span>
          <Button variant="outline" size="sm" onClick={() => onTest(provider.id)} disabled={isTesting}>
            {isTesting ? "Testing…" : "Test"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => onSetDefault(provider.id)} disabled={provider.isDefault}>
            {provider.isDefault ? "Default" : "Set default"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => onDelete(provider.id)}>
            Delete
          </Button>
        </div>
      </div>
    </div>
  )
}

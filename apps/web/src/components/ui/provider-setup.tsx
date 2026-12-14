import * as React from "react"
import { Button } from "./button.tsx"
import { Input } from "./input.tsx"
import { Label } from "./label.tsx"

export interface ProviderCardProps {
  preset: string
  name: string
  description: string
  needsApiKey: boolean
  onSelect: (_preset: string) => void
  selected: boolean
}

export function ProviderCard({
  preset,
  name,
  description,
  needsApiKey,
  onSelect,
  selected,
}: ProviderCardProps) {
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
    <button
      onClick={() => onSelect(preset)}
      className={`flex flex-col items-center gap-2 p-3 rounded-lg border border-input transition-colors hover:bg-accent ${selected ? "bg-accent text-accent-foreground border-accent" : "bg-background text-slate-900 border-border"}`}
    >
      <div className="text-xl">{presetIcons[preset]}</div>
      <div className="text-sm font-semibold">{name}</div>
      <div className="text-xs text-slate-500 text-center">{description}</div>
      {needsApiKey && (
        <div className="text-[10px] text-warning font-medium">API key required</div>
      )}
    </button>
  )
}

export interface ProviderFormProps {
  preset: string
  label: string
  apiKey: string
  model: string
  baseUrl: string
  baseUrlVisible: boolean
  onPresetChange: (_preset: string) => void
  onLabelChange: (_value: string) => void
  onApiKeyChange: (_value: string) => void
  onModelChange: (_value: string) => void
  onBaseUrlChange: (_value: string) => void
  onToggleBaseUrl: () => void
  _onTest: () => void
  isTesting: boolean
}

export function ProviderForm({
  preset,
  label,
  apiKey,
  model,
  baseUrl,
  baseUrlVisible,
  onPresetChange,
  onLabelChange,
  onApiKeyChange,
  onModelChange,
  onBaseUrlChange,
  onToggleBaseUrl,
  _onTest,
  isTesting,
}: ProviderFormProps) {
  const presetConfig: Record<string, { name: string; description: string; needsApiKey: boolean; defaultModel: string }> = {
    OPENROUTER: { name: "OpenRouter", description: "Access 300+ models through one API", needsApiKey: true, defaultModel: "openai/gpt-4.1-mini" },
    OPENAI: { name: "OpenAI", description: "GPT models from OpenAI", needsApiKey: true, defaultModel: "gpt-4.1-mini" },
    ANTHROPIC: { name: "Anthropic", description: "Claude models from Anthropic", needsApiKey: true, defaultModel: "claude-3-5-haiku-latest" },
    GROQ: { name: "Groq", description: "Fast inference with Llama models", needsApiKey: true, defaultModel: "llama-3.3-70b-versatile" },
    GEMINI: { name: "Google Gemini", description: "Google's Gemini models", needsApiKey: true, defaultModel: "gemini-2.0-flash" },
    OLLAMA: { name: "Ollama (local)", description: "Run models locally on your machine", needsApiKey: false, defaultModel: "llama3.1" },
    CUSTOM: { name: "Custom", description: "Any OpenAI-compatible endpoint", needsApiKey: true, defaultModel: "" },
  }

  const presetConfigItem = presetConfig[preset]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {Object.entries(presetConfig).map(([key, p]) => (
          <button
            key={key}
            onClick={() => onPresetChange(key)}
            className={`flex flex-col items-center gap-2 p-3 rounded-lg border border-input transition-colors hover:bg-accent ${preset === key ? "bg-accent text-accent-foreground border-accent" : "bg-background text-slate-900 border-border"}`}
          >
            <div className="text-xl">{key}</div>
            <div className="text-sm font-semibold">{p.name}</div>
            <div className="text-xs text-slate-500 text-center">{p.description}</div>
            {p.needsApiKey && (
              <div className="text-[10px] text-warning font-medium">API key required</div>
            )}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        <div className="space-y-1">
          <Label htmlFor="label">Nickname</Label>
          <Input id="label" placeholder="e.g. My OpenRouter" value={label} onChange={(_e) => onLabelChange((_e.target as HTMLInputElement).value)} />
        </div>

        <div className="space-y-1">
          <Label htmlFor="apiKey">API Key</Label>
          <Input id="apiKey" type="password" placeholder="sk-or-v1-..." value={apiKey} onChange={(_e) => onApiKeyChange((_e.target as HTMLInputElement).value)} />
          {preset === "OLLAMA" && (
            <p className="text-xs text-slate-500">Ollama runs locally - no API key needed</p>
          )}
        </div>

        <div className="space-y-1">
          <Label htmlFor="model">Model</Label>
          <Input id="model" value={model} onChange={(_e) => onModelChange((_e.target as HTMLInputElement).value)} placeholder={presetConfigItem?.defaultModel} />
        </div>

        {baseUrlVisible && (
          <div className="space-y-1">
            <Label htmlFor="baseUrl">Base URL</Label>
            <Input id="baseUrl" value={baseUrl} onChange={(_e) => onBaseUrlChange((_e.target as HTMLInputElement).value)} placeholder="https://api.example.com/v1" />
            <button onClick={onToggleBaseUrl} className="text-xs text-primary underline underline-offset-4">
              Hide custom URL
            </button>
          </div>
        )}
        {!baseUrlVisible && preset === "CUSTOM" && (
          <button onClick={onToggleBaseUrl} className="text-xs text-primary underline underline-offset-4">
            Add custom base URL
          </button>
        )}
      </div>

      <div className="mt-6 flex justify-end">
        <Button type="submit" disabled={isTesting} className="w-full">
          {isTesting ? "Testing connection…" : "Test connection"}
        </Button>
      </div>
    </div>
  )
}

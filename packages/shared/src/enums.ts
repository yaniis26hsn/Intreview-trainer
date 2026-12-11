export const ExperienceLevel = {
  STUDENT: "STUDENT",
  JUNIOR: "JUNIOR",
  MID: "MID",
  SENIOR: "SENIOR",
  LEAD: "LEAD",
} as const

export const InterviewType = {
  HR: "HR",
  BEHAVIORAL: "BEHAVIORAL",
  TECHNICAL: "TECHNICAL",
  SITUATIONAL: "SITUATIONAL",
  GENERAL: "GENERAL",
} as const

export const Difficulty = {
  EASY: "EASY",
  MEDIUM: "MEDIUM",
  HARD: "HARD",
} as const

export const InterviewStatus = {
  IN_PROGRESS: "IN_PROGRESS",
  COMPLETED: "COMPLETED",
  ABANDONED: "ABANDONED",
} as const

export const ProviderPreset = {
  OPENROUTER: "OPENROUTER",
  OPENAI: "OPENAI",
  ANTHROPIC: "ANTHROPIC",
  GROQ: "GROQ",
  GEMINI: "GEMINI",
  OLLAMA: "OLLAMA",
  CUSTOM: "CUSTOM",
} as const

export const ProviderProtocol = {
  OPENAI_COMPATIBLE: "OPENAI_COMPATIBLE",
  ANTHROPIC: "ANTHROPIC",
} as const

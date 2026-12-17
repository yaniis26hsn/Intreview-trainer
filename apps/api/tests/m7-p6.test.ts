import { describe, it, expect, vi, beforeEach } from "vitest"
import request from "supertest"
import { createApp } from "../src/app.ts"
import { prisma } from "../src/lib/prisma.ts"

vi.mock("../src/lib/prisma.ts", () => ({
  prisma: {
    interview: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    answer: {
      create: vi.fn(),
    },
    evaluation: {
      create: vi.fn(),
    },
    question: {
      create: vi.fn(),
    },
    usageEvent: {
      create: vi.fn(),
    },
  },
}))

vi.mock("../src/ai/resolve.ts", () => ({
  resolveProvider: vi.fn(),
}))

import { resolveProvider } from "../src/ai/resolve.ts"

const QUESTION_ID = "11111111-1111-1111-1111-111111111111"
const ANSWER_TEXT = "My answer is quite detailed and explains my background well."

const mockInterview = {
  id: "interview-1",
  jobTitle: "Backend Engineer",
  experienceLevel: "MID",
  interviewType: "TECHNICAL",
  difficulty: "HARD",
  questionCount: 5,
  status: "IN_PROGRESS",
  providerConfigId: null,
  questions: [
    {
      id: QUESTION_ID,
      content: "Tell me about yourself.",
      category: "General / Introduction",
      difficulty: "HARD",
      answer: null,
    },
  ],
}

const mockEvaluation = {
  overallScore: 8,
  relevance: 8,
  clarity: 8,
  completeness: 8,
  structure: 8,
  communication: 8,
  technicalAccuracy: 8,
  strengths: ["Clear introduction"],
  weaknesses: ["No measurable result"],
  suggestions: ["Add a concrete example"],
  improvedAnswer: "I'm a software engineer...",
  justifications: {
    relevance: "Directly addresses the question.",
    clarity: "Clear and easy to follow.",
    completeness: "Covers the full answer with a result.",
    structure: "Clear situation, task, action and result.",
    communication: "Professional and concise.",
    technicalAccuracy: "Accurate and quantified.",
  },
}

const mockNextQuestion = {
  content: "What is your greatest weakness?",
  category: "Behavioral / Weakness",
  difficulty: "HARD",
}

function parseSse(text: string): Array<{ event: string; data: Record<string, unknown> }> {
  return text
    .split(/\r?\n\r?\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      let event = "message"
      const dataLines: string[] = []
      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith("event:")) event = line.slice(6).trim()
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim())
      }
      return {
        event,
        data: JSON.parse(dataLines.join("\n")) as Record<string, unknown>,
      }
    })
}

function mockProvider(overrides: { evaluateAnswer?: ReturnType<typeof vi.fn> } = {}) {
  vi.mocked(resolveProvider).mockReturnValue({
    provider: {
      evaluateAnswer:
        overrides.evaluateAnswer ?? vi.fn().mockResolvedValue(mockEvaluation),
      generateQuestion: vi.fn().mockResolvedValue(mockNextQuestion),
    } as never,
    resolved: {
      protocol: "OPENAI_COMPATIBLE",
      baseUrl: "",
      apiKey: "",
      model: "fake",
      preset: "OPENAI",
    },
  })
}

function mockPersistence() {
  vi.mocked(prisma.interview.findFirst).mockResolvedValue(mockInterview as never)
  vi.mocked(prisma.answer.create).mockResolvedValue({
    id: "answer-1",
    questionId: QUESTION_ID,
    content: ANSWER_TEXT,
    createdAt: new Date("2026-12-17T10:00:00.000Z"),
  } as never)
  vi.mocked(prisma.evaluation.create).mockResolvedValue({} as never)
  vi.mocked(prisma.question.create).mockResolvedValue({
    id: "question-2",
    order: 2,
    content: mockNextQuestion.content,
    category: mockNextQuestion.category,
    difficulty: mockNextQuestion.difficulty,
    isFollowUp: false,
  } as never)
}

describe("M7-P6 streaming answer evaluation (?stream=1)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockPersistence()
    mockProvider()
  })

  it("streams ack, evaluation, next and done, persisting the answer before evaluating", async () => {
    const app = createApp()
    const res = await request(app)
      .post("/api/v1/interviews/interview-1/answers?stream=1")
      .set("Cookie", "guest=guest-123")
      .send({ questionId: QUESTION_ID, content: ANSWER_TEXT })
      .expect(200)

    expect(res.headers["content-type"]).toContain("text/event-stream")
    const events = parseSse(res.text)
    expect(events.map((event) => event.event)).toEqual([
      "ack",
      "evaluation",
      "next",
      "done",
    ])

    const ack = events[0]!.data as {
      answer: { id: string; questionId: string }
      progress: { answered: number; total: number }
    }
    expect(ack.answer.id).toBe("answer-1")
    expect(ack.answer.questionId).toBe(QUESTION_ID)
    expect(ack.progress).toEqual({ answered: 1, total: 5 })

    const evaluation = events[1]!.data as {
      evaluation: { overallScore: number; justifications: Record<string, string> }
    }
    expect(evaluation.evaluation.overallScore).toBe(8)
    expect(evaluation.evaluation.justifications.relevance).toBe(
      "Directly addresses the question.",
    )

    const next = events[2]!.data as {
      nextQuestion: { content: string } | null
      interviewStatus: string
    }
    expect(next.nextQuestion?.content).toBe(mockNextQuestion.content)
    expect(next.interviewStatus).toBe("IN_PROGRESS")

    const done = events[3]!.data as {
      interviewStatus: string
      progress: { answered: number; total: number }
    }
    expect(done.interviewStatus).toBe("IN_PROGRESS")
    expect(done.progress).toEqual({ answered: 1, total: 5 })

    // Answer row is written first, then the evaluation row.
    expect(vi.mocked(prisma.answer.create)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(prisma.evaluation.create)).toHaveBeenCalledTimes(1)
    const answerOrder = vi.mocked(prisma.answer.create).mock.invocationCallOrder[0]!
    const evaluationOrder = vi.mocked(prisma.evaluation.create).mock
      .invocationCallOrder[0]!
    expect(answerOrder).toBeLessThan(evaluationOrder)

    const evaluationWrite = vi.mocked(prisma.evaluation.create).mock.calls[0]![0]
    expect(evaluationWrite.data).toMatchObject({
      answerId: "answer-1",
      promptVersion: "evaluate@3",
      justifications: mockEvaluation.justifications,
    })
    expect(evaluationWrite.data.signals).toBeDefined()
  })

  it("emits ack then an error event when evaluation fails, leaving the answer saved", async () => {
    mockProvider({ evaluateAnswer: vi.fn().mockRejectedValue(new Error("provider down")) })

    const app = createApp()
    const res = await request(app)
      .post("/api/v1/interviews/interview-1/answers?stream=1")
      .set("Cookie", "guest=guest-123")
      .send({ questionId: QUESTION_ID, content: ANSWER_TEXT })
      .expect(200)

    const events = parseSse(res.text)
    expect(events.map((event) => event.event)).toEqual(["ack", "error"])
    expect(events[1]!.data).toMatchObject({
      code: "EVALUATION_FAILED",
      retryable: true,
      answerId: "answer-1",
    })
    expect(vi.mocked(prisma.answer.create)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(prisma.evaluation.create)).not.toHaveBeenCalled()
  })

  it("sends the first stream event before a slow provider resolves (< 1.5 s, AC5)", async () => {
    const slowEvaluation = vi.fn(
      () =>
        new Promise((resolve) => {
          setTimeout(() => resolve(mockEvaluation), 300)
        }),
    )
    mockProvider({ evaluateAnswer: slowEvaluation })

    const app = createApp()
    const server = app.listen(0)
    await new Promise<void>((resolve) => server.once("listening", () => resolve()))
    const address = server.address()
    const port = typeof address === "object" && address ? address.port : 0

    try {
      const started = Date.now()
      const res = await fetch(
        `http://127.0.0.1:${port}/api/v1/interviews/interview-1/answers?stream=1`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: "guest=guest-123",
            Accept: "text/event-stream",
          },
          body: JSON.stringify({ questionId: QUESTION_ID, content: ANSWER_TEXT }),
        },
      )
      expect(res.status).toBe(200)
      expect(res.headers.get("content-type")).toContain("text/event-stream")
      expect(res.body).not.toBeNull()

      const reader = res.body!.getReader()
      const decoder = new TextDecoder()
      const first = await reader.read()
      const firstEventMs = Date.now() - started
      let text = decoder.decode(first.value, { stream: true })

      expect(firstEventMs).toBeLessThan(1500)
      expect(text).toContain("event: ack")
      expect(text).not.toContain("event: evaluation")

      for (;;) {
        const chunk = await reader.read()
        if (chunk.done) break
        text += decoder.decode(chunk.value, { stream: true })
      }
      text += decoder.decode()
      expect(text).toContain("event: evaluation")
      expect(text).toContain("event: next")
      expect(text).toContain("event: done")
    } finally {
      server.closeAllConnections()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })
})

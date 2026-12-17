import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { useParams, useNavigate } from "react-router"
import { InterviewRoom } from "./InterviewRoom.tsx"

vi.mock("react-router", () => ({
  useParams: vi.fn(),
  useNavigate: vi.fn(),
}))

const EVALUATION = {
  overallScore: 7.5,
  relevance: 8,
  clarity: 7,
  completeness: 7,
  structure: 8,
  communication: 7,
  technicalAccuracy: 7,
  strengths: ["Clear introduction"],
  weaknesses: ["Needs detail"],
  suggestions: ["Add example"],
  improvedAnswer: "Improved answer text.",
  justifications: {
    relevance: "Directly addresses the question.",
    clarity: "Mostly clear and structured.",
  },
}

const NEXT_QUESTION = {
  id: "q-2",
  content: "What is your weakness?",
  category: "Behavioral",
  difficulty: "HARD",
  order: 2,
}

function loadingResponse(): Response {
  return new Response(
    JSON.stringify({
      interview: {
        id: "interview-1",
        jobTitle: "Backend Engineer",
        interviewType: "TECHNICAL",
        difficulty: "HARD",
        questionCount: 5,
      },
      question: {
        id: "q-1",
        content: "Tell me about yourself.",
        category: "General",
        difficulty: "HARD",
        order: 1,
      },
      progress: { answered: 0, total: 5 },
      interviewStatus: "IN_PROGRESS",
    }),
    { status: 200 },
  )
}

function sseResponse(stream: ReadableStream<Uint8Array>): Response {
  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream; charset=utf-8" },
  })
}

function sseChunk(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(
    `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`,
  )
}

async function submitAnswer() {
  render(<InterviewRoom />)
  const textarea = await screen.findByPlaceholderText("Type your answer here...")
  fireEvent.change(textarea, { target: { value: "My detailed answer here." } })
  fireEvent.submit(screen.getByText(/submit answer/i))
}

describe("M7 streaming evaluation (InterviewRoom)", () => {
  const mockNavigate = vi.fn()

  beforeEach(() => {
    vi.mocked(useParams).mockReturnValue({ id: "interview-1" })
    vi.mocked(useNavigate).mockReturnValue(mockNavigate)
    mockNavigate.mockReset()
    global.fetch = vi.fn()
  })

  it("shows the saved ack first and fills the panel as evaluation events arrive", async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>
    const stream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        controller = ctrl
      },
    })
    vi.mocked(global.fetch)
      .mockResolvedValueOnce(loadingResponse())
      .mockResolvedValueOnce(sseResponse(stream))

    await submitAnswer()

    controller.enqueue(
      sseChunk("ack", {
        answer: {
          id: "answer-1",
          questionId: "q-1",
          content: "My detailed answer here.",
          createdAt: "2026-12-17T10:00:00.000Z",
        },
        progress: { answered: 1, total: 5 },
      }),
    )

    await waitFor(() => {
      expect(screen.getByText("Answer saved. Evaluating…")).toBeInTheDocument()
    })
    expect(screen.queryByText("Feedback")).not.toBeInTheDocument()

    // Streaming endpoint used, no non-streaming fallback request.
    expect(vi.mocked(global.fetch)).toHaveBeenCalledTimes(2)
    expect(String(vi.mocked(global.fetch).mock.calls[1]![0])).toContain("?stream=1")

    controller.enqueue(sseChunk("evaluation", { evaluation: EVALUATION }))
    await waitFor(() => {
      expect(screen.getByText("Feedback")).toBeInTheDocument()
    })
    expect(screen.getByText("7.5")).toBeInTheDocument()
    expect(screen.getByText("Directly addresses the question.")).toBeInTheDocument()
    expect(screen.queryByText("Answer saved. Evaluating…")).not.toBeInTheDocument()

    controller.enqueue(
      sseChunk("next", {
        nextQuestion: NEXT_QUESTION,
        interviewStatus: "IN_PROGRESS",
        progress: { answered: 1, total: 5 },
      }),
    )
    controller.enqueue(
      sseChunk("done", {
        answer: {
          id: "answer-1",
          questionId: "q-1",
          content: "My detailed answer here.",
          createdAt: "2026-12-17T10:00:00.000Z",
        },
        evaluation: EVALUATION,
        nextQuestion: NEXT_QUESTION,
        interviewStatus: "IN_PROGRESS",
        progress: { answered: 1, total: 5 },
      }),
    )
    controller.close()
    await waitFor(() => {
      expect(screen.getByText("Feedback")).toBeInTheDocument()
    })
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it("falls back to a plain JSON evaluation when streaming is unsupported", async () => {
    vi.mocked(global.fetch)
      .mockResolvedValueOnce(loadingResponse())
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            answer: {
              id: "answer-1",
              questionId: "q-1",
              content: "My detailed answer here.",
              createdAt: "2026-12-17T10:00:00.000Z",
            },
            evaluation: EVALUATION,
            nextQuestion: NEXT_QUESTION,
            interviewStatus: "IN_PROGRESS",
            progress: { answered: 1, total: 5 },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      )

    await submitAnswer()

    await waitFor(() => {
      expect(screen.getByText("Feedback")).toBeInTheDocument()
    })
    expect(screen.getByText("7.5")).toBeInTheDocument()
    // No second submit: the JSON response was applied directly.
    expect(vi.mocked(global.fetch)).toHaveBeenCalledTimes(2)
  })

  it("retries non-streaming when the streaming request itself fails", async () => {
    vi.mocked(global.fetch)
      .mockResolvedValueOnce(loadingResponse())
      .mockRejectedValueOnce(new TypeError("network error"))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            answer: {
              id: "answer-1",
              questionId: "q-1",
              content: "My detailed answer here.",
              createdAt: "2026-12-17T10:00:00.000Z",
            },
            evaluation: EVALUATION,
            nextQuestion: NEXT_QUESTION,
            interviewStatus: "IN_PROGRESS",
            progress: { answered: 1, total: 5 },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      )

    await submitAnswer()

    await waitFor(() => {
      expect(screen.getByText("Feedback")).toBeInTheDocument()
    })
    expect(vi.mocked(global.fetch)).toHaveBeenCalledTimes(3)
    expect(String(vi.mocked(global.fetch).mock.calls[1]![0])).toContain("?stream=1")
    expect(vi.mocked(global.fetch).mock.calls[2]![0]).toBe(
      "/api/v1/interviews/interview-1/answers",
    )
  })

  it("leaves the answer saved and shows retry when the stream drops mid-way", async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>
    const stream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        controller = ctrl
      },
    })
    vi.mocked(global.fetch)
      .mockResolvedValueOnce(loadingResponse())
      .mockResolvedValueOnce(sseResponse(stream))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ evaluation: EVALUATION }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )

    await submitAnswer()

    controller.enqueue(
      sseChunk("ack", {
        answer: {
          id: "answer-42",
          questionId: "q-1",
          content: "My detailed answer here.",
          createdAt: "2026-12-17T10:00:00.000Z",
        },
        progress: { answered: 1, total: 5 },
      }),
    )
    await waitFor(() => {
      expect(screen.getByText("Answer saved. Evaluating…")).toBeInTheDocument()
    })

    controller.error(new Error("connection dropped"))

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/Connection lost/i)
    })
    expect(screen.queryByText("Feedback")).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Retry evaluation" }))

    await waitFor(() => {
      expect(screen.getByText("Feedback")).toBeInTheDocument()
    })
    expect(screen.getByText("7.5")).toBeInTheDocument()
    const retryCall = vi.mocked(global.fetch).mock.calls[2]
    expect(retryCall![0]).toBe(
      "/api/v1/interviews/interview-1/answers/answer-42/retry-evaluation",
    )
    expect(retryCall![1]).toEqual({ method: "POST" })
  })

  it("shows retry when the stream reports an evaluation error", async () => {
    const body =
      'event: ack\ndata: {"answer":{"id":"answer-9","questionId":"q-1","content":"x","createdAt":"2026-12-17T10:00:00.000Z"},"progress":{"answered":1,"total":5}}\n\n' +
      'event: error\ndata: {"code":"EVALUATION_FAILED","message":"Evaluation failed. Your answer is saved — retry the evaluation.","retryable":true,"answerId":"answer-9"}\n\n'
    vi.mocked(global.fetch)
      .mockResolvedValueOnce(loadingResponse())
      .mockResolvedValueOnce(
        new Response(body, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        }),
      )

    await submitAnswer()

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/retry the evaluation/i)
    })
    expect(
      screen.getByRole("button", { name: "Retry evaluation" }),
    ).toBeInTheDocument()
  })

  it("navigates to the report when a streamed answer completes the interview", async () => {
    const body =
      'event: ack\ndata: {"answer":{"id":"answer-1","questionId":"q-1","content":"x","createdAt":"2026-12-17T10:00:00.000Z"},"progress":{"answered":5,"total":5}}\n\n' +
      `event: evaluation\ndata: ${JSON.stringify({ evaluation: EVALUATION })}\n\n` +
      'event: next\ndata: {"nextQuestion":null,"interviewStatus":"COMPLETED","progress":{"answered":5,"total":5}}\n\n' +
      'event: done\ndata: {"nextQuestion":null,"interviewStatus":"COMPLETED","progress":{"answered":5,"total":5}}\n\n'
    vi.mocked(global.fetch)
      .mockResolvedValueOnce(loadingResponse())
      .mockResolvedValueOnce(
        new Response(body, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        }),
      )

    await submitAnswer()

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/interview/interview-1/report")
    })
  })
})

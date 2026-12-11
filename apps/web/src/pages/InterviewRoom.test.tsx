import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { useParams, useNavigate } from "react-router"
import { InterviewRoom } from "./InterviewRoom.tsx"

vi.mock("react-router", () => ({
  useParams: vi.fn(),
  useNavigate: vi.fn(),
}))

describe("InterviewRoom", () => {
  const mockParams = { id: "interview-1" }
  const mockNavigate = vi.fn()

  beforeEach(() => {
    vi.mocked(useParams).mockReturnValue(mockParams)
    vi.mocked(useNavigate).mockReturnValue(mockNavigate)
    global.fetch = vi.fn()
  })

  it("renders loading state initially", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(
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
        }),
        { status: 200 }
      )
    )
    render(<InterviewRoom />)
    // Loading spinner is shown initially
    expect(screen.getByTestId("loading-spinner")).toBeInTheDocument()
    // Wait for data to load
    await waitFor(() => {
      expect(screen.getByText("Tell me about yourself.")).toBeInTheDocument()
    })
  })

  it("renders the question and answer editor", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(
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
        }),
        { status: 200 }
      )
    )
    render(<InterviewRoom />)
    expect(await screen.findByText("Tell me about yourself.")).toBeInTheDocument()
    expect(screen.getByPlaceholderText("Type your answer here...")).toBeInTheDocument()
  })

  it("submits an answer and shows evaluation", async () => {
    vi.mocked(global.fetch)
      .mockResolvedValueOnce(
        new Response(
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
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            evaluation: {
              overallScore: 7.5,
              relevance: 8,
              clarity: 7,
              completeness: 7,
              structure: 8,
              communication: 7,
              strengths: ["Clear introduction"],
              weaknesses: ["Needs detail"],
              suggestions: ["Add example"],
              improvedAnswer: "Improved answer text.",
            },
            nextQuestion: {
              id: "q-2",
              content: "What is your weakness?",
              category: "Behavioral",
              difficulty: "HARD",
              order: 2,
            },
            interviewStatus: "IN_PROGRESS",
            progress: { answered: 1, total: 5 },
          }),
          { status: 201 }
        )
      )

    render(<InterviewRoom />)
    const textarea = await screen.findByPlaceholderText("Type your answer here...")
    fireEvent.change(textarea, { target: { value: "My detailed answer here." } })
    fireEvent.submit(screen.getByText(/submit answer/i))
    await waitFor(() => {
      expect(screen.getByText("Feedback")).toBeInTheDocument()
    })
    expect(screen.getByText("7.5")).toBeInTheDocument()
  })
})

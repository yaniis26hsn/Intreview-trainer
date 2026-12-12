import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import { useParams, useNavigate } from "react-router"
import { ReportPage } from "./ReportPage.tsx"

vi.mock("react-router", () => ({
  useParams: vi.fn(),
  useNavigate: vi.fn(),
}))

describe("ReportPage", () => {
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
            questionCount: 2,
            overallScore: 7,
            completedAt: "2026-12-12T14:58:40Z",
          },
          summary: {
            overallScore: 7,
            byCategory: { Communication: 7 },
            strongestAreas: ["Communication"],
            weakestAreas: ["Completeness"],
            recommendations: ["Practice STAR"],
            suggestedTopics: ["Behavioral"],
            closingMessage: "Great job!",
          },
          questions: [],
        }),
        { status: 200 }
      )
    )
    render(<ReportPage />)
    // Loading spinner shows first
    expect(screen.getByTestId("loading-spinner")).toBeInTheDocument()
    // Then data loads
    await waitFor(() => {
      expect(screen.queryByTestId("loading-spinner")).not.toBeInTheDocument()
    })
    await waitFor(() => {
      expect(screen.getByText("Interview Complete")).toBeInTheDocument()
    })
  })

  it("renders the report with score and questions", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          interview: {
            id: "interview-1",
            jobTitle: "Backend Engineer",
            interviewType: "TECHNICAL",
            difficulty: "HARD",
            questionCount: 2,
            overallScore: 7,
            completedAt: "2026-12-12T14:58:40Z",
          },
          summary: {
            overallScore: 7,
            byCategory: { Communication: 7, "Technical Knowledge": 7, "Problem Solving": 7 },
            strongestAreas: ["Communication"],
            weakestAreas: ["Completeness"],
            recommendations: ["Practice STAR method answers"],
            suggestedTopics: ["Behavioral questions"],
            closingMessage: "Great job!",
          },
          questions: [
            {
              id: "q-1",
              order: 1,
              content: "Tell me about yourself.",
              category: "General",
              difficulty: "HARD",
              answer: { id: "a-1", content: "My answer 1." },
              evaluation: {
                overallScore: 8,
                relevance: 8,
                clarity: 8,
                completeness: 8,
                structure: 7,
                communication: 8,
                technicalAccuracy: 8,
                strengths: ["Clear introduction"],
                weaknesses: ["Brief"],
                suggestions: ["Add detail"],
                improvedAnswer: "Better answer 1.",
              },
            },
          ],
        }),
        { status: 200 }
      )
    )
    render(<ReportPage />)
    await waitFor(() => {
      // Main score hero (text-6xl)
      expect(screen.getByText("7.0", { selector: "span.text-6xl" })).toBeInTheDocument()
      expect(screen.getByText("Tell me about yourself.")).toBeInTheDocument()
    })
  })

  it("shows not found state when fetch fails", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: "Not found" } }), { status: 404 })
    )
    render(<ReportPage />)
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/")
    })
  })
})

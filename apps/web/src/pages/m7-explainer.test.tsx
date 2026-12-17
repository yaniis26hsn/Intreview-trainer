import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { useParams, useNavigate } from "react-router"
import { ReportPage } from "./ReportPage.tsx"
import { EvaluationPanel } from "../components/ui/evaluation-panel.tsx"

vi.mock("react-router", () => ({
  useParams: vi.fn(),
  useNavigate: vi.fn(),
}))

const JUSTIFICATIONS = {
  relevance: "Directly addresses the question.",
  clarity: "Clear and easy to follow.",
  completeness: "Covers the full answer with a result.",
  structure: "Clear situation, action and result.",
  communication: "Professional and concise.",
  technicalAccuracy: "Accurate and quantified.",
}

describe("M7-P5 Why this score explainer", () => {
  beforeEach(() => {
    vi.mocked(useParams).mockReturnValue({ id: "interview-1" })
    vi.mocked(useNavigate).mockReturnValue(vi.fn())
    global.fetch = vi.fn()
  })

  it("renders one-line justifications in the evaluation panel", () => {
    render(
      <EvaluationPanel
        evaluation={{
          overallScore: 8,
          relevance: 8,
          clarity: 8,
          completeness: 8,
          structure: 8,
          communication: 8,
          technicalAccuracy: 8,
          strengths: ["Clear"],
          weaknesses: [],
          suggestions: [],
          improvedAnswer: "Better.",
          justifications: JUSTIFICATIONS,
        }}
        onRetryEvaluation={() => {}}
        isEvaluating={false}
      />,
    )
    expect(screen.getByLabelText("Why this score?")).toBeInTheDocument()
    expect(screen.getByText("Directly addresses the question.")).toBeInTheDocument()
    expect(screen.getByText("Clear and easy to follow.")).toBeInTheDocument()
  })

  it("renders without justifications for older evaluations", () => {
    render(
      <EvaluationPanel
        evaluation={{
          overallScore: 7,
          relevance: 7,
          clarity: 7,
          completeness: 7,
          structure: 7,
          communication: 7,
          technicalAccuracy: null,
          strengths: ["Clear"],
          weaknesses: [],
          suggestions: [],
          improvedAnswer: "Better.",
        }}
        onRetryEvaluation={() => {}}
        isEvaluating={false}
      />,
    )
    expect(screen.getByText("Relevance")).toBeInTheDocument()
    expect(screen.queryByText("Directly addresses the question.")).not.toBeInTheDocument()
  })

  it("renders per-criterion justifications in the interview report", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          interview: {
            id: "interview-1",
            jobTitle: "Backend Engineer",
            interviewType: "TECHNICAL",
            difficulty: "HARD",
            questionCount: 1,
            overallScore: 8,
            completedAt: "2026-12-12T14:58:40Z",
          },
          summary: {
            overallScore: 8,
            byCategory: { Communication: 8 },
            strongestAreas: ["Communication"],
            weakestAreas: [],
            recommendations: ["Keep practising"],
            suggestedTopics: [],
            closingMessage: "Great job!",
          },
          questions: [
            {
              id: "q-1",
              order: 1,
              content: "Describe a hard problem.",
              category: "Technical",
              difficulty: "HARD",
              answer: { id: "a-1", content: "My answer." },
              evaluation: {
                overallScore: 8,
                relevance: 8,
                clarity: 8,
                completeness: 8,
                structure: 8,
                communication: 8,
                technicalAccuracy: 8,
                strengths: ["Clear"],
                weaknesses: [],
                suggestions: [],
                improvedAnswer: "Better answer.",
                justifications: JUSTIFICATIONS,
              },
            },
          ],
        }),
        { status: 200 },
      ),
    )

    render(<ReportPage />)
    const summary = await screen.findByText("View feedback")
    fireEvent.click(summary)
    await waitFor(() => {
      expect(screen.getByText("Why this score?")).toBeInTheDocument()
      expect(screen.getByText("Covers the full answer with a result.")).toBeInTheDocument()
    })
  })
})

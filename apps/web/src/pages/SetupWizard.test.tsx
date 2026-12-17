import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, waitFor, fireEvent } from "@testing-library/react"
import { useNavigate, useSearchParams } from "react-router"
import { SetupWizard } from "./SetupWizard.tsx"

vi.mock("react-router", () => ({
  useNavigate: vi.fn(),
  useSearchParams: vi.fn(),
}))

const metaConfig = {
  questionCountRange: [2, 10],
  interviewTypes: [
    {
      value: "HR",
      label: "HR",
      description: "Motivation and fit.",
      exampleQuestion: "Why this role?",
      categories: ["HR / Motivation"],
    },
    {
      value: "TECHNICAL",
      label: "Technical",
      description: "Depth and trade-offs.",
      exampleQuestion: "Design a URL shortener.",
      categories: ["Technical / System Design"],
    },
    {
      value: "SERVER_ADDED_TYPE",
      label: "New Type From Server",
      description: "A type only the server knows about.",
      exampleQuestion: "A brand-new example question?",
      categories: ["Custom / New"],
    },
  ],
  difficulties: [
    { value: "EASY", label: "Easy", description: "Fundamentals." },
    { value: "MEDIUM", label: "Medium", description: "Applied trade-offs." },
    { value: "HARD", label: "Hard", description: "Design and scale." },
  ],
  experienceLevels: [
    { value: "STUDENT", label: "Student" },
    { value: "MID", label: "Mid-level" },
  ],
}

describe("SetupWizard (config-driven)", () => {
  const mockNavigate = vi.fn()

  beforeEach(() => {
    vi.mocked(useNavigate).mockReturnValue(mockNavigate)
    vi.mocked(useSearchParams).mockReturnValue([new URLSearchParams(), vi.fn()])
    global.fetch = vi.fn()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it("renders all interview options from /meta/config without a frontend deploy", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(metaConfig), { status: 200 }),
    )
    render(<SetupWizard />)

    await waitFor(() => {
      expect(screen.getByLabelText("Interview type")).toBeInTheDocument()
    })

    const typeSelect = screen.getByLabelText("Interview type") as HTMLSelectElement
    const typeValues = Array.from(typeSelect.options).map((o) => o.value)
    expect(typeValues).toEqual(["HR", "TECHNICAL", "SERVER_ADDED_TYPE"])
    expect(screen.getByRole("option", { name: "New Type From Server" })).toBeInTheDocument()

    const difficultySelect = screen.getByLabelText("Difficulty") as HTMLSelectElement
    expect(Array.from(difficultySelect.options).map((o) => o.value)).toEqual([
      "EASY",
      "MEDIUM",
      "HARD",
    ])

    const experienceSelect = screen.getByLabelText("Experience level") as HTMLSelectElement
    expect(Array.from(experienceSelect.options).map((o) => o.value)).toEqual(["STUDENT", "MID"])

    const countInput = screen.getByLabelText("Number of questions") as HTMLInputElement
    expect(countInput.min).toBe("2")
    expect(countInput.max).toBe("10")
  })

  it("shows type description and example question for the selected type", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(metaConfig), { status: 200 }),
    )
    render(<SetupWizard />)
    await waitFor(() => {
      expect(screen.getByLabelText("Interview type")).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText("Interview type"), {
      target: { value: "SERVER_ADDED_TYPE" },
    })
    expect(screen.getByText("A type only the server knows about.")).toBeInTheDocument()
    expect(screen.getByText("Example: A brand-new example question?")).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText("Interview type"), {
      target: { value: "TECHNICAL" },
    })
    expect(screen.getByText("Depth and trade-offs.")).toBeInTheDocument()
    expect(screen.getByText("Example: Design a URL shortener.")).toBeInTheDocument()
  })

  it("shows the difficulty explanation and updates it with the selection", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(metaConfig), { status: 200 }),
    )
    render(<SetupWizard />)
    await waitFor(() => {
      expect(screen.getByLabelText("Difficulty")).toBeInTheDocument()
    })

    expect(screen.getByText("Applied trade-offs.")).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Difficulty"), { target: { value: "HARD" } })
    expect(screen.getByText("Design and scale.")).toBeInTheDocument()
  })

  it("submits the selected values to create an interview", async () => {
    vi.mocked(global.fetch)
      .mockResolvedValueOnce(new Response(JSON.stringify(metaConfig), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [] }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ interview: { id: "interview-42" } }), { status: 201 }),
      )
    render(<SetupWizard />)
    await waitFor(() => {
      expect(screen.getByLabelText("Interview type")).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText("Target job title"), {
      target: { value: "Data Analyst" },
    })
    fireEvent.change(screen.getByLabelText("Experience level"), {
      target: { value: "STUDENT" },
    })
    fireEvent.change(screen.getByLabelText("Difficulty"), {
      target: { value: "HARD" },
    })
    fireEvent.change(screen.getByLabelText("Interview type"), {
      target: { value: "TECHNICAL" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Start interview" }))

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/interview/interview-42")
    })
    const call = vi
      .mocked(global.fetch)
      .mock.calls.find((c) => c[0] === "/api/v1/interviews" && (c[1] as { method?: string })?.method === "POST")
    expect(call?.[0]).toBe("/api/v1/interviews")
    const init = call?.[1] as { body?: string } | undefined
    expect(JSON.parse(String(init?.body))).toEqual({
      jobTitle: "Data Analyst",
      experienceLevel: "STUDENT",
      interviewType: "TECHNICAL",
      difficulty: "HARD",
      questionCount: 5,
    })
  })

  it("lets an account holder attach a parsed CV and sends cvId", async () => {
    const cvId = "11111111-1111-4111-8111-111111111111"
    vi.mocked(global.fetch).mockImplementation(async (input) => {
      const url = String(input)
      if (url === "/api/v1/meta/config") {
        return new Response(JSON.stringify(metaConfig), { status: 200 })
      }
      if (url === "/api/v1/cv") {
        return new Response(
          JSON.stringify({
            items: [
              { id: cvId, fileName: "alex-cv.pdf", status: "PARSED" },
              { id: "broken-id", fileName: "scan.pdf", status: "FAILED" },
            ],
          }),
          { status: 200 },
        )
      }
      return new Response(
        JSON.stringify({ interview: { id: "interview-77" } }),
        { status: 201 },
      )
    })
    render(<SetupWizard />)

    await waitFor(() => {
      expect(screen.getByLabelText("CV (optional)")).toBeInTheDocument()
    })
    await waitFor(() => {
      expect(screen.getByRole("option", { name: "alex-cv.pdf" })).toBeInTheDocument()
    })
    expect(screen.queryByRole("option", { name: "scan.pdf" })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText("CV (optional)"), { target: { value: cvId } })
    fireEvent.click(screen.getByRole("button", { name: "Start interview" }))
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/interview/interview-77")
    })
    const createCall = vi
      .mocked(global.fetch)
      .mock.calls.find(
        (c) => c[0] === "/api/v1/interviews" && (c[1] as { method?: string })?.method === "POST",
      )
    const body = JSON.parse(String((createCall?.[1] as { body?: string } | undefined)?.body))
    expect(body.cvId).toBe(cvId)
  })

  it("pre-selects a CV passed from the CV page (?cvId=...)", async () => {
    const cvId = "11111111-1111-4111-8111-111111111111"
    vi.mocked(useSearchParams).mockReturnValue([
      new URLSearchParams(`cvId=${cvId}`),
      vi.fn(),
    ])
    vi.mocked(global.fetch).mockImplementation(async (input) => {
      const url = String(input)
      if (url === "/api/v1/meta/config") {
        return new Response(JSON.stringify(metaConfig), { status: 200 })
      }
      return new Response(
        JSON.stringify({ items: [{ id: cvId, fileName: "alex-cv.pdf", status: "PARSED" }] }),
        { status: 200 },
      )
    })
    render(<SetupWizard />)
    await waitFor(() => {
      expect((screen.getByLabelText("CV (optional)") as HTMLSelectElement).value).toBe(cvId)
    })
  })

  it("pre-fills the interview type from a practise link (?interviewType=TECHNICAL)", async () => {
    vi.mocked(useSearchParams).mockReturnValue([
      new URLSearchParams("interviewType=TECHNICAL"),
      vi.fn(),
    ])
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(metaConfig), { status: 200 }),
    )
    render(<SetupWizard />)

    await waitFor(() => {
      expect(screen.getByLabelText("Interview type")).toBeInTheDocument()
    })
    expect((screen.getByLabelText("Interview type") as HTMLSelectElement).value).toBe(
      "TECHNICAL",
    )
    expect(screen.getByText("Depth and trade-offs.")).toBeInTheDocument()
  })

  it("falls back to the default type when the URL pre-fill is unknown", async () => {
    vi.mocked(useSearchParams).mockReturnValue([
      new URLSearchParams("interviewType=NOT_A_TYPE"),
      vi.fn(),
    ])
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(metaConfig), { status: 200 }),
    )
    render(<SetupWizard />)

    await waitFor(() => {
      expect(screen.getByLabelText("Interview type")).toBeInTheDocument()
    })
    expect((screen.getByLabelText("Interview type") as HTMLSelectElement).value).toBe("HR")
  })
})

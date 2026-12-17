import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react"
import { MemoryRouter } from "react-router"
import { DashboardPage } from "./DashboardPage.tsx"

const statsFixture = {
  totals: {
    interviews: 12,
    completed: 10,
    averageScore: 7.3,
    bestScore: 8.5,
  },
  byCategory: {
    Communication: 7.5,
    "Technical Knowledge": 5.2,
    "Problem Solving": 7.5,
    "Answer Structure": 5.5,
  },
  progression: [
    {
      date: "2026-02-01",
      score: 6,
      interviewId: "interview-1",
      jobTitle: "Backend Engineer",
      interviewType: "TECHNICAL",
    },
    {
      date: "2026-02-10",
      score: 7.4,
      interviewId: "interview-2",
      jobTitle: "Platform Engineer",
      interviewType: "TECHNICAL",
    },
  ],
  commonWeaknesses: [
    { label: "No measurable results", count: 3 },
    { label: "Vague", count: 1 },
  ],
  recentInterviews: [
    {
      id: "interview-2",
      jobTitle: "Platform Engineer",
      interviewType: "TECHNICAL",
      difficulty: "HARD",
      status: "COMPLETED",
      overallScore: 7.4,
      createdAt: "2026-02-10T10:00:00.000Z",
      completedAt: "2026-02-10T11:00:00.000Z",
    },
  ],
  range: "all",
}

function renderDashboard(initialEntry = "/dashboard") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <DashboardPage />
    </MemoryRouter>,
  )
}

describe("DashboardPage", () => {
  beforeEach(() => {
    global.fetch = vi.fn()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it("shows a teaching empty state instead of zeros when there are 0 interviews", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          totals: { interviews: 0, completed: 0, averageScore: null, bestScore: null },
          byCategory: {},
          progression: [],
          commonWeaknesses: [],
          recentInterviews: [],
          range: "all",
        }),
        { status: 200 },
      ),
    )
    renderDashboard()

    await waitFor(() => {
      expect(screen.getByText("No interviews yet")).toBeInTheDocument()
    })
    expect(
      screen.getByText(/Your dashboard starts telling a story after your first interview/),
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Start your first interview" })).toHaveAttribute(
      "href",
      "/interview/new",
    )
    expect(screen.queryByLabelText("Interview totals")).not.toBeInTheDocument()
  })

  it("explains that charts need at least two interviews when only one exists", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ...statsFixture,
          totals: { interviews: 1, completed: 1, averageScore: 7, bestScore: 7 },
          progression: [statsFixture.progression[0]],
        }),
        { status: 200 },
      ),
    )
    renderDashboard()

    await waitFor(() => {
      expect(screen.getByText("Score progression")).toBeInTheDocument()
    })
    expect(
      screen.getByText("Complete one more interview to see your score progression chart."),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        "Category averages appear once you have completed at least two interviews.",
      ),
    ).toBeInTheDocument()
  })

  it("renders KPIs, progression tooltip with report link, weakness counts and practice links", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(statsFixture), { status: 200 }),
    )
    renderDashboard()

    await waitFor(() => {
      expect(screen.getByText("Progress Dashboard")).toBeInTheDocument()
    })
    const totals = within(screen.getByLabelText("Interview totals"))
    expect(totals.getByText("12")).toBeInTheDocument()
    expect(totals.getByText("10")).toBeInTheDocument()
    expect(totals.getByText("7.3")).toBeInTheDocument()
    expect(totals.getByText("8.5")).toBeInTheDocument()

    // Progression chart has an accessible name and tooltip link to the report
    expect(
      screen.getByRole("img", { name: "Score progression over completed interviews" }),
    ).toBeInTheDocument()
    const tooltip = screen.getByTestId("progression-tooltip")
    expect(tooltip).toHaveTextContent("Platform Engineer")
    expect(tooltip).toHaveTextContent("7.4 / 10")
    expect(tooltip.querySelector("a")).toHaveAttribute("href", "/interview/interview-2/report")

    // Weakness aggregation displays count and practice link tied to weakest category
    expect(screen.getByText("No measurable results")).toBeInTheDocument()
    expect(screen.getByText("(3×)")).toBeInTheDocument()
    const practiceLinks = screen.getAllByRole("link", { name: "Practise this weakness" })
    expect(practiceLinks[0]).toHaveAttribute("href", "/interview/new?interviewType=TECHNICAL")
    expect(screen.getByText("Weakest area:")).toHaveTextContent("Technical Knowledge")

    // Recent interviews include a report link
    const reportLinks = screen.getAllByRole("link", { name: "View report" })
    expect(reportLinks.length).toBeGreaterThanOrEqual(1)
    for (const link of reportLinks) {
      expect(link).toHaveAttribute("href", "/interview/interview-2/report")
    }
  })

  it("toggles accessible table views for both charts", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(statsFixture), { status: 200 }),
    )
    renderDashboard()

    await waitFor(() => {
      expect(screen.getByText("Score progression")).toBeInTheDocument()
    })

    const toggles = screen.getAllByRole("button", { name: "Show table view" })
    expect(toggles).toHaveLength(2)

    fireEvent.click(toggles[0]!)
    expect(screen.getByRole("table", { name: "Score progression table" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Show chart" })).toBeInTheDocument()

    fireEvent.click(screen.getAllByRole("button", { name: "Show table view" })[0]!)
    expect(screen.getByRole("table", { name: "Category averages table" })).toBeInTheDocument()

    // Category values are rendered as text, not colour alone
    expect(screen.getByText("5.2")).toBeInTheDocument()
  })

  it("reads the range from the URL and refetches when the range changes", async () => {
    vi.mocked(global.fetch).mockImplementation(async (input) => {
      const url = String(input)
      return new Response(
        JSON.stringify({ ...statsFixture, range: url.includes("30d") ? "30d" : "all" }),
        { status: 200 },
      )
    })
    renderDashboard("/dashboard?range=30d")

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith("/api/v1/stats?range=30d")
    })
    expect(
      screen.getByRole("button", { name: "30 days" }),
    ).toHaveAttribute("aria-pressed", "true")

    fireEvent.click(screen.getByRole("button", { name: "90 days" }))
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith("/api/v1/stats?range=90d")
    })
    expect(
      screen.getByRole("button", { name: "90 days" }),
    ).toHaveAttribute("aria-pressed", "true")
  })

  it("shows a sign-in message for 401 responses", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "UNAUTHORIZED" } }), { status: 401 }),
    )
    renderDashboard()

    await waitFor(() => {
      expect(screen.getByText("Sign in to see your dashboard")).toBeInTheDocument()
    })
  })

  it("shows an error with retry on network failure", async () => {
    vi.mocked(global.fetch)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(new Response(JSON.stringify(statsFixture), { status: 200 }))
    renderDashboard()

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole("button", { name: "Retry" }))
    await waitFor(() => {
      expect(screen.getByText("Progress Dashboard")).toBeInTheDocument()
      expect(screen.getByLabelText("Interview totals")).toBeInTheDocument()
    })
  })
})

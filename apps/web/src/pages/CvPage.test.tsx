import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, waitFor, fireEvent } from "@testing-library/react"
import { CvPage } from "./CvPage.tsx"

const profile = {
  education: [
    { institution: "University of Manchester", degree: "BSc Computer Science", years: "2018 - 2021" },
  ],
  experience: [
    { company: "Acme Fintech", role: "Backend Engineer", period: "2021 - 2024", highlights: [] },
  ],
  projects: [
    { name: "RateGuard", description: "Redis-backed rate limiter", technologies: ["Redis"] },
  ],
  skills: ["TypeScript", "Node.js"],
  technologies: ["TypeScript", "Node.js", "Redis"],
  summaryLine: "Backend engineer focused on reliable payment systems.",
}

const parsedCv = {
  id: "11111111-1111-4111-8111-111111111111",
  fileName: "alex-cv.pdf",
  sizeBytes: 2048,
  status: "PARSED",
  extracted: profile,
  createdAt: "2026-12-17T10:00:00Z",
}

describe("CvPage", () => {
  beforeEach(() => {
    global.fetch = vi.fn()
    vi.spyOn(window, "confirm").mockReturnValue(true)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it("shows the empty state and a sign-in message for guests", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "UNAUTHORIZED" } }), { status: 401 }),
    )
    render(<CvPage />)
    await waitFor(() => {
      expect(screen.getByText("Sign in to use CV interviews")).toBeInTheDocument()
    })
  })

  it("lists a parsed CV with its extracted profile", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [parsedCv] }), { status: 200 }),
    )
    render(<CvPage />)
    await waitFor(() => {
      expect(screen.getByText("alex-cv.pdf")).toBeInTheDocument()
    })
    expect(screen.getByText(/BSc Computer Science/)).toBeInTheDocument()
    expect(screen.getByText(/Backend Engineer at Acme Fintech/)).toBeInTheDocument()
    expect(screen.getByText("RateGuard")).toBeInTheDocument()
    expect(screen.getAllByText("TypeScript").length).toBeGreaterThan(0)
  })

  it("uploads a PDF via the file picker and shows the parsed profile", async () => {
    vi.mocked(global.fetch).mockImplementation(async (input, init) => {
      const url = String(input)
      if (url === "/api/v1/cv" && !init?.method) {
        return new Response(JSON.stringify({ items: [] }), { status: 200 })
      }
      return new Response(JSON.stringify({ cv: parsedCv }), { status: 201 })
    })
    render(<CvPage />)
    await waitFor(() => {
      expect(screen.getByText(/No CVs yet/)).toBeInTheDocument()
    })

    const input = document.getElementById("cv-file") as HTMLInputElement
    const file = new File(["%PDF-1.4 content"], "alex-cv.pdf", { type: "application/pdf" })
    fireEvent.change(input, { target: { files: [file] } })

    await waitFor(() => {
      expect(screen.getByText("alex-cv.pdf")).toBeInTheDocument()
    })
    expect(screen.getByText(/University of Manchester/)).toBeInTheDocument()
    const uploadCall = vi
      .mocked(global.fetch)
      .mock.calls.find((c) => c[0] === "/api/v1/cv" && (c[1] as { method?: string })?.method === "POST")
    expect(uploadCall?.[1]?.body).toBeInstanceOf(FormData)
  })

  it("uploads via drag and drop", async () => {
    vi.mocked(global.fetch).mockImplementation(async (input, init) => {
      if (String(input) === "/api/v1/cv" && !init?.method) {
        return new Response(JSON.stringify({ items: [] }), { status: 200 })
      }
      return new Response(JSON.stringify({ cv: parsedCv }), { status: 201 })
    })
    render(<CvPage />)
    await waitFor(() => {
      expect(screen.getByText(/No CVs yet/)).toBeInTheDocument()
    })

    const file = new File(["%PDF-1.4 content"], "alex-cv.pdf", { type: "application/pdf" })
    fireEvent.drop(screen.getByLabelText("Upload CV"), {
      dataTransfer: { files: [file] },
    })
    await waitFor(() => {
      expect(screen.getByText("alex-cv.pdf")).toBeInTheDocument()
    })
  })

  it("rejects files larger than 5 MB before uploading", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [] }), { status: 200 }),
    )
    render(<CvPage />)
    await waitFor(() => {
      expect(screen.getByText(/No CVs yet/)).toBeInTheDocument()
    })

    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.pdf", {
      type: "application/pdf",
    })
    const input = document.getElementById("cv-file") as HTMLInputElement
    fireEvent.change(input, { target: { files: [big] } })

    expect(await screen.findByRole("alert")).toHaveTextContent("5 MB or smaller")
    const postCalls = vi
      .mocked(global.fetch)
      .mock.calls.filter((c) => (c[1] as { method?: string })?.method === "POST")
    expect(postCalls).toHaveLength(0)
  })

  it("shows the server message for a PNG renamed to .pdf", async () => {
    vi.mocked(global.fetch).mockImplementation(async (input, init) => {
      if (String(input) === "/api/v1/cv" && !init?.method) {
        return new Response(JSON.stringify({ items: [] }), { status: 200 })
      }
      return new Response(
        JSON.stringify({
          error: {
            code: "INVALID_FILE_TYPE",
            message: "This file isn't a valid PDF. Please upload a real PDF document.",
          },
        }),
        { status: 400 },
      )
    })
    render(<CvPage />)
    await waitFor(() => {
      expect(screen.getByText(/No CVs yet/)).toBeInTheDocument()
    })
    const file = new File(["not a pdf"], "fake.pdf", { type: "application/pdf" })
    const input = document.getElementById("cv-file") as HTMLInputElement
    fireEvent.change(input, { target: { files: [file] } })
    expect(await screen.findByRole("alert")).toHaveTextContent("isn't a valid PDF")
  })

  it("shows a FAILED CV with a readable error state", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          items: [
            {
              id: "cv-failed",
              fileName: "scan.pdf",
              sizeBytes: 1024,
              status: "FAILED",
              extracted: null,
              error: "We couldn't read this PDF. It may be a scanned image.",
              createdAt: "2026-12-17T10:00:00Z",
            },
          ],
        }),
        { status: 200 },
      ),
    )
    render(<CvPage />)
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("couldn't read this PDF")
    })
  })

  it("edits skill and technology chips and saves via PATCH", async () => {
    const updated = {
      ...parsedCv,
      extracted: { ...profile, skills: ["TypeScript", "Node.js", "Accessibility"] },
    }
    vi.mocked(global.fetch).mockImplementation(async (input, init) => {
      const url = String(input)
      if (url === "/api/v1/cv" && !init?.method) {
        return new Response(JSON.stringify({ items: [parsedCv] }), { status: 200 })
      }
      return new Response(JSON.stringify({ cv: updated }), { status: 200 })
    })
    render(<CvPage />)
    await waitFor(() => {
      expect(screen.getAllByText("TypeScript").length).toBeGreaterThan(0)
    })

    fireEvent.click(screen.getByRole("button", { name: "Remove skill TypeScript" }))
    expect(screen.queryByRole("button", { name: "Remove skill TypeScript" })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText("Skills"), { target: { value: "Accessibility" } })
    fireEvent.click(screen.getAllByRole("button", { name: "Add" })[0]!)
    expect(screen.getByText("Accessibility")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Save profile" }))
    await waitFor(() => {
      expect(screen.getByText("Profile saved.")).toBeInTheDocument()
    })
    const patchCall = vi
      .mocked(global.fetch)
      .mock.calls.find((c) => (c[1] as { method?: string })?.method === "PATCH")
    expect(patchCall?.[0]).toBe(`/api/v1/cv/${parsedCv.id}`)
    const body = JSON.parse(String((patchCall?.[1] as { body?: string }).body))
    expect(body.profile.skills).toContain("Accessibility")
    expect(body.profile.skills).not.toContain("TypeScript")
  })

  it("deletes a CV after confirmation", async () => {
    vi.mocked(global.fetch).mockImplementation(async (input, init) => {
      if (init?.method === "DELETE") return new Response(null, { status: 204 })
      return new Response(JSON.stringify({ items: [parsedCv] }), { status: 200 })
    })
    render(<CvPage />)
    await waitFor(() => {
      expect(screen.getByText("alex-cv.pdf")).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole("button", { name: "Delete alex-cv.pdf" }))
    await waitFor(() => {
      expect(screen.queryByText("alex-cv.pdf")).not.toBeInTheDocument()
    })
    expect(vi.mocked(global.fetch)).toHaveBeenCalledWith(
      `/api/v1/cv/${parsedCv.id}`,
      expect.objectContaining({ method: "DELETE" }),
    )
  })
})

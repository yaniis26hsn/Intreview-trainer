import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"
import { NotFoundPage } from "./NotFoundPage.tsx"

describe("NotFoundPage", () => {
  it("renders the shell", () => {
    render(<NotFoundPage />)
    expect(screen.getByText(/Interview Trainer/)).toBeInTheDocument()
    expect(screen.getByText(/Routes coming in M1/)).toBeInTheDocument()
  })
})

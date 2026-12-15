import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, waitFor, fireEvent } from "@testing-library/react"
import { useNavigate } from "react-router"
import { SettingsPage } from "./SettingsPage.tsx"

vi.mock("react-router", () => ({
  useNavigate: vi.fn(),
}))

describe("SettingsPage", () => {
  const mockNavigate = vi.fn()

  beforeEach(() => {
    vi.mocked(useNavigate).mockReturnValue(mockNavigate)
    global.fetch = vi.fn()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it("renders the profile tab by default", () => {
    render(<SettingsPage />)
    expect(screen.getByRole("button", { name: "Profile" })).toBeInTheDocument()
    expect(screen.getByLabelText("Name")).toBeInTheDocument()
  })

  it("switches to the password tab", () => {
    render(<SettingsPage />)
    fireEvent.click(screen.getByRole("button", { name: "Password" }))
    expect(screen.getByLabelText("Current Password")).toBeInTheDocument()
    expect(screen.getByLabelText("New Password")).toBeInTheDocument()
    expect(screen.getByLabelText("Confirm New Password")).toBeInTheDocument()
  })

  it("switches to the delete account tab", () => {
    render(<SettingsPage />)
    fireEvent.click(screen.getByRole("button", { name: "Delete Account" }))
    expect(screen.getByLabelText("Password")).toBeInTheDocument()
  })

  it("updates the name successfully", async () => {
    vi.mocked(global.fetch).mockResolvedValue(
      new Response(JSON.stringify({ user: { id: "u1", name: "Ada" } }), { status: 200 })
    )
    render(<SettingsPage />)
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ada" } })
    fireEvent.click(screen.getByRole("button", { name: "Save Name" }))
    await waitFor(() => {
      expect(screen.getByText("Name updated.")).toBeInTheDocument()
    })
    expect(vi.mocked(global.fetch)).toHaveBeenCalledWith("/api/v1/auth/me", expect.objectContaining({ method: "PATCH" }))
  })

  it("changes the password successfully", async () => {
    vi.mocked(global.fetch).mockResolvedValue(new Response(null, { status: 204 }))
    render(<SettingsPage />)
    fireEvent.click(screen.getByRole("button", { name: "Password" }))
    fireEvent.change(screen.getByLabelText("Current Password"), { target: { value: "oldpass12345" } })
    fireEvent.change(screen.getByLabelText("New Password"), { target: { value: "newpass12345" } })
    fireEvent.change(screen.getByLabelText("Confirm New Password"), { target: { value: "newpass12345" } })
    fireEvent.click(screen.getByRole("button", { name: "Change Password" }))
    await waitFor(() => {
      expect(screen.getByText(/Password changed\./)).toBeInTheDocument()
    })
  })

  it("shows error when passwords do not match", async () => {
    render(<SettingsPage />)
    fireEvent.click(screen.getByRole("button", { name: "Password" }))
    fireEvent.change(screen.getByLabelText("Current Password"), { target: { value: "oldpass12345" } })
    fireEvent.change(screen.getByLabelText("New Password"), { target: { value: "newpass12345" } })
    fireEvent.change(screen.getByLabelText("Confirm New Password"), { target: { value: "different12345" } })
    fireEvent.click(screen.getByRole("button", { name: "Change Password" }))
    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument()
  })

  it("deletes the account and navigates home", async () => {
    vi.mocked(global.fetch).mockResolvedValue(new Response(null, { status: 204 }))
    render(<SettingsPage />)
    fireEvent.click(screen.getByRole("button", { name: "Delete Account" }))
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "mypassword12345" } })
    const deleteButtons = screen.getAllByRole("button", { name: "Delete Account" })
    const deleteButton = deleteButtons[1]
    expect(deleteButton).toBeDefined()
    fireEvent.click(deleteButton!)
    // Confirmation dialog appears
    expect(screen.getByText("Are you sure? This cannot be undone.")).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Type your password again"), { target: { value: "mypassword12345" } })
    fireEvent.click(screen.getByRole("button", { name: "Permanently Delete Account" }))
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/")
    })
  })
})

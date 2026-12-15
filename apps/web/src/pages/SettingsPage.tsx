import React, { useState } from "react"
import { useNavigate } from "react-router"
import { Button } from "../components/ui/button.tsx"
import { Input } from "../components/ui/input.tsx"
import { Label } from "../components/ui/label.tsx"

export function SettingsPage() {
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<"profile" | "password" | "danger">("profile")

  // Profile state
  const [name, setName] = useState("")
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileMessage, setProfileMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // Password state
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [passwordLoading, setPasswordLoading] = useState(false)
  const [passwordMessage, setPasswordMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // Delete state
  const [deletePassword, setDeletePassword] = useState("")
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(false)

  async function handleProfile(e: React.FormEvent) {
    e.preventDefault()
    setProfileLoading(true)
    setProfileMessage(null)
    try {
      const res = await fetch("/api/v1/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      })
      if (!res.ok) throw new Error("Failed to update name")
      setProfileMessage({ type: "success", text: "Name updated." })
    } catch {
      setProfileMessage({ type: "error", text: "Failed to update name." })
    } finally {
      setProfileLoading(false)
    }
  }

  async function handlePassword(e: React.FormEvent) {
    e.preventDefault()
    setPasswordLoading(true)
    setPasswordMessage(null)
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: "error", text: "Passwords do not match." })
      setPasswordLoading(false)
      return
    }
    try {
      const res = await fetch("/api/v1/auth/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      if (!res.ok) throw new Error("Failed to change password")
      setPasswordMessage({ type: "success", text: "Password changed. Please log in again on other devices." })
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
    } catch {
      setPasswordMessage({ type: "error", text: "Failed to change password. Check your current password." })
    } finally {
      setPasswordLoading(false)
    }
  }

  async function handleDelete(e: React.FormEvent) {
    e.preventDefault()
    setDeleteLoading(true)
    try {
      const res = await fetch("/api/v1/auth/me", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: deletePassword }),
      })
      if (!res.ok) throw new Error("Failed to delete account")
      navigate("/")
    } catch {
      setDeleteLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        </div>

        <div className="flex gap-2 mb-6">
          <Button
            onClick={() => setActiveTab("profile")}
            variant={activeTab === "profile" ? "default" : "outline"}
          >
            Profile
          </Button>
          <Button
            onClick={() => setActiveTab("password")}
            variant={activeTab === "password" ? "default" : "outline"}
          >
            Password
          </Button>
          <Button
            onClick={() => setActiveTab("danger")}
            variant="destructive"
          >
            Delete Account
          </Button>
        </div>

        {activeTab === "profile" && (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <h2 className="font-semibold text-slate-900 mb-4">Profile</h2>
            {profileMessage && (
              <div
                className={`mb-4 p-3 rounded text-sm ${
                  profileMessage.type === "success"
                    ? "bg-success/10 border border-success/20 text-success"
                    : "bg-destructive/10 border border-destructive/20 text-destructive"
                }`}
              >
                {profileMessage.text}
              </div>
            )}
            <form onSubmit={handleProfile} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={profileLoading}
                  placeholder="Your name"
                />
              </div>
              <Button type="submit" disabled={profileLoading} className="w-full">
                {profileLoading ? "Saving..." : "Save Name"}
              </Button>
            </form>
          </div>
        )}

        {activeTab === "password" && (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <h2 className="font-semibold text-slate-900 mb-4">Change Password</h2>
            {passwordMessage && (
              <div
                className={`mb-4 p-3 rounded text-sm ${
                  passwordMessage.type === "success"
                    ? "bg-success/10 border border-success/20 text-success"
                    : "bg-destructive/10 border border-destructive/20 text-destructive"
                }`}
              >
                {passwordMessage.text}
              </div>
            )}
            <form onSubmit={handlePassword} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="currentPassword">Current Password</Label>
                <Input
                  id="currentPassword"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={passwordLoading}
                  placeholder="Current password"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="newPassword">New Password</Label>
                <Input
                  id="newPassword"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={passwordLoading}
                  placeholder="New password (min 10 chars)"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirm New Password</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={passwordLoading}
                  placeholder="Confirm new password"
                />
              </div>
              <Button type="submit" disabled={passwordLoading} className="w-full">
                {passwordLoading ? "Changing..." : "Change Password"}
              </Button>
            </form>
          </div>
        )}

        {activeTab === "danger" && (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <h2 className="font-semibold text-slate-900 mb-4">Delete Account</h2>
            <p className="text-slate-600 text-sm mb-6">
              Deleting your account is permanent. All your interviews, answers, and evaluations will be removed.
            </p>
            {!deleteConfirm && (
              <form onSubmit={(e) => { e.preventDefault(); setDeleteConfirm(true) }} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="deletePassword">Password</Label>
                  <Input
                    id="deletePassword"
                    type="password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    disabled={deleteLoading}
                    placeholder="Enter your password to confirm"
                  />
                </div>
                <Button type="submit" variant="destructive" disabled={deleteLoading} className="w-full">
                  {deleteLoading ? "Deleting..." : "Delete Account"}
                </Button>
              </form>
            )}
            {deleteConfirm && (
              <div className="bg-destructive/5 border border-destructive/20 rounded p-4 mb-4">
                <p className="text-destructive text-sm font-medium mb-3">
                  Are you sure? This cannot be undone.
                </p>
                <form onSubmit={handleDelete} className="space-y-3">
                  <div className="space-y-2">
                    <Label htmlFor="deletePasswordConfirm">Type your password again</Label>
                    <Input
                      id="deletePasswordConfirm"
                      type="password"
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      disabled={deleteLoading}
                      placeholder="Confirm password"
                    />
                  </div>
                  <Button type="submit" variant="destructive" disabled={deleteLoading} className="w-full">
                    {deleteLoading ? "Deleting..." : "Permanently Delete Account"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDeleteConfirm(false)}
                    className="w-full"
                  >
                    Cancel
                  </Button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default SettingsPage

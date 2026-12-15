import { Request, Response, NextFunction } from "express"
import { authService } from "../services/auth.service.ts"
import { AppError } from "../middleware/error.middleware.ts"
import { z } from "zod"
import { env } from "../config/env.ts"

const registerSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(120),
  password: z.string().min(10).max(128),
})

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
})

const updateNameSchema = z.object({
  name: z.string().min(1).max(120),
})

const updatePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(10).max(128),
})

const deleteAccountSchema = z.object({
  password: z.string().min(1).max(128),
})

export const authController = {
  async register(req: Request, res: Response, _next: NextFunction) {
    const parsed = registerSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors)
    }

    const guestToken = req.cookies.guest as string | undefined
    const user = await authService.register(
      parsed.data.email,
      parsed.data.name,
      parsed.data.password,
      guestToken
    )

    // Clear guest cookie after claiming interviews
    if (guestToken) {
      res.clearCookie("guest", { path: "/" })
    }

    res.status(201).json({ user })
  },

  async login(req: Request, res: Response, _next: NextFunction) {
    const parsed = loginSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors)
    }

    const guestToken = req.cookies.guest as string | undefined
    const { accessToken, refreshToken, user } = await authService.login(
      parsed.data.email,
      parsed.data.password,
      guestToken
    )

    // Clear guest cookie after claiming interviews
    if (guestToken) {
      res.clearCookie("guest", { path: "/" })
    }

    res.cookie("at", accessToken, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 15 * 60 * 1000,
      path: "/",
    })
    res.cookie("rt", refreshToken, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 30 * 24 * 60 * 60 * 1000,
      path: "/api/v1/auth",
    })

    res.json({ user })
  },

  async logout(req: Request, res: Response, _next: NextFunction) {
    const userId = (req as any).user?.sub
    if (userId) {
      await authService.logout(userId)
    }
    res.clearCookie("at", { path: "/" })
    res.clearCookie("rt", { path: "/api/v1/auth" })
    res.status(204).end()
  },

  async refresh(req: Request, res: Response, _next: NextFunction) {
    const refreshToken = req.cookies.rt
    if (!refreshToken) {
      throw new AppError("UNAUTHORIZED", "No refresh token", 401)
    }

    const { accessToken, refreshToken: newRefreshToken } = await authService.refresh(refreshToken)

    res.cookie("at", accessToken, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 15 * 60 * 1000,
      path: "/",
    })
    res.cookie("rt", newRefreshToken, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 30 * 24 * 60 * 60 * 1000,
      path: "/api/v1/auth",
    })

    res.status(204).end()
  },

  async me(req: Request, res: Response, _next: NextFunction) {
    const userId = (req as any).user?.sub
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Not authenticated", 401)
    }

    const user = await authService.getUser(userId)
    res.json({ user })
  },

  async updateMe(req: Request, res: Response, _next: NextFunction) {
    const userId = (req as any).user?.sub
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Not authenticated", 401)
    }

    const parsed = updateNameSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors)
    }

    const user = await authService.updateName(userId, parsed.data.name)
    res.json({ user })
  },

  async updatePassword(req: Request, res: Response, _next: NextFunction) {
    const userId = (req as any).user?.sub
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Not authenticated", 401)
    }

    const parsed = updatePasswordSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors)
    }

    await authService.updatePassword(
      userId,
      parsed.data.currentPassword,
      parsed.data.newPassword
    )
    res.status(204).end()
  },

  async deleteMe(req: Request, res: Response, _next: NextFunction) {
    const userId = (req as any).user?.sub
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Not authenticated", 401)
    }

    const parsed = deleteAccountSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors)
    }

    await authService.deleteAccount(userId, parsed.data.password)
    res.clearCookie("at", { path: "/" })
    res.clearCookie("rt", { path: "/api/v1/auth" })
    res.status(204).end()
  },
}

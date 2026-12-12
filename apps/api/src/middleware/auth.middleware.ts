import { Request, Response, NextFunction } from "express"
import { authService } from "../services/auth.service.ts"
import { AppError } from "./error.middleware.ts"

export type AuthenticatedRequest = Request & {
  user?: { sub: string; email: string; jti: string }
}

export async function authMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const accessToken = req.cookies.at
  const guestToken = req.cookies.guest

  if (accessToken) {
    try {
      const payload = await authService.verifyAccessToken(accessToken)
      req.user = payload
      next()
      return
    } catch {
      // Access token expired or invalid - fall through to guest or 401
    }
  }

  if (guestToken) {
    // Guest user - no user object, but request is allowed
    next()
    return
  }

  throw new AppError("UNAUTHORIZED", "Authentication required", 401)
}

export async function optionalAuthMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const accessToken = req.cookies.at
  const guestToken = req.cookies.guest

  if (accessToken) {
    try {
      const payload = await authService.verifyAccessToken(accessToken)
      req.user = payload
    } catch {
      // Invalid token, treat as guest/unauthenticated
    }
  }

  if (!accessToken && !guestToken) {
    // No auth at all - still allow, but req.user is undefined
  }

  next()
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.user) {
    throw new AppError("UNAUTHORIZED", "Authentication required", 401)
  }
  next()
}

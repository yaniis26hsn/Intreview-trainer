import { Request, Response, NextFunction } from "express"
import { AppError } from "./error.middleware.ts"
import { env } from "../config/env.ts"

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"])

export function csrfMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    next()
    return
  }

  const origin = req.headers.origin
  const referer = req.headers.referer

  const allowedOrigin = env.CORS_ORIGIN

  if (!origin && !referer) {
    // No origin/referer - could be a same-origin request from a non-browser client
    // or a direct API call. Allow but log is not needed here.
    next()
    return
  }

  const requestOrigin = origin ?? referer

  if (!requestOrigin) {
    next()
    return
  }

  try {
    const requestUrl = new URL(requestOrigin)
    const allowedUrl = new URL(allowedOrigin)

    if (
      requestUrl.protocol !== allowedUrl.protocol ||
      requestUrl.host !== allowedUrl.host
    ) {
      throw new AppError("CSRF_INVALID", "Invalid origin", 403)
    }
  } catch {
    throw new AppError("CSRF_INVALID", "Invalid origin", 403)
  }

  next()
}

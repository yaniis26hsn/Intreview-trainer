import { Request, Response, NextFunction } from "express"

interface RateLimitWindow {
  count: number
  resetAt: number
}

interface RateLimitOptions {
  windowMs: number
  max: number
  keyGenerator?: (_req: Request) => string
}

const resetCallbacks: Array<() => void> = []

/** Clears every in-memory rate-limit bucket (used between tests). */
export function resetRateLimits(): void {
  for (const reset of resetCallbacks) reset()
}

export function rateLimit({
  windowMs,
  max,
  keyGenerator = (_req) => _req.ip ?? "unknown",
}: RateLimitOptions) {
  const store = new Map<string, RateLimitWindow>()
  resetCallbacks.push(() => store.clear())

  return (req: Request, res: Response, next: NextFunction) => {
    const key = keyGenerator(req)
    const now = Date.now()
    const entry = store.get(key)

    if (!entry || now > entry.resetAt) {
      store.set(key, { count: 1, resetAt: now + windowMs })
      res.setHeader("Retry-After", Math.ceil(windowMs / 1000))
      next()
      return
    }

    if (entry.count >= max) {
      res.setHeader("Retry-After", Math.ceil((entry.resetAt - now) / 1000))
      res.status(429).json({
        error: {
          code: "RATE_LIMITED",
          message: "Too many requests, please try again later.",
          retryAfter: Math.ceil((entry.resetAt - now) / 1000),
        },
      })
      return
    }

    entry.count += 1
    res.setHeader("Retry-After", Math.ceil(windowMs / 1000))
    next()
  }
}

export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 requests per window
})

export const apiRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60, // 60 requests per minute
})

/** CV uploads are capped at 5 per user per day (plan/09-security.md). */
export const cvUploadRateLimit = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  max: 5,
  keyGenerator: (req) =>
    (req as Request & { user?: { sub?: string } }).user?.sub ?? req.ip ?? "unknown",
})

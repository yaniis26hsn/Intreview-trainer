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

export function rateLimit({
  windowMs,
  max,
  keyGenerator = (_req) => _req.ip ?? "unknown",
}: RateLimitOptions) {
  const store = new Map<string, RateLimitWindow>()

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

import cookieParser from "cookie-parser"
import express from "express"
import helmet from "helmet"
import cors from "cors"
import pino from "pino-http"
import { env } from "./config/env.ts"
import { requestIdMiddleware } from "./middleware/requestId.middleware.ts"
import { errorMiddleware } from "./middleware/error.middleware.ts"
import { healthRoutes } from "./routes/health.routes.ts"
import { metaRoutes } from "./routes/meta.routes.ts"
import { interviewRoutes } from "./routes/interview.routes.ts"
import { answerRoutes } from "./routes/answer.routes.ts"
import { completeRoutes } from "./routes/complete.routes.ts"
import { retryRoutes } from "./routes/complete.routes.ts"
import { reportRoutes } from "./routes/report.routes.ts"
import { authRoutes } from "./routes/auth.routes.ts"
import { providerRoutes } from "./routes/provider.routes.ts"
import { statsRoutes } from "./routes/stats.routes.ts"
import { cvRoutes } from "./routes/cv.routes.ts"
import { authMiddleware, requireAuth } from "./middleware/auth.middleware.ts"
import { authRateLimit, apiRateLimit } from "./middleware/rateLimit.middleware.ts"
import { csrfMiddleware } from "./middleware/csrf.middleware.ts"

export function createApp() {
  const app = express()

  app.set("trust proxy", 1)

  app.use(helmet())
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }))
  app.use(express.json({ limit: "1mb" }))
  app.use(cookieParser())
  app.use(pino({ useLevel: "info" }))
  app.use(requestIdMiddleware)

  app.use("/api/v1/health", healthRoutes)
  app.use("/api/v1/meta", metaRoutes)
  app.use("/api/v1/interviews", authMiddleware, apiRateLimit, csrfMiddleware, interviewRoutes)
  app.use("/api/v1/interviews", authMiddleware, apiRateLimit, csrfMiddleware, answerRoutes)
  app.use("/api/v1/interviews", authMiddleware, apiRateLimit, csrfMiddleware, completeRoutes)
  app.use("/api/v1/interviews", authMiddleware, apiRateLimit, csrfMiddleware, retryRoutes)
  app.use("/api/v1/interviews", authMiddleware, apiRateLimit, csrfMiddleware, reportRoutes)
  app.use("/api/v1/auth", authRateLimit, csrfMiddleware, authRoutes)
  app.use("/api/v1/providers", authMiddleware, apiRateLimit, csrfMiddleware, providerRoutes)
  app.use("/api/v1/stats", authMiddleware, requireAuth, apiRateLimit, statsRoutes)
  app.use("/api/v1/cv", authMiddleware, requireAuth, apiRateLimit, csrfMiddleware, cvRoutes)

  app.use((_req, res) => {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found", requestId: res.get("X-Request-Id") } })
  })

  app.use(errorMiddleware)

  return app
}

import cookieParser from "cookie-parser"
import express from "express"
import helmet from "helmet"
import cors from "cors"
import pino from "pino-http"
import { env } from "./config/env.ts"
import { requestIdMiddleware } from "./middleware/requestId.middleware.ts"
import { errorMiddleware } from "./middleware/error.middleware.ts"
import { healthRoutes } from "./routes/health.routes.ts"
import { interviewRoutes } from "./routes/interview.routes.ts"
import { answerRoutes } from "./routes/answer.routes.ts"
import { completeRoutes } from "./routes/complete.routes.ts"
import { retryRoutes } from "./routes/complete.routes.ts"
import { reportRoutes } from "./routes/report.routes.ts"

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
  app.use("/api/v1/interviews", interviewRoutes)
  app.use("/api/v1/interviews", answerRoutes)
  app.use("/api/v1/interviews", completeRoutes)
  app.use("/api/v1/interviews", retryRoutes)
  app.use("/api/v1/interviews", reportRoutes)

  app.use((_req, res) => {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found", requestId: res.get("X-Request-Id") } })
  })

  app.use(errorMiddleware)

  return app
}

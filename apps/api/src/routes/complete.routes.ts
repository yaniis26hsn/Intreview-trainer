import { Router } from "express"
import { completeController } from "../controllers/complete.controller.ts"
import { retryEvaluationController } from "../controllers/retry.controller.ts"

export const completeRoutes = Router()
export const retryRoutes = Router()

completeRoutes.post("/:id/complete", completeController.complete)
retryRoutes.post("/:id/answers/:answerId/retry-evaluation", retryEvaluationController.retry)

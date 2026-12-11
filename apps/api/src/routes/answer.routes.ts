import { Router } from "express"
import { answerController } from "../controllers/answer.controller.ts"

export const answerRoutes = Router()

answerRoutes.post("/:id/answers", answerController.submit)

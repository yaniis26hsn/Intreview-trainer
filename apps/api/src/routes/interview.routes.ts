import { Router } from "express"
import { interviewController } from "../controllers/interview.controller.ts"

export const interviewRoutes = Router()

interviewRoutes.post("/", interviewController.create)
interviewRoutes.get("/", interviewController.list)
interviewRoutes.get("/:id", interviewController.get)
interviewRoutes.post("/:id/abandon", interviewController.abandon)

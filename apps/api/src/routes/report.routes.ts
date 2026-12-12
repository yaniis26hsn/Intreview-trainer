import { Router } from "express"
import { reportController } from "../controllers/report.controller.ts"

export const reportRoutes = Router()

reportRoutes.get("/:id/report", reportController.report)

import { Router } from "express"
import { healthController } from "../controllers/health.controller.ts"

export const healthRoutes = Router()

healthRoutes.get("/", healthController.check)

import { Router } from "express"
import { statsController } from "../controllers/stats.controller.ts"

export const statsRoutes = Router()

statsRoutes.get("/", statsController.get)

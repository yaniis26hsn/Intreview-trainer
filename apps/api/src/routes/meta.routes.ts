import { Router } from "express"
import { metaController } from "../controllers/meta.controller.ts"

export const metaRoutes = Router()

metaRoutes.get("/config", metaController.config)

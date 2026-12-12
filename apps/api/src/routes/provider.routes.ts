import { Router } from "express"
import { providerController } from "../controllers/provider.controller.ts"

export const providerRoutes = Router()

providerRoutes.get("/", providerController.list)
providerRoutes.post("/", providerController.create)
providerRoutes.get("/:id", providerController.get)
providerRoutes.patch("/:id", providerController.update)
providerRoutes.delete("/:id", providerController.delete)

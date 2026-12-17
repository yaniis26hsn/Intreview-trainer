import { Router } from "express"
import { cvController, uploadCvFile } from "../controllers/cv.controller.ts"

export const cvRoutes = Router()

cvRoutes.post("/", uploadCvFile, cvController.upload)
cvRoutes.get("/", cvController.list)
cvRoutes.get("/:id", cvController.get)
cvRoutes.patch("/:id", cvController.updateProfile)
cvRoutes.delete("/:id", cvController.remove)

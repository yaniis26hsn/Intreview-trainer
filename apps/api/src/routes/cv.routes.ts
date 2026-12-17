import { Router } from "express"
import { cvController, uploadCvFile } from "../controllers/cv.controller.ts"
import { cvUploadRateLimit } from "../middleware/rateLimit.middleware.ts"

export const cvRoutes = Router()

cvRoutes.post("/", cvUploadRateLimit, uploadCvFile, cvController.upload)
cvRoutes.get("/", cvController.list)
cvRoutes.get("/:id", cvController.get)
cvRoutes.patch("/:id", cvController.updateProfile)
cvRoutes.delete("/:id", cvController.remove)

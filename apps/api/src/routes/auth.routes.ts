import { Router } from "express"
import { authController } from "../controllers/auth.controller.ts"
import { requireAuth } from "../middleware/auth.middleware.ts"

export const authRoutes = Router()

authRoutes.post("/register", authController.register)
authRoutes.post("/login", authController.login)
authRoutes.post("/logout", authController.logout)
authRoutes.post("/refresh", authController.refresh)
authRoutes.get("/me", requireAuth, authController.me)
authRoutes.patch("/me", requireAuth, authController.updateMe)
authRoutes.patch("/password", requireAuth, authController.updatePassword)
authRoutes.delete("/me", requireAuth, authController.deleteMe)

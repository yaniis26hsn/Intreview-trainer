import { Router } from "express"
import { authController } from "../controllers/auth.controller.ts"

export const authRoutes = Router()

authRoutes.post("/register", authController.register)
authRoutes.post("/login", authController.login)
authRoutes.post("/logout", authController.logout)
authRoutes.post("/refresh", authController.refresh)
authRoutes.get("/me", authController.me)

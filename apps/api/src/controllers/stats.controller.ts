import type { Response, NextFunction } from "express"
import { z } from "zod"
import { AppError } from "../middleware/error.middleware.ts"
import type { AuthenticatedRequest } from "../middleware/auth.middleware.ts"
import { STATS_RANGES, statsService } from "../services/stats.service.ts"

const statsQuerySchema = z.object({
  range: z.enum(STATS_RANGES).default("all"),
})

export const statsController = {
  async get(req: AuthenticatedRequest, res: Response, _next: NextFunction) {
    const parsed = statsQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Invalid input",
        400,
        parsed.error.flatten().fieldErrors,
      )
    }

    const userId = req.user?.sub
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }

    // M5 accepts the range filter and returns all dashboard blocks consistently.
    const stats = await statsService.getForUser(userId, parsed.data.range)
    res.json(stats)
  },
}

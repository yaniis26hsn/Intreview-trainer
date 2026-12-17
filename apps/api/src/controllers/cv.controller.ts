import type { Response, NextFunction, RequestHandler } from "express"
import multer from "multer"
import { z } from "zod"
import { AppError } from "../middleware/error.middleware.ts"
import type { AuthenticatedRequest } from "../middleware/auth.middleware.ts"
import { cvService } from "../services/cv.service.ts"
import { cvProfileSchema } from "../../../../packages/shared/src/schemas/cv.schema.ts"

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
})

/** Wraps multer so size/field errors map to the API error envelope. */
export const uploadCvFile: RequestHandler = (req, res, next) => {
  upload.single("file")(req, res, (err: unknown) => {
    if (!err) {
      next()
      return
    }
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        next(new AppError("FILE_TOO_LARGE", "CV files must be 5 MB or smaller", 413))
        return
      }
      next(new AppError("VALIDATION_ERROR", "Invalid upload (attach one PDF in the 'file' field).", 400))
      return
    }
    next(new AppError("VALIDATION_ERROR", "Invalid upload.", 400))
  })
}

const updateProfileSchema = z.object({
  profile: cvProfileSchema,
})

export const cvController = {
  async upload(req: AuthenticatedRequest, res: Response, _next: NextFunction) {
    const userId = req.user?.sub
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }
    const file = req.file
    if (!file) {
      throw new AppError("FILE_REQUIRED", "Attach a PDF file in the 'file' field.", 400)
    }
    const cv = await cvService.upload({
      userId,
      buffer: file.buffer,
      fileName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
    })
    res.status(201).json({ cv })
  },

  async list(req: AuthenticatedRequest, res: Response, _next: NextFunction) {
    const userId = req.user?.sub
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }
    const items = await cvService.list(userId)
    res.json({ items })
  },

  async get(req: AuthenticatedRequest, res: Response, _next: NextFunction) {
    const userId = req.user?.sub
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }
    const cv = await cvService.get(userId, String(req.params.id))
    res.json({ cv })
  },

  async updateProfile(req: AuthenticatedRequest, res: Response, _next: NextFunction) {
    const userId = req.user?.sub
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }
    const parsed = updateProfileSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors)
    }
    const cv = await cvService.updateProfile(userId, String(req.params.id), parsed.data.profile)
    res.json({ cv })
  },

  async remove(req: AuthenticatedRequest, res: Response, _next: NextFunction) {
    const userId = req.user?.sub
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }
    await cvService.remove(userId, String(req.params.id))
    res.status(204).end()
  },
}

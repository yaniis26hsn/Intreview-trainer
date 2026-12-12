import { Request, Response, NextFunction } from "express"
import { prisma } from "../lib/prisma.ts"
import { AppError } from "../middleware/error.middleware.ts"
import { z } from "zod"
import { encrypt, keyLast4 } from "../crypto/secret-box.ts"

const createProviderSchema = z.object({
  preset: z.enum(["OPENROUTER", "OPENAI", "ANTHROPIC", "GROQ", "GEMINI", "OLLAMA", "CUSTOM"]),
  label: z.string().min(1).max(120),
  apiKey: z.string().min(1),
  model: z.string().min(1).max(200),
  baseUrl: z.string().url().optional(),
  makeDefault: z.boolean().optional(),
})

const updateProviderSchema = z.object({
  label: z.string().min(1).max(120).optional(),
  model: z.string().min(1).max(200).optional(),
  baseUrl: z.string().url().optional(),
  apiKey: z.string().min(1).optional(),
  makeDefault: z.boolean().optional(),
})

export const providerController = {
  async list(req: Request, res: Response, _next: NextFunction) {
    const userId = (req as any).user?.sub
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }

    const providers = await prisma.providerConfig.findMany({
      where: { userId },
      select: {
        id: true,
        label: true,
        preset: true,
        protocol: true,
        baseUrl: true,
        model: true,
        keyLast4: true,
        isDefault: true,
        lastTestedAt: true,
        lastTestOk: true,
        lastUsedAt: true,
        createdAt: true,
      },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    })

    res.json({ items: providers })
  },

  async create(req: Request, res: Response, _next: NextFunction) {
    const userId = (req as any).user?.sub
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }

    const parsed = createProviderSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors)
    }

    const { preset, label, apiKey, model, baseUrl, makeDefault } = parsed.data

    const encrypted = encrypt(apiKey)

    if (makeDefault) {
      await prisma.providerConfig.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      })
    }

    const provider = await prisma.providerConfig.create({
      data: {
        userId,
        label,
        preset,
        protocol: "OPENAI_COMPATIBLE",
        baseUrl: baseUrl ?? null,
        model,
        keyCiphertext: encrypted.ciphertext,
        keyIv: encrypted.iv,
        keyTag: encrypted.tag,
        keyLast4: keyLast4(apiKey),
        isDefault: makeDefault ?? false,
      },
    })

    res.status(201).json({
      provider: {
        id: provider.id,
        label: provider.label,
        preset: provider.preset,
        protocol: provider.protocol,
        baseUrl: provider.baseUrl,
        model: provider.model,
        keyLast4: provider.keyLast4,
        isDefault: provider.isDefault,
        lastTestedAt: provider.lastTestedAt,
        lastTestOk: provider.lastTestOk,
        createdAt: provider.createdAt,
      },
    })
  },

  async get(req: Request, res: Response, _next: NextFunction) {
    const userId = (req as any).user?.sub
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }

    const id = String(req.params.id)

    const provider = await prisma.providerConfig.findFirst({
      where: { id, userId },
    })

    if (!provider) {
      throw new AppError("NOT_FOUND", "Provider not found", 404)
    }

    res.json({
      provider: {
        id: provider.id,
        label: provider.label,
        preset: provider.preset,
        protocol: provider.protocol,
        baseUrl: provider.baseUrl,
        model: provider.model,
        keyLast4: provider.keyLast4,
        isDefault: provider.isDefault,
        lastTestedAt: provider.lastTestedAt,
        lastTestOk: provider.lastTestOk,
        lastUsedAt: provider.lastUsedAt,
        createdAt: provider.createdAt,
      },
    })
  },

  async update(req: Request, res: Response, _next: NextFunction) {
    const userId = (req as any).user?.sub
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }

    const id = String(req.params.id)
    const parsed = updateProviderSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors)
    }

    const { label, model, baseUrl, apiKey, makeDefault } = parsed.data

    const existing = await prisma.providerConfig.findFirst({
      where: { id, userId },
    })
    if (!existing) {
      throw new AppError("NOT_FOUND", "Provider not found", 404)
    }

    if (makeDefault) {
      await prisma.providerConfig.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      })
    }

    const updateData: Record<string, unknown> = {}
    if (label !== undefined) updateData.label = label
    if (model !== undefined) updateData.model = model
    if (baseUrl !== undefined) updateData.baseUrl = baseUrl
    if (apiKey !== undefined) {
      const encrypted = encrypt(apiKey)
      updateData.keyCiphertext = encrypted.ciphertext
      updateData.keyIv = encrypted.iv
      updateData.keyTag = encrypted.tag
      updateData.keyLast4 = keyLast4(apiKey)
    }
    if (makeDefault !== undefined) updateData.isDefault = makeDefault

    const provider = await prisma.providerConfig.update({
      where: { id },
      data: updateData,
    })

    res.json({
      provider: {
        id: provider.id,
        label: provider.label,
        preset: provider.preset,
        protocol: provider.protocol,
        baseUrl: provider.baseUrl,
        model: provider.model,
        keyLast4: provider.keyLast4,
        isDefault: provider.isDefault,
        lastTestedAt: provider.lastTestedAt,
        lastTestOk: provider.lastTestOk,
        createdAt: provider.createdAt,
      },
    })
  },

  async delete(req: Request, res: Response, _next: NextFunction) {
    const userId = (req as any).user?.sub
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }

    const id = String(req.params.id)

    const provider = await prisma.providerConfig.findFirst({
      where: { id, userId },
    })
    if (!provider) {
      throw new AppError("NOT_FOUND", "Provider not found", 404)
    }

    await prisma.providerConfig.delete({
      where: { id },
    })

    res.status(204).end()
  },
}

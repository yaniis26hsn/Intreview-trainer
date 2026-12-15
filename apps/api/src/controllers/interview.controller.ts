import { Response, NextFunction } from "express"
import { randomUUID } from "crypto"
import { prisma } from "../lib/prisma.ts"
import { AppError } from "../middleware/error.middleware.ts"
import { createInterviewSchema } from "../../../../packages/shared/src/schemas/createInterview.schema.ts"
import { interviewListSchema } from "../schemas/interview.schema.ts"
import { AuthenticatedRequest } from "../middleware/auth.middleware.ts"

export const interviewController = {
  async create(req: AuthenticatedRequest, res: Response, _next: NextFunction) {
    const parsed = createInterviewSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors)
    }

    const { jobTitle, experienceLevel, interviewType, difficulty, questionCount } = parsed.data

    const userId = req.user?.sub
    const guestToken = userId ? undefined : (req.cookies.guest as string | undefined) ?? randomUUID()

    if (!userId && !guestToken) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }

    res.cookie("guest", guestToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 30 * 24 * 60 * 60 * 1000,
      path: "/",
    })

    const interview = await prisma.interview.create({
      data: {
        jobTitle,
        experienceLevel,
        interviewType,
        difficulty,
        questionCount,
        userId,
        guestToken,
        status: "IN_PROGRESS",
        updatedAt: new Date(),
      },
    })

    res.status(201).json({ interview, guestToken })
  },

  async list(req: AuthenticatedRequest, res: Response, _next: NextFunction) {
    const parsed = interviewListSchema.safeParse(req.query)
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors)
    }

    const { limit, cursor } = parsed.data
    const userId = req.user?.sub
    const guestToken = userId ? undefined : (req.cookies.guest as string | undefined)

    if (!userId && !guestToken) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }

    const cursorId = typeof cursor === "string" ? cursor : undefined

    const where: Record<string, unknown> = {}
    if (userId) {
      where.userId = userId
    } else {
      where.guestToken = guestToken
    }

    const interviews = await prisma.interview.findMany({
      where: where as never,
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
      select: {
        id: true,
        jobTitle: true,
        interviewType: true,
        difficulty: true,
        status: true,
        overallScore: true,
        questionCount: true,
        createdAt: true,
        completedAt: true,
        _count: { select: { questions: true } },
      },
    })

    const hasMore = interviews.length > limit
    const items = hasMore ? interviews.slice(0, -1) : interviews
    const nextCursor = items[items.length - 1]?.id

    res.json({ items, nextCursor, hasMore })
  },

  async get(req: AuthenticatedRequest, res: Response, _next: NextFunction) {
    const { id } = req.params
    const userId = req.user?.sub
    const guestToken = userId ? undefined : (req.cookies.guest as string | undefined)

    if (!userId && !guestToken) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }

    const where: Record<string, unknown> = { id }
    if (userId) {
      where.userId = userId
    } else {
      where.guestToken = guestToken
    }

    const interview = await prisma.interview.findFirst({
      where: where as never,
      include: {
        questions: {
          orderBy: { order: "asc" },
          include: { answer: true },
        },
      },
    })

    if (!interview) {
      throw new AppError("NOT_FOUND", "Interview not found", 404)
    }

    res.json({ interview })
  },

  async abandon(req: AuthenticatedRequest, res: Response, _next: NextFunction) {
    const { id } = req.params
    const interviewId = typeof id === "string" ? id : Array.isArray(id) ? id[0] : undefined
    if (!interviewId) {
      throw new AppError("NOT_FOUND", "Interview not found", 404)
    }
    const userId = req.user?.sub
    const guestToken = userId ? undefined : (req.cookies.guest as string | undefined)

    if (!userId && !guestToken) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }

    const existing = await prisma.interview.findUnique({
      where: { id: interviewId },
      select: { id: true, userId: true, guestToken: true, status: true },
    })
    if (!existing) {
      throw new AppError("NOT_FOUND", "Interview not found", 404)
    }

    const ownerMatch = userId
      ? existing.userId === userId
      : existing.guestToken === guestToken
    if (!ownerMatch) {
      throw new AppError("NOT_FOUND", "Interview not found", 404)
    }

    if (existing.status !== "IN_PROGRESS") {
      throw new AppError("BAD_REQUEST", "Interview is not in progress", 400)
    }

    const interview = await prisma.interview.update({
      where: { id: interviewId },
      data: { status: "ABANDONED", updatedAt: new Date() },
      select: { id: true, status: true },
    })

    res.json({ interview })
  },
}

/**
 * Sweep stale IN_PROGRESS interviews older than `maxAgeMs` and mark them ABANDONED.
 * Intended to be run nightly (e.g. via cron or a scheduled job).
 */
export async function sweepAbandoned(maxAgeMs = 24 * 60 * 60 * 1000) {
  const cutoff = new Date(Date.now() - maxAgeMs)
  const result = await prisma.interview.updateMany({
    where: {
      status: "IN_PROGRESS",
      updatedAt: { lt: cutoff },
    },
    data: { status: "ABANDONED", updatedAt: new Date() },
  })
  return result
}

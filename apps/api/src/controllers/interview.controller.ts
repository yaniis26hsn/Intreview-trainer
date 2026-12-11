import { Request, Response, NextFunction } from "express"
import { randomUUID } from "crypto"
import { prisma } from "../lib/prisma.ts"
import { AppError } from "../middleware/error.middleware.ts"
import { createInterviewSchema } from "../../../../packages/shared/src/schemas/createInterview.schema.ts"
import { interviewListSchema } from "../schemas/interview.schema.ts"

export const interviewController = {
  async create(req: Request, res: Response, _next: NextFunction) {
    const parsed = createInterviewSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors)
    }

    const { jobTitle, experienceLevel, interviewType, difficulty, questionCount } = parsed.data

    const guestToken = req.cookies.guest ?? randomUUID()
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
        guestToken,
        status: "IN_PROGRESS",
        updatedAt: new Date(),
      },
    })

    res.status(201).json({ interview, guestToken })
  },

  async list(req: Request, res: Response, _next: NextFunction) {
    const parsed = interviewListSchema.safeParse(req.query)
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors)
    }

    const { limit, cursor } = parsed.data
    const guestToken = req.cookies.guest as string | undefined

    const cursorId = typeof cursor === "string" ? cursor : undefined

    const where: Record<string, unknown> = {}
    if (guestToken) {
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

  async get(req: Request, res: Response, _next: NextFunction) {
    const { id } = req.params
    const guestToken = req.cookies.guest as string | undefined

    const where: Record<string, unknown> = { id }
    if (guestToken) {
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
}

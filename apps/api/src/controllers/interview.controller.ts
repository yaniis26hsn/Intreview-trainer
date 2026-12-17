import { Response, NextFunction } from "express"
import { randomUUID } from "crypto"
import { prisma } from "../lib/prisma.ts"
import { AppError } from "../middleware/error.middleware.ts"
import { createInterviewSchema } from "../../../../packages/shared/src/schemas/createInterview.schema.ts"
import { interviewListSchema } from "../schemas/interview.schema.ts"
import { AuthenticatedRequest } from "../middleware/auth.middleware.ts"
import { env } from "../config/env.ts"
import { usageService } from "../services/usage.service.ts"
import { resolveProvider } from "../ai/resolve.ts"
import { sanitizeCategory, toInterviewType } from "../ai/calibration.ts"
import { cvService } from "../services/cv.service.ts"
import type { CvProfile } from "../ai/provider.ts"

export const interviewController = {
  async create(req: AuthenticatedRequest, res: Response, _next: NextFunction) {
    const parsed = createInterviewSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors)
    }

    const { jobTitle, experienceLevel, interviewType, difficulty, questionCount, cvId } =
      parsed.data

    const userId = req.user?.sub
    const guestToken = userId ? undefined : (req.cookies.guest as string | undefined) ?? randomUUID()

    if (!userId && !guestToken) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }

    // CVs belong to accounts; guests cannot attach one.
    let cvProfile: CvProfile | null = null
    if (cvId) {
      if (!userId) {
        throw new AppError("UNAUTHORIZED", "Sign in to use a CV for an interview.", 401)
      }
      cvProfile = await cvService.getOwnedParsedProfile(userId, cvId)
    }

    // Demo mode limits
    let effectiveQuestionCount = questionCount
    if (env.DEMO_ENABLED) {
      // Cap questions at 3 in demo mode
      effectiveQuestionCount = Math.min(questionCount, 3)

      // Guest users are limited to 1 interview in demo mode
      if (!userId && guestToken) {
        const existingGuestInterview = await prisma.interview.findFirst({
          where: { guestToken },
          select: { id: true },
        })
        if (existingGuestInterview) {
          throw new AppError(
            "DEMO_LIMIT",
            "Demo mode: one interview per guest. Connect a provider or create an account to continue.",
            403,
          )
        }
      }

      // Global daily budget check
      const dailyCost = await usageService.getDailyCost()
      if (dailyCost >= env.DEMO_DAILY_BUDGET_USD) {
        throw new AppError(
          "DEMO_BUDGET_EXCEEDED",
          "Demo daily budget exhausted. Please connect your own AI provider.",
          403,
        )
      }
    }

    // Resolve the AI provider before persisting anything so a missing provider
    // leaves no orphan interview behind.
    const resolution = resolveProvider(undefined, undefined)
    if ("error" in resolution) {
      throw new AppError(resolution.error.code, resolution.error.message, 400, resolution.error.details)
    }
    const { provider } = resolution

    // Generate question #1 up front so the interview always starts with a
    // calibrated question for the chosen type/difficulty/experience level.
    const firstDraft = await provider.generateQuestion({
      jobTitle,
      experienceLevel,
      interviewType,
      difficulty,
      order: 1,
      total: effectiveQuestionCount,
      askedCategories: [],
      previousQuestions: [],
      allowFollowUp: false,
      followUpsUsed: 0,
      cvProfile,
    })
    const firstCategory = sanitizeCategory(
      toInterviewType(interviewType),
      firstDraft.category,
      1,
    )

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
        questionCount: effectiveQuestionCount,
        userId,
        guestToken,
        status: "IN_PROGRESS",
        updatedAt: new Date(),
        isDemo: env.DEMO_ENABLED,
        ...(cvId ? { cvFileId: cvId, cvProfile: cvProfile as never } : {}),
      },
    })

    const question = await prisma.question.create({
      data: {
        interviewId: interview.id,
        order: 1,
        content: firstDraft.content,
        category: firstCategory,
        difficulty: firstDraft.difficulty,
        isFollowUp: false,
      },
    })

    await usageService.record({
      userId,
      interviewId: interview.id,
      task: "generateQuestion",
      model: provider.constructor.name,
      tokensIn: Math.ceil(jobTitle.length / 4),
      tokensOut: Math.ceil(firstDraft.content.length / 4),
      latencyMs: 0,
      ok: true,
    })

    res.status(201).json({
      interview,
      question: {
        id: question.id,
        order: question.order,
        content: question.content,
        category: question.category,
        difficulty: question.difficulty,
        isFollowUp: question.isFollowUp,
      },
      guestToken,
    })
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

    const answered = interview.questions.filter((q) => q.answer).length
    const current = interview.questions.find((q) => !q.answer) ?? interview.questions.at(-1) ?? null
    const question = current
      ? {
          id: current.id,
          order: current.order,
          content: current.content,
          category: current.category,
          difficulty: current.difficulty,
          isFollowUp: current.isFollowUp,
        }
      : null

    res.json({
      interview,
      question,
      progress: { answered, total: interview.questionCount },
      interviewStatus: interview.status,
    })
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

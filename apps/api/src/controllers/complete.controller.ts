import { Request, Response, NextFunction } from "express"
import { prisma } from "../lib/prisma.ts"
import { AppError } from "../middleware/error.middleware.ts"
import { resolveProvider } from "../ai/resolve.ts"
import { usageService } from "../services/usage.service.ts"

type InterviewWithEvaluations = {
  id: string
  userId: string | null
  guestToken: string | null
  jobTitle: string
  interviewType: string
  difficulty: string
  questionCount: number
  status: string
  overallScore: number | null
  providerConfigId: string | null
  questions: Array<{
    id: string
    order: number
    content: string
    category: string
    difficulty: string
    answer: {
      id: string
      content: string
    } | null
    evaluation: {
      id: string
      overallScore: number
      relevance: number
      clarity: number
      completeness: number
      structure: number
      communication: number
      technicalAccuracy: number | null
      strengths: string[]
      weaknesses: string[]
      suggestions: string[]
      improvedAnswer: string
    } | null
  }>
}

export const completeController = {
  async complete(req: Request, res: Response, _next: NextFunction) {
    const { id: interviewId } = req.params
    const interviewIdStr = String(interviewId)
    const authReq = req as Request & { user?: { sub: string } }
    const guestToken = authReq.user?.sub ? undefined : (req.cookies.guest as string | undefined)

    if (!authReq.user?.sub && !guestToken) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }

    const interview = (await prisma.interview.findFirst({
      where: {
        id: interviewIdStr,
        ...(authReq.user?.sub ? { userId: authReq.user.sub } : { guestToken }),
      },
      include: {
        questions: {
          orderBy: { order: "asc" },
          include: {
            answer: {
              include: { evaluation: true },
            },
          },
        },
      },
    })) as InterviewWithEvaluations | null

    if (!interview) {
      throw new AppError("NOT_FOUND", "Interview not found", 404)
    }

    if (interview.status !== "IN_PROGRESS") {
      throw new AppError("CONFLICT", "Interview is not in progress", 409)
    }

    const unanswered = interview.questions.filter(q => !q.answer)
    if (unanswered.length > 0) {
      throw new AppError("CONFLICT", "Not all questions have been answered", 409)
    }

    const resolution = resolveProvider(interview.providerConfigId ?? undefined, undefined)
    if ("error" in resolution) {
      throw new AppError(resolution.error.code, resolution.error.message, 400, resolution.error.details)
    }

    const { provider } = resolution

    const questionsForSummary = interview.questions.map(q => ({
      content: q.answer!.content,
      score: q.evaluation!.overallScore,
      category: q.category,
    }))

    const startTime = Date.now()
    const summary = await provider.generateSummary({ questions: questionsForSummary })
    const latencyMs = Date.now() - startTime

    // Record usage event for summary generation
    await usageService.record({
      userId: authReq.user?.sub ?? null,
      interviewId: interviewIdStr,
      task: "generateSummary",
      model: provider.constructor.name,
      tokensIn: Math.ceil(questionsForSummary.map(q => q.content).join(" ").length / 4),
      tokensOut: Math.ceil(JSON.stringify(summary).length / 4),
      latencyMs,
      ok: true,
    })

    const scores = interview.questions.map(q => q.evaluation!.overallScore)
    const overallScore = scores.reduce((sum, s) => sum + s, 0) / scores.length

    await prisma.interview.update({
      where: { id: interviewIdStr },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        overallScore: Math.round(overallScore * 10) / 10,
        summary: {
          ...summary,
          promptVersion: "summary@1",
          model: provider.constructor.name,
          latencyMs,
        },
      },
    })

    res.json({
      interview: {
        id: interview.id,
        jobTitle: interview.jobTitle,
        interviewType: interview.interviewType,
        difficulty: interview.difficulty,
        questionCount: interview.questionCount,
        overallScore: Math.round(overallScore * 10) / 10,
        status: "COMPLETED",
        summary,
      },
    })
  },
}

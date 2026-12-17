import { Response, NextFunction } from "express"
import { prisma } from "../lib/prisma.ts"
import { AppError } from "../middleware/error.middleware.ts"
import { AuthenticatedRequest } from "../middleware/auth.middleware.ts"

type InterviewReport = {
  id: string
  jobTitle: string
  experienceLevel: string
  interviewType: string
  difficulty: string
  questionCount: number
  status: string
  overallScore: number | null
  completedAt: Date | null
  summary: {
    overallScore: number
    byCategory: Record<string, number>
    strongestAreas: string[]
    weakestAreas: string[]
    recommendations: string[]
    suggestedTopics: string[]
    closingMessage: string
    promptVersion: string
    model: string
  } | null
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
      justifications?: Record<string, string> | null
    } | null
  }>
}

export const reportController = {
  async report(req: AuthenticatedRequest, res: Response, _next: NextFunction) {
    const { id: interviewId } = req.params
    const interviewIdStr = String(interviewId)
    const userId = req.user?.sub
    const guestToken = userId ? undefined : (req.cookies.guest as string | undefined)

    if (!userId && !guestToken) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }

    const interview = (await prisma.interview.findFirst({
      where: {
        id: interviewIdStr,
        ...(userId ? { userId } : { guestToken }),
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
    })) as InterviewReport | null

    if (!interview) {
      throw new AppError("NOT_FOUND", "Interview not found", 404)
    }

    if (interview.status !== "COMPLETED") {
      throw new AppError("CONFLICT", "Interview is not completed", 409)
    }

    if (!interview.summary) {
      throw new AppError("NOT_FOUND", "Interview report not available", 404)
    }

    res.json({
      interview: {
        id: interview.id,
        jobTitle: interview.jobTitle,
        interviewType: interview.interviewType,
        difficulty: interview.difficulty,
        questionCount: interview.questionCount,
        overallScore: interview.overallScore,
        status: interview.status,
        completedAt: interview.completedAt,
      },
      summary: interview.summary,
      questions: interview.questions.map(q => ({
        id: q.id,
        order: q.order,
        content: q.content,
        category: q.category,
        difficulty: q.difficulty,
        answer: q.answer ? {
          id: q.answer.id,
          content: q.answer.content,
        } : null,
        evaluation: q.evaluation ? {
          overallScore: q.evaluation.overallScore,
          relevance: q.evaluation.relevance,
          clarity: q.evaluation.clarity,
          completeness: q.evaluation.completeness,
          structure: q.evaluation.structure,
          communication: q.evaluation.communication,
          technicalAccuracy: q.evaluation.technicalAccuracy,
          strengths: q.evaluation.strengths,
          weaknesses: q.evaluation.weaknesses,
          suggestions: q.evaluation.suggestions,
          improvedAnswer: q.evaluation.improvedAnswer,
          justifications: q.evaluation.justifications ?? null,
        } : null,
      })),
    })
  },
}

import { Response, NextFunction } from "express"
import type { Prisma } from "@prisma/client"
import { prisma } from "../lib/prisma.ts"
import { AppError } from "../middleware/error.middleware.ts"
import { resolveProvider } from "../ai/resolve.ts"
import { toDifficulty, toInterviewType, weightsFor } from "../ai/calibration.ts"
import { processEvaluation } from "../services/evaluation.service.ts"
import { EVALUATION_PROMPT_VERSION } from "../ai/prompts/evaluate.ts"
import { AuthenticatedRequest } from "../middleware/auth.middleware.ts"
import { cvProfileSchema, type CvProfile } from "../../../../packages/shared/src/schemas/cv.schema.ts"

function readCvProfile(value: unknown): CvProfile | null {
  const parsed = cvProfileSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

type AnswerWithEvaluation = {
  id: string
  questionId: string
  content: string
  question: {
    id: string
    content: string
    category: string
    difficulty: string
  }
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
}

export const retryEvaluationController = {
  async retry(req: AuthenticatedRequest, res: Response, _next: NextFunction) {
    const { id: interviewId, answerId } = req.params
    const interviewIdStr = String(interviewId)
    const answerIdStr = String(answerId)
    const userId = req.user?.sub
    const guestToken = userId ? undefined : (req.cookies.guest as string | undefined)

    if (!userId && !guestToken) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401)
    }

    // Verify the interview exists and belongs to this user/guest
    const interview = await prisma.interview.findFirst({
      where: {
        id: interviewIdStr,
        ...(userId ? { userId } : { guestToken }),
      },
      select: {
        id: true,
        jobTitle: true,
        interviewType: true,
        difficulty: true,
        providerConfigId: true,
        cvProfile: true,
      },
    }) as {
      id: string
      jobTitle: string
      interviewType: string
      difficulty: string
      providerConfigId: string | null
      cvProfile?: unknown
    } | null

    if (!interview) {
      throw new AppError("NOT_FOUND", "Interview not found", 404)
    }

    // Verify the answer exists and belongs to this interview
    const answer = (await prisma.answer.findFirst({
      where: { id: answerIdStr },
      include: {
        question: {
          select: { id: true, content: true, category: true, difficulty: true },
        },
        evaluation: true,
      },
    })) as AnswerWithEvaluation | null

    if (!answer || answer.id !== answerIdStr) {
      throw new AppError("NOT_FOUND", "Answer not found", 404)
    }

    // Check retry limit: max 3 evaluations per answer
    const existingEvals = await prisma.evaluation.count({
      where: { answerId: answerIdStr },
    })
    if (existingEvals >= 3) {
      throw new AppError("CONFLICT", "Maximum retry limit (3) reached for this answer", 409)
    }

    // Resolve AI provider
    const resolution = resolveProvider(interview.providerConfigId ?? undefined, undefined)
    if ("error" in resolution) {
      throw new AppError(resolution.error.code, resolution.error.message, 400, resolution.error.details)
    }

    const { provider } = resolution
    const interviewType = toInterviewType(interview.interviewType)
    const difficulty = toDifficulty(interview.difficulty)
    const cvProfile = readCvProfile(interview.cvProfile)

    // Re-evaluate
    const startTime = Date.now()
    const rawEvaluation = await provider.evaluateAnswer({
      jobTitle: interview.jobTitle,
      interviewType,
      difficulty,
      question: answer.question.content,
      answer: answer.content,
      cvProfile,
    })
    const latencyMs = Date.now() - startTime

    // Post-process
    const isHROrBehavioral = interviewType === "HR" || interviewType === "BEHAVIORAL"
    const evaluation = processEvaluation(rawEvaluation, {
      includeTechnicalAccuracy: !isHROrBehavioral,
      weights: weightsFor(interviewType, difficulty),
      answer: answer.content,
    })

    // Update or create evaluation
    if (answer.evaluation) {
      await prisma.evaluation.update({
        where: { id: answer.evaluation.id },
        data: {
          overallScore: evaluation.overallScore,
          relevance: evaluation.relevance,
          clarity: evaluation.clarity,
          completeness: evaluation.completeness,
          structure: evaluation.structure,
          communication: evaluation.communication,
          technicalAccuracy: evaluation.technicalAccuracy,
          strengths: evaluation.strengths,
          weaknesses: evaluation.weaknesses,
          suggestions: evaluation.suggestions,
          improvedAnswer: evaluation.improvedAnswer,
          justifications: evaluation.justifications,
          signals: evaluation.signals as unknown as Prisma.InputJsonValue,
          promptVersion: EVALUATION_PROMPT_VERSION,
          model: provider.constructor.name,
          latencyMs,
        },
      })
    } else {
      await prisma.evaluation.create({
        data: {
          answerId: answer.id,
          overallScore: evaluation.overallScore,
          relevance: evaluation.relevance,
          clarity: evaluation.clarity,
          completeness: evaluation.completeness,
          structure: evaluation.structure,
          communication: evaluation.communication,
          technicalAccuracy: evaluation.technicalAccuracy,
          strengths: evaluation.strengths,
          weaknesses: evaluation.weaknesses,
          suggestions: evaluation.suggestions,
          improvedAnswer: evaluation.improvedAnswer,
          justifications: evaluation.justifications,
          signals: evaluation.signals as unknown as Prisma.InputJsonValue,
          promptVersion: EVALUATION_PROMPT_VERSION,
          model: provider.constructor.name,
          latencyMs,
        },
      })
    }

    res.json({
      evaluation: {
        overallScore: evaluation.overallScore,
        relevance: evaluation.relevance,
        clarity: evaluation.clarity,
        completeness: evaluation.completeness,
        structure: evaluation.structure,
        communication: evaluation.communication,
        technicalAccuracy: evaluation.technicalAccuracy,
        strengths: evaluation.strengths,
        weaknesses: evaluation.weaknesses,
        suggestions: evaluation.suggestions,
        improvedAnswer: evaluation.improvedAnswer,
        justifications: evaluation.justifications,
      },
    })
  },
}

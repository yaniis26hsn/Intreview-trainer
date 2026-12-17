import { Response, NextFunction } from "express"
import type { Prisma } from "@prisma/client"
import { prisma } from "../lib/prisma.ts"
import { AppError } from "../middleware/error.middleware.ts"
import { submitAnswerSchema } from "../schemas/answer.schema.ts"
import { resolveProvider } from "../ai/resolve.ts"
import {
  isFollowUpAllowed,
  sanitizeCategory,
  toDifficulty,
  toExperienceLevel,
  toInterviewType,
  weightsFor,
} from "../ai/calibration.ts"
import { processEvaluation } from "../services/evaluation.service.ts"
import { EVALUATION_PROMPT_VERSION } from "../ai/prompts/evaluate.ts"
import { usageService } from "../services/usage.service.ts"
import { AuthenticatedRequest } from "../middleware/auth.middleware.ts"
import { cvProfileSchema, type CvProfile } from "../../../../packages/shared/src/schemas/cv.schema.ts"

function readCvProfile(value: unknown): CvProfile | null {
  const parsed = cvProfileSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

type InterviewWithQuestions = {
  id: string
  userId: string | null
  guestToken: string | null
  jobTitle: string
  experienceLevel: string
  interviewType: string
  difficulty: string
  questionCount: number
  status: string
  providerConfigId: string | null
  providerLabel: string | null
  model: string | null
  cvProfile?: unknown
  questions: Array<{
    id: string
    content: string
    category: string
    difficulty: string
    isFollowUp?: boolean
    answer: { id: string } | null
  }>
}

export const answerController = {
  async submit(req: AuthenticatedRequest, res: Response, _next: NextFunction) {
    const { id: interviewId } = req.params
    const interviewIdStr = String(interviewId)
    const parsed = submitAnswerSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors)
    }

    const { questionId, content } = parsed.data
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
          include: { answer: true },
        },
      },
    })) as InterviewWithQuestions | null

    if (!interview) {
      throw new AppError("NOT_FOUND", "Interview not found", 404)
    }

    if (interview.status !== "IN_PROGRESS") {
      throw new AppError("CONFLICT", "Interview is not in progress", 409)
    }

    const question = interview.questions.find((q) => q.id === questionId)
    if (!question) {
      throw new AppError("NOT_FOUND", "Question not found", 404)
    }

    if (question.answer) {
      throw new AppError("CONFLICT", "Answer already submitted for this question", 409)
    }

    // Persist the answer
    const answer = await prisma.answer.create({
      data: {
        questionId,
        content,
      },
    })

    // Resolve AI provider
    const resolution = resolveProvider(interview.providerConfigId ?? undefined, undefined)
    if ("error" in resolution) {
      throw new AppError(resolution.error.code, resolution.error.message, 400, resolution.error.details)
    }

    const { provider } = resolution
    const interviewType = toInterviewType(interview.interviewType)
    const difficulty = toDifficulty(interview.difficulty)
    const cvProfile = readCvProfile(interview.cvProfile)

    // Evaluate the answer
    const startTime = Date.now()
    const rawEvaluation = await provider.evaluateAnswer({
      jobTitle: interview.jobTitle,
      interviewType,
      difficulty,
      question: question.content,
      answer: content,
      cvProfile,
    })
    const latencyMs = Date.now() - startTime

    // Record usage event for evaluation
    await usageService.record({
      userId,
      interviewId: interviewIdStr,
      task: "evaluateAnswer",
      model: provider.constructor.name,
      tokensIn: Math.ceil((question.content + content).length / 4),
      tokensOut: Math.ceil(JSON.stringify(rawEvaluation).length / 4),
      latencyMs,
      ok: true,
    })

    // Post-process: recompute scores, pair weaknesses↔suggestions, clamp lengths
    const isHROrBehavioral = interviewType === "HR" || interviewType === "BEHAVIORAL"
    const evaluation = processEvaluation(rawEvaluation, {
      includeTechnicalAccuracy: !isHROrBehavioral,
      weights: weightsFor(interviewType, difficulty),
      answer: content,
    })

    // Persist evaluation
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

    // Determine next question
    const answeredCount = interview.questions.filter(q => q.answer).length + 1
    const isComplete = answeredCount >= interview.questionCount

    let nextQuestion: { id: string; order: number; content: string; category: string; difficulty: string; isFollowUp: boolean } | null = null

    if (!isComplete) {
      const nextOrder = answeredCount + 1
      const followUpsUsed = interview.questions.filter((q) => q.isFollowUp).length
      const allowFollowUp = isFollowUpAllowed({
        type: interviewType,
        difficulty,
        order: nextOrder,
        followUpsUsed,
      })
      const nextQ = await provider.generateQuestion({
        jobTitle: interview.jobTitle,
        experienceLevel: toExperienceLevel(interview.experienceLevel),
        interviewType,
        difficulty,
        order: nextOrder,
        total: interview.questionCount,
        askedCategories: interview.questions.map(q => q.category),
        previousQuestions: interview.questions.map(q => q.content),
        allowFollowUp,
        followUpsUsed,
        cvProfile,
      })

      // Record usage event for question generation
      await usageService.record({
        userId,
        interviewId: interviewIdStr,
        task: "generateQuestion",
        model: provider.constructor.name,
        tokensIn: Math.ceil(interview.questions.map(q => q.content).join(" ").length / 4),
        tokensOut: Math.ceil(nextQ.content.length / 4),
        latencyMs: 0,
        ok: true,
      })

      const createdQuestion = await prisma.question.create({
        data: {
          interviewId: interviewIdStr,
          order: nextOrder,
          content: nextQ.content,
          category: sanitizeCategory(interviewType, nextQ.category, nextOrder),
          difficulty: nextQ.difficulty,
          isFollowUp: allowFollowUp && nextQ.isFollowUp === true,
        },
      })

      nextQuestion = {
        id: createdQuestion.id,
        order: createdQuestion.order,
        content: createdQuestion.content,
        category: createdQuestion.category,
        difficulty: createdQuestion.difficulty,
        isFollowUp: createdQuestion.isFollowUp,
      }
    } else {
      await prisma.interview.update({
        where: { id: interviewIdStr },
        data: { status: "COMPLETED", completedAt: new Date(), overallScore: evaluation.overallScore },
      })
    }

    res.status(201).json({
      answer: {
        id: answer.id,
        questionId: answer.questionId,
        content: answer.content,
        createdAt: answer.createdAt,
      },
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
      nextQuestion,
      interviewStatus: isComplete ? "COMPLETED" : "IN_PROGRESS",
      progress: { answered: answeredCount, total: interview.questionCount },
    })
  },
}

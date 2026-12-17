import { Response, NextFunction } from "express"
import type { Prisma } from "@prisma/client"
import { prisma } from "../lib/prisma.ts"
import { AppError } from "../middleware/error.middleware.ts"
import { submitAnswerSchema } from "../schemas/answer.schema.ts"
import { resolveProvider } from "../ai/resolve.ts"
import type { InterviewAi } from "../ai/provider.ts"
import {
  isFollowUpAllowed,
  sanitizeCategory,
  toDifficulty,
  toExperienceLevel,
  toInterviewType,
  weightsFor,
} from "../ai/calibration.ts"
import { processEvaluation, type ProcessedEvaluation } from "../services/evaluation.service.ts"
import { EVALUATION_PROMPT_VERSION } from "../ai/prompts/evaluate.ts"
import { usageService } from "../services/usage.service.ts"
import { AuthenticatedRequest } from "../middleware/auth.middleware.ts"
import { cvProfileSchema, type CvProfile } from "../../../../packages/shared/src/schemas/cv.schema.ts"

function readCvProfile(value: unknown): CvProfile | null {
  const parsed = cvProfileSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

type InterviewTypeValue = ReturnType<typeof toInterviewType>
type DifficultyValue = ReturnType<typeof toDifficulty>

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

type SerializedEvaluation = {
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
  justifications: Record<string, string>
}

type NextQuestion = {
  id: string
  order: number
  content: string
  category: string
  difficulty: string
  isFollowUp: boolean
}

function serializeEvaluation(evaluation: ProcessedEvaluation): SerializedEvaluation {
  return {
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
  }
}

function sseSend(res: Response, event: string, data: unknown): void {
  if (res.writableEnded || res.destroyed) return
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

async function evaluateAndPersist(params: {
  interviewId: string
  interview: { jobTitle: string }
  question: { content: string }
  answer: { id: string; questionId: string; content: string; createdAt: Date }
  content: string
  provider: InterviewAi
  interviewType: InterviewTypeValue
  difficulty: DifficultyValue
  cvProfile: CvProfile | null
  userId: string | undefined
}): Promise<ProcessedEvaluation> {
  const { interviewId, question, answer, content, provider, interviewType, difficulty, cvProfile, userId } =
    params

  const startTime = Date.now()
  const rawEvaluation = await provider.evaluateAnswer({
    jobTitle: params.interview.jobTitle,
    interviewType,
    difficulty,
    question: question.content,
    answer: content,
    cvProfile,
  })
  const latencyMs = Date.now() - startTime

  await usageService.record({
    userId,
    interviewId,
    task: "evaluateAnswer",
    model: provider.constructor.name,
    tokensIn: Math.ceil((question.content + content).length / 4),
    tokensOut: Math.ceil(JSON.stringify(rawEvaluation).length / 4),
    latencyMs,
    ok: true,
  })

  const isHROrBehavioral = interviewType === "HR" || interviewType === "BEHAVIORAL"
  const evaluation = processEvaluation(rawEvaluation, {
    includeTechnicalAccuracy: !isHROrBehavioral,
    weights: weightsFor(interviewType, difficulty),
    answer: content,
  })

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

  return evaluation
}

async function advanceInterview(params: {
  interview: InterviewWithQuestions
  interviewId: string
  provider: InterviewAi
  interviewType: InterviewTypeValue
  difficulty: DifficultyValue
  cvProfile: CvProfile | null
  userId: string | undefined
  answeredCount: number
  overallScore: number
}): Promise<{
  nextQuestion: NextQuestion | null
  interviewStatus: "COMPLETED" | "IN_PROGRESS"
  progress: { answered: number; total: number }
}> {
  const { interview, interviewId, provider, interviewType, difficulty, cvProfile, userId, answeredCount, overallScore } =
    params
  const isComplete = answeredCount >= interview.questionCount
  let nextQuestion: NextQuestion | null = null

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
      askedCategories: interview.questions.map((q) => q.category),
      previousQuestions: interview.questions.map((q) => q.content),
      allowFollowUp,
      followUpsUsed,
      cvProfile,
    })

    await usageService.record({
      userId,
      interviewId,
      task: "generateQuestion",
      model: provider.constructor.name,
      tokensIn: Math.ceil(interview.questions.map((q) => q.content).join(" ").length / 4),
      tokensOut: Math.ceil(nextQ.content.length / 4),
      latencyMs: 0,
      ok: true,
    })

    const createdQuestion = await prisma.question.create({
      data: {
        interviewId,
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
      where: { id: interviewId },
      data: { status: "COMPLETED", completedAt: new Date(), overallScore },
    })
  }

  return {
    nextQuestion,
    interviewStatus: isComplete ? "COMPLETED" : "IN_PROGRESS",
    progress: { answered: answeredCount, total: interview.questionCount },
  }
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

    // Persist the answer first: even if streaming/evaluation fails, the answer is saved.
    const answer = await prisma.answer.create({
      data: {
        questionId,
        content,
      },
    })

    // Resolve AI provider (the answer stays saved if resolution fails).
    const resolution = resolveProvider(interview.providerConfigId ?? undefined, undefined)
    if ("error" in resolution) {
      throw new AppError(resolution.error.code, resolution.error.message, 400, resolution.error.details)
    }

    const { provider } = resolution
    const interviewType = toInterviewType(interview.interviewType)
    const difficulty = toDifficulty(interview.difficulty)
    const cvProfile = readCvProfile(interview.cvProfile)
    const answeredCount = interview.questions.filter((q) => q.answer).length + 1
    const wantsStream = req.query.stream === "1"

    if (wantsStream) {
      res.status(200)
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8")
      res.setHeader("Cache-Control", "no-cache, no-transform")
      res.setHeader("Connection", "keep-alive")
      res.setHeader("X-Accel-Buffering", "no")
      res.flushHeaders()
      // `ack` is emitted before the provider call so the client gets the saved
      // answer and first stream event immediately (M7 AC5: < 1.5 s).
      sseSend(res, "ack", {
        answer: {
          id: answer.id,
          questionId: answer.questionId,
          content: answer.content,
          createdAt: answer.createdAt,
        },
        progress: { answered: answeredCount, total: interview.questionCount },
      })
    }

    let evaluation: ProcessedEvaluation
    try {
      evaluation = await evaluateAndPersist({
        interviewId: interviewIdStr,
        interview,
        question,
        answer,
        content,
        provider,
        interviewType,
        difficulty,
        cvProfile,
        userId,
      })
    } catch {
      if (wantsStream) {
        sseSend(res, "error", {
          code: "EVALUATION_FAILED",
          message: "Evaluation failed. Your answer is saved — retry the evaluation.",
          retryable: true,
          answerId: answer.id,
        })
        res.end()
        return
      }
      throw new AppError("AI_ERROR", "Evaluation failed. Please try again.", 502)
    }

    const serialized = serializeEvaluation(evaluation)
    if (wantsStream) {
      sseSend(res, "evaluation", { evaluation: serialized })
    }

    let finished: Awaited<ReturnType<typeof advanceInterview>>
    try {
      finished = await advanceInterview({
        interview,
        interviewId: interviewIdStr,
        provider,
        interviewType,
        difficulty,
        cvProfile,
        userId,
        answeredCount,
        overallScore: evaluation.overallScore,
      })
    } catch {
      if (wantsStream) {
        sseSend(res, "error", {
          code: "NEXT_QUESTION_FAILED",
          message: "Could not load the next question. Your answer and evaluation are saved.",
          retryable: false,
          answerId: answer.id,
        })
        res.end()
        return
      }
      throw new AppError("AI_ERROR", "Could not load the next question. Please try again.", 502)
    }

    const payload = {
      answer: {
        id: answer.id,
        questionId: answer.questionId,
        content: answer.content,
        createdAt: answer.createdAt,
      },
      evaluation: serialized,
      nextQuestion: finished.nextQuestion,
      interviewStatus: finished.interviewStatus,
      progress: finished.progress,
    }

    if (wantsStream) {
      sseSend(res, "next", {
        nextQuestion: finished.nextQuestion,
        interviewStatus: finished.interviewStatus,
        progress: finished.progress,
      })
      sseSend(res, "done", payload)
      res.end()
      return
    }

    res.status(201).json(payload)
  },
}

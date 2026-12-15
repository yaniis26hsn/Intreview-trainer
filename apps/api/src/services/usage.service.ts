import { prisma } from "../lib/prisma.ts"

export interface UsageEventInput {
  userId?: string | null
  providerId?: string | null
  interviewId?: string | null
  task: string
  model: string
  tokensIn: number
  tokensOut: number
  estimatedCostUsd?: number | null
  reportedCostUsd?: number | null
  latencyMs: number
  ok: boolean
  errorCode?: string | null
}

export const usageService = {
  async record(input: UsageEventInput) {
    await prisma.usageEvent.create({
      data: {
        userId: input.userId ?? null,
        providerId: input.providerId ?? null,
        interviewId: input.interviewId ?? null,
        task: input.task,
        model: input.model,
        tokensIn: input.tokensIn,
        tokensOut: input.tokensOut,
        estimatedCostUsd: input.estimatedCostUsd ?? null,
        reportedCostUsd: input.reportedCostUsd ?? null,
        latencyMs: input.latencyMs,
        ok: input.ok,
        errorCode: input.errorCode ?? null,
      },
    })
  },

  async getDailyCost(userId?: string | null) {
    const startOfDay = new Date()
    startOfDay.setUTCHours(0, 0, 0, 0)

    const events = await prisma.usageEvent.findMany({
      where: {
        createdAt: { gte: startOfDay },
        ...(userId ? { userId } : {}),
        ok: true,
      },
      select: { estimatedCostUsd: true, reportedCostUsd: true },
    })

    return events.reduce((sum, e) => {
      const cost = e.reportedCostUsd ?? e.estimatedCostUsd ?? 0
      return sum + cost
    }, 0)
  },
}

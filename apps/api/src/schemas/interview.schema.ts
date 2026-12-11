import { z } from "zod"

export const interviewListSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
})

export type InterviewListQuery = z.infer<typeof interviewListSchema>

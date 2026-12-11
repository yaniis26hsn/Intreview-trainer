import { z } from "zod"

export const submitAnswerSchema = z.object({
  questionId: z.string().uuid(),
  content: z.string().trim().min(20).max(8000),
})

export type SubmitAnswerInput = z.infer<typeof submitAnswerSchema>

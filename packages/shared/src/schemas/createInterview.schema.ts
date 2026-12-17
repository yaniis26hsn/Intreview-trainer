import { z } from "zod"
import { ExperienceLevel, InterviewType, Difficulty } from "../enums.js"

export const createInterviewSchema = z.object({
  jobTitle: z.string().trim().min(2).max(120),
  experienceLevel: z.nativeEnum(ExperienceLevel).default("MID"),
  interviewType: z.nativeEnum(InterviewType).default("GENERAL"),
  difficulty: z.nativeEnum(Difficulty).default("MEDIUM"),
  questionCount: z.coerce.number().int().min(1).max(20).default(5),
  cvId: z.string().uuid().optional(),
})

export type CreateInterviewInput = z.infer<typeof createInterviewSchema>

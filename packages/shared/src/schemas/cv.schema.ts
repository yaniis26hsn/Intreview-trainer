import { z } from "zod"

export const cvEducationSchema = z.object({
  institution: z.string().min(1).max(200),
  degree: z.string().min(1).max(200),
  years: z.string().max(60).optional(),
})

export const cvExperienceSchema = z.object({
  company: z.string().min(1).max(200),
  role: z.string().min(1).max(200),
  period: z.string().max(80).optional(),
  highlights: z.array(z.string().min(1).max(500)).max(12),
})

export const cvProjectSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(1000),
  technologies: z.array(z.string().min(1).max(80)).max(20),
})

export const cvProfileSchema = z.object({
  education: z.array(cvEducationSchema).max(20),
  experience: z.array(cvExperienceSchema).max(20),
  projects: z.array(cvProjectSchema).max(20),
  skills: z.array(z.string().min(1).max(100)).max(60),
  technologies: z.array(z.string().min(1).max(100)).max(60),
  summaryLine: z.string().min(1).max(400),
})

export type CvProfile = z.infer<typeof cvProfileSchema>
export type CvEducation = z.infer<typeof cvEducationSchema>
export type CvExperience = z.infer<typeof cvExperienceSchema>
export type CvProject = z.infer<typeof cvProjectSchema>

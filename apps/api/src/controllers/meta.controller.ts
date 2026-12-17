import type { Request, Response } from "express"
import {
  QUESTION_CATEGORIES,
  INTERVIEW_TYPE_META,
  DIFFICULTY_META,
  EXPERIENCE_LEVEL_META,
  FOLLOW_UP_POLICY,
  QUESTION_COUNT_RANGE,
} from "../../../../packages/shared/src/categories.ts"

type TypeKey = keyof typeof QUESTION_CATEGORIES
type DifficultyKey = keyof typeof DIFFICULTY_META
type ExperienceKey = keyof typeof EXPERIENCE_LEVEL_META

export const metaController = {
  config(_req: Request, res: Response) {
    res.set("Cache-Control", "public, max-age=3600")
    res.json({
      questionCountRange: [QUESTION_COUNT_RANGE[0], QUESTION_COUNT_RANGE[1]],
      interviewTypes: (Object.keys(QUESTION_CATEGORIES) as TypeKey[]).map(
        (value) => ({
          value,
          ...INTERVIEW_TYPE_META[value],
          categories: QUESTION_CATEGORIES[value],
        }),
      ),
      difficulties: (Object.keys(DIFFICULTY_META) as DifficultyKey[]).map(
        (value) => ({
          value,
          ...DIFFICULTY_META[value],
        }),
      ),
      experienceLevels: (
        Object.keys(EXPERIENCE_LEVEL_META) as ExperienceKey[]
      ).map((value) => ({
        value,
        ...EXPERIENCE_LEVEL_META[value],
      })),
      followUp: FOLLOW_UP_POLICY,
    })
  },
}

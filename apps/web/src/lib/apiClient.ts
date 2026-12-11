import { z } from "zod"
import { createInterviewSchema } from "../../../../packages/shared/src/schemas/createInterview.schema.ts"

export const apiClientSchema = createInterviewSchema

export { z }

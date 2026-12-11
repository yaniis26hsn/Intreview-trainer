import { prisma } from "../lib/prisma.ts"

export const healthService = {
  async checkDatabase(): Promise<boolean> {
    try {
      await prisma.$queryRaw`SELECT 1`
      return true
    } catch {
      return false
    }
  },
}

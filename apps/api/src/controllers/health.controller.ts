import { healthService } from "../services/health.service.ts"

export const healthController = {
  async check(_req: unknown, res: { json: (_body: unknown) => void; status: (_code: number) => { json: (_body: unknown) => void } }) {
    const dbOk = await healthService.checkDatabase()
    const dbStatus = dbOk ? "ok" : "down"
    const code = dbOk ? 200 : 503
    res.status(code).json({ status: dbStatus, db: dbStatus })
  },
}

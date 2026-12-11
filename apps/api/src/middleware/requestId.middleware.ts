import { Request, Response, NextFunction } from "express"
import { randomUUID } from "crypto"

export const requestIdMiddleware = (_req: Request, res: Response, next: NextFunction): void => {
  const id = randomUUID()
  res.set("X-Request-Id", id)
  next()
}

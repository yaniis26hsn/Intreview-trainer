import { Request, Response, NextFunction } from "express"

export class AppError extends Error {
  public readonly statusCode: number
  public readonly code: string
  public readonly details?: unknown

  constructor(code: string, message: string, statusCode = 500, details?: unknown) {
    super(message)
    this.name = "AppError"
    this.statusCode = statusCode
    this.code = code
    this.details = details
  }
}

export const errorMiddleware = (
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  const requestId = res.get("X-Request-Id")

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
        requestId,
      },
    })
    return
  }

  process.stderr.write("Unhandled error: " + err.stack + "\n")
  res.status(500).json({
    error: {
      code: "INTERNAL",
      message: "An unexpected error occurred",
      requestId,
    },
  })
}

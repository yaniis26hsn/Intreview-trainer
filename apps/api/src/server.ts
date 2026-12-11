import { createApp } from "./app.js"
import { env } from "./config/env.js"
import { prisma } from "./lib/prisma.js"

const app = createApp()

const server = app.listen(env.PORT, () => {
  process.stdout.write(`API listening on http://localhost:${env.PORT} (${env.NODE_ENV})\n`)
})

const shutdown = async (signal: string) => {
  process.stdout.write(`Received ${signal}, shutting down...\n`)
  await server.close()
  await prisma.$disconnect()
  process.exit(0)
}

process.on("SIGTERM", () => shutdown("SIGTERM"))
process.on("SIGINT", () => shutdown("SIGINT"))

export { server }

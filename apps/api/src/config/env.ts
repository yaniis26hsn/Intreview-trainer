import "dotenv/config"
import { z } from "zod"

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default("15m"),
  JWT_REFRESH_TTL: z.string().default("30d"),
  COOKIE_DOMAIN: z.string().optional(),
  CORS_ORIGIN: z.string().url(),
  AI_PROVIDER: z.enum(["openai", "anthropic", "fake"]).default("fake"),
  FALLBACK_AI_BASE_URL: z.string().url().optional(),
  FALLBACK_AI_API_KEY: z.string().optional(),
  FALLBACK_AI_MODEL: z.string().default("gpt-4.1-mini"),
  AI_TIMEOUT_MS: z.coerce.number().default(30_000),
  AI_MAX_RETRIES: z.coerce.number().default(2),
  KEY_ENCRYPTION_SECRET: z.string().regex(/^[0-9a-f]{64}$/),
  DEMO_ENABLED: z.coerce.boolean().default(false),
  DEMO_DAILY_BUDGET_USD: z.coerce.number().default(2),
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  STORAGE_LOCAL_DIR: z.string().default(".storage"),
  S3_ENDPOINT: z.string().optional(),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default("us-east-1"),
})

const parsed = EnvSchema.safeParse(process.env)

if (!parsed.success) {
  process.stderr.write("Invalid environment configuration:\n")
  for (const [path, issues] of Object.entries(parsed.error.flatten().fieldErrors)) {
    process.stderr.write(`  ${path}: ${issues.join(", ")}\n`)
  }
  process.exit(1)
}

export const env = parsed.data

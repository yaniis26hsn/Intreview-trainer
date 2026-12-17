import { randomUUID } from "node:crypto"
import { prisma } from "../lib/prisma.ts"
import { AppError } from "../middleware/error.middleware.ts"
import { getStorage } from "../storage/storage.ts"
import { extractPdfText, hasPdfMagicBytes, UNREADABLE_PDF_MESSAGE } from "./pdf.service.ts"
import { resolveProvider } from "../ai/resolve.ts"
import { cvProfileSchema, type CvProfile } from "../../../../packages/shared/src/schemas/cv.schema.ts"
import { usageService } from "./usage.service.ts"

export const MAX_CV_BYTES = 5 * 1024 * 1024

export interface CvSummary {
  id: string
  fileName: string
  sizeBytes: number
  status: string
  extracted: CvProfile | null
  error?: string
  createdAt: Date
}

function sanitizeFileName(name: string): string {
  const base = name.replace(/\\/g, "/").split("/").pop() ?? "cv.pdf"
  const cleaned = Array.from(base)
    .filter((char) => {
      const code = char.charCodeAt(0)
      return code >= 32 && code !== 127
    })
    .join("")
    .trim()
    .slice(0, 200)
  return cleaned.length > 0 ? cleaned : "cv.pdf"
}

function parseStoredProfile(value: unknown): CvProfile | null {
  const parsed = cvProfileSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

function toSummary(row: {
  id: string
  fileName: string
  sizeBytes: number
  status: string
  extracted: unknown
  createdAt: Date
}): CvSummary {
  const summary: CvSummary = {
    id: row.id,
    fileName: row.fileName,
    sizeBytes: row.sizeBytes,
    status: row.status,
    extracted: parseStoredProfile(row.extracted),
    createdAt: row.createdAt,
  }
  if (row.status === "FAILED") {
    summary.error = UNREADABLE_PDF_MESSAGE
  }
  return summary
}

export const cvService = {
  async upload(input: {
    userId: string
    buffer: Buffer
    fileName: string
    mimeType: string
    sizeBytes: number
  }): Promise<CvSummary> {
    if (input.sizeBytes > MAX_CV_BYTES) {
      throw new AppError("FILE_TOO_LARGE", "CV files must be 5 MB or smaller", 413)
    }
    if (input.mimeType !== "application/pdf") {
      throw new AppError("INVALID_FILE_TYPE", "Only PDF CVs are accepted.", 400)
    }
    if (!hasPdfMagicBytes(input.buffer)) {
      throw new AppError(
        "INVALID_FILE_TYPE",
        "This file isn't a valid PDF. Please upload a real PDF document.",
        400,
      )
    }

    // Resolve the provider before storing anything so a missing provider leaves no orphan file.
    const resolution = resolveProvider(undefined, undefined)
    if ("error" in resolution) {
      throw new AppError(resolution.error.code, resolution.error.message, 400, resolution.error.details)
    }
    const { provider } = resolution

    const fileName = sanitizeFileName(input.fileName)
    const storageKey = `cv/${input.userId}/${randomUUID()}.pdf`
    await getStorage().put(storageKey, input.buffer, "application/pdf")

    const row = await prisma.cvFile.create({
      data: {
        userId: input.userId,
        fileName,
        mimeType: "application/pdf",
        sizeBytes: input.sizeBytes,
        storageKey,
        status: "UPLOADED",
      },
    })

    const extraction = await extractPdfText(input.buffer)
    if (!extraction.ok) {
      const failed = await prisma.cvFile.update({
        where: { id: row.id },
        data: { status: "FAILED", extracted: null as never },
      })
      // Log only identifiers/counts — never the CV text or file name.
      process.stdout.write(
        JSON.stringify({ event: "cv_parse_failed", cvId: row.id, reason: extraction.reason, pages: extraction.pages }) + "\n",
      )
      return {
        id: failed.id,
        fileName: failed.fileName,
        sizeBytes: failed.sizeBytes,
        status: "FAILED",
        extracted: null,
        error: extraction.message,
        createdAt: failed.createdAt,
      }
    }

    try {
      const startTime = Date.now()
      const rawProfile = await provider.analyzeCv({ text: extraction.text })
      const latencyMs = Date.now() - startTime
      const profile = cvProfileSchema.parse(rawProfile)

      await usageService.record({
        userId: input.userId,
        task: "analyzeCv",
        model: provider.constructor.name,
        tokensIn: Math.ceil(extraction.text.length / 4),
        tokensOut: Math.ceil(JSON.stringify(profile).length / 4),
        latencyMs,
        ok: true,
      })

      const parsed = await prisma.cvFile.update({
        where: { id: row.id },
        data: { status: "PARSED", extracted: profile as never },
      })
      process.stdout.write(
        JSON.stringify({ event: "cv_parsed", cvId: row.id, pages: extraction.pages }) + "\n",
      )

      return {
        id: parsed.id,
        fileName: parsed.fileName,
        sizeBytes: parsed.sizeBytes,
        status: "PARSED",
        extracted: profile,
        createdAt: parsed.createdAt,
      }
    } catch {
      const failed = await prisma.cvFile.update({
        where: { id: row.id },
        data: { status: "FAILED", extracted: null as never },
      })
      process.stdout.write(
        JSON.stringify({ event: "cv_analysis_failed", cvId: row.id, pages: extraction.pages }) + "\n",
      )
      return {
        id: failed.id,
        fileName: failed.fileName,
        sizeBytes: failed.sizeBytes,
        status: "FAILED",
        extracted: null,
        error: "We couldn't analyse this CV. Please try uploading it again.",
        createdAt: failed.createdAt,
      }
    }
  },

  async list(userId: string): Promise<CvSummary[]> {
    const rows = await prisma.cvFile.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        fileName: true,
        sizeBytes: true,
        status: true,
        extracted: true,
        createdAt: true,
      },
    })
    return rows.map(toSummary)
  },

  async get(userId: string, id: string): Promise<CvSummary> {
    const row = await prisma.cvFile.findFirst({
      where: { id, userId },
      select: {
        id: true,
        fileName: true,
        sizeBytes: true,
        status: true,
        extracted: true,
        createdAt: true,
      },
    })
    if (!row) {
      throw new AppError("NOT_FOUND", "CV not found", 404)
    }
    return toSummary(row)
  },

  async updateProfile(userId: string, id: string, profile: CvProfile): Promise<CvSummary> {
    const parsedProfile = cvProfileSchema.parse(profile)
    const existing = await prisma.cvFile.findFirst({
      where: { id, userId },
      select: { id: true },
    })
    if (!existing) {
      throw new AppError("NOT_FOUND", "CV not found", 404)
    }
    const updated = await prisma.cvFile.update({
      where: { id },
      data: { extracted: parsedProfile as never },
      select: {
        id: true,
        fileName: true,
        sizeBytes: true,
        status: true,
        extracted: true,
        createdAt: true,
      },
    })
    return toSummary(updated)
  },

  async remove(userId: string, id: string): Promise<void> {
    const row = await prisma.cvFile.findFirst({
      where: { id, userId },
      select: { id: true, storageKey: true },
    })
    if (!row) {
      throw new AppError("NOT_FOUND", "CV not found", 404)
    }
    await getStorage().delete(row.storageKey)
    await prisma.cvFile.delete({ where: { id: row.id } })
  },

  /** Ownership-checked lookup used when creating an interview with a CV. */
  async getOwnedParsedProfile(userId: string, id: string): Promise<CvProfile> {
    const row = await prisma.cvFile.findFirst({
      where: { id, userId },
      select: { status: true, extracted: true },
    })
    if (!row) {
      throw new AppError("NOT_FOUND", "CV not found", 404)
    }
    if (row.status !== "PARSED") {
      throw new AppError("CV_NOT_READY", "This CV couldn't be read. Upload it again or pick another CV.", 400)
    }
    const profile = parseStoredProfile(row.extracted)
    if (!profile) {
      throw new AppError("CV_NOT_READY", "This CV has no extracted profile. Upload it again.", 400)
    }
    return profile
  },
}

import { describe, it, expect, vi, beforeEach, afterEach, afterAll } from "vitest"
import request from "supertest"
import { readFile, rm } from "node:fs/promises"
import path from "node:path"
import { createApp } from "../src/app.ts"
import { prisma } from "../src/lib/prisma.ts"
import { FakeProvider } from "../src/ai/protocols/fake.ts"
import { analyseCvText } from "../src/ai/protocols/fake-cv.ts"
import { extractPdfText } from "../src/services/pdf.service.ts"
import { resetRateLimits } from "../src/middleware/rateLimit.middleware.ts"
import {
  buildFixturePdf,
  buildPdf,
  binaryPng,
  CV_FIXTURE_TEXTS,
} from "./helpers/cv-fixtures.ts"

interface StoredCvRow {
  id: string
  userId: string
  fileName: string
  mimeType: string
  sizeBytes: number
  storageKey: string
  status: string
  extracted: unknown
  createdAt: Date
}

const { cvStore, idState } = vi.hoisted(() => ({
  cvStore: new Map<string, StoredCvRow>(),
  idState: { seq: 0 },
}))

vi.mock("../src/lib/prisma.ts", () => ({
  prisma: {
    cvFile: {
      create: vi.fn(async (args: { data: Record<string, unknown> }) => {
        idState.seq += 1
        const row: StoredCvRow = {
          id: `cv-${idState.seq}`,
          userId: String(args.data.userId),
          fileName: String(args.data.fileName),
          mimeType: String(args.data.mimeType),
          sizeBytes: Number(args.data.sizeBytes),
          storageKey: String(args.data.storageKey),
          status: String(args.data.status ?? "UPLOADED"),
          extracted: args.data.extracted ?? null,
          createdAt: new Date(`2026-12-${String(idState.seq).padStart(2, "0")}T10:00:00Z`),
        }
        cvStore.set(row.id, row)
        return { ...row }
      }),
      update: vi.fn(async (args: { where: { id: string }; data: Record<string, unknown> }) => {
        const existing = cvStore.get(args.where.id)
        if (!existing) throw new Error("not found")
        const updated = { ...existing, ...args.data } as StoredCvRow
        cvStore.set(updated.id, updated)
        return { ...updated }
      }),
      findMany: vi.fn(async (args: { where: { userId: string } }) => {
        return [...cvStore.values()]
          .filter((row) => row.userId === args.where.userId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((row) => ({ ...row }))
      }),
      findFirst: vi.fn(async (args: { where: { id?: string; userId: string } }) => {
        for (const row of cvStore.values()) {
          if (row.userId !== args.where.userId) continue
          if (args.where.id && row.id !== args.where.id) continue
          return { ...row }
        }
        return null
      }),
      delete: vi.fn(async (args: { where: { id: string } }) => {
        cvStore.delete(args.where.id)
        return { id: args.where.id }
      }),
    },
    usageEvent: {
      create: vi.fn(async () => ({ id: "usage-1" })),
    },
  },
}))

vi.mock("jose", () => ({
  SignJWT: vi.fn(),
  jwtVerify: vi.fn(async (token: string) => {
    if (token === "token-a") {
      return { payload: { sub: "user-a", email: "a@example.com", jti: "jti-a" } }
    }
    if (token === "token-b") {
      return { payload: { sub: "user-b", email: "b@example.com", jti: "jti-b" } }
    }
    if (token === "token-c") {
      return { payload: { sub: "user-c", email: "c@example.com", jti: "jti-c" } }
    }
    throw new Error("invalid token")
  }),
}))

vi.mock("argon2", () => ({
  default: { hash: vi.fn(), verify: vi.fn(), argon2id: "argon2id" },
}))

const storageRoot = path.resolve(process.cwd(), ".storage")
const TOKEN_A = "at=token-a"
const TOKEN_B = "at=token-b"

describe("M6-P1 PDF extraction and fake CV analysis", () => {
  it("extracts a structured profile from all 3 fixture CVs (AC1)", async () => {
    const provider = new FakeProvider()
    for (const [name, lines] of Object.entries(CV_FIXTURE_TEXTS)) {
      const pdf = buildFixturePdf([...lines])
      const extraction = await extractPdfText(pdf)
      expect(extraction.ok, `extraction for ${name}`).toBe(true)
      if (!extraction.ok) continue
      expect(extraction.pages).toBe(2)

      const profile = await provider.analyzeCv({ text: extraction.text })
      expect(profile.education.length, `${name} education`).toBeGreaterThanOrEqual(1)
      expect(
        profile.experience.length + profile.projects.length,
        `${name} experience or projects`,
      ).toBeGreaterThanOrEqual(1)
      expect(profile.skills.length, `${name} skills`).toBeGreaterThanOrEqual(5)
      expect(profile.summaryLine.length).toBeGreaterThan(0)
    }
  })

  it("does not invent facts when the CV has no explicit section headings", () => {
    const profile = analyseCvText(
      "Jordan Lee\nSoftware Engineer at Contoso\nSkills: Python, Docker, Linux, Git, AWS",
    )
    expect(JSON.stringify(profile)).not.toContain("Acme")
    expect(profile.skills).toEqual(expect.arrayContaining(["Python", "Docker", "Linux", "Git", "AWS"]))
  })
})

describe("M6-P1 CV upload API", () => {
  const stdoutWrites: string[] = []
  const stderrWrites: string[] = []
  let stdoutSpy: ReturnType<typeof vi.spyOn>
  let stderrSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    resetRateLimits()
    cvStore.clear()
    idState.seq = 0
    stdoutWrites.length = 0
    stderrWrites.length = 0
    stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(((chunk: unknown) => {
      stdoutWrites.push(String(chunk))
      return true
    }) as never)
    stderrSpy = vi.spyOn(process.stderr, "write").mockImplementation(((chunk: unknown) => {
      stderrWrites.push(String(chunk))
      return true
    }) as never)
  })

  afterEach(() => {
    stdoutSpy.mockRestore()
    stderrSpy.mockRestore()
  })

  afterAll(async () => {
    await rm(storageRoot, { recursive: true, force: true })
  })

  it("uploads a 2-page PDF, extracts the profile, stores the object and never logs CV text (AC1, AC7)", async () => {
    const app = createApp()
    const pdf = buildFixturePdf([...CV_FIXTURE_TEXTS.alex])

    const res = await request(app)
      .post("/api/v1/cv")
      .set("Cookie", TOKEN_A)
      .attach("file", pdf, { filename: "alex-cv.pdf", contentType: "application/pdf" })
      .expect(201)

    expect(res.body.cv.status).toBe("PARSED")
    expect(res.body.cv.fileName).toBe("alex-cv.pdf")
    expect(res.body.cv.extracted.education[0].institution).toBe("University of Manchester")
    expect(res.body.cv.extracted.experience[0].company).toBe("Acme Fintech")
    expect(res.body.cv.extracted.projects[0].name).toContain("RateGuard")
    expect(res.body.cv.extracted.skills.length).toBeGreaterThanOrEqual(5)

    const row = cvStore.get(res.body.cv.id)
    expect(row?.userId).toBe("user-a")
    expect(row?.storageKey).toMatch(/^cv\/user-a\/[0-9a-f-]+\.pdf$/)
    const stored = await readFile(path.join(storageRoot, row!.storageKey))
    expect(stored.subarray(0, 5).toString("latin1")).toBe("%PDF-")

    // AC7: no CV text or filename in application logs/stdout/stderr.
    const logs = [...stdoutWrites, ...stderrWrites].join("\n")
    expect(logs).not.toContain("Alex Morgan")
    expect(logs).not.toContain("University of Manchester")
    expect(logs).not.toContain("ledger reconciliation")
    expect(logs).not.toContain("alex-cv.pdf")

    expect(vi.mocked(prisma.usageEvent.create)).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ task: "analyzeCv" }) }),
    )
  })

  it("marks an image-only (scanned) PDF as FAILED with a readable message (AC4)", async () => {
    const app = createApp()
    const imageOnlyPdf = buildPdf([[], []])

    const res = await request(app)
      .post("/api/v1/cv")
      .set("Cookie", TOKEN_A)
      .attach("file", imageOnlyPdf, { filename: "scan.pdf", contentType: "application/pdf" })
      .expect(201)

    expect(res.body.cv.status).toBe("FAILED")
    expect(res.body.cv.extracted).toBeNull()
    expect(res.body.cv.error.toLowerCase()).toContain("couldn't read this pdf")
    expect(cvStore.get(res.body.cv.id)?.status).toBe("FAILED")
  })

  it("rejects a .pdf that is actually a PNG with 400 and a clear message (AC4)", async () => {
    const app = createApp()
    const res = await request(app)
      .post("/api/v1/cv")
      .set("Cookie", TOKEN_A)
      .attach("file", binaryPng(), { filename: "not-a-pdf.pdf", contentType: "application/pdf" })
      .expect(400)

    expect(res.body.error.code).toBe("INVALID_FILE_TYPE")
    expect(res.body.error.message.toLowerCase()).toContain("valid pdf")
    expect(cvStore.size).toBe(0)
  })

  it("rejects a 6 MB file with 413 (AC4)", async () => {
    const app = createApp()
    const big = Buffer.concat([
      Buffer.from("%PDF-1.4\n", "latin1"),
      Buffer.alloc(6 * 1024 * 1024, 0x20),
    ])
    const res = await request(app)
      .post("/api/v1/cv")
      .set("Cookie", TOKEN_A)
      .attach("file", big, { filename: "huge.pdf", contentType: "application/pdf" })
      .expect(413)

    expect(res.body.error.code).toBe("FILE_TOO_LARGE")
    expect(cvStore.size).toBe(0)
  })

  it("deletes the row and the stored object on DELETE (AC5)", async () => {
    const app = createApp()
    const upload = await request(app)
      .post("/api/v1/cv")
      .set("Cookie", TOKEN_A)
      .attach("file", buildFixturePdf([...CV_FIXTURE_TEXTS.priya]), {
        filename: "priya.pdf",
        contentType: "application/pdf",
      })
      .expect(201)

    const id = upload.body.cv.id as string
    const key = cvStore.get(id)!.storageKey
    await readFile(path.join(storageRoot, key))

    await request(app).delete(`/api/v1/cv/${id}`).set("Cookie", TOKEN_A).expect(204)

    expect(cvStore.has(id)).toBe(false)
    await expect(readFile(path.join(storageRoot, key))).rejects.toThrow()
  })

  it("isolates users: list only returns own CVs and cross-user access is 404 (AC6)", async () => {
    const app = createApp()
    const pdfA = buildFixturePdf([...CV_FIXTURE_TEXTS.alex])
    const pdfB = buildFixturePdf([...CV_FIXTURE_TEXTS.tom])

    const a = await request(app)
      .post("/api/v1/cv")
      .set("Cookie", TOKEN_A)
      .attach("file", pdfA, { filename: "a.pdf", contentType: "application/pdf" })
      .expect(201)
    const b = await request(app)
      .post("/api/v1/cv")
      .set("Cookie", TOKEN_B)
      .attach("file", pdfB, { filename: "b.pdf", contentType: "application/pdf" })
      .expect(201)

    const listA = await request(app).get("/api/v1/cv").set("Cookie", TOKEN_A).expect(200)
    expect(listA.body.items.map((cv: { id: string }) => cv.id)).toEqual([a.body.cv.id])
    const listB = await request(app).get("/api/v1/cv").set("Cookie", TOKEN_B).expect(200)
    expect(listB.body.items.map((cv: { id: string }) => cv.id)).toEqual([b.body.cv.id])

    await request(app).delete(`/api/v1/cv/${a.body.cv.id}`).set("Cookie", TOKEN_B).expect(404)
    await request(app).get(`/api/v1/cv/${a.body.cv.id}`).set("Cookie", TOKEN_B).expect(404)
    expect(cvStore.has(a.body.cv.id)).toBe(true)
  })

  it("lets the owner edit the extracted profile and validates it (PATCH)", async () => {
    const app = createApp()
    const upload = await request(app)
      .post("/api/v1/cv")
      .set("Cookie", TOKEN_A)
      .attach("file", buildFixturePdf([...CV_FIXTURE_TEXTS.tom]), {
        filename: "tom.pdf",
        contentType: "application/pdf",
      })
      .expect(201)

    const profile = upload.body.cv.extracted
    profile.skills = [...profile.skills, "Accessibility"]
    const patched = await request(app)
      .patch(`/api/v1/cv/${upload.body.cv.id}`)
      .set("Cookie", TOKEN_A)
      .send({ profile })
      .expect(200)
    expect(patched.body.cv.extracted.skills).toContain("Accessibility")

    await request(app)
      .patch(`/api/v1/cv/${upload.body.cv.id}`)
      .set("Cookie", TOKEN_A)
      .send({ profile: { education: "not-an-array" } })
      .expect(400)

    await request(app)
      .patch(`/api/v1/cv/${upload.body.cv.id}`)
      .set("Cookie", TOKEN_B)
      .send({ profile })
      .expect(404)
  })

  it("rate-limits CV uploads to 5 per user per day", async () => {
    const app = createApp()
    const pdf = buildFixturePdf([...CV_FIXTURE_TEXTS.alex])
    for (let i = 0; i < 5; i++) {
      await request(app)
        .post("/api/v1/cv")
        .set("Cookie", "at=token-c")
        .attach("file", pdf, { filename: `cv-${i}.pdf`, contentType: "application/pdf" })
        .expect(201)
    }
    const blocked = await request(app)
      .post("/api/v1/cv")
      .set("Cookie", "at=token-c")
      .attach("file", pdf, { filename: "cv-6.pdf", contentType: "application/pdf" })
      .expect(429)
    expect(blocked.body.error.code).toBe("RATE_LIMITED")
  })

  it("requires an account (guests get 401)", async () => {
    const app = createApp()
    await request(app).get("/api/v1/cv").set("Cookie", "guest=guest-123").expect(401)
    await request(app).get("/api/v1/cv").expect(401)
  })
})

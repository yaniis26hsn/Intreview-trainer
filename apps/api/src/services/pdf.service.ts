import { PDFParse } from "pdf-parse"

export type PdfExtractionResult =
  | { ok: true; text: string; pages: number }
  | { ok: false; reason: "UNREADABLE" | "ENCRYPTED" | "TOO_MANY_PAGES" | "EMPTY_TEXT"; message: string; pages: number | null }

export const UNREADABLE_PDF_MESSAGE =
  "We couldn't read this PDF. It may be a scanned image or an unsupported format — please upload a text-based PDF."

const PDF_PARSE_TIMEOUT_MS = 5000
export const MAX_PDF_PAGES = 30

function hasPdfMagicBytes(buffer: Buffer): boolean {
  return buffer.length >= 5 && buffer.subarray(0, 5).toString("latin1") === "%PDF-"
}

export { hasPdfMagicBytes }

export function looksEncrypted(buffer: Buffer): boolean {
  // Encrypted PDFs contain an /Encrypt entry in the trailer dictionary.
  const latin = buffer.toString("latin1")
  return /\/Encrypt\b/.test(latin) || latin.includes("/Encrypt ")
}

async function extractWithTimeout(buffer: Buffer): Promise<{ text: string; pages: number }> {
  const parser = new PDFParse({ data: new Uint8Array(buffer) })
  try {
    const timeout = new Promise<never>((_, reject) => {
      const timer = setTimeout(() => reject(new Error("PDF_PARSE_TIMEOUT")), PDF_PARSE_TIMEOUT_MS)
      timer.unref?.()
    })
    const result = await Promise.race([parser.getText(), timeout])
    return { text: result.text ?? "", pages: result.total ?? result.pages.length }
  } finally {
    await parser.destroy().catch(() => undefined)
  }
}

/**
 * Extract text from a PDF buffer without ever logging its contents.
 * Every failure becomes a typed result so callers can mark the CV FAILED.
 */
export async function extractPdfText(buffer: Buffer): Promise<PdfExtractionResult> {
  if (!hasPdfMagicBytes(buffer)) {
    return {
      ok: false,
      reason: "UNREADABLE",
      message: "This file isn't a valid PDF.",
      pages: null,
    }
  }

  if (looksEncrypted(buffer)) {
    return {
      ok: false,
      reason: "ENCRYPTED",
      message: "This PDF is password-protected. Please upload an unlocked PDF.",
      pages: null,
    }
  }

  try {
    const { text, pages } = await extractWithTimeout(buffer)
    if (pages > MAX_PDF_PAGES) {
      return {
        ok: false,
        reason: "TOO_MANY_PAGES",
        message: `This PDF has ${pages} pages; the limit is ${MAX_PDF_PAGES}.`,
        pages,
      }
    }
    if (text.replace(/\s+/g, "").length < 20) {
      return {
        ok: false,
        reason: "EMPTY_TEXT",
        message: UNREADABLE_PDF_MESSAGE,
        pages,
      }
    }
    return { ok: true, text, pages }
  } catch {
    return {
      ok: false,
      reason: "UNREADABLE",
      message: UNREADABLE_PDF_MESSAGE,
      pages: null,
    }
  }
}

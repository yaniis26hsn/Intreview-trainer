/** Builds minimal, valid, text-based PDF buffers for CV upload tests. */
function escapePdfText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
}

export function buildPdf(pages: string[][]): Buffer {
  const pageCount = pages.length
  const fontId = 3
  const pageIds = pages.map((_, index) => 4 + index * 2)
  const objects: string[] = []

  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>"
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageCount} >>`
  objects[fontId] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"

  pages.forEach((lines, index) => {
    const pageId = pageIds[index]!
    const contentId = pageId + 1
    const contentLines: string[] = []
    if (lines.length > 0) {
      contentLines.push("BT")
      contentLines.push("/F1 11 Tf")
      contentLines.push("72 740 Td")
      contentLines.push("14 TL")
      lines.forEach((line, lineIndex) => {
        if (lineIndex > 0) contentLines.push("T*")
        contentLines.push(`(${escapePdfText(line)}) Tj`)
      })
      contentLines.push("ET")
    }
    const stream = contentLines.join("\n")
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ` +
      `/Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`
    objects[contentId] = `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`
  })

  const chunks: Buffer[] = []
  chunks.push(Buffer.from("%PDF-1.4\n", "latin1"))
  let offset = chunks[0]!.length
  const offsets: number[] = []
  for (let id = 1; id < objects.length; id++) {
    if (objects[id] === undefined) continue
    offsets[id] = offset
    const body = Buffer.from(`${id} 0 obj\n${objects[id]}\nendobj\n`, "latin1")
    chunks.push(body)
    offset += body.length
  }
  const maxId = objects.length
  const xrefOffset = offset
  let xref = `xref\n0 ${maxId}\n0000000000 65535 f \n`
  for (let id = 1; id < maxId; id++) {
    const objectOffset = offsets[id] ?? 0
    xref += `${String(objectOffset).padStart(10, "0")} 00000 n \n`
  }
  xref += `trailer\n<< /Size ${maxId} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  chunks.push(Buffer.from(xref, "latin1"))
  return Buffer.concat(chunks)
}

export const CV_FIXTURE_TEXTS = {
  alex: [
    "Alex Morgan",
    "alex.morgan@example.com | +44 7000 000001",
    "SUMMARY",
    "Backend engineer focused on reliable payment systems and observability.",
    "EDUCATION",
    "University of Manchester | BSc Computer Science | 2018 - 2021",
    "EXPERIENCE",
    "Backend Engineer at Acme Fintech | 2021 - 2024",
    "- Built a ledger reconciliation service handling two million daily transactions",
    "- Migrated the payments API to PostgreSQL partitioning and cut p99 latency by 40%",
    "PROJECTS",
    "RateGuard â€” Redis-backed rate limiter for a payments API",
    "- Implemented sliding-window limits in Node.js with Prometheus metrics",
    "SKILLS",
    "TypeScript, Node.js, PostgreSQL, Redis, Docker, AWS, Kubernetes",
  ],
  priya: [
    "Priya Nair",
    "priya.nair@example.com",
    "SUMMARY",
    "Data scientist turning messy retail data into forecasting products.",
    "EDUCATION",
    "Delft University of Technology | MSc Data Science | 2019 - 2021",
    "EXPERIENCE",
    "Data Analyst at Northwind Retail | 2021 - 2023",
    "- Built demand forecasts that reduced stockouts in 12 stores",
    "- Automated weekly reporting with Python and SQL",
    "PROJECTS",
    "Churn Predictor â€” machine learning pipeline to flag at-risk subscribers",
    "- Trained gradient boosted models in Python and deployed them behind an API",
    "SKILLS",
    "Python, SQL, Machine Learning, pandas, scikit-learn, Tableau, Git",
  ],
  tom: [
    "Tom Becker",
    "tom.becker@example.com",
    "SUMMARY",
    "Frontend developer who cares about accessible interfaces and design systems.",
    "EDUCATION",
    "University of Applied Sciences Berlin | BA Interaction Design | 2017 - 2020",
    "EXPERIENCE",
    "Junior Frontend Developer at BrightLabs | 2020 - 2023",
    "- Shipped a component library used by six product teams",
    "- Improved checkout accessibility to meet WCAG AA",
    "PROJECTS",
    "Design System â€” React component kit with Storybook documentation",
    "- Built accessible form primitives with TypeScript and Jest tests",
    "SKILLS",
    "JavaScript, React, TypeScript, HTML, CSS, Figma, Jest, Git",
  ],
} as const

export function buildFixturePdf(lines: string[]): Buffer {
  // Split roughly in half so every fixture is a genuine 2-page PDF.
  const midpoint = Math.ceil(lines.length / 2)
  return buildPdf([lines.slice(0, midpoint), lines.slice(midpoint)])
}

export function binaryPng(): Buffer {
  // Tiny valid PNG header + payload (not a PDF despite the .pdf filename/mime).
  return Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63fcffff3f0300050001a5f645400000000049454e44ae426082",
    "hex",
  )
}


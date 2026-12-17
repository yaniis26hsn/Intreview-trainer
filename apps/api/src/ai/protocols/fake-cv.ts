import type { CvProfile } from "../provider.ts"

const TECH_VOCABULARY: Array<[RegExp, string]> = [
  [/\btypescript\b/i, "TypeScript"],
  [/\bjavascript\b/i, "JavaScript"],
  [/\bnode(?:\.?js)?\b/i, "Node.js"],
  [/\breact(?:\.?js)?\b/i, "React"],
  [/\bpython\b/i, "Python"],
  [/\bjava\b/i, "Java"],
  [/\bgo(?:lang)?\b/i, "Go"],
  [/\brust\b/i, "Rust"],
  [/\bc\+\+\b/i, "C++"],
  [/\bc#\b/i, "C#"],
  [/\bpostgres(?:ql)?\b/i, "PostgreSQL"],
  [/\bmysql\b/i, "MySQL"],
  [/\bmongo(?:db)?\b/i, "MongoDB"],
  [/\bredis\b/i, "Redis"],
  [/\bdocker\b/i, "Docker"],
  [/\bkubernetes\b/i, "Kubernetes"],
  [/\baws\b/i, "AWS"],
  [/\bazure\b/i, "Azure"],
  [/\bgcp\b/i, "GCP"],
  [/\bgraphql\b/i, "GraphQL"],
  [/\bnext\.?js\b/i, "Next.js"],
  [/\bexpress(?:\.?js)?\b/i, "Express"],
  [/\bprisma\b/i, "Prisma"],
  [/\btailwind\b/i, "Tailwind CSS"],
  [/\bgit\b/i, "Git"],
  [/\blinux\b/i, "Linux"],
  [/\bkafka\b/i, "Kafka"],
  [/\bterraform\b/i, "Terraform"],
  [/\bjest\b/i, "Jest"],
  [/\bvitest\b/i, "Vitest"],
  [/\bplaywright\b/i, "Playwright"],
  [/\bfigma\b/i, "Figma"],
  [/\bhtml\b/i, "HTML"],
  [/\bcss\b/i, "CSS"],
  [/\bmachine learning\b/i, "Machine Learning"],
  [/\bci\/cd\b/i, "CI/CD"],
]

const ROLE_KEYWORDS =
  /\b(engineer|developer|manager|intern|analyst|designer|consultant|lead|architect|scientist|specialist|director|founder|assistant|administrator)\b/i
const INSTITUTION_KEYWORDS = /\b(university|college|institute|school|academy|polytechnic)\b/i
const DEGREE_KEYWORDS =
  /\b(b\.?sc|m\.?sc|b\.?a|m\.?a|bachelor|master|ph\.?d|doctorate|diploma|degree|engineering)\b/i
const YEAR_RANGE = /\b(19|20)\d{2}\s*(?:[-\u2013\u2014]|to)\s*(?:(?:19|20)\d{2}|present|now)\b/i
const SINGLE_YEAR = /\b(19|20)\d{2}\b/

type Section = "summary" | "education" | "experience" | "projects" | "skills" | "other"

function detectSection(line: string): Section | null {
  const cleaned = line.replace(/[^a-zA-Z& ]/g, " ").trim()
  if (!cleaned || cleaned.length > 40) return null
  if (/^(summary|profile|about|professional summary)$/i.test(cleaned)) return "summary"
  if (/^(education|academic background|academics)$/i.test(cleaned)) return "education"
  if (/^(work experience|professional experience|experience|employment|employment history)$/i.test(cleaned)) {
    return "experience"
  }
  if (/^(projects?|personal projects|selected projects|key projects)$/i.test(cleaned)) return "projects"
  if (/^(skills?|technical skills|technologies|skills and tools|skills & tools|tech stack|core skills)$/i.test(cleaned)) {
    return "skills"
  }
  if (/^(contact|certifications?|awards?|languages?|interests?)$/i.test(cleaned)) return "other"
  return null
}

function isBullet(line: string): boolean {
  return /^[-\u2022*\u25aa\u25e6]\s*/.test(line)
}

function stripBullet(line: string): string {
  return line.replace(/^[-\u2022*\u25aa\u25e6]\s*/, "").trim()
}

function unique(values: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    const clean = value.trim().replace(/\s+/g, " ")
    if (!clean) continue
    const key = clean.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(clean)
  }
  return result
}

function extractYears(text: string): string | undefined {
  return text.match(YEAR_RANGE)?.[0].replace(/\s+/g, " ") ?? text.match(SINGLE_YEAR)?.[0]
}

function stripYears(text: string): string {
  return text
    .replace(YEAR_RANGE, "")
    .replace(SINGLE_YEAR, "")
    .replace(/\(\s*\)/g, "")
    .replace(/[|,\u2013\u2014-]\s*$/g, "")
    .replace(/^\s*[|,\u2013\u2014-]/, "")
    .trim()
}

function splitSegments(line: string): string[] {
  return line
    .split(/\s+[|\u2014\u2013]\s+|\s+-\s+|\s*[|;]\s*/)
    .map((part) => part.trim())
    .filter(Boolean)
}

function detectTechnologies(text: string): string[] {
  return unique(
    TECH_VOCABULARY.filter(([pattern]) => pattern.test(text)).map(([, label]) => label),
  )
}

function parseEducation(lines: string[]): CvProfile["education"] {
  const entries: CvProfile["education"] = []
  for (let i = 0; i < lines.length; i++) {
    const raw = stripBullet(lines[i] ?? "")
    if (!raw) continue
    const years = extractYears(raw)
    const cleaned = stripYears(raw)
    const segments = splitSegments(cleaned)
    let institution = segments.find((s) => INSTITUTION_KEYWORDS.test(s)) ?? ""
    let degree = segments.find((s) => DEGREE_KEYWORDS.test(s)) ?? ""

    if (!degree && !isBullet(lines[i] ?? "")) {
      const next = stripBullet(lines[i + 1] ?? "")
      if (next && DEGREE_KEYWORDS.test(next)) {
        degree = stripYears(next)
        i += 1
      }
    }
    if (!institution && !degree && segments.length > 0) {
      institution = segments[0] ?? ""
      degree = segments[1] ?? ""
    }
    if (!institution && degree) {
      const commaParts = cleaned.split(",").map((p) => p.trim()).filter(Boolean)
      institution = commaParts.find((p) => !DEGREE_KEYWORDS.test(p) && !YEAR_RANGE.test(p)) ?? ""
      degree = commaParts.find((p) => DEGREE_KEYWORDS.test(p)) ?? degree
    }
    if (!institution && !degree) continue
    entries.push({
      institution: institution || "Unknown institution",
      degree: degree || "Degree",
      ...(years ? { years } : {}),
    })
  }
  return entries
}

function parseExperienceHeader(line: string): { company: string; role: string; period?: string } | null {
  const raw = stripBullet(line)
  const period = extractYears(raw) ?? extractYears(line)
  const withoutYears = stripYears(raw)
  const atMatch = withoutYears.match(/^(.+?)\s+at\s+(.+)$/i)
  if (atMatch) {
    const first = atMatch[1]!.trim()
    const second = atMatch[2]!.trim()
    const role = ROLE_KEYWORDS.test(first) ? first : second
    const company = ROLE_KEYWORDS.test(first) ? second : first
    return { company, role, ...(period ? { period } : {}) }
  }
  const segments = splitSegments(withoutYears)
  if (segments.length >= 2) {
    const roleSegment = segments.find((s) => ROLE_KEYWORDS.test(s)) ?? segments[0]!
    const companySegment = segments.find((s) => s !== roleSegment) ?? segments[1]!
    return { company: companySegment, role: roleSegment, ...(period ? { period } : {}) }
  }
  const comma = withoutYears.split(",").map((p) => p.trim()).filter(Boolean)
  if (comma.length >= 2 && ROLE_KEYWORDS.test(withoutYears)) {
    const rolePart = comma.find((s) => ROLE_KEYWORDS.test(s)) ?? comma[0]!
    const companyPart = comma.find((s) => s !== rolePart) ?? comma[1]!
    return { company: companyPart, role: rolePart, ...(period ? { period } : {}) }
  }
  if (ROLE_KEYWORDS.test(withoutYears) && withoutYears.length <= 100) {
    return { company: "Unknown company", role: withoutYears, ...(period ? { period } : {}) }
  }
  return null
}

function parseExperience(lines: string[]): CvProfile["experience"] {
  const entries: CvProfile["experience"] = []
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue
    if (isBullet(trimmed)) {
      const current = entries.at(-1)
      if (current) {
        const highlight = stripBullet(trimmed)
        if (highlight) current.highlights.push(highlight)
      }
      continue
    }
    const header = parseExperienceHeader(trimmed)
    if (!header) {
      const current = entries.at(-1)
      if (current) current.highlights.push(trimmed)
      continue
    }
    entries.push({ ...header, highlights: [] })
  }
  return entries
}

function parseProjects(lines: string[]): CvProfile["projects"] {
  const entries: Array<{ name: string; description: string; technologies: string[] }> = []
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue
    if (isBullet(trimmed)) {
      const current = entries.at(-1)
      if (!current) continue
      const bullet = stripBullet(trimmed)
      current.description = current.description ? `${current.description} ${bullet}` : bullet
      current.technologies = unique([...current.technologies, ...detectTechnologies(bullet)])
      continue
    }
    const split = trimmed.match(/^(.{2,80}?)\s*(?::|\u2014|\u2013|\s-\s)\s*(.+)$/)
    const name = (split?.[1] ?? trimmed).trim().replace(/\s+/g, " ")
    const description = (split?.[2] ?? "").trim()
    entries.push({
      name,
      description,
      technologies: detectTechnologies(trimmed),
    })
  }
  for (const entry of entries) {
    entry.technologies = unique([...entry.technologies, ...detectTechnologies(entry.description)])
  }
  return entries
}

function parseSkills(lines: string[]): string[] {
  const skills: string[] = []
  for (const line of lines) {
    const clean = stripBullet(line.trim())
    if (!clean) continue
    const parts = clean.split(/\s*[,;|\u2022\u00b7]\s*|\s{2,}/).map((p) => p.trim()).filter(Boolean)
    for (const part of parts) {
      const normalized = part.replace(/^[A-Za-z ]+:\s*/, "").trim()
      if (normalized.length >= 2 && normalized.length <= 60) skills.push(normalized)
    }
  }
  return skills
}

/**
 * Deterministic, offline CV profile extraction used by the fake provider.
 * It only uses facts present in the extracted text (no invention).
 */
export function analyseCvText(text: string): CvProfile {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .filter((line) => !/^--\s*\d+\s+of\s+\d+\s*--$/.test(line))

  const sections: Record<Section, string[]> = {
    summary: [],
    education: [],
    experience: [],
    projects: [],
    skills: [],
    other: [],
  }

  let current: Section = "other"
  for (const line of lines) {
    const detected = detectSection(line)
    if (detected) {
      current = detected
      continue
    }
    sections[current].push(line)
  }

  const education = parseEducation(sections.education)
  const experience = parseExperience(sections.experience)
  const projects = parseProjects(sections.projects)

  // If the CV has no explicit headings, fall back to scanning the whole text.
  const allText = lines.join("\n")
  const sectionSkills = parseSkills(sections.skills)
  const technologies = detectTechnologies(allText)
  const skills = unique([...sectionSkills, ...technologies])

  if (experience.length === 0 && projects.length === 0) {
    const fallbackExperience = lines
      .filter((line) => ROLE_KEYWORDS.test(line) && !INSTITUTION_KEYWORDS.test(line))
      .slice(0, 5)
      .map((line) => parseExperienceHeader(line))
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
      .map((entry) => ({ ...entry, highlights: [] }))
    experience.push(...fallbackExperience)
  }

  let summaryLine =
    sections.summary.find((line) => line.length >= 10) ??
    sections.other.find(
      (line) => line.length >= 20 && !line.includes("@") && !/\b\d{5,}\b/.test(line),
    ) ??
    lines.find((line) => line.length >= 10) ??
    ""
  if (!summaryLine) summaryLine = "Professional profile"
  if (summaryLine.length > 300) summaryLine = summaryLine.slice(0, 297).trimEnd() + "..."

  return {
    education,
    experience,
    projects,
    skills: skills.slice(0, 60),
    technologies: technologies.slice(0, 60),
    summaryLine,
  }
}

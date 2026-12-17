import type { CvProfile } from "./provider.ts"

export type CvReference =
  | { kind: "project"; label: string; detail: string; technologies: string[] }
  | { kind: "experience"; label: string; detail: string; technologies: string[] }
  | { kind: "skill"; label: string; detail: string; technologies: string[] }

/** Orders 1, 4, 7, ... must reference a concrete CV item when a CV is attached. */
export function shouldReferenceCv(order: number): boolean {
  return order >= 1 && (order - 1) % 3 === 0
}

export function cvReferences(profile: CvProfile): CvReference[] {
  const references: CvReference[] = []
  for (const project of profile.projects) {
    references.push({
      kind: "project",
      label: project.name,
      detail: project.description,
      technologies: project.technologies,
    })
  }
  for (const experience of profile.experience) {
    references.push({
      kind: "experience",
      label: experience.company,
      detail: `${experience.role}${experience.period ? ` (${experience.period})` : ""}`,
      technologies: [],
    })
  }
  for (const skill of [...profile.technologies, ...profile.skills].slice(0, 5)) {
    references.push({
      kind: "skill",
      label: skill,
      detail: "listed on the candidate's CV",
      technologies: [skill],
    })
  }
  return references
}

export function pickCvReference(profile: CvProfile | null | undefined, order: number): CvReference | null {
  if (!profile) return null
  const references = cvReferences(profile)
  if (references.length === 0) return null
  const index = Math.floor(Math.max(0, order - 1) / 3) % references.length
  return references[index] ?? null
}

export function hasCvFacts(profile: CvProfile): boolean {
  return (
    profile.projects.length > 0 ||
    profile.experience.length > 0 ||
    profile.skills.length > 0 ||
    profile.technologies.length > 0
  )
}

/** All concrete CV terms an answer can legitimately reference. */
export function cvMatchTerms(profile: CvProfile): string[] {
  const terms = new Set<string>()
  const add = (value: string) => {
    const clean = value.trim().toLowerCase()
    if (clean.length >= 3) terms.add(clean)
  }
  for (const project of profile.projects) {
    add(project.name)
    for (const word of project.name.split(/\s+/)) add(word)
    for (const tech of project.technologies) add(tech)
  }
  for (const experience of profile.experience) {
    add(experience.company)
    add(experience.role)
  }
  for (const technology of profile.technologies) add(technology)
  for (const skill of profile.skills) add(skill)
  return [...terms]
}

export function answerMentionsCv(answer: string, profile: CvProfile): boolean {
  if (!hasCvFacts(profile)) return false
  const lower = answer.toLowerCase()
  return cvMatchTerms(profile).some((term) => lower.includes(term))
}

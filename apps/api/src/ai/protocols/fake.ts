import {
  AnalyzeCvInput,
  EvaluateAnswerInput,
  GenerateQuestionInput,
  InterviewAi,
  InterviewSummary,
  CvProfile,
  QuestionDraft,
  EvaluationDraft,
  SummaryInput,
} from "../provider.ts"
import {
  categoriesFor,
  isControlledCategory,
} from "../../../../../packages/shared/src/categories.ts"
import { FAKE_QUESTION_BANK, FAKE_STUDENT_GENERAL_BANK } from "./fake-bank.ts"
import { analyseCvText } from "./fake-cv.ts"
import {
  answerMentionsCv,
  hasCvFacts,
  pickCvReference,
  shouldReferenceCv,
} from "../cv-context.ts"

function cvQuestionContent(
  reference: NonNullable<ReturnType<typeof pickCvReference>>,
): string {
  if (reference.kind === "project") {
    const tech =
      reference.technologies.length > 0
        ? ` using ${reference.technologies.slice(0, 2).join(" and ")}`
        : ""
    return `Your CV lists the project "${reference.label}"${tech}. Walk me through the hardest technical trade-off you made on it and the measurable result.`
  }
  if (reference.kind === "experience") {
    return `At ${reference.label} you worked as ${reference.detail}. Describe the most difficult problem you owned there and how you measured success.`
  }
  return `Your CV lists ${reference.label}. Tell me about a real project where you used it and what you delivered.`
}

const FALLBACK_CATEGORY = "General / Introduction"
const FALLBACK_QUESTION = "Tell me about yourself."

/**
 * When a CV is attached, the fake evaluator checks whether the answer mentions
 * a concrete CV item and adjusts weaknesses/suggestions accordingly.
 */
function applyCvFeedback(base: EvaluationDraft, input: EvaluateAnswerInput): EvaluationDraft {
  const profile = input.cvProfile
  if (!profile || !hasCvFacts(profile)) return base
  if (answerMentionsCv(input.answer, profile)) {
    return {
      ...base,
      strengths: ["Uses a concrete example from your CV", ...base.strengths].slice(0, 3),
      weaknesses: ["Could quantify the outcome with more detail"],
      suggestions: ["Add a measurable result to the CV example you mentioned"],
      improvedAnswer:
        base.improvedAnswer +
        " Tie the story to a named project and close with a measurable result.",
    }
  }
  return {
    ...base,
    weaknesses: ["No concrete example from your CV"],
    suggestions: ["Name one of your real CV projects or roles and what you achieved"],
  }
}

export class FakeProvider implements InterviewAi {
  async generateQuestion(input: GenerateQuestionInput): Promise<QuestionDraft> {
    const categories = categoriesFor(input.interviewType)
    const rawCategory =
      categories[(input.order - 1) % categories.length] ?? FALLBACK_CATEGORY
    const category = isControlledCategory(rawCategory)
      ? rawCategory
      : FALLBACK_CATEGORY

    const useStudentBank =
      input.interviewType === "GENERAL" && input.experienceLevel === "STUDENT"
    const bank = useStudentBank ? FAKE_STUDENT_GENERAL_BANK : FAKE_QUESTION_BANK

    const cvProfile = input.cvProfile ?? null
    const cvReference = cvProfile ? pickCvReference(cvProfile, input.order) : null
    const useCvQuestion =
      cvReference !== null && shouldReferenceCv(input.order)

    const isFollowUp =
      !useCvQuestion &&
      input.allowFollowUp === true &&
      input.order > 1 &&
      input.interviewType === "TECHNICAL" &&
      input.difficulty === "HARD" &&
      (input.followUpsUsed ?? 0) === 0

    const content =
      useCvQuestion && cvReference
        ? cvQuestionContent(cvReference)
        : isFollowUp
        ? "Follow-up: you mentioned your approach — what breaks first under load, and how would you detect and mitigate it?"
        : (bank[category]?.[input.difficulty] ?? FALLBACK_QUESTION)

    return {
      content,
      category,
      difficulty: input.difficulty,
      isFollowUp,
    }
  }

  async evaluateAnswer(input: EvaluateAnswerInput): Promise<EvaluationDraft> {
    const wordCount = input.answer.trim().split(/\s+/).filter(Boolean).length
    const shallow = wordCount < 40
    const hardTechnical =
      input.interviewType === "TECHNICAL" && input.difficulty === "HARD"

    if (hardTechnical && shallow) {
      const base: EvaluationDraft = {
        overallScore: 3,
        relevance: 4,
        clarity: 5,
        completeness: 2,
        structure: 3,
        communication: 4,
        technicalAccuracy: 3,
        strengths: ["You answered the question directly"],
        weaknesses: [
          "No trade-offs or failure modes discussed",
          "No concrete example or measurement",
        ],
        suggestions: [
          "Name a specific trade-off",
          "Describe what fails under load and how you'd measure it",
        ],
        improvedAnswer:
          "A strong answer names the options, the trade-offs, the failure modes and how you would measure the result.",
      }
      return applyCvFeedback(base, input)
    }

    const base: EvaluationDraft = {
      overallScore: 7,
      relevance: 8,
      clarity: 7,
      completeness: 6,
      structure: 7,
      communication: 7,
      technicalAccuracy: 7,
      strengths: ["Clear introduction", "Professional tone"],
      weaknesses: ["Could include more specific examples"],
      suggestions: ["Add a concrete project example"],
      improvedAnswer:
        "I'm a software engineer with three years of experience building web applications. For example, at my last job I built a rate-limiting middleware that reduced API errors by 30%.",
    }
    return applyCvFeedback(base, input)
  }

  async generateSummary(_input: SummaryInput): Promise<InterviewSummary> {
    return {
      overallScore: 7,
      byCategory: {
        Communication: 7,
        "Technical Knowledge": 7,
        "Problem Solving": 7,
      },
      strongestAreas: ["Communication"],
      weakestAreas: ["Concrete examples"],
      recommendations: ["Practice STAR method answers"],
      suggestedTopics: ["Behavioral questions"],
      closingMessage: "Great start — keep practicing.",
    }
  }

  async analyzeCv(input: AnalyzeCvInput): Promise<CvProfile> {
    return analyseCvText(input.text)
  }

  async ping(): Promise<{ ok: boolean; latencyMs: number; model: string }> {
    return { ok: true, latencyMs: 10, model: "fake" }
  }
}

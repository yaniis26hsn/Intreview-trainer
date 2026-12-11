import { InterviewAi, GenerateQuestionInput, EvaluateAnswerInput, SummaryInput, AnalyzeCvInput } from "../provider.ts"
import { QuestionDraft, EvaluationDraft, InterviewSummary, CvProfile } from "../provider.ts"
import { Difficulty } from "../../../../../packages/shared/src/enums.ts"

export class FakeProvider implements InterviewAi {
  async generateQuestion(_input: GenerateQuestionInput): Promise<QuestionDraft> {
    return {
      content: "Tell me about yourself and why you applied for this role.",
      category: "General / Introduction",
      difficulty: Difficulty.MEDIUM,
      isFollowUp: false,
    }
  }

  async evaluateAnswer(_input: EvaluateAnswerInput): Promise<EvaluationDraft> {
    return {
      overallScore: 7,
      relevance: 8,
      clarity: 7,
      completeness: 6,
      structure: 7,
      communication: 7,
      strengths: ["Clear introduction", "Professional tone"],
      weaknesses: ["Could include more specific examples"],
      suggestions: ["Add a concrete project example"],
      improvedAnswer: "I'm a software engineer with three years of experience building web applications. For example, at my last job I built a rate-limiting middleware that reduced API errors by 30%.",
    }
  }

  async generateSummary(_input: SummaryInput): Promise<InterviewSummary> {
    return {
      overallScore: 7,
      byCategory: { Communication: 7, "Technical Knowledge": 7, "Problem Solving": 7 },
      strongestAreas: ["Communication"],
      weakestAreas: ["Concrete examples"],
      recommendations: ["Practice STAR method answers"],
      suggestedTopics: ["Behavioral questions"],
      closingMessage: "Great start — keep practicing.",
    }
  }

  async analyzeCv(_input: AnalyzeCvInput): Promise<CvProfile> {
    return {
      education: [],
      experience: [],
      projects: [],
      skills: [],
      technologies: [],
      summaryLine: "No CV data available.",
    }
  }

  async ping(): Promise<{ ok: boolean; latencyMs: number; model: string }> {
    return { ok: true, latencyMs: 10, model: "fake" }
  }
}

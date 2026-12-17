import type { DifficultyValue } from "../../../../../packages/shared/src/categories.ts"

type Variants = Record<DifficultyValue, string>

export const FAKE_QUESTION_BANK: Record<string, Variants> = {
  // HR
  "HR / Motivation": {
    EASY: "Why do you want this job?",
    MEDIUM: "What motivates you day to day, and why does this role fit that?",
    HARD: "What would make you leave this role within a year, and what would keep you engaged?",
  },
  "HR / Role Fit": {
    EASY: "What do you know about this role?",
    MEDIUM: "Which parts of this role play to your strengths, and which would stretch you?",
    HARD: "Where do you expect to need support in this role, and how would you ask for it?",
  },
  "HR / Salary & Availability": {
    EASY: "When could you start?",
    MEDIUM: "What are your salary expectations and notice period?",
    HARD: "How would you weigh a lower salary against faster growth and flexibility?",
  },
  "HR / Red Flags": {
    EASY: "What would your last manager say about you?",
    MEDIUM: "What is a fair criticism your last manager would make of you?",
    HARD: "Describe a time you disagreed with a manager. How did you handle it, and what would you do differently?",
  },
  "HR / Career Goals": {
    EASY: "Where do you see yourself in two years?",
    MEDIUM: "What skills do you want to build in the next year, and why?",
    HARD: "How does this role fit a five-year plan, and what would make you reconsider it?",
  },

  // BEHAVIORAL
  "Behavioral / Conflict": {
    EASY: "Tell me about a time you disagreed with a teammate.",
    MEDIUM: "Describe a conflict on a team and how you resolved it.",
    HARD: "Walk me through a high-stakes disagreement: what was at stake, what you did, and the measurable outcome.",
  },
  "Behavioral / Failure & Learning": {
    EASY: "Tell me about a mistake you made.",
    MEDIUM: "Describe a failure and what you changed afterwards.",
    HARD: "Walk me through a failure with real consequences: your decision, the result, and the systemic fix you put in place.",
  },
  "Behavioral / Leadership": {
    EASY: "Tell me about a time you helped someone.",
    MEDIUM: "Describe a time you led a piece of work without formal authority.",
    HARD: "Describe leading through ambiguity: how you set direction, handled dissent, and measured success.",
  },
  "Behavioral / Teamwork": {
    EASY: "Tell me about a time you worked in a team.",
    MEDIUM: "Describe a project where collaboration was essential. What was your role?",
    HARD: "Tell me about a cross-functional project that stalled. How did you unblock it and what was the outcome?",
  },
  "Behavioral / Growth": {
    EASY: "Tell me about something you learned recently.",
    MEDIUM: "Describe a time you had to learn something quickly to deliver.",
    HARD: "Walk me through a time you changed your mind based on evidence. What did you do with the new information?",
  },

  // TECHNICAL
  "Technical / System Design": {
    EASY: "How would you design a simple to-do list API?",
    MEDIUM: "Design a URL shortener. What are the main components and trade-offs?",
    HARD: "Design a multi-region rate limiter. Walk through consistency, failure modes, and how you'd measure it.",
  },
  "Technical / Debugging": {
    EASY: "How do you debug a failing unit test?",
    MEDIUM: "A production endpoint is slow. How do you find the cause?",
    HARD: "A service fails intermittently under load. Describe your hypothesis-driven debugging and the instrumentation you'd add.",
  },
  "Technical / Databases": {
    EASY: "What is an index and why use one?",
    MEDIUM: "How would you model users and orders, and which indexes would you add?",
    HARD: "Your database is hitting write contention at scale. Compare approaches and their failure modes.",
  },
  "Technical / API Design": {
    EASY: "What makes a REST API easy to use?",
    MEDIUM: "How would you version and paginate a public API?",
    HARD: "Design an idempotent payment endpoint. How do you handle retries, duplicates, and partial failure?",
  },
  "Technical / Performance": {
    EASY: "What does 'fast' mean for a web app?",
    MEDIUM: "How would you speed up a slow page?",
    HARD: "A p99 latency spike appears only at peak. How do you diagnose and mitigate it under time pressure?",
  },
  "Technical / Security": {
    EASY: "What is SQL injection?",
    MEDIUM: "How would you store user passwords securely?",
    HARD: "Design authentication for a multi-tenant API. Cover token theft, rotation, and blast radius.",
  },

  // SITUATIONAL
  "Situational / Judgement": {
    EASY: "A task is unclear. What do you do first?",
    MEDIUM: "You have two urgent requests and time for one. How do you decide?",
    HARD: "You must choose between shipping a risky feature and missing a commitment. Walk through your decision.",
  },
  "Situational / Prioritisation": {
    EASY: "How do you decide what to work on first?",
    MEDIUM: "Your backlog is overloaded. How do you prioritise?",
    HARD: "Two teams depend on you and both are blocked. How do you sequence and communicate the trade-off?",
  },
  "Situational / Ambiguity": {
    EASY: "What do you do when requirements are vague?",
    MEDIUM: "You're asked to deliver something with no clear owner. How do you proceed?",
    HARD: "You inherit a project with conflicting goals and no documentation. How do you create clarity?",
  },
  "Situational / Stakeholders": {
    EASY: "How do you update your manager on progress?",
    MEDIUM: "A stakeholder keeps changing requirements. How do you handle it?",
    HARD: "Senior stakeholders disagree publicly about direction. How do you move the decision forward?",
  },
  "Situational / Ethics": {
    EASY: "What would you do if you found a bug in production?",
    MEDIUM: "You're asked to ship something you think is unsafe. What do you do?",
    HARD: "You discover a privacy issue that affects users but shipping is imminent. Walk through your response.",
  },

  // GENERAL
  "General / Introduction": {
    EASY: "Tell me a little about yourself.",
    MEDIUM: "Walk me through your background and what you're looking for next.",
    HARD: "Give me the two-minute version of your career and the thread that connects it.",
  },
  "General / Background": {
    EASY: "What did you enjoy most in your last role?",
    MEDIUM: "Which project are you most proud of, and why?",
    HARD: "Which decision in your career had the biggest impact, and what did it teach you?",
  },
  "General / Motivation": {
    EASY: "What kind of work do you enjoy?",
    MEDIUM: "What makes a job a good fit for you?",
    HARD: "What would make you turn down an otherwise attractive offer?",
  },
  "General / Collaboration": {
    EASY: "How do you like to work with others?",
    MEDIUM: "Describe how you collaborate with people from different disciplines.",
    HARD: "How do you build trust quickly with a new team under pressure?",
  },
  "General / Career Goals": {
    EASY: "What would you like to learn next?",
    MEDIUM: "What does growth look like for you in the next couple of years?",
    HARD: "What is the next capability you're deliberately building, and how will you know you've got it?",
  },
}

/**
 * Student-friendly replacements for GENERAL questions. None of these asks for
 * production-scale experience (M4 acceptance criterion 4).
 */
export const FAKE_STUDENT_GENERAL_BANK: Record<string, Variants> = {
  "General / Introduction": {
    EASY: "Tell me about yourself and what you're studying.",
    MEDIUM: "What drew you to your field of study, and what have you enjoyed most so far?",
    HARD: "Describe a class project or side project you're proud of and what you learned from it.",
  },
  "General / Background": {
    EASY: "What is a topic you've enjoyed learning recently?",
    MEDIUM: "Tell me about a project or coursework piece you found challenging.",
    HARD: "Which piece of feedback has most shaped how you work, and what did you change?",
  },
  "General / Motivation": {
    EASY: "What kind of work would you like to try first?",
    MEDIUM: "What makes this role a good first step for you?",
    HARD: "What would you want to learn in your first year, and how would you measure it?",
  },
  "General / Collaboration": {
    EASY: "How do you like to work with classmates or teammates?",
    MEDIUM: "Describe a group project and your contribution to it.",
    HARD: "How do you handle a teammate who isn't contributing in a group project?",
  },
  "General / Career Goals": {
    EASY: "What would you like to learn next?",
    MEDIUM: "What skills are you hoping to build in your first job?",
    HARD: "What capability would you most like to develop over the next two years, and why?",
  },
}

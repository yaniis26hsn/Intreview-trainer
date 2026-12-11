# Interview Trainer

An AI-powered interview training platform that simulates realistic job interviews, evaluates users' answers, and provides personalized feedback to help them improve their interview performance.

> **Product document.** The engineering plan lives in [`plan/`](plan/) — milestones, data model, API contracts, security, and the decision log.
> Where this document and the plan disagree, **the plan is authoritative**.

---

## Overview

**Interview Trainer** allows users to practice job interviews with an AI interviewer.

The user connects an AI provider (or runs the free demo), then selects a target position, experience level, interview type and difficulty. The AI conducts the interview by asking questions one at a time. After each answer, the system analyzes the response and provides feedback on its quality, relevance, clarity, and completeness.

The application stores interview results so users can track their progress over time.

Users bring their own AI provider: there is no AI subscription, no markup, and model usage is billed by the provider they choose. A free 3-question demo lets a visitor experience the product before connecting anything.

### Main workflow

```text
User
  │
  ▼
Connect an AI provider  ── or ──  Free demo (3 questions)
  │
  ▼
Select Job / Experience / Interview Type / Difficulty
  │
  ▼
AI generates interview question
  │
  ▼
User answers (text or voice)
  │
  ▼
AI evaluates answer
  │
  ├── Score (6 criteria)
  ├── Strengths
  ├── Weaknesses
  ├── Suggestions
  └── Improved answer
  │
  ▼
Next question
  │
  ▼
Interview summary
  │
  ▼
Progress tracking
```

---

# Features

## 1. Bring Your Own AI Provider

All AI work happens on the user's own provider account, except the capped free demo. The backend never sells model usage and never holds a key longer than a single request.

Supported through two protocols:

* **OpenAI-compatible** — OpenRouter, OpenAI, Groq, Google Gemini (OpenAI endpoint), Ollama / LM Studio (local), and any custom endpoint
* **Anthropic** — the native Messages API

Users can store several provider configurations and mark one as default. Each configuration holds a preset, a label, a base URL, a model, and an API key that is **encrypted at rest** (AES-256-GCM) and never returned to the browser.

Other properties:

* "Test connection" validates a key and model before saving
* Model list is fetched from the provider when supported; otherwise the model is typed
* Any model is allowed, with a "recommended" badge and a warning for very small models
* The estimated cost of an interview is shown before it starts (local models show $0.00)
* Keys can be deleted at any time

---

## 2. Interview Simulation

Users can start an interview by selecting:

* Target job
* Experience level
* Interview type
* Number of questions
* Difficulty

### Interview types

* HR
* Behavioral
* Technical
* Situational
* General

The AI dynamically generates questions based on the selected options.

---

## 3. Answer Evaluation

After each answer, the AI evaluates:

* Relevance
* Clarity
* Completeness
* Structure
* Communication
* Technical accuracy when applicable

Example:

```text
Score: 8/10

Strengths:
- Clear explanation
- Good example
- Professional language

Weaknesses:
- Could provide more details
- The conclusion is weak

Suggestions:
- Give a concrete example
- Explain the result of your actions

Improved answer:
...
```

---

## 4. Interview Results

At the end of an interview, the user receives:

* Overall score
* Question-by-question scores
* Strongest areas
* Weakest areas
* Recommendations
* Suggested topics to practice

Example:

```text
Overall Score: 7.8/10

Communication: 8.5/10
Technical Knowledge: 7.2/10
Problem Solving: 7.8/10
Answer Structure: 7.6/10
```

---

## 5. Progress Tracking

Users can view their previous interviews and track their improvement.

Statistics include:

* Average score
* Best score
* Number of interviews
* Average score by category
* Score progression
* Most common weaknesses

Statistics are computed from stored interviews; there is no separate progress table.

---

## 6. Free Demo

A visitor can answer 3 questions on a capped server-side key, with full evaluation, before creating an account or connecting a provider.

The demo is intentionally limited: 3 questions, one interview per guest, a global daily budget, and a kill switch. It exists so the value of the feedback can be seen before anyone is asked for an API key.

---

# Technology Stack

## Frontend

### React

Used to build the user interface.

### TypeScript

Provides type safety throughout the frontend.

### Tailwind CSS

Used for styling and responsive design.

### React Router

Used for client-side navigation.

### Vite

Build tool and development server.

### TanStack Query

Server-state management: caching, retries, and optimistic updates.

---

## Backend

### Node.js

JavaScript runtime used to run the backend.

### Express.js

Express 5, a minimal and flexible web framework used to build the REST API.

Express will handle:

* Routing
* Middleware
* Authentication
* Request validation
* Error handling
* Communication with services
* Communication with the database
* AI API requests

### TypeScript

Used to make the backend strongly typed and easier to maintain.

---

## Database

### PostgreSQL

Relational database used to store:

* Users
* Interviews
* Questions
* Answers
* Evaluations
* Scores
* AI provider configurations
* Usage and cost records
* Uploaded CVs

### Prisma

ORM used to interact with PostgreSQL.

---

## AI Providers

### Adapters

The AI integration is isolated in a dedicated module.

Two protocols cover every supported provider:

* `OPENAI_COMPATIBLE` — one code path for OpenRouter, OpenAI, Groq, Gemini, Ollama, and custom endpoints
* `ANTHROPIC` — the native Messages API

No vendor SDK is used. Requests are plain HTTP, so every provider behaves the same way and adding one costs a preset entry, not an integration.

### Structured output

Models are asked for JSON and the response is validated with Zod. If a model returns malformed output, the request is retried once with the validation errors attached. The server never trusts the model for arithmetic: the overall score is recomputed from the criteria.

### Key handling

Provider keys are encrypted with AES-256-GCM using a server-side master key. They are decrypted only in memory, for a single request, and are never logged or returned by an API endpoint.

---

## Authentication

Authentication uses:

* JWT
* Argon2 for password hashing
* HTTP-only cookies
* Rotating refresh tokens

Authenticated users can only access their own interviews and statistics.

Guests running the free demo are identified by a signed anonymous cookie; the demo interview is claimed when they register.

---

# Architecture

```text
                         ┌──────────────────┐
                         │      React       │
                         │    Frontend      │
                         └────────┬─────────┘
                                  │
                               REST API
                                  │
                         ┌────────▼─────────┐
                         │     Express      │
                         │      API         │
                         └────────┬─────────┘
                                  │
                 ┌────────────────┼────────────────┐
                 │                │                │
          ┌──────▼──────┐  ┌──────▼──────┐  ┌──────▼──────┐
          │   Prisma    │  │ AI Service  │  │    Auth     │
          │     ORM     │  │  (BYOK)     │  │   Service   │
          └──────┬──────┘  └─────────────┘  └─────────────┘
                 │
          ┌──────▼──────┐
          │ PostgreSQL  │
          └─────────────┘
```

The AI Service resolves, per request, which provider to use: the interview's pinned provider, then the user's default, then the capped demo key.

---

# Project Structure

The project is a monorepo so the frontend, backend, and shared contracts evolve together.

```text
interview-trainer/
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── config/
│   │   │   │   └── env.ts
│   │   │   ├── routes/
│   │   │   ├── controllers/
│   │   │   ├── services/
│   │   │   ├── repositories/
│   │   │   ├── ai/
│   │   │   │   ├── provider.ts
│   │   │   │   ├── resolve.ts
│   │   │   │   ├── protocols/
│   │   │   │   └── prompts/
│   │   │   ├── crypto/
│   │   │   │   └── secret-box.ts
│   │   │   ├── middleware/
│   │   │   ├── schemas/
│   │   │   ├── lib/
│   │   │   ├── app.ts
│   │   │   └── server.ts
│   │   ├── prisma/
│   │   │   └── schema.prisma
│   │   └── tests/
│   └── web/
│       ├── src/
│       │   ├── app/
│       │   ├── pages/
│       │   ├── features/
│       │   ├── components/
│       │   └── lib/
│       └── e2e/
├── packages/
│   ├── shared/        # Zod contracts, enums, types
│   └── config/        # eslint, tsconfig, tailwind presets
├── docker-compose.yml
├── pnpm-workspace.yaml
└── package.json
```

Shared Zod schemas are imported by both apps, so the browser and the server cannot disagree about a payload.

---

# Database Structure

The main entities are:

```text
User
 ├── Interviews
 │      ├── Questions ── Answers ── Evaluation
 │      └── Summary (overall score, strongest/weakest areas, recommendations)
 ├── CVs
 ├── AI Providers   (encrypted API keys)
 └── Usage Events   (tokens and cost per AI call)
```

### User

```text
id
name
email
passwordHash
createdAt
updatedAt
```

### Interview

```text
id
userId
jobTitle
experienceLevel
interviewType
difficulty
questionCount
status
overallScore
summary
providerLabel
model
createdAt
completedAt
```

An interview pins the provider and model it was created with, so its questions and scores stay comparable.

### Question

```text
id
interviewId
content
category
difficulty
order
isFollowUp
```

### Answer

```text
id
questionId
content
createdAt
```

### Evaluation

```text
id
answerId
overallScore
relevance
clarity
completeness
structure
communication
technicalAccuracy
strengths
weaknesses
suggestions
improvedAnswer
promptVersion
model
```

`technicalAccuracy` is nullable: HR and behavioural answers have no technical dimension.

### ProviderConfig

```text
id
userId
preset
label
baseUrl
model
keyLast4
isDefault
lastTestOk
createdAt
```

The full key is stored encrypted and is never part of this record's public shape.

### CvFile

```text
id
userId
fileName
storageKey
status
extracted
createdAt
```

### UsageEvent

```text
id
userId
task
model
tokensIn
tokensOut
estimatedCostUsd
createdAt
```

---

# API

The Express backend exposes a versioned REST API.

### Authentication

```text
POST /api/v1/auth/register
POST /api/v1/auth/login
POST /api/v1/auth/refresh
POST /api/v1/auth/logout
GET  /api/v1/auth/me
```

### AI Providers

```text
GET    /api/v1/providers
POST   /api/v1/providers
PATCH  /api/v1/providers/:id
DELETE /api/v1/providers/:id
POST   /api/v1/providers/:id/test
GET    /api/v1/providers/:id/models
GET    /api/v1/demo/status
```

### Interviews

```text
POST   /api/v1/interviews
GET    /api/v1/interviews
GET    /api/v1/interviews/:id
POST   /api/v1/interviews/:id/answers
POST   /api/v1/interviews/:id/complete
POST   /api/v1/interviews/:id/abandon
GET    /api/v1/interviews/:id/report
POST   /api/v1/interviews/:id/answers/:answerId/retry-evaluation
```

Submitting an answer returns the answer, its evaluation, and the next question in a single response. There is no separate "next question" call: an answer is scored and the interview advances atomically.

### CV

```text
POST   /api/v1/cv
GET    /api/v1/cv
DELETE /api/v1/cv/:id
```

### Statistics

```text
GET /api/v1/stats
```

### System

```text
GET /api/v1/health
GET /api/v1/meta/config
```

Every error uses one envelope:

```text
{ "error": { "code": "...", "message": "...", "details": ..., "requestId": "..." } }
```

---

# Validation

**Zod** is used to validate API input, on both the server and the client.

For example:

```text
POST /api/v1/interviews
```

can validate:

```text
jobTitle
experienceLevel
interviewType
difficulty
questionCount
```

The same schemas live in `packages/shared`, so the browser cannot submit something the server will reject. This prevents invalid data from reaching the business logic.

---

# Project Versions

Each version corresponds to a milestone in [`plan/07-milestones.md`](plan/07-milestones.md), which holds the acceptance criteria and the exact scope.

## M0 — Project Foundation

**Goal:** make everything after it cheaper and safer. No product features.

Features:

* Monorepo, strict TypeScript, shared contracts
* Linting, formatting, pre-commit checks
* PostgreSQL in Docker, Prisma migrations, seed data
* Environment validation that fails fast
* Health endpoint, error envelope, structured logging
* Test harness and continuous integration
* Deployment preview

---

## V0.1 — Basic Interview Chat

**Goal:** Build the simplest functional version.

Features:

* Select job title
* Select interview type and difficulty
* Start interview
* AI generates questions
* User answers
* AI generates the next question
* Basic final result

There is no authentication and no user account. Interviews are still stored from day one under an anonymous guest session, so a refresh does not destroy an interview and a guest can claim their work later.

---

## V0.2 — Answer Evaluation

Adds detailed AI evaluation.

New features:

* Answer scoring across six criteria
* Strengths
* Weaknesses
* Suggestions
* Improved answers
* End-of-interview report

The user can now understand why an answer was good or weak.

---

## V0.3 — Accounts, Persistence & AI Providers

Adds persistent user accounts and the bring-your-own-key model.

Features:

* Registration
* Login and logout
* Password hashing (Argon2)
* JWT authentication with httpOnly cookies and refresh rotation
* Password reset
* PostgreSQL
* Prisma
* Interview history
* Connecting AI providers: seven presets, encrypted keys, connection test
* A 3-question free demo for guests
* Cost estimate per interview
* Guest interviews claimed on registration

Users can now access their previous interviews from any device, on their own AI account.

---

## V0.4 — Interview Types & Difficulty

Adds more control over the interview.

The type and difficulty fields exist from V0.1. This version makes them actually change the questions and the evaluation criteria.

New options:

* HR
* Behavioral
* Technical
* Situational
* General

Difficulty:

* Easy
* Medium
* Hard

The AI changes its questions and evaluation criteria according to the selected type and difficulty.

---

## V0.5 — Progress Dashboard

Adds a dashboard for tracking improvement.

Features:

* Average score
* Interview history
* Score progression
* Category statistics
* Weakness tracking
* Previous interview reports

All statistics are computed from stored interviews.

---

## V0.6 — CV-Based Interviews

Users can upload their CV.

The AI analyzes:

* Education
* Experience
* Projects
* Skills
* Technologies
* Previous positions

It then generates personalized interview questions.

Example:

```text
Your CV mentions that you built a NestJS application
using PostgreSQL.

Question:

Why did you choose PostgreSQL instead of MongoDB
for this project?
```

---

## V0.7 — Advanced Evaluation

Improves the evaluation system, and proves that it improved.

The AI evaluates:

* STAR structure
* Technical accuracy
* Conciseness
* Repetition
* Specific examples
* Measurable results
* Answer organization

This version also introduces a set of known answers with reference scores, so a change to the evaluation prompt can be measured rather than guessed. The system also identifies recurring weaknesses across interviews.

---

## V0.8 — Voice Interviews

Introduces voice interaction.

```text
AI speaks
    ↓
User listens
    ↓
User answers using microphone
    ↓
Speech-to-text
    ↓
AI evaluation
    ↓
AI responds
```

The transcript is always editable and the text interview always remains available, so a microphone problem never blocks an interview.

---

## V0.9 — Personalized Training

The application analyzes previous interviews and creates a personalized training plan.

Example:

```text
Your weakest areas:

1. Behavioral questions
2. Answer structure
3. Concrete examples

Recommended training:

→ Practice STAR answers
→ Complete 5 behavioral questions
→ Practice explaining previous projects
```

---

## V1.0 — Complete Interview Trainer

The complete version combines:

* User authentication
* Bring-your-own AI provider
* Multiple interview types
* Difficulty levels
* AI interviewer
* Dynamic questions
* Answer evaluation
* Detailed feedback
* Interview history
* Progress dashboard
* CV analysis
* Personalized questions
* Personalized training
* Voice interviews
* Deployment, monitoring, and observability

---

# Security

The backend should:

* Hash passwords with Argon2
* Never expose AI API keys to the frontend
* Encrypt stored provider keys and decrypt them only per request
* Block server-side requests to private or internal addresses through a custom provider URL
* Validate all incoming requests
* Validate AI responses before storing them
* Protect authenticated routes
* Restrict users to their own data
* Validate uploaded files
* Limit AI API requests
* Cap the free demo with a budget and a kill switch
* Handle AI/API errors safely
* Use environment variables for secrets

---

# Future Improvements

Possible future features:

* Company-specific interviews
* Job-description analysis
* CV vs. job-description matching
* Coding interview mode
* Live coding challenges
* Multiple AI interviewer personalities
* Adaptive interview difficulty
* Real-time speech analysis
* Multi-language interviews
* Email reports
* AI-generated study plans
* Team accounts

---

# Project Goal

The goal of **Interview Trainer** is to provide a realistic environment where users can repeatedly practice interviews, receive AI-assisted feedback, identify weaknesses, and measure their improvement over time.

The project also provides practical experience with:

* React
* TypeScript
* Node.js
* Express.js
* REST APIs
* PostgreSQL
* Prisma
* Authentication
* Zod validation
* AI/LLM integration
* Prompt engineering
* File processing
* Speech-to-text
* Data analysis
* Full-stack application architecture

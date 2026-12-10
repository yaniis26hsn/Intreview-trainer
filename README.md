# Interview Trainer

An AI-powered interview training platform that simulates realistic job interviews, evaluates users' answers, and provides personalized feedback to help them improve their interview performance.

---

## Overview

**Interview Trainer** allows users to practice job interviews with an AI interviewer.

The user selects a target position and interview type. The AI conducts the interview by asking questions one at a time. After each answer, the system analyzes the response and provides feedback on its quality, relevance, clarity, and completeness.

The application stores interview results so users can track their progress over time.

### Main workflow

```text
User
  │
  ▼
Select Job / Interview Type
  │
  ▼
AI generates interview question
  │
  ▼
User answers
  │
  ▼
AI evaluates answer
  │
  ├── Score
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

## 1. Interview Simulation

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

## 2. Answer Evaluation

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

## 3. Interview Results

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

## 4. Progress Tracking

Users can view their previous interviews and track their improvement.

Statistics include:

* Average score
* Best score
* Number of interviews
* Average score by category
* Score progression
* Most common weaknesses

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

---

## Backend

### Node.js

JavaScript runtime used to run the backend.

### Express.js

Minimal and flexible web framework used to build the REST API.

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
* Progress data

### Prisma

ORM used to interact with PostgreSQL.

---

## Artificial Intelligence

### LLM API

The AI is responsible for:

* Generating interview questions
* Evaluating answers
* Generating feedback
* Creating improved answers
* Generating interview summaries
* Creating personalized questions

The AI integration will be isolated in a dedicated service so the application can support different AI providers in the future.

---

## Authentication

Authentication will use:

* JWT
* Argon2 or bcrypt for password hashing
* HTTP-only cookies where appropriate

Authenticated users can only access their own interviews and statistics.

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
                         │      API        │
                         └────────┬─────────┘
                                  │
                 ┌────────────────┼────────────────┐
                 │                │                │
          ┌──────▼──────┐  ┌──────▼──────┐  ┌──────▼──────┐
          │   Prisma    │  │ AI Service  │  │    Auth     │
          │     ORM     │  │             │  │   Service   │
          └──────┬──────┘  └─────────────┘  └─────────────┘
                 │
          ┌──────▼──────┐
          │ PostgreSQL  │
          └─────────────┘
```

---

# Backend Structure

A possible Express project structure:

```text
server/
├── src/
│   ├── config/
│   │   └── env.ts
│   │
│   ├── controllers/
│   │   ├── auth.controller.ts
│   │   ├── interview.controller.ts
│   │   └── evaluation.controller.ts
│   │
│   ├── routes/
│   │   ├── auth.routes.ts
│   │   ├── interview.routes.ts
│   │   └── evaluation.routes.ts
│   │
│   ├── services/
│   │   ├── auth.service.ts
│   │   ├── interview.service.ts
│   │   ├── ai.service.ts
│   │   └── evaluation.service.ts
│   │
│   ├── middleware/
│   │   ├── auth.middleware.ts
│   │   ├── error.middleware.ts
│   │   └── validation.middleware.ts
│   │
│   ├── schemas/
│   │   ├── auth.schema.ts
│   │   └── interview.schema.ts
│   │
│   ├── lib/
│   │   └── prisma.ts
│   │
│   ├── app.ts
│   └── server.ts
│
├── prisma/
│   └── schema.prisma
│
├── .env
├── package.json
└── tsconfig.json
```

---

# Database Structure

The main entities are:

```text
User
 │
 ├── Interviews
 │      │
 │      ├── Questions
 │      │      │
 │      │      └── Answers
 │      │             │
 │      │             └── Evaluation
 │      │
 │      └── InterviewResult
 │
 └── Progress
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
status
overallScore
createdAt
completedAt
```

### Question

```text
id
interviewId
question
category
difficulty
order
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
score
relevance
clarity
completeness
structure
feedback
strengths
weaknesses
improvedAnswer
```

---

# API

The Express backend will expose REST endpoints.

### Authentication

```text
POST /api/auth/register
POST /api/auth/login
POST /api/auth/logout
GET  /api/auth/me
```

### Interviews

```text
POST   /api/interviews
GET    /api/interviews
GET    /api/interviews/:id
POST   /api/interviews/:id/answer
POST   /api/interviews/:id/next-question
POST   /api/interviews/:id/complete
```

### Evaluations

```text
GET /api/evaluations/:answerId
```

### Progress

```text
GET /api/progress
```

---

# Validation

**Zod** will be used to validate API input.

For example:

```text
POST /api/interviews
```

can validate:

```text
jobTitle
experienceLevel
interviewType
difficulty
questionCount
```

This prevents invalid data from reaching the business logic.

---

# Project Versions

## V0.1 — Basic Interview Chat

**Goal:** Build the simplest functional version.

Features:

* Select job title
* Select interview type
* Start interview
* AI generates questions
* User answers
* AI generates the next question
* Basic final result

No authentication or persistent history.

---

## V0.2 — Answer Evaluation

Adds detailed AI evaluation.

New features:

* Answer scoring
* Strengths
* Weaknesses
* Suggestions
* Improved answers
* Evaluation categories

The user can now understand why an answer was good or weak.

---

## V0.3 — User Accounts & Database

Adds persistent user accounts.

Features:

* Registration
* Login
* Password hashing
* JWT authentication
* PostgreSQL
* Prisma
* Interview history

Users can now access their previous interviews.

---

## V0.4 — Interview Types & Difficulty

Adds more control over the interview.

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

## V0.7 — Advanced AI Evaluation

Improves the evaluation system.

The AI evaluates:

* STAR structure
* Technical accuracy
* Conciseness
* Repetition
* Specific examples
* Measurable results
* Answer organization

The system also identifies recurring weaknesses across interviews.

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

This transforms the application into a more realistic interview simulator.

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

---

# Security

The backend should:

* Hash passwords
* Never expose AI API keys to the frontend
* Validate all incoming requests
* Protect authenticated routes
* Restrict users to their own data
* Validate uploaded files
* Limit AI API requests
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

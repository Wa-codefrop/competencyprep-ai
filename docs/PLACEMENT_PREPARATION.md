# Placement preparation

The placement portal offers a versioned, authored bank with 19 questions across HR,
behavioral, technical, programming, data structures and algorithms, SQL, object-oriented
programming, system design, cloud computing, software engineering and debugging.
Questions have scoped coaching criteria. They are original practice material.

Students choose a target role, experience level, stack, language, difficulty and category.
The backend filters by category, difficulty and language and ranks role and stack matches.
It issues up to three questions from the chosen settings and saves their exact text and
bank version in the student's interview. The same creation UUID and settings replay the
same session. A student can retain up to 100 interviews, with 20 summaries per page.

Students can save a partial draft and resume it. Draft changes require its current
revision. Submission requires each issued answer and fixes the answer set. Code is
handled as text. The authenticated API scopes reads and writes to the owner. The browser
cannot choose the issued prompts, bank criteria, evaluation provenance or result status.

After submission, students can consent to send their interview settings, questions,
criteria and answers to their saved AI provider. The shared job limits, selected model,
Part B lock, verified email requirement and provider configuration checks apply.
One validated feedback result per submitted session is retained with its provider,
model and prompt version. The schema covers technical correctness, communication,
reasoning, clarity, completeness and observable confidence cues plus practice steps.
Coaching feedback is separate from hiring decisions and assessed learning evidence.
Drafts and submissions work without a configured connection. Live model quality has
not been evaluated.

| API | Purpose |
| --- | --- |
| GET /api/v1/placement-sessions | Paginated private interview summaries |
| POST /api/v1/placement-sessions | Create an owner interview from settings and a UUID Idempotency-Key |
| GET/PATCH /api/v1/placement-sessions/{id} | Read interview or save the draft at the expected revision |
| POST /api/v1/placement-sessions/{id}/submit | Submit all issued answers |
| POST /api/v1/placement-sessions/{id}/feedback | Request feedback for submitted answers with aiConsent true |

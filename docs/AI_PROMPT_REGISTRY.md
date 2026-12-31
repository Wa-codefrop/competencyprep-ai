# AI prompt registry — proposed contracts

No production prompt or provider call is implemented. All entries start Draft.

| Prompt ID/version | Purpose | Input contract | Output / tests | Milestone |
|---|---|---|---|---|
| tutor.guided.v1 | Five-stage teaching | Authorized topic/version, bounded owner context, stage | Lesson sections + checkpoint references, no pre-submit keys; stage/schema/injection tests | 4 |
| tutor.reteach.v1 | Correct misconception | Evidence-backed misconceptions, new analogy request | Different explanation/new validated questions; no score writes | 4,5 |
| roadmap.recommend.v1 | Suggest priorities | Availability, DAG and safe preferences | Proposed priorities only; deterministic engine validates feasibility | 4 |
| assessment.draft.v1 | Draft practice questions | Topic/objective/difficulty, output count | Draft question/rubric, provenance=AI; validation/review before bank publication | 5 |
| assessment.subjective.v1 | AI-assisted rubric feedback | Submitted answer and rubric version | Criteria scores, rationale, uncertainty; bounds and rubric tests | 5 |
| revision.cards.v1 | Suggest flashcards | Authorized topic/source content | Editable sourced cards clearly labeled AI | 6 |
| interview.feedback.v1 | Coaching | Selected role/type and submitted answer | Correctness/reasoning/clarity feedback, no hiring prediction | 6 |
| library.grounded.v1 | Document Q&A | Consented owner chunks and real page/time anchors | Validated chunk citations or explicit lack of evidence | 7 |

Registry stores owner, immutable template hash, model configuration, schema version,
evaluation set/results, rollout flag and rollback reference. No secrets/personal content
in template files. Instructions delimit retrieved text as untrusted data. Provider
changes require regression evaluation; model upgrades do not silently alter grading.

## Local text study

library-study-v1 accepts explicit per-request consent, numbered owner-selected text
and a purpose. The question and excerpt are untrusted data. The result has zero to
eight items with exact quotations checked against the selected lines. The backend
attaches file and provider provenance. No tools, grade changes, saved roadmap edits
or external navigation are permitted. Document delivery suppresses job output
retention. See DIGITAL_LIBRARY and M07_TEXT_LIBRARY_CHECKS.

## Optional local practice planning

fresh-practice-plan-v1 sends FRESH_PRACTICE_PLAN_V1 with a closed goal,
scope, programme and selected curriculum labels and IDs. Per-request consent
is required. Only one to five unique in-scope concept IDs and 10 to 700
characters of strategy are accepted. The current assessment job controls
apply to owner, quota, lease, replay, transport, exam lock and connection
changes. No grades, attempts or secrets are included in the prompt. See
FRESH_PRACTICE and test-reports/FRESH_PRACTICE_CHECKS. Live quality is pending.

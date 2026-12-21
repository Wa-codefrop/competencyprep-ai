# AI context, persistent learning memory and knowledge graph

Keep six namespaces: recent conversational turns, structured long-term memory,
versioned official curriculum, consented uploaded-document chunks, immutable assessment
history and student-authored notes. All private data has uid and resource scope; public
curriculum explanations may be shared only when no personalized data enters the prompt.

Pipeline: authenticate → authorize topic/session/file → reserve daily token budget →
retrieve bounded owner-scoped records → check consent → construct versioned prompt →
provider adapter → schema/source validation → store safe response → reconcile usage.
Use a context budget (proposed max 8k input tokens/2k billed output tokens per request,
including reasoning where provider controls allow). Revalidate provider semantics and
reserve conservatively when reasoning usage cannot be exactly capped. Expire leases;
ambiguous provider timeouts retain a conservative usage charge until reconciliation.

Private cache key includes uid, curriculum/version, topic, learning mode, prompt/model
version, consent revision and relevant memory/document revisions. Deletion or consent
withdrawal invalidates cache and derived chunks. No personalized shared CDN cache.
Summaries preserve misconceptions/source references and never fabricate assessment
evidence. Summaries are generated content, not authoritative progress records.

Guided teaching is a server-owned state machine: simple everyday explanation →
technical breakdown → examination radar → placement interview angle → checkpoint.
Each checkpoint has 3–5 scenario MCQs and at least one practical/interview question.
Answer keys remain separate from the pre-submission response. Failed checkpoints
request a different explanation and new questions; guided unlocking requires server
evidence. Flexible/revision/exam/interview modes preserve honest mastery status.

Proposed mastery policy v1: objective accuracy 50%, practical rubric 30%, recent revision
20%, only over eligible scored evidence; absent required evidence yields insufficient
evidence, not a redistributed perfect score. Default checkpoint MCQs >=80% plus required
practical rubric criteria gate advancement. Consistency/misconceptions are separately
shown and may cap a mastered state under a documented versioned rule. Retention is an
estimate calculated separately from days since success, never a measured cognitive fact.
Policy parameters require curriculum administrator approval and fixture tests at M03/M05.

Graph topology comes from immutable curriculum nodes/dependencies. User node state is
a projection of evidence (not a duplicated authoritative score). Validate DAGs, topic
references and version migrations; related-concept edges may be cyclic but prerequisite
edges must not. Expose history, weak areas, revision, prerequisites and next action with
an accessible list alternative. Students may edit/delete optional notes and confidence;
attempt history follows the published account deletion policy.

ADR-007 now provides user-selected providers/models through a backend interface. Model is required configuration,
rechecked for support and evaluated at M04, never a permanent source-code constant.
M00 candidates and pricing appear in TECHNOLOGY_REVIEW/COST_MANAGEMENT. No live vendor call
has occurred; protocol and UI QA use synthetic fixtures. External AI/file analysis remains disabled without consent and authorized
provider/billing setup. Saved lessons, roadmaps, notes, prior assessments and memory
remain available during outages; no fabricated replacement lesson is displayed.

## M02 recommendation context actually implemented

ADR-009 adds selected-provider course-order advice. External context is a 500-character
objective, programme, public course IDs/names and chosen weak/strong/priority IDs. No
automatic name/email/institution, private task text, dates/hours, file, conversation or
assessment transmission occurs. Objective text is student-controlled untrusted data.
Strict schemas and allowed-ID checks enforce output boundaries even under injection.
Dates, coverage and completion remain deterministic backend operations. Advice cannot
authorize an action, choose a query/tool or award mastery. Private retrieval/conversational
mentor remains M04. ROADMAP_ENGINE.md records implementation and verification limits.

## M03 evidence memory actually implemented

MEMORY_MAP_ENGINE.md records the now-implemented versioned memory/projection boundary.
Objective/practical/scored revision receipts are immutable trusted-service writes; public
confidence/study/notes cannot manufacture them. Configurable policy must be approved by
a verified curriculum publisher. Weighted latest component evidence, recent consistency,
exact repeated misconception labels and civil-date retention/review estimates are separate
concepts. The current policy version is returned without rewriting historical grades.

The internal AI-advice storage adapter accepts bounded provider/model-labelled text only,
with expected revision and content-bound idempotency. Deleting optional memory clears
advice and rejects stale replies. M03 performs no external generation, private retrieval
or summary caching. M04 must connect those features with consent and deletion-aware
context keys; actual assessed attempts remain M05. Synthetic adapter fixtures are not
production learning results. Nodes preserve source/version and all original topic IDs.

## M04 mentor source under verification

MENTOR_ENGINE.md describes the actual staged mentor, six context namespaces, prompt-v1,
consent flags, conservative UTF-8/token limits, private response reuse and shared atomic
usage reservations. Request cache reuse expires in 24 hours and never survives consent/
context invalidation. Generated summaries remain conversation content, never grade evidence.
Private lesson deletion clears all content in one document; content-free usage metadata
remains. Uploaded materials stay absent until M07. The strict selected-model evaluation
and normal functional/security/CI/merge/tag gates are still required; no M04 completion.


M05 now evaluates submitted checkpoint/written practice from only pinned question/rubric
and exact answer data after explicit consent. It does not transmit personal notes, email,
profiles or conversations. Owner/namespace/request and submission hashes fence private
cache entries; selected configuration identity is rechecked at commit. Assessment-specific
request/token limits are documented in ASSESSMENT_EVALUATION and are independent of the
mentor budget. Writing locks every provider egress path. AI observations cannot set marks,
mastery, roles or queries. Exact quote validation does not establish semantic judgment
quality; actual provider compatibility and human calibration remain deferred/unverified.


M06 generated-material update (2026-12-19): GENERATED_REVISION_MATERIALS.md describes the implemented saved-source card/summary workflow,
selected-provider consent/quotas/Part B fence, strict bounded output, private retained
drafts and atomic owner review into new AI-assisted materials. Source revisions, origin
and server provider/model/prompt provenance are preserved; no scores or M03 evidence
are written. Deleting a material does not erase retained drafts/job output. Direct
curriculum/assessment/mentor/file generation sources and full lifecycle erasure remain
pending. This supersedes earlier statements that all generation is unimplemented.

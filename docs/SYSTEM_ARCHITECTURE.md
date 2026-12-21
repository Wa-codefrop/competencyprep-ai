# System architecture — design, not implementation

Use an npm-workspaces monorepo with a React SPA and one modular Express API. Shared
contracts contain public schemas, never answer keys, credentials or privileged logic.
Each API module has routes → validation → authorization policies → domain services →
repositories. Services depend on interfaces for Firestore, AI and queues so tests can
replace them. Begin with a modular monolith; extraction requires measured evidence.

```mermaid
flowchart LR
  Browser[React SPA: untrusted] --> Auth[Firebase Auth]
  Browser -->|ID token + validated request| API[Express policy boundary]
  API -->|owner-scoped repositories| DB[(Firestore)]
  API -->|minimal context + consent| AI[Provider adapter: user-selected model]
  API -->|authorized upload/download| Storage[(Private object storage)]
  API --> Outbox[Transactional job outbox]
  Outbox --> Queue[Managed queue, deferred M07]
  Queue --> Worker[Private file supervisor]
  Worker --> Sandbox[Disposable converter sandbox]
  Sandbox --> Objects[Staged input and output only]
  API --> Logs[Redacted logs + protected audit]
```

Only authentication uses the Firebase browser SDK initially. All application database
access passes through the API; Firestore client rules deny by default. Storage SDK
uploads may later use narrowly scoped rules after emulator tests. Upload completion
does not imply trust: quarantine, signature validation and scan precede publication.
Backend Admin SDK bypasses rules, so every repository accepts an authenticated owner
scope. Cross-user tests are mandatory. See SECURITY_ARCHITECTURE and DATABASE_SCHEMA.

Hosting serves versioned static SPA assets; Cloud Run serves the API under /api/v1 via
Hosting rewrite or an explicit allowlisted origin. Firebase ID token bearer auth is
preferred for the MVP; cookies are not introduced implicitly. Set no-store on private
responses. PWA initially caches only public shell assets; no authenticated data in the
service worker. Clear account-scoped Query caches on sign-out/account changes.

Roadmap engine: build curriculum DAG; reject cycles; calculate calendar dates in the
student's IANA timezone; schedule against available minutes and fixed commitments.
Prioritize prerequisites, weightage and weak topics with deterministic tie-breaking.
Reserve revision/mock capacity; preserve completed work. Return infeasibility with
remaining hours and uncovered topics, never silently drop topics. Changes are revisioned
optimistically; major rescheduling requires a student-approved proposal and base revision.
Generated mode may use configured-provider recommendations only after deterministic validation.
ADR-007 adds provider-neutral connection settings at the owner’s request. M02 now
connects bounded course-priority advice to those settings (ADR-009); the deterministic
engine remains authoritative. The M04 mentor/retrieval remains unimplemented.
See ROADMAP_ENGINE.md for actual modules, routes, persistence and validation limits.

Assessment service issues immutable question-version snapshots with public prompts
separate from backend answer keys. Submission, grading, evidence creation and unlocks
are idempotent, transactionally coordinated. The active NSCT source profile follows ADR-008: Part A 120 minutes, approximate
50–70 questions, 75/25 core/domain and joint cognitive/GA targets; Part B 30-minute
prompt writing is scored separately. The current validated reference is not an exam
assembler/grader; the future M05 engine must expose rounding and preserve all scopes. Timers use server start/deadline timestamps; refresh/reconnect cannot reset time.
Late submissions and auto-submit races resolve to one authoritative attempt.

Deployment boundaries: three independent Firebase/GCP projects (development, staging,
production), service identities, buckets, quotas, AI keys and log sinks. Local emulators
are default; project IDs start demo-. Region is deliberately undecided pending residency,
latency and pricing approval. Do not provision Firestore in an arbitrary permanent region.
Cloud Tasks is deferred until asynchronous work needs it; no BigQuery, Pub/Sub, Kubernetes
or external vector database initially. Analytics has an export seam for later BigQuery.

Targets to measure later: warm API p95 <500 ms excluding AI/conversions; p95 roadmap
generation <2 s for 500 nodes/180 days; graph responsive at 1,000 nodes using grouping;
first route JS <300 KiB gzip; mobile LCP <2.5 s under documented test profile. Availability
objective 99.5% monthly after monitoring; no SLA or performance result is claimed now.

M03 now implements memory graph/projection and optional personal memory below owner
memoryMaps. It uses immutable source/version topology, transactional DAG edits and
internal graded/advice adapters. A lazy React Flow graph and accessible list share
server-derived states. Mastery is unavailable without approved policy/required evidence;
retention stays an estimate. See MEMORY_MAP_ENGINE.md for actual routes/storage/bounds
and M03_MEMORY_CHECKS for executed gates. Later mentor/grading/cloud modules remain pending.


M05 implementation update: ASSESSMENT_EVALUATION and NSCT_PROMPT_EXAMS describe the actual
checkpoint practical evaluator/atomic M03 receipts, legacy and diagnostic modes, owner
exam UI, corrective roadmap proposals and separate Part B phase/evaluation/moderation.
The original reference-only statements above are historical. Source-backed definitions
and server policies remain authoritative. M04 live proof and source human calibration
are unexecuted; no deployment, next-milestone start or completed release is implied.


M06 first checkpoint (ADR-011): revision/policy/repository/service/routes back the private
manual flashcard/note/personal-mistake editor, daily recall queue, immutable self-reported
history and opt-in on-demand in-app revision reminders. Civil-date scheduling is separate
from trusted M03 policy/evidence; ratings cannot grant mastery. REVISION_CENTER describes
actual endpoints/storage/bounds. Placement, personal analytics, generated material and
trusted assessment-mistake imports remain unimplemented M06 scope.


M06 objective-mistake checkpoint: revision/mistake-sources uses the existing owned
submitted assessment services and pinned curriculum. Dedicated policy/repository/service/
routes separate original snapshots, personal annotations and new retry histories.
Topic priorities derive only from imported misses, explicitly not full-question accuracy
or mastery. Original M03/assessment stores stay read-only. See MISTAKE_NOTEBOOK.


M06 generated-material update (2026-12-19): GENERATED_REVISION_MATERIALS.md describes the implemented saved-source card/summary workflow,
selected-provider consent/quotas/Part B fence, strict bounded output, private retained
drafts and atomic owner review into new AI-assisted materials. Source revisions, origin
and server provider/model/prompt provenance are preserved; no scores or M03 evidence
are written. Deleting a material does not erase retained drafts/job output. Direct
curriculum/assessment/mentor/file generation sources and full lifecycle erasure remain
pending. This supersedes earlier statements that all generation is unimplemented.


PERSONAL_PERFORMANCE documents the M06 owner analytics projection, source bounds, date windows and tested formulas. It reuses retained study, roadmap, assessment and revision records and returns aggregate metrics without response content or keys.

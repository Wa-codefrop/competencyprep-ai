# REST API architecture and implemented M01/M02 routes

M01 implements the routes listed below. contracts/api-inventory.json and the larger inventory table remain the full design baseline; they do not claim later modules work. Authentication registration/login/Google/email verification/recovery use Firebase Auth SDK, not proxy password endpoints. Firebase ID tokens accompany protected API requests. The API verifies identity and resource/capability policy independently.

Common request: Authorization: Bearer <Firebase ID token>; X-Request-Id optional validated UUID; Idempotency-Key required for expensive/irreversible POST operations. Correlate sanitized server request IDs. Success body {data, requestId, nextCursor?}; errors {error:{code,message,details?},requestId}. Never return private stack traces or authorization internals. List limits 1–50 and owner-bound opaque cursor. Unknown IDs use a consistent 404 after policy checks. 400 schema, 401 identity, 403 policy, 409 version/idempotency race, 413 size, 422 domain infeasibility, 429 quota, 503 dependency failure.

## Implemented M01 subset

Runtime OpenAPI 3.1 is served at GET /api/v1/openapi.json (apps/api/src/openapi.ts).
Actual routes: public GET /health and /openapi.json; authenticated GET/PATCH /me;
verified-email GET /auth/verified; recent-auth POST /auth/revoke-sessions; and
verified-email plus signed operations:read GET /admin/health. The latter proves the
capability boundary; it grants no student-data or administrative management access.
Profiles accept only displayName, 1–120 trimmed characters. Owner is always the verified
uid. All protected routes currently share an atomic per-uid 120/min Firestore limit
(API_RATE_LIMIT_PER_MINUTE); narrower per-operation policies in the design inventory
are future hardening, not current guarantees. Health is process liveness only, unthrottled.
Every response has a server-generated request ID and no-store; log records contain only
event/requestId/status/duration or sanitized error code. Body limit is 64 KiB.
Revocation checks apply on every protected request, including already-issued old tokens.
Profile-change audit and general idempotency middleware are not yet implemented.

Evidence: tests/unit/security.test.ts, tests/integration/firebase.test.ts and
test-reports/M01_AUTHENTICATION_CHECKS.md.

## Owner-requested AI connection routes

ADR-007 adds GET/PUT/DELETE /me/ai-integration and POST /me/ai-integration/test.
All derive the owner from verified Firebase identity. PUT/test require verified email.
PUT accepts only providerId, model, optional apiKey and consent=true. Omitting apiKey
retains an existing key only for the same provider and endpoint. GET returns availability,
registered providers and configuration metadata, never credentials/ciphertext. DELETE
removes the owner's active credential; there is no cross-user administrative key reader.
Test accepts no fields and sends a fixed connection prompt with no profile/study data;
its response includes only connected/testedAt/providerId/model. Shared quotas are one
probe per 30 seconds and 20/day, in addition to the ordinary API limit. See OpenAPI and
[connection evidence](test-reports/M02_AI_CONNECTIONS_CHECKS.md). Real vendor accounts
remain unverified; supported protocol mappings are tested with synthetic fixtures.

## Active NSCT framework reference

GET /exam-frameworks/active is authenticated/read-only and returns the validated
owner-selected framework-v1 with source citations and programme course lists.
It accepts no file path/programme mutation and returns no question/answer bank or attempt.
The versioned JSON is runtime data under data/exams, independent of frontend components.
Both source and compiled API resolve the same committed data directory; future deployment
packaging must include these data assets. See NSCT_2027_TEST_PATTERN and ADR-008.

## Full planned inventory

| Method / path (prefix /api/v1) | Auth | Owner/capability rule | DTO contract | Rate limit | Audit |
|---|---|---|---|---|---|
| GET /health | public | none | HealthResponse → HealthResponse | 30/min | none |
| POST /auth/revoke-sessions | student recent-auth | self | RevokeSessions → RevokeSessionsResponse | 5/min per uid | audit |
| GET /me | student | self | ProfileResponse → ProfileResponse | 120/min per uid | none |
| PATCH /me | student | self | ProfilePatch → ProfilePatchResponse | 30/min per uid | profile change |
| GET /me/preferences | student | self | PreferencesResponse → PreferencesResponse | 120/min per uid | none |
| PUT /me/preferences | student | self | PreferencesInput → PreferencesInputResponse | 30/min per uid | none |
| POST /me/export | student recent-auth | self | ExportRequest → ExportRequestResponse | 10/day per uid, max 2 concurrent | audit |
| DELETE /me | student recent-auth | self | DeletionRequest → DeletionRequestResponse | 5/min per uid or signed subject | audit |
| GET /curricula | student | published only | CurriculumPage → CurriculumPage | 120/min per uid | none |
| GET /curricula/{id}/versions/{version} | student | published only | CurriculumVersion → CurriculumVersionResponse | 120/min per uid | none |
| POST /roadmaps | student | self | RoadmapCreate → RoadmapCreateResponse | 30/min per uid | creation |
| GET /roadmaps | student | self | RoadmapPage → RoadmapPage | 120/min per uid | none |
| GET /roadmaps/{id} | student | self | RoadmapResponse → RoadmapResponse | 120/min per uid | none |
| PATCH /roadmaps/{id} | student | self + revision | RoadmapPatch → RoadmapPatchResponse | 30/min per uid | change |
| POST /roadmaps/{id}/reschedule-proposals | student | self | RescheduleInput → RescheduleInputResponse | 30/min per uid | proposal |
| POST /roadmaps/{id}/reschedule-proposals/{proposal}/approve | student | self + base revision | ApproveProposal → ApproveProposalResponse | 30/min per uid | approval |
| POST /roadmaps/{id}/duplicate | student | self | DuplicateInput → DuplicateInputResponse | 30/min per uid | creation |
| PATCH /roadmaps/{id}/items/{item} | student | self + revision | TaskPatch → TaskPatchResponse | 30/min per uid | change |
| POST /learning-sessions | student | self/topic scope | SessionInput → SessionInputResponse | 30/min per uid | none |
| POST /learning-sessions/{id}/close | student | self | CloseSession → CloseSessionResponse | 30/min per uid | none |
| GET /memory-map | student | self + curriculum version | GraphResponse → GraphResponse | 120/min per uid | none |
| GET /memory/topics/{topic} | student | self | TopicMemoryResponse → TopicMemoryResponse | 120/min per uid | none |
| PATCH /memory/{id} | student | self optional fields | OptionalMemoryPatch → OptionalMemoryPatchResponse | 30/min per uid | change |
| DELETE /memory/{id} | student | self optional fields | DeletionResponse → DeletionResponse | 30/min per uid | deletion |
| POST /tutor/conversations | verified student | self + topic + quota | ConversationCreate → ConversationCreateResponse | 5/min per uid plus atomic token budget | content-free usage |
| POST /tutor/conversations/{id}/messages | verified student | self + stage + quota | TutorMessageInput → TutorMessageInputResponse | 5/min per uid plus atomic token budget | content-free usage |
| GET /tutor/conversations/{id}/messages | student | self | MessagePage → MessagePage | 120/min per uid | none |
| POST /assessments/{id}/attempts | student | self + definition eligibility | AttemptStart → AttemptStartResponse | 30/min per uid | issuance |
| PUT /assessment-attempts/{id}/answers | student | self + active attempt | AnswerDraft → AnswerDraftResponse | 30/min per uid | none |
| POST /assessment-attempts/{id}/submit | student | self + active attempt | AttemptSubmission → AttemptSubmissionResponse | 30/min per uid | finalization |
| GET /assessment-attempts/{id}/result | student | self + finalized | AttemptResult → AttemptResult | 120/min per uid | none |
| POST /mocks/{id}/attempts | student | self + question availability | MockStart → MockStartResponse | 30/min per uid | issuance |
| PUT /mock-attempts/{id}/answers | student | self + server deadline | AnswerDraft → AnswerDraftResponse | 30/min per uid | none |
| POST /mock-attempts/{id}/submit | student | self + deadline/finalization | MockSubmission → MockSubmissionResponse | 30/min per uid | finalization |
| GET /mock-attempts/{id} | student | self | MockAttemptResponse → MockAttemptResponse | 120/min per uid | none |
| GET /revision | student | self | RevisionQueue → RevisionQueue | 120/min per uid | none |
| POST /revision/{id}/review | student | self | RevisionReview → RevisionReviewResponse | 30/min per uid | evidence |
| GET /flashcards | student | self | FlashcardPage → FlashcardPage | 120/min per uid | none |
| POST /flashcards | student | self | FlashcardInput → FlashcardInputResponse | 30/min per uid | none |
| PATCH /flashcards/{id} | student | self | FlashcardPatch → FlashcardPatchResponse | 30/min per uid | none |
| DELETE /flashcards/{id} | student | self | DeletionResponse → DeletionResponse | 30/min per uid | deletion |
| GET /notes | student | self | NotePage → NotePage | 120/min per uid | none |
| POST /notes | student | self | NoteInput → NoteInputResponse | 30/min per uid | none |
| PATCH /notes/{id} | student | self | NotePatch → NotePatchResponse | 30/min per uid | none |
| DELETE /notes/{id} | student | self | DeletionResponse → DeletionResponse | 30/min per uid | deletion |
| GET /mistakes | student | self | MistakePage → MistakePage | 120/min per uid | none |
| POST /placement/interviews | student | self + quota | InterviewInput → InterviewInputResponse | 5/min per uid plus atomic token budget | usage |
| GET /analytics/me | student | self | StudentAnalytics → StudentAnalyticsResponse | 120/min per uid | none |
| GET /notifications | student | self | NotificationPage → NotificationPage | 120/min per uid | none |
| PATCH /notifications/{id} | student | self | NotificationRead → NotificationReadResponse | 30/min per uid | none |
| POST /files/upload-intents | verified student | self + quota reservation | UploadIntentInput → UploadIntentInputResponse | 10/hour per uid plus byte reservation | usage |
| POST /files/{id}/complete | verified student | self + reserved object generation | UploadComplete → UploadCompleteResponse | 10/hour per uid plus byte reservation | scan queued |
| GET /files | student | self | FilePage → FilePage | 120/min per uid | none |
| PATCH /files/{id} | student | self safe metadata | FilePatch → FilePatchResponse | 30/min per uid | none |
| POST /files/{id}/download | student | self + available | DownloadRequest → DownloadRequestResponse | 5/min per uid or signed subject | download |
| DELETE /files/{id} | student | self | DeletionResponse → DeletionResponse | 30/min per uid | deletion |
| POST /library/folders | student | self + acyclic hierarchy | FolderInput → FolderInputResponse | 30/min per uid | none |
| PATCH /library/folders/{id} | student | self | FolderPatch → FolderPatchResponse | 30/min per uid | none |
| DELETE /library/folders/{id} | student | self + empty/move policy | DeletionResponse → DeletionResponse | 30/min per uid | deletion |
| POST /files/{id}/ai-consent | verified student | self + purpose consent | FileConsentInput → FileConsentInputResponse | 5/min per uid or signed subject | consent |
| POST /files/{id}/questions | verified student | self + current consent + quota | DocumentQuestion → DocumentQuestionResponse | 5/min per uid plus atomic token budget | usage |
| POST /file-jobs | verified student | self + available input + operation quota | FileJobInput → FileJobInputResponse | 10/day per uid, max 2 concurrent | usage |
| GET /file-jobs/{id} | student | self | FileJobResponse → FileJobResponse | 120/min per uid | none |
| POST /file-jobs/{id}/cancel | student | self | CancelJob → CancelJobResponse | 30/min per uid | cancellation |
| POST /outputs/{id}/save | student | self + validated output + quota | SaveOutput → SaveOutputResponse | 30/min per uid | usage |
| DELETE /outputs/{id} | student | self | DeletionResponse → DeletionResponse | 30/min per uid | deletion |
| POST /events | consented visitor or student | consent + allowlisted metadata | AnalyticsEvent → AnalyticsEventResponse | 60/min per consented session | none |
| POST /leads | public purpose consent | form abuse policy | LeadInput → LeadInputResponse | 5/hour per abuse key | consent |
| POST /consent/withdraw | verified subject or signed expiring link | purpose/subject token | ConsentWithdrawal → ConsentWithdrawalResponse | 5/min per uid or signed subject | withdrawal |
| GET /admin/analytics | business analyst capability | aggregate-only | BusinessAnalytics → BusinessAnalyticsResponse | 30/min per privileged uid | read |
| GET /admin/leads | lead manager capability | lead scope | LeadPage → LeadPage | 30/min per privileged uid | read |
| PATCH /admin/leads/{id} | lead manager capability | lead scope | LeadPatch → LeadPatchResponse | 30/min per privileged uid | change |
| POST /admin/leads/export | lead export capability | authorized filters | LeadExport → LeadExportResponse | 5/min per uid or signed subject | export |
| POST /admin/curricula/{id}/versions | curriculum editor capability | draft scope | CurriculumDraft → CurriculumDraftResponse | 30/min per privileged uid | change |
| POST /admin/curricula/{id}/versions/{version}/publish | curriculum publish capability | reviewed complete provenance + DAG | PublishCurriculum → PublishCurriculumResponse | 30/min per privileged uid | publish |
| POST /admin/questions | content editor capability | validated draft | QuestionDraft → QuestionDraftResponse | 30/min per privileged uid | change |
| POST /admin/reports/{id}/resolve | content reviewer capability | reported content | ReportResolution → ReportResolutionResponse | 30/min per privileged uid | review |
| PATCH /admin/flags/{id} | operations capability | environment scope | FlagPatch → FlagPatchResponse | 5/min per uid or signed subject | change |
| POST /admin/access-grants | security operator recent-auth | scope + no self escalation | AccessGrantInput → AccessGrantInputResponse | 5/min per uid or signed subject | grant |
| GET /admin/audit | security auditor capability | permitted metadata | AuditPage → AuditPage | 30/min per privileged uid | read |

## Contract decisions

Most named DTOs above are planned schema names. M01 provides OpenAPI for its actual subset and strict shared profile Zod DTOs; subsequent modules extend it with concrete request/response/error examples before exposure. Do not generate permissive object schemas and call them validated. Default body limit 64 KiB, explicit endpoint exceptions; file bytes use authorized object storage upload, never JSON base64 on the API.

RoadmapCreate includes mode, optional curriculum/version, start/target dates, timezone, bounded availability/rest/commitments and objective. It returns deterministic items, infeasibility details and revision. RoadmapPatch/ApproveProposal require baseRevision; conflicts return 409. User actions cannot mutate past evidence. TutorMessageInput contains bounded text/topic/mode/stage reference; response excludes answer keys before submission. AttemptSubmission carries issued question IDs and typed answers; scores/uid/policy are never accepted. Finalized results are immutable; subjective feedback is labeled AI-assisted.

UploadIntentInput includes filename, declared bytes/MIME and safe association IDs; server derives object ID/owner/quota reservation. Completion verifies actual generation/signature/size. FileJobInput selects an allowlisted operation and bounded settings over owned available file IDs; no command/path/URL fields. AnalyticsEvent metadata is a discriminated allowlist; LeadInput consent is purpose-specific. Admin DTOs reject roles/keys or private records outside their capability. User score/mastery setters and unrestricted AI/tool-execution routes deliberately do not exist.

Backend rate limits must be shared across replicas, configured per environment and tested for races. Idempotency binds uid+operation+request hash, lasts at least the retry window (proposed 24 h) and returns 409 on changed payload. Requests reserve quota before provider/job work. Server timestamps/deadlines govern exams. Audit is content-free and append-only. OpenAPI examples use synthetic data only.

## Implemented M02 curriculum/preferences subset

Actual local routes and contracts are documented in [Curriculum and preferences](CURRICULUM_AND_PREFERENCES.md)
and the runtime OpenAPI document. Generic publication currently uses POST
`/api/v1/admin/curriculum-versions` with a complete immutable version, a 64 KiB ceiling
and a verified `curriculum:publish` capability. The draft/publish endpoints in the larger
planned inventory are not implemented by that simpler local publication operation.

## Implemented M02 roadmap subset

The actual routes and strict DTOs are in ROADMAP_ENGINE.md and runtime OpenAPI at
/api/v1/openapi.json: preview/create/list/get, task status, actions, proposals/approval
and history under /roadmaps. The larger inventory above remains design-only: its older
/items, /duplicate and /reschedule-proposals paths are not current aliases. Create,
duplicate and propose require UUID idempotency keys; mutations require expectedRevision.
No owner, earned score, mastery or arbitrary provider endpoint is accepted. Infeasible
plans return a fit report without silently discarding source tasks.

AI/hybrid creation requires verified email, a saved connection and plan-specific consent.
Advice quota is five requests/day with 30-second spacing and no automatic provider retry.
The shared API quota is unchanged. Same-key quota transactions serialize within an API
instance to reduce contention; Firestore still enforces limits across instances.

## Implemented M03 memory subset

Runtime OpenAPI now lists /memory-maps creation/list/detail/title, topic details, optional
personal replacement/deletion, scored archive/history pagination and mastery-policy
read/verified curriculum-publisher activation. MEMORY_MAP_ENGINE.md lists exact paths
and strict DTOs. No public graded-evidence/recommendation ingest route exists. Grade
projection, source/DAG validation, quota/revisions/owner checks and content-free history
are backend operations. These implemented paths do not activate the full design inventory.

## M04 mentor source under verification

Actual protected routes are described in apps/api/src/mentor/openapi.ts and the served
OpenAPI document. GET/POST /api/v1/mentor/sessions list/create owner lessons; GET/DELETE
/api/v1/mentor/sessions/{id} read/clear content. POST {id}/generate requires a UUID
Idempotency-Key and strict expectedRevision/action/message/optional targetLanguage. The
server chooses the stage, saved provider and bounded context; clients cannot submit a raw
prompt, owner, model, endpoint, score or key. PUT {id}/consent replaces strict consent and
clears derived conversation. POST {id}/checkpoint accepts one immutable set of scenario
answers/practical response and reveals formative feedback without mastery. POST {id}/reports
stores bounded private reports; GET /api/v1/mentor/usage returns owner UTC-day limits.

All routes use common revoked-token checks, rate limits and no-store. Generation also
requires verified email, explicit consent, current connection and atomic owner/global
admission. Expected revisions prevent stale mutation; context/configuration/lease fences
prevent stale publication. Keys are never in pre-submission DTOs. See MENTOR_ENGINE.md.
Earlier generic tutor/conversation paths in the M00 design inventory remain design history;
they are not additional working endpoints. M04 release/live-provider gates remain open.


## M05 versioned publishing and bank metadata

Implemented question/rubric/bank POST publication routes under /admin/assessment and
publisher-only metadata GETs require verified assessment:publish. UUID replay/version
immutability and audit are transactional. Objective answer keys/explanations are write-only
and live in separate backend documents. Authenticated /assessment-banks listing/detail
returns shared published metadata only. See ASSESSMENT_PUBLICATION.md and runtime OpenAPI
for exact paths, schemas, pagination and error/status behavior. No question-preview/key-read
API exists, including for publishers. The original M00 inventory remains design history.

Timed practice attempts now exist; trusted checkpoint/mastery and Part B APIs remain future M05 work. Do not
serialize assembler's entire backend result or treat published metadata as a graded attempt.


## M05 timed owner practice attempts

Five authenticated create/read/history/save/submit operations under /assessment-attempts
now use version-pinned private/public snapshots, server deadlines and transactional result/
quota/replay handling. Creation requires verified email. Keys/explanations are available
only after authoritative manual/deadline submission; subjective responses remain pending.
No trusted mastery is awarded by practice. See ASSESSMENT_ATTEMPTS.md and runtime OpenAPI
for exact schemas, owner cursors, flags, revisions, quotas, error behavior and lazy expiry.
The earlier publishing section does not represent the full current attempt capability.


Checkpoint grading core adds no HTTP endpoints. Its definitions/evaluator contracts are
internal future-service inputs; clients cannot set checkpoint grades or memory. Current
public assessment routes remain bank metadata/publication and owner practice only.
See CHECKPOINT_GRADING.md for the calculator and pending integration boundaries.


Approved checkpoint definition APIs now exist: publication/inspection under /admin/assessment/checkpoint-versions and safe metadata/discovery under /checkpoint-versions. Verified curriculum:publish gates approval/inspection; all four operations require token verification. CHECKPOINT_PUBLICATION.md and runtime OpenAPI document exact shapes/retries/errors. No checkpoint issuance/evaluation/score setter was added.


Owner checkpoint sessions now expose five authenticated operations under /checkpoint-sessions: issue, read/history, save responses and submit. Inputs select an approved definition and owned memory map; the server owns requirements/timing/objective scores. Keys stay hidden while active; practical evaluation/M03 receipts are not enabled. See CHECKPOINT_SESSIONS.md and runtime OpenAPI.


## M05 evaluation and examination integration — 2026-12-07

ASSESSMENT_EVALUATION.md / NSCT_PROMPT_EXAMS.md supersede earlier pending-integration
notes above. Runtime OpenAPI describes the implemented contracts. All routes use verified
Firebase identity, no-store responses, strict bounded inputs and distributed API limits.

- Own checkpoint evaluation GET {session}/evaluation and consented POST {session}/evaluate.
  A verified distinct assessment:grade reviewer has audited GET review-material?ownerUid
  and POST review under /admin/checkpoint-sessions/{id}. No student rating/score setter.
- POST {session}/roadmap-proposal derives corrective work from a trusted failed checkpoint,
  a matching own roadmap/revision and resume date. Normal roadmap approval remains required.
- Own written-practice evaluation GET/POST and POST {attempt}/diagnostic under
  /assessment-attempts; diagnostic summaries are server-derived. GET {attempt}/comparison
  compares equivalent historical settings and explicitly preserves practice/official scope.
- /prompt-tasks lists safe reviewed metadata; assessment:publish POST /admin/prompt-tasks
  publishes immutable reviewed task/version/descriptors. POST /prompt-attempts starts a
  trusted writing phase. Own GET/list, PUT {id}/responses and POST {id}/submit preserve
  revisions/UUIDs/deadlines. GET/POST {id}/evaluation/evaluate operates only after submission.
- Own GET /prompt-attempts/{id}/moderation returns an immutable human decision when present.
  Verified assessment:grade GET /admin/prompt-moderation-queue and audited GET
  /admin/prompt-attempts/{id}/review-material?ownerUid support separate human moderation;
  POST /admin/prompt-attempts/{id}/moderation recomputes grades from human indicators.
- Own POST/GET /assessment-reports accepts only an issued question reference. Verified
  assessment:publish GET/PUT /admin/assessment/reports[/id] supports bounded review.
  POST /admin/assessment/question-drafts requires explicit provider consent and returns
  validated unreviewed proposals; original publication review/version/audit gates remain.

AI requests may return423 WRITING_AI_LOCKED. Writing issuance can return409 AI_REQUEST_ACTIVE.
No model, API key, URL, owner override, arbitrary timer, grades or mastery flag can be supplied
through student evaluation/start inputs. Assessment job/day/token and writing/save/record
limits are documented in ASSESSMENT_EVALUATION. No paid/live call was made during development.


## Actual M06 revision checkpoint

REVISION_CENTER.md and runtime revision/openapi.ts describe /study-materials CRUD,
/revision queue/review, /revision-history, /me/revision-settings and /revision-reminders.
/notifications now exposes own revision notifications and read:true updates. Material
mutations require UUID Idempotency-Key plus expectedRevision for changes, and return
content-free acknowledgements; GET reads current text. Ratings remain self-report and
never write mastery. Original design-only /flashcards and /notes paths are not exposed;
the implemented combined material API includes kind filters. Broader M06 remains open.


## Actual M06 assessment-recorded mistakes

MISTAKE_NOTEBOOK and runtime revision/openapi.ts document /mistake-imports, /mistakes,
/mistake-priorities and /mistake-practice start/active/history/detail/submit/cancel.
Imports accept only an owned saved source reference; no client question/key/grade.
Each mutation requires a UUID key; annotation/submit/cancel also fence expectedRevision.
Retries are separate known-question practice, not new official exams or mastery receipts.
Source scores/keys/evaluations remain immutable; source IDs are preserved exactly.

GET /api/v1/personal-performance accepts optional mapId and roadmapId UUIDs and days of 7, 30 or 90. See PERSONAL_PERFORMANCE for report scope, privacy and formulas.

## Study schedules

Under /api/v1/study-reminders, GET reads owner state. PUT /preferences sets the
category list with expectedRevision. POST /events requires a UUID Idempotency-Key.
DELETE /events/{id} cancels it. POST /check accepts an optional roadmapId.
PATCH /notices/{id} accepts only read set to true. See STUDY_REMINDERS for limits.

## Local private library

GET /api/v1/files lists metadata, usage, allowed formats (formats) and remaining
daily reservations and scan attempts (dailyRemaining and scansRemaining).
Match .txt with text/plain or .csv with text/csv. Mismatched pairs return 400,
disabled formats 415 and malformed content 422. POST /library/folders and POST
/files/upload-intents require UUID Idempotency-Key headers. PATCH /library/folders/{id}
and PATCH /files/{id} require expectedRevision. DELETE accepts those paths for empty
folders and file removal. POST /files/{id}/complete receives bounded base64 in a JSON
body. POST /files/{id}/download returns the authenticated file name and base64.
Every upload request requires verified email. All paths share the /api/v1 prefix.

Use /complete only for files up to 32,768 bytes. A larger document or image reservation
requires POST /files/{id}/parts with offset, sha256 of the entire document and
canonical base64 of the next 32,768 bytes (or the final remainder). The response
includes uploadedBytes. GET /files exposes this offset on resumable reservations
without disclosing private part identifiers or digests. A repeated identical
part returns current progress. Invalid offsets or changed bytes cannot advance
the reservation. POST /files/{id}/finish accepts only sha256, verifies all parts,
scans and returns the available file. A successful finalization can be replayed.
A pending transfer returns 409 on premature finalization. DELETE /files/{id}
also cancels staged uploads. A failed cleanup stays charged until confirmed.
See DIGITAL_LIBRARY and the OpenAPI request schemas for limits and failure behavior.

POST /api/v1/files/{id}/questions accepts a UUID Idempotency-Key, expectedRevision, firstLine, lastLine, purpose, question and aiConsent set to true. The response contains verified quotes and line numbers. Consumed keys return 409. No standing file grant is created.

Optional image formats are png, jpeg (including .jpg) and webp. The view reports
maxImageBytes separately. The default remains 32 KiB. A higher configured
limit through 256 KiB enables the same part, finish and recovery routes for
images. Metadata, download and owner checks are unchanged.
An image requires a matching image/png, image/jpeg or image/webp type. The
questions endpoint rejects image requests with 415. See IMAGE_INSPECTION.

When enabled, the formats list includes pdf, docx, pptx or xlsx.
maxDocumentBytes applies to these types. See the libraryTypes mapping in
packages/contracts/src/library.ts for exact MIME values. POST
/api/v1/files/{id}/preview takes only expectedRevision. It requires a
verified owner and returns lines (each with text and source) and previewDigest.
Use 1-based line positions for questions. These formats require the returned
previewDigest on /questions. TXT and CSV omit it. A changed digest or revision
returns 409. The API adds source to each verified document citation.
Preview and study each charge a download and a processing attempt. Unsupported
content returns 422 and unavailable extraction returns 503. See DOCUMENT_EXTRACTION.

Optional wav (audio/wav) and mp3 (audio/mpeg) use the existing file endpoints
and maxAudioBytes. The client plays the authenticated original. The text
preview endpoint and study requests without recognition reject audio with 415. See AUDIO_INSPECTION.

## Fresh practice routes

All three paths use the authenticated /api/v1 prefix. Both POST operations
require verified email, a UUID Idempotency-Key and strict JSON.

| Route | Contract |
|---|---|
| GET /practice-sets | Course, programme and selectable concept metadata only |
| POST /practice-sets | Supply programme, scope, courseId for course or concept, topicId for concept and optional priorities. Returns a new attempt (201) or the same saved attempt on replay (200). |
| POST /practice-sets/plan | Same selection with goal and aiConsent true, without priorities. Returns validated priorities and strategy. A malformed model reply returns 502. |

The server controls timing and count. Read, change and submit through the
existing /assessment-attempts routes. A conflict with an active attempt
returns 409. Unavailable unseen inventory returns 422. See FRESH_PRACTICE.

## Owner media ranges

GET /api/v1/files/{id}/media requires a verified owner, X-Library-Revision
and a single Range header such as bytes=0-65535. A 206 includes Content-Range,
the media MIME and private, no-store caching. The maximum is 256 KiB per
request and 40 reads per owner per minute. Invalid ranges return 416.
See [media inspection](MEDIA_INSPECTION.md) for the bounded player.

## Local page and speech drafts

GET /api/v1/files includes recognitionFormats when supported. POST
/api/v1/files/{id}/recognize requires a verified owner, expectedRevision
and recognitionConsent equal to true. The response carries lines with text
and source plus previewDigest. A source is a PDF page or an approximate
time interval. A disabled format returns 415, unusable content returns 422,
and an unavailable worker returns 503. Limits apply even after a rejected
recognition attempt. No raw clip can enter a provider request.

For a recognized draft, /questions requires recognitionConsent, aiConsent
and the matching previewDigest. The server reprocesses the file and checks
the selected lines. A changed preview returns 409. See LOCAL_RECOGNITION.

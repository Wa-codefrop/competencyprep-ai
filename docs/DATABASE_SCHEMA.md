# Firestore database architecture and local implementation

No database or rules have been deployed. Entity details are also machine-readable in contracts/database-entities.json.

## Conventions and boundaries

All private roots are users/{uid}; resolve uid from verified auth before repository calls. Important timestamps are server-generated UTC timestamps; date-only schedule values are ISO calendar dates with a separate IANA timezone. Strings/arrays have endpoint-specific bounds. Every persisted record has schemaVersion, createdAt and updatedAt (append-only evidence omits mutable updates). Deny client database access initially; backend IAM and policy checks are mandatory.

No unbounded topic/message/attempt/file arrays in user documents. Use paginated subcollections, <=50 page sizes and opaque owner-bound cursors. Firestore documents must remain well below the 1 MiB limit. Exempt long note/message/extraction content from indexing. Index declarations shown below are proposed query contracts; actual firestore.indexes.json is created/tested alongside implementation. Do not enable collection-group cross-owner queries without service authorization.

## Logical entities

| Entity / path | Purpose and fields (types) | Ownership/access | Index / expected query | Retention |
|---|---|---|---|---|
| users: users/{uid} | Student profile; displayName:string?;educationLevel:string?;program:string?;semester:int?;institution:string?;status:enum;deletionEpoch:int | self get/update permitted fields | uid lookup | account |
| userPreferences: users/{uid}/preferences/main | Optional onboarding and learning constraints; objectives:string[];examId:string?;targetDate:date?;dailyMinutes:int;studyDays:int[];restDates:date[];timezone:IANA;language:string;pace:enum;strongTopics:string[];weakTopics:string[];targetScore:number?;programmingLanguage:string?;targetRole:string? | self | direct doc | account |
| userRoles: accessGrants/{grantId} | Capability grants, never client-writable roles; uid:string;capabilities:string[];resourceScope:string?;expiresAt:timestamp?;grantedBy:string;reason:string | security operator only; no self grant | uid asc,status asc | audit |
| curricula: curricula/{curriculumId} | Generic curriculum catalog; name:string;description:string;currentVersion:string;status:enum | published read; curriculum editor write | status asc,name asc | versioned |
| curriculumVersions: curricula/{curriculumId}/versions/{versionId} | Immutable published curriculum/source/exam config; sourceRefs:map[];sourceHash:string;exam:map;assessmentPolicy:map;status:enum | published read; editor drafts; reviewed publish | status asc,publishedAt desc | versioned |
| subjects: curricula/{curriculumId}/versions/{versionId}/subjects/{subjectId} | Official or additional subject; name:string;weightPercent:number;origin:enum;sortOrder:int | published read; editor draft write | sortOrder asc | versioned |
| topics: curricula/{curriculumId}/versions/{versionId}/topics/{topicId} | Topic, independent from UI; subjectId:string;name:string;description:string?;objectives:string[];difficulty:enum;estimatedMinutes:int;origin:enum;sourceRefs:map[] | published read; editor drafts | subjectId asc,sortOrder asc | versioned |
| topicDependencies: curricula/{curriculumId}/versions/{versionId}/dependencies/{edgeId} | Typed prerequisite/related edges; fromTopicId:string;toTopicId:string;kind:enum | published read; editor validated DAG writes | fromTopicId asc;toTopicId asc | versioned |
| roadmaps: users/{uid}/roadmaps/{roadmapId} | Manual, generated or hybrid objective; curriculumId:string?;curriculumVersion:string?;mode:enum;startDate:date;targetDate:date;constraints:map;status:enum;revision:int | self; approved proposals only | status asc,updatedAt desc | account |
| roadmapItems: users/{uid}/roadmaps/{roadmapId}/items/{itemId} | Tasks, revision, mocks and commitments; topicId:string?;kind:enum;scheduledDate:date;minutes:int;position:int;status:enum;completedAt:timestamp?;isOfficial:bool | self constrained; cannot erase evidence | scheduledDate asc,position asc;status asc,scheduledDate asc | account |
| learningSessions: users/{uid}/learningSessions/{sessionId} | Bounded study/session events; topicId:string;roadmapId:string?;startedAt:timestamp;endedAt:timestamp?;activeSeconds:int;status:enum | self read; validated session service write | topicId asc,startedAt desc | account |
| topicMastery: users/{uid}/topicMastery/{versionedTopicId} | Authoritative evidence projection; curriculumId:string;curriculumVersion:string;topicId:string;score:number?;state:enum;evidenceCount:int;policyVersion:string;retentionEstimate:number?;revision:int | self read; grading service write | state asc,updatedAt desc;curriculumId asc,score asc | account |
| studentMemory: users/{uid}/studentMemory/{memoryId} | Structured optional learning notes/preferences; topicId:string;kind:enum;content:string;confidence:number?;sourceEvidenceIds:string[];origin:enum | self read/edit/delete optional fields; no grade edits | topicId asc,updatedAt desc;kind asc,updatedAt desc | account |
| memoryMapNodes: derived API projection; optional users/{uid}/graphNodes/{nodeId} | Graph node view, not second score authority; topicId:string;masteryRef:string;projectionRevision:int;layout:map? | self read; service writes projection | curriculumVersion asc,subjectId asc | derived |
| memoryMapEdges: derived from curriculum dependencies plus users/{uid}/graphEdges/{edgeId} | Per-student graph overlay; fromNode:string;toNode:string;kind:enum;origin:enum | self safe layout only; no prerequisite bypass | fromNode asc;toNode asc | derived |
| tutorConversations: users/{uid}/conversations/{conversationId} | Owner-scoped tutor sessions; topicId:string;mode:enum;stage:enum;summary:string?;promptVersion:string;model:string;consentRevision:int | self; safe stage transition service | updatedAt desc | conversation |
| tutorMessages: users/{uid}/conversations/{conversationId}/messages/{messageId} | Bounded ordered tutor turns; role:enum;content:map;sequence:int;sourceRefs:map[];usageRef:string? | self read; validated service writes | sequence asc | conversation |
| assessments: assessmentDefinitions/{assessmentId} | Checkpoint or practice public definition; curriculumVersion:string;topicIds:string[];questionVersionIds:string[];rubricVersion:string;status:enum | published allowed read; content editor write | curriculumVersion asc,status asc | versioned |
| questions: questionVersions/{questionVersionId} + answerKeys/{questionVersionId} | Immutable public question and separate private key; public:prompt,type,options,topicId,difficulty,provenance,version;private:correctOptionIds,rubric,explanation | public snapshot only on issuance; key service-only | topicId asc,status asc,difficulty asc | versioned |
| assessmentAttempts: users/{uid}/assessmentAttempts/{attemptId} | Immutable attempt and grading evidence; assessmentId:string;issuedQuestionRefs:string[];answers:map;score:number?;rubricResult:map?;startedAt:timestamp;submittedAt:timestamp?;status:enum;policyVersion:string | self read; issue/submit/grade service writes | assessmentId asc,startedAt desc;status asc,startedAt desc | account |
| mockExaminations: mockDefinitions/{mockId} | Configurable practice exam policy; curriculumId:string;version:string;distribution:map;questionCount:int;durationMinutes:int;negativeMarking:number;practicePolicy:bool | published read; content editor write | curriculumId asc,status asc | versioned |
| mockAttempts: users/{uid}/mockAttempts/{attemptId} | Timed weighted mock snapshot; mockId:string;questionRefs:string[];answers:map;startAt:timestamp;deadline:timestamp;status:enum;subjectScores:map?;score:number? | self read; exam service writes | mockId asc,startAt desc;status asc,deadline asc | account |
| revisionSchedules: users/{uid}/revisionSchedules/{revisionId} | Spaced repetition and next review; topicId:string;dueAt:timestamp;intervalDays:int;lastEvidenceId:string;status:enum;algorithmVersion:string | self read; revision service update | status asc,dueAt asc | account |
| flashcards: users/{uid}/flashcards/{cardId} | Editable personal/AI-labeled cards; topicId:string?;front:string;back:string;origin:enum;dueAt:timestamp;folderId:string? | self | dueAt asc;topicId asc,updatedAt desc | account |
| studentNotes: users/{uid}/notes/{noteId} | Student-authored folders/notes; folderId:string?;topicId:string?;content:string;tags:string[];origin:enum | self | folderId asc,updatedAt desc;tags array-contains,updatedAt desc | account |
| mistakes: users/{uid}/mistakes/{mistakeId} | Incorrect answers and misconceptions; topicId:string;attemptId:string;questionVersionId:string;explanation:string?;resolvedAt:timestamp? | self read; service creates; self annotation | topicId asc,createdAt desc | account |
| libraryFolders: users/{uid}/libraryFolders/{folderId} | Folder hierarchy; parentId:string?;name:string | self; reject cycles | parentId asc,name asc | account |
| uploadedFiles: users/{uid}/files/{fileId} | Private original and quarantine state; folderId:string?;originalName:string;objectKey:string;generation:string;mime:string;bytes:int;status:enum;tags:string[];topicId:string?;aiConsentRevision:int? | self; uploader service controls object/status/bytes | folderId asc,createdAt desc;status asc,createdAt desc;tags array-contains,createdAt desc | file |
| fileProcessingJobs: users/{uid}/fileJobs/{jobId} | Idempotent isolated processing; inputFileIds:string[];operation:enum;settings:map;state:enum;leaseGeneration:int;expiresAt:timestamp;outputRefs:string[];deletionEpoch:int | self read/cancel; worker scoped completion | state asc,createdAt asc;expiresAt asc | temporary |
| processedFiles: users/{uid}/outputs/{outputId} | Validated temporary or saved output; jobId:string;objectKey:string;generation:string;mime:string;bytes:int;expiresAt:timestamp;savedFileId:string? | self; service publication | expiresAt asc;jobId asc,createdAt desc | temporary |
| notifications: users/{uid}/notifications/{notificationId} | In-app reminders and read state; kind:enum;resourceRef:string;dueAt:timestamp;readAt:timestamp?;dedupKey:string | self read/mark read; service creates | readAt asc,dueAt desc | account |
| analyticsEvents: analyticsEvents/{eventId} | Consented pseudonymous allowlisted events; type:enum;visitorId:string;sessionId:string;uid:string?;pageId:string;campaign:map;consentVersion:string;metadata:typed-map;expiresAt:timestamp | ingestion-only; business analyst aggregate access | type asc,createdAt desc;expiresAt asc | analytics |
| analyticsAggregates: analyticsDaily/{date}/shards/{shardId} | Idempotent daily counters/funnels; metric:string;cohort:string;count:int;algorithmVersion:string | aggregation service write; analyst read | metric asc,cohort asc | aggregate |
| visitorSessions: visitorSessions/{sessionId} | Short-lived consented visitor session; visitorId:string;landingPageId:string;lastPageId:string;consentVersion:string;expiresAt:timestamp | ingestion service only | expiresAt asc | analytics |
| leads: leads/{leadId} | Consent-aware contact lifecycle; email:string;name:string?;organization:string?;source:string;campaign:string?;interest:enum;status:enum;consentRef:string;assignedTo:string?;lastContactAt:timestamp?;notes:string? | lead manager only; audited export | status asc,createdAt desc;assignedTo asc,updatedAt desc;emailHash asc | lead |
| consentRecords: consentRecords/{consentId} | Versioned purpose-specific consent evidence; subjectType:enum;subjectRef:string;purpose:enum;granted:bool;policyVersion:string;recordedAt:timestamp;withdrawnAt:timestamp? | subject via API; consent service writes; limited policy admin | subjectRef asc,purpose asc,recordedAt desc | consent |
| aiUsageLogs: users/{uid}/aiUsage/{usageId} | Content-free token/cost reconciliation; operation:string;model:string;promptVersion:string;inputTokens:int;outputTokens:int;reservedTokens:int;state:enum;estimatedCostUsd:number;priceVersion:string | self summary; usage service write | createdAt desc;state asc,createdAt asc | usage |
| auditLogs: auditEvents/{eventId} | Protected append-only security/administration metadata; actorId:string;action:string;resourceRef:string;outcome:enum;requestId:string;reason:string?;metadata:allowlisted-map | service append; security operator read; no client updates | action asc,createdAt desc;actorId asc,createdAt desc | audit |
| systemSettings: systemSettings/{settingId} | Versioned nonsecret operational policy; value:typed-map;version:int;updatedBy:string | capability-scoped administration; no secrets | direct doc | versioned |
| featureFlags: featureFlags/{flagId} | Disable incomplete/expensive functionality; enabled:bool;environments:string[];allowedCohorts:string[];revision:int | server capability write; public safe subset | direct doc | versioned |
| subscriptionEntitlements: users/{uid}/entitlements/current | Configurable quotas without invented prices/payments; planId:string;aiDailyTokens:int;storageBytes:int;dailyJobs:int;validUntil:timestamp?;policyVersion:string | self read safe quotas; entitlement service write | direct doc | account |

## Additional operational records

Use owner-scoped idempotency/{keyHash} with request hash/result/status/expiry; quotaReservations with uid/resource/amount/state/lease expiry; transactional outbox jobs with generation/delivery state; expiring exceptionalAccessGrants; deletionJobs/tombstones; per-file extractedChunks with page/timestamp anchors and consent revision; promptVersions with schema/model/hash/review state; report records; curriculum draft revisions; upload reservations. These are supporting records, not new broad top-level permissions.

## Atomicity, migrations and query costs

Transactions coordinate attempt finalization→grade evidence→mastery update/unlock; quota reservation→usage reconciliation; approved roadmap proposal→revision increment; outbox creation→job enqueue state. Repeated calls return the original result. Avoid network/provider calls inside retryable Firestore transactions. Limit transaction size and use chunked idempotent work for large roadmaps/deletions. No single global hot counter; shard high-volume aggregates and reconcile from immutable events.

Published curriculum/question/rubric/prompt/policy versions are immutable. Roadmaps and attempts pin their versions. Schema changes use additive fields and explicit versioned migration scripts with dry runs, backups and resumability; never silently relabel old evidence against a changed policy. Related refs must exist and belong to the same authorized scope. Prerequisite DAG cycles and dangling refs block publication. Deleting a Firestore parent does not remove its subcollections: recursive deletion jobs are required. Retention classes and restore deletion safeguards are defined in DATA_RETENTION.md.

ADR-008 updates active NSCT design: immutable exam framework/version plus independently
versioned Part A/Part B attempt policies. Part A stores nullable official exact count,
approximate 50–70 guidance, 120-minute policy, programme/course and joint cognitive-GA
allocation; Part B stores a separate 30-minute written artifact/rubric. Scores stay separate
without an invented combined rule. Public prompts and private answer/rubric evidence remain
separate. Current implementation is a read-only source reference, not persisted exam attempts.

## Actual local M02 storage

The entity table above is the full design contract, not a claim that all collections exist.
Immutable generic versions use curriculumVersions/{hash(id,version)} with atomic auditEvents;
repository source versions remain JSON. Preferences use users/{uid}/private/learningPreferences.
Roadmaps use users/{uid}/roadmaps/{uuid}: bounded value, summary, creation hash and updatedAt.
Tasks/allocations are inside that bounded value. Actual child collections are proposals/{uuid}
(candidate/baseRevision/state/expiry/hash) and append-only events/{id}. Transactions cap all
saved plans, including archives, at 50 per owner via private/roadmapQuota. Each serialized
plan/proposal is capped at 700,000 UTF-8 bytes. Lists project summaries; proposal/history
responses bound the newest ten/100 records while older history remains stored.

AI reservations use users/{uid}/roadmapAiRequests/{uuid}; private/roadmapAiQuota holds
day/count/lastStartedAt. Reservations store an input/configuration hash, state, provider/model,
validated advice, usage and seven-day expiresAt. No API key is copied here. Expiry is
metadata: cloud TTL activation/deletion is unverified. Local index declarations exclude
large roadmap/proposal values and curriculum content. Direct browser rules deny access.
No Firestore/IAM/index/TTL deployment or production restoration is claimed.

## Actual local M03 memory storage

Memory-map metadata is users/{uid}/memoryMaps/{uuid}; source version and owner are fixed.
Sparse topics/{topicId} records contain revision, optional personal fields, cumulative
attempt count, newest 50 scored receipts and ten AI-labelled recommendations. All graded
receipts remain immutable below topics/{topicId}/evidence/{sourceId}. history/{id} holds
content-free action metadata; original optional notes/advice are not copied there.
private/memoryMapQuota bounds maps at 20. Parent graphRevision fences concurrent DAG
edits; metadata revision protects optional title corrections. masteryPolicySettings/active and masteryPolicies/{version} hold approved
immutable application policy and audit metadata. No policy is approved implicitly.

Personal fields and derived window arrays have local index exemptions; no index/IAM
deployment is claimed. MEMORY_MAP_ENGINE.md documents graph/document/session bounds,
archive pagination, source namespaces, evidence policy and optional deletion behavior.
The earlier logical entity table remains future design where actual paths differ.

## M04 mentor persistence under verification

Actual paths: users/{uid}/mentorSessions/{uuid} stores bounded private value, separate
server-only checkpoint keys, input hash, context fence, reports, active flag and creation
time. Public DTOs return only value. Session consent/context invalidation clears content
in that same document, so no response-cache subcollection survives deletion. Active-only
queries limit 50 before sorting, so tombstones cannot hide active lessons. Deletion keeps
only an inactive ID/hash/revision/creation-time tombstone and decrements the private counter.

users/{uid}/mentorRequests/{uuid} has content-free hashes, session ID, prompt/context/
consent binding, state, timestamps, lease, 24-hour cache reuse deadline, provider/model
metadata and token reservation/reconciliation. Its 90-day expiresAt is metadata for a
future deployed TTL/sweeper, not proof of automatic purge. users/{uid}/private/mentorQuota
and aiUsageWindows/mentor are atomic UTC-day usage counters; mentorSessionQuota bounds
active sessions. All browser Firestore rules remain deny-all, including the owner.

Memory graphRevision now increments on trusted graded/advice writes as well as personal
edits, so a different prerequisite topic's evidence invalidates a concurrent mentor context.
Immutable receipt idempotency still avoids duplicate effects. Cloud/index/TTL/backup and
full-account erasure gates remain future verification, with no cloud changes deployed.


## Actual M05 publication storage

questionVersions and answerKeys are now separate immutable transactional records, joined
only inside the API. assessmentRubricVersions and assessmentBankVersions hold reviewed
immutable scope-bound definitions/manifests. assessmentPromptClaims enforces normalized
stem ownership; assessmentPublicationRequests binds actor/UUID/content for safe replay.
Publication creates a content-free auditEvents record in the same transaction. All are
client-denied; only safe bank metadata and publisher-only publication metadata have APIs.
See ASSESSMENT_PUBLICATION.md for exact payloads, integrity and source-only index exemptions.
The earlier entity table is the full design baseline; actual timed-practice storage is
documented below. Trusted checkpoint/Part B storage remains future work.


## Actual M05 practice attempt storage

users/{uid}/assessmentAttempts now holds owner paper/state and server-only integrity
bindings, with separate assessmentAttemptKeys and immutable assessmentAttemptResults.
Nested operations/events keep content-free UUID/lifecycle metadata; private/assessmentAttemptQuota
coordinates one active/100 saved records atomically. No mastery writes occur. All direct
client access remains denied; source-only payload index exemptions were added, not deployed.
ASSESSMENT_ATTEMPTS.md distinguishes actual practice storage from planned checkpoint,
Part B, legacy profiles and later retention/erasure behavior in the design inventory above.


Actual checkpointDefinitionVersions now stores immutable canonical definition, hashes, safe metadata and private approval binding. checkpointDefinitionRequests binds actor/lowercase UUID to resource/content. Both and one auditEvents entry are transactional; direct client access denied. CHECKPOINT_PUBLICATION.md distinguishes implemented approval storage from future owner sessions/evaluations/receipts. Definition index exemption is source-only, not deployed.


Actual users/{uid}/checkpointSessions, checkpointSessionMaterial and checkpointSessionSubmissions now persist immutable issued paper/private source and objective submission. Nested operations/events plus private/checkpointSessionQuota coordinate UUID/revision/time races, one active/100 saved sessions. All client reads/writes remain denied. State/material/result bindings are backend-only. Source index exemptions are not deployed; M03 evidence writes remain future integration. See CHECKPOINT_SESSIONS.md.


## M05 evaluation, writing and diagnostic storage — 2026-12-07

ASSESSMENT_EVALUATION.md and NSCT_PROMPT_EXAMS.md supersede earlier statements above
that these integrations are future work. These are Admin SDK-only collections; deny-all
client rules continue to apply. No schema/index configuration has been deployed.

| Runtime record | Purpose and query boundary |
|---|---|
| users/{uid}/checkpointEvaluations/{sessionId} | Immutable final practical provenance/grades, submission/result/evaluation hashes, memory receipts; owner point read and explicit audited assessor review |
| users/{uid}/practiceEvaluations/{attemptId} | Labelled written-practice feedback; owner point read, no mastery |
| users/{uid}/assessmentAiJobs/{digest} | Owner/namespace/UUID request hash, lease/tries, validated cached result; no credentials or prompts in operational logs |
| users/{uid}/private/assessmentAiUsage | UTC-day job count and conservative token reservations |
| assessmentAiUsage/{UTC-day} | Global job/token reservations, no student text |
| users/{uid}/private/aiAccess | Shared active-writing deadline and bounded outbound leases; transactional point access |
| promptTaskVersions/{reference-digest} | Immutable reviewed task/descriptors/rubric/hash/approval; bounded approvedAt-desc metadata list |
| promptTaskRequests/{actor-UUID-digest} | Immutable publisher request/content binding |
| users/{uid}/promptAttempts/{attemptId} | Owned pinned task, exact writing/times/revisions/state hash, private server moderation draw; own start-desc history |
| promptAttempts/{id}/operations/{UUID} | Save/submit content hashes for retry/race handling |
| promptAttempts/{id}/results/evaluation | Two independent immutable runs, code-computed marks/flags and response/result binding |
| promptAttempts/{id}/results/moderation | Distinct authorized human observation/decision; original AI runs retained |
| users/{uid}/private/promptQuota | Maximum100 retained prompt attempts |
| users/{uid}/promptPartAClaims/{PartA-id} | One writing phase per own submitted NSCT Part A; original150-minute cap |
| promptModerationQueue/{owner-attempt-digest} | Private pending/reviewed references and flags; assessment:grade bounded queue |
| assessmentReports/{owner-UUID-digest} | Issued question/version, bounded report, immutable request hash, revisioned publisher resolution; own lookup or publisher recent queue |
| users/{uid}/private/assessmentReportQuota | Maximum100 retained content reports |
| users/{uid}/diagnosticReceipts/{attemptId} | Idempotent trusted objective diagnostic summary |
| users/{uid}/private/learningPreferences | Existing preferences plus protected optional diagnostic summary; user replacements preserve it |
| memoryMaps/{mapId}/topics/{topicId}/evidence/{sourceUUID} | Actual checkpoint component percentages and optional gateSatisfied; atomic with final evaluation/topic/history/graph writes |

Paths abbreviated in nested rows remain within the same users/{uid} subtree. Existing
assessmentAttempts/private keys/results support distinct legacy100, active NSCT Part A,
generic practice and diagnostic modes. New optional result summaries preserve older stored
records/hashes. A roadmap corrective proposal uses existing proposal/history storage,
requires a matching own source/topic and never applies itself without normal approval.

Retention/account erasure and production index/IAM verification remain later release gates;
local limits are not a complete retention policy. An audit record identifies actions and
opaque references without answers, private documents, conversations or credentials.


## Actual M06 revision storage

Below users/{encodedUid}: studyMaterials holds current private student-authored content
(300 active bound); private/revisionWorkspace holds validated counters/settings/timezone/
consent/reminder state. revisionOperations stores content-free UUID acknowledgments/input
digests (20,000 successful retained operations/account). revisionHistory stores immutable
self-reported dates/ratings/policy and resource revision (1,000 reviews/card), never text
or mastery evidence. revisionNotifications retains the newest30 due-date/count/read
records; dedup is one civil date with a20-hour global owner frequency fence.

Materials/history use document-ID pagination; notification createdAt descending is a
single-field index. The bounded material query intentionally caps301 reads and rejects
overflow. No new composite index or cloud application was performed. Delete removes
current note/card text and releases its active slot; history/receipts contain no copies
of text and remain immutable. Account erasure/cloud retention is not implemented here.
Full field/transaction/limit rules are in REVISION_CENTER.md.


## Actual M06 mistake notebook storage

Below users/{encodedUid}: assessmentMistakes stores the immutable pinned original
source/question/selected/correct/explanation snapshot with its canonical digest, plus
separate personal annotation/revision and backend retry statistics. Source occurrence
UUIDs bind source kind/ID/question/version and deduplicate imports. Original assessment
collections and M03 evidence are never written by this service.

private/mistakeWorkspace atomically bounds1,000 imported occurrences,5,000 saved retries,
20,000 successful content-free operation receipts and one active retry. mistakePractice
stores pinned issued questions and immutable submitted results or cancellation metadata;
mistakeOperations stores only digest/acknowledgement, never source/note text. Lists use
document-ID pages with30 records; bounded search reads at most1,001 and rejects overflow.
No cloud index application, account erasure or historical notebook deletion was enabled.
Full schema/provenance/lifecycle/retention limits:MISTAKE_NOTEBOOK.md.


M06 generated-material update (2026-12-19): GENERATED_REVISION_MATERIALS.md describes the implemented saved-source card/summary workflow,
selected-provider consent/quotas/Part B fence, strict bounded output, private retained
drafts and atomic owner review into new AI-assisted materials. Source revisions, origin
and server provider/model/prompt provenance are preserved; no scores or M03 evidence
are written. Deleting a material does not erase retained drafts/job output. Direct
curriculum/assessment/mentor/file generation sources and full lifecycle erasure remain
pending. This supersedes earlier statements that all generation is unimplemented.


REVISION_SOURCE_INTEGRATION extends existing assessmentMistakes with mentor formative provenance and studyMaterials with provenance for assessment feedback. Rapid-fire uses the existing assessment attempt store.


Placement local acceptance passed 743 unique application cases. PLACEMENT_PREPARATION
describes the versioned bank, private interview drafts and submitted responses, and
consented AI coaching through the shared provider job boundary. Read M06_PLACEMENT_CHECKS
for the recorded results. Current GitHub metadata remains authoritative for publication.


PERSONAL_PERFORMANCE documents the M06 owner analytics projection, source bounds, date windows and tested formulas. It reuses retained study, roadmap, assessment and revision records and returns aggregate metrics without response content or keys.

M06 stores the owner schedule in users/{uid}/private/studyReminders. The transaction
also reads revisionWorkspace for the timezone and optionally the owner roadmap.
The document has bounded preferences, schedules, retired IDs, delivery receipts and
notices. See STUDY_REMINDERS for retention. Direct client writes and reads are denied.

## Local library records

users/{uid}/private/library contains bounded owner folders, metadata, file lifecycle,
hashes, storage generations, upload leases and rolling usage timestamps.
users/{uid}/libraryOperations/{id} retains an opaque creation receipt with the request
digest. Private bytes use users/{uid}/originals/{fileId}/{objectId} in the Storage
emulator. File and folder relationships and quota deltas are checked in transactions.
users/{uid}/libraryMaintenance/pending holds only dueAt in epoch milliseconds.
This queue is transactionally updated with the library and consumed by a bounded
collection group query against the local emulator. See DIGITAL_LIBRARY for
recovery and pending independent orphan reconciliation.

# Security architecture

All controls below are planned unless accompanied by test evidence. Trust boundaries:
browser → API; API → Admin SDK; API → Gemini; storage → parser; queue → worker;
administrator → capability policy; GitHub CI → cloud identity. Input, uploads, retrieved
text and AI output are untrusted at every boundary.

Authentication: verify ID token signature, issuer, audience, expiry and revocation for
protected operations using Firebase Admin; reject disabled/deleted accounts. Verified
email gates sensitive AI/storage actions. Support revocation on password/account events,
logout clears UI state; global logout revokes refresh tokens and is not falsely described
as instant termination of already issued tokens unless revocation is checked. Stronger
privileged authentication is a release gate; enumerate capability grants server-side.

Authorization: derive uid from verified auth, never request body. Resource lookups are
owner-scoped; changes reject owner/role/score/mastery mass assignment. Scores/keys/mastery
are service writes only. Support/admin roles have no implicit private access. Exceptional
access grants are narrowly scoped, expiring, justified and audited. Deny by default.

API: explicit CORS allowlist, strict Zod schemas and unknown-field rejection, 64 KiB
default JSON limit (endpoint exceptions bounded), timeouts, safe errors/request IDs,
security headers and versioned endpoints. Rate limits are centrally coordinated across
replicas; no process-local counters as the sole production quota. Idempotency key binds
uid, operation, canonical request hash and result; conflicting reuse returns 409.
Bearer auth avoids ambient cookie CSRF; if cookies are added, require CSRF tokens,
SameSite and origin validation. CORS is not authorization.

Frontend: sanitize Markdown/diagrams; no raw untrusted HTML, javascript links or eval.
CSP begins restrictive with only reviewed Firebase endpoints. No private key in VITE_
variables/bundles; Firebase web identifiers are public configuration, not authorization.
Private network responses use no-store. Logs redact Authorization/cookies and content.

Firestore and Storage client rules deny all initially; M01 must prove this using the
emulators, including two synthetic students. Admin SDK access relies on independently
tested API policies and IAM. Answers use separate server-only documents because rules
do not safely redact fields within a readable question document.

AI: allowlisted schemas and model configuration; no arbitrary tools, queries, network
fetches or commands. Retrieve only owner-scoped context, filter document chunks by ACL
before relevance scoring, and require per-file external processing consent. Injection
defenses combine data delimitation, minimized context, output validation and immutable
authorization; prompts alone are not a security boundary. Validate cited page/chunk IDs.

File security: quarantine, opaque object IDs, extension/MIME/signature allowlist,
reservation-based quotas, size/pixel/page/expanded-byte limits, scanned-content handling,
safe previews and short-lived authorized downloads. See FILE_PROCESSING_ARCHITECTURE.

Infrastructure: independent environment identities, least IAM, Workload Identity
Federation for authorized deployment, Secret Manager/ADC, no static service account
keys. CI has contents:read by default, pinned actions, no production secrets or deploy
on ordinary pushes. Review dependencies, lockfiles, provenance and vulnerabilities.

Release gates: two-user isolation, privileged policy tests, malformed-token tests,
rules/worker/AI tests, secret/dependency scans, backup restore, cloud IAM verification,
no confirmed exploitable critical/high issues and documented residual risk. M10 is a
comprehensive review, not permission to defer these controls until the end.

## Implemented AI credential boundary (ADR-007)

User-selected AI connections now have verified-email/consent save/test gates, encrypted
owner-scoped credentials, no secret read API, denied direct browser access, fixed-prompt
bounded probes, sanitized provider failures and atomic cross-replica probe limits.
Unique configuration IDs reject stale success after concurrent edits/deletion/reconnection.
HTTP transports follow only operator-approved endpoints and refuse redirects. No arbitrary
browser-supplied URL, headers, prompt, uid or tools are accepted. This does not implement
mentor retrieval/grading or authorize AI-driven actions. Real provider/cloud verification
and production master-key rotation/backups remain unverified. See M02_AI_CONNECTIONS_CHECKS.

ADR-008 also requires the future timed Part B writing phase to deny AI usage server-side,
including connection-test endpoints, based on trusted attempt state. Hiding a button or a
normal browser cannot prove locked-client/no-internet conditions. No Part B attempt is
implemented yet; the reference page describes the source requirements without claiming
that enforcement or a live rubric grader. Source-embedded examiner prompts remain data.

## Actual M02 roadmap boundary

Owners derive exclusively from revocation-checked tokens. Strict schemas reject owner,
role and earned-score fields. Transactional revisions/idempotency prevent stale edits
and duplicate side effects; completion/history are retained. Proposal approval atomically
checks owner, base revision and expiry. Bounds cover dates, tasks, payloads, saved records
and plan count. Account-bound browser requests discard late old-account data and 401s.

AI advice requires plan consent and verified email, approved endpoints and encrypted
owner credentials. Input minimizes context; strict output allows selected course IDs
and bounded explanation. The server alone schedules and enforces source coverage and
prerequisites. Quota reservation precedes egress; failures retain charges and successful
UUID retries reuse advice. Changed connections reject stale replies. Synthetic protocol,
privacy, quota and injection cases do not prove a real vendor account or cloud IAM.
No assessed mastery or Part B locked-exam enforcement exists before M05.

## Actual M03 evidence and optional-memory boundary

Memory APIs derive owners from revoked-token-checked identity and reject client grades,
mastery/roles/source changes. Public mutations are optional personal correction/deletion,
title correction and bounded creation. Trusted internal graded/advice adapters bind exact
owner/map/version/topic; no student ingest route exists. Policy activation requires verified
curriculum:publish, immutable version and optimistic pointer with atomic audit. Missing
required evidence or unapproved policy cannot award mastery. Related links may cycle;
prerequisites cannot, including concurrent edits fenced transactionally at the parent.

Deletion clears optional fields and AI advice without rewriting graded history. Late advice
requires the original memory revision and cannot resurrect cleared text. Query/export
responses are owner-scoped/no-store; private caches and old-account response guards remain.
Graph SVG escapes XML/control characters; JSON exports disclose private confidence and
subtopics in the UI and exclude optional notes/session copies. Client database rules deny
all direct access. No actual M04 provider/M05 grading/M11 full-account erasure is implied.

## M04 mentor source under verification

Strict protected sessions derive owner only from revoked-token identity. Prompt/stage/model/
endpoint/score fields are not client-settable. Explicit consent covers each private context
namespace; selected source/version/topic and optional roadmap are owner checked. Public
stage-five content never contains stored key fields; free-form checkpoint title/body/
summary/diagram are replaced server-side. Submitted formative answers release feedback
without creating assessed mastery. Guided source-outline order requires trusted prior
mastery; flexible access does not waive grade policy.

Transactional owner/global reservations and leases bound egress; corrupt quotas fail closed.
UUID retries bind canonical content, session, prompt version, consent/context/model fences
and a 24-hour cache deadline. Late replies after deletion/consent/memory/preferences/model
changes cannot publish. Corrected included personal context clears derived conversations.
No AI-selected database query, authorization, tool, file or system access exists. Only
supplied outline source IDs and bounded typed diagrams pass validation. React-only text/
code/table/math/SVG rendering excludes raw HTML, links, embeds and script execution.
Live-model/terms/usage quality and all release gates remain unverified until recorded.


## M05 versioned publication boundary

Revocation-checked identity and verified assessment:publish protect all publishing and
publisher metadata operations; curriculum-only or generic operations capabilities do not
qualify. Strict scoped inputs reject owner/reviewer/score fields. Exact curriculum/topic
and rubric references are checked; all version, stem-claim, UUID/content-binding and audit
writes are atomic. Question keys/explanations are stored separately and never returned,
including to publishers. Shared published-bank metadata is available to authenticated users
without private question previews. Client rules deny all new records. Corrupt or missing
private content fails closed. See M05_PUBLICATION_CHECKS for actual two-user/role, rules,
replay and independent-replica verification. Attempt/Part B/mastery security is not yet
implemented by this publication module; no paid provider or deployment gate was waived.


## M05 owner attempt boundary

Practice issuance/mutations derive uid only from revocation-checked identity; creation is
email-verified. Even assessment publishers have no private attempt override. Issued public
paper, separate keys and final results are pinned/bound to the owner. Active DTOs never
contain review keys; deadline/manual submission is transactional and immutable, with no
client clock/score/deadline/seed fields. UUID/revision conflicts, limits and history cursors
are owner-scoped. Late save rejection occurs after expiry commits. Corrupt snapshots or
quotas fail closed. Client rules deny all attempt/key/result/event/replay records.
Results remain practice-only, subjective-pending and mastery-ineligible. Full checkpoint,
Part B AI denial and production readiness retain their later gates. See M05_ATTEMPT_CHECKS.


Checkpoint core is internal validation/calculation, with no grade-setting API or storage
write. Requirement preparation checks verified curriculum:publish; a schema or reviewed
flag alone is not approval. It revalidates pinned private material, exact response/version
bindings, bounded criterion levels and exact quotes. Quote alignment is not semantic
rating-quality proof. Authorized evaluator persistence, approval audit, owner issuance and
transactional M03 receipts remain required integration gates. See CHECKPOINT_GRADING.md.


Approved checkpoint publication derives authority from verified curriculum:publish in both service and repository. Immutable definition/UUID binding/content-free audit commit atomically; retries preserve original approval. Safe shared metadata omits question references and private content; protected inspection exposes requirement references only. Stored integrity and direct-client denial are tested. See CHECKPOINT_PUBLICATION.md. Student issuance/assessment receipts still require separate trusted integration.


Owner checkpoint issuance loads only approved definitions and verifies owned M03 map/source/topic/prerequisite context; publishers have no private override. Students cannot set requirement/timer/grade fields. Private material is separate; state/material/submission integrity binds owner, pinned paper and responses. Server deadlines/revisions/UUIDs converge to one immutable objective result, with no active keys, practical grade or memory write. Direct-client denial and real Firebase race/ownership tests are in M05_CHECKPOINT_SESSION_CHECKS.


## M05 evaluation and writing boundaries

ASSESSMENT_EVALUATION and NSCT_PROMPT_EXAMS supersede earlier pending-M05 statements.
Trusted submitted snapshots, consent, bounded selected-provider jobs and configuration
fences produce labelled rubric observations; code computes marks. Immutable final
checkpoint results and M03 receipts/topic/history/graph writes are atomic. Explicit
checkpoint gate provenance prevents stricter rubric/threshold failures being treated as
mastery by a more permissive numeric policy. Objective scoring never calls AI.

One transactional private owner gate fences writing issuance against outbound AI leases
across probes, mentor, roadmaps, grading and drafting. Candidate deadlines cannot be
reset. Sampling is a private server draw, not a candidate-predictable identifier hash.
Separate verified assessment:grade reviewers can inspect specified submitted assessment
material through audited routes and cannot review themselves; personal notes/credentials/
unrelated records remain outside that scope. Generic support/operations grants do not
authorize these routes. Required moderation preserves original writing and both AI runs.

Question reports bind issued owner/version IDs and never rewrite prior grades. Diagnostic
preferences are backend-derived and preserved across editable preference replacement.
All new collections retain denied direct client reads/writes and safe no-content logging.
Local test evidence is M05_FINAL_ENGINE_CHECKS; live quality/human calibration, cloud IAM,
account erasure/retention and locked-examination certification remain external gates.


## Actual M06 revision boundary

The protected API derives owner uid exclusively from verified identity. Strict material/
review/settings schemas reject owner/origin/schedule/score/mastery assignment. Revision
ratings are explicitly self-reported practice and have no M03 evidence or mastery adapter.
Transactions fence UUID content, resource/settings revisions, active count and retained
operation limits; concurrent reviews cannot duplicate history. Receipts/history omit
note/card text, so deleting current material does not leave text snapshots. All direct
client database access remains denied. UI renders plain text and exports text files.

Reminder consent defaults off. A transactional civil-date key plus20 elapsed hours
prevents duplicates across races and timezone changes. Notifications contain due counts,
not material text. No worker/background/email/push delivery or new provider egress exists.
Runtime policies/retention/bounds and unimplemented lifecycle gates: REVISION_CENTER.md.


## Actual M06 mistake-import and retry boundary

Static source adapters use existing validated owner attempt/checkpoint services and
exact curriculum membership/version. Active-before-deadline sources and foreign sources
fail before any key disclosure; elapsed source deadlines use existing authoritative
finalization. Client input cannot supply question snapshots, correct options, scores or
owner identity. Original objective outcomes are validated against saved selections/keys.

Notebook provenance is immutable/digested; only note/bookmark fields are editable under
revision/UUID fences. Dedicated retry records omit correct options/explanations while
active; submitted exact-set results are immutable and practiceOnly, with no M03 writer.
Transactions coordinate dedup/quota/active slot/cancel/submit/revision/statistics. Direct
client notebook/retry/receipt/counter reads/writes remain denied. Data corruption fails
closed; private text is absent from receipts/errors/logs. MISTAKE_NOTEBOOK defines limits
and explains that original answers may already be known: this is recall practice, not
locked/unseen examination certification. Existing assessment-report review remains
available for questionable original keys; the notebook cannot silently revise them.


M06 generated-material update (2026-12-19): GENERATED_REVISION_MATERIALS.md describes the implemented saved-source card/summary workflow,
selected-provider consent/quotas/Part B fence, strict bounded output, private retained
drafts and atomic owner review into new AI-assisted materials. Source revisions, origin
and server provider/model/prompt provenance are preserved; no scores or M03 evidence
are written. Deleting a material does not erase retained drafts/job output. Direct
curriculum/assessment/mentor/file generation sources and full lifecycle erasure remain
pending. This supersedes earlier statements that all generation is unimplemented.


REVISION_SOURCE_INTEGRATION covers fixed owner-scoped mentor and written feedback readers, the existing revision transaction for copied notes, and objective-only rapid-fire attempt assembly with server-side keys.


Placement local acceptance passed 743 unique application cases. PLACEMENT_PREPARATION
describes the versioned bank, private interview drafts and submitted responses, and
consented AI coaching through the shared provider job boundary. Read M06_PLACEMENT_CHECKS
for the recorded results. Current GitHub metadata remains authoritative for publication.


PERSONAL_PERFORMANCE documents the M06 owner analytics projection, source bounds, date windows and tested formulas. It reuses retained study, roadmap, assessment and revision records and returns aggregate metrics without response content or keys.

Study schedule checks resolve the token owner before reading the private schedule
and selected roadmap in one Firestore transaction. The client cannot send a computed
notice, a delivery timestamp, another owner ID or a roadmap payload. The server computes
eligibility, enforces opt-in and rate limits, and invalidates canceled schedules.

Local library traffic is owner-authenticated. Email verification gates reservations
and uploads. Direct Firestore and Storage access remains closed. An external local
ClamAV process must return a clean response to a bounded scan before storage. Test
sockets are selected only in the test environment. Missing scans, invalid metadata,
changed bytes, expired leases and uncertain deletions fail closed. This local
pilot exposes local Storage through the owner API. External AI requires separate
consent to a bounded line range and study purpose. See DIGITAL_LIBRARY for the
shared Part B gate, exact quotation checks and one-time response handling.

Optional image inspection requires a private local socket, an explicitly allowed
type and a clean scan before decoding in a one-use process. See IMAGE_INSPECTION
for runtime isolation checks, storage policy and restrictions. The API rejects
image requests to the text assistance endpoint.

## Local media boundary

Never issue public object URLs. Each range requires a verified owner, active
format, current revision, server-pinned generation and matching block digests.
Recheck after reading. A compromised or unavailable local decoder cannot
grant access to storage. See [media inspection](MEDIA_INSPECTION.md).

## Recognition consent

Scanned PDF validation inspects page structure without running OCR. Only
verified owners can request local recognition. Scope each request to a
revision, charge download and processing limits, then recheck availability
and generation. Keep recognized text transient. Require renewed consent to
reprocess a draft for a provider request. Match the digest over both text
and locations, check quoted substrings and attach server-derived locations.
The worker can misread its source. A quote match cannot validate accuracy.

# Timed practice attempts — local backend implementation

M05 now issues owner-bound, immutable-paper practice attempts from reviewed bank versions.
This module supports generic mixed-format practice and NSCT Part A-only practice. It is
not the complete mock/checkpoint/Part B system or an exam UI. Practice never grants mastery.

## Implemented API

All routes are under /api/v1, require a revocation-checked Firebase token, no-store and
the existing atomic per-owner API rate limit. Creation additionally requires verified
email. Publisher/operations capabilities grant no access to another student's attempts.

| Operation | Input and behavior |
|---|---|
| POST /assessment-attempts | Idempotency-Key UUID becomes the owner-scoped attempt ID; choose a published bank version and practice policy |
| GET /assessment-attempts | Own metadata-only history; limit 1–20/default 10 and owner-bound cursor; document-ID order with timestamps |
| GET /assessment-attempts/:id | Own paper, saved answers/flags and serverTime; result null until submission |
| PUT /assessment-attempts/:id/responses | UUID, expectedRevision and answer/flag patches; version conflicts require reload |
| POST /assessment-attempts/:id/submit | UUID, expectedRevision and optional final answer/flag patches before deadline |

Generic practice accepts 1–70 questions, 1–180 minutes and 0–10000 basis-point wrong-answer
penalty. These are practice preferences, not trusted checkpoint requirements. NSCT Part A
practice accepts 50–70 questions/programme and fixes 7200 seconds, equal marks and no
negative marking. It uses only the exact active NSCT curriculum and disclosed reviewed
practice rounding/complete course and joint cognitive/GA coverage. Part B is explicitly
not included. Unsupported/insufficient bank coverage fails rather than dropping targets.
Legacy weighted 100-question mocks remain later M05 work, not this generic mode.

Responses reference issued question IDs and either selected option IDs or written text
(max 6000 characters). Multi-select uses exact-set comparison. Subjective responses remain
pending review, including blanks; no practical grading is fabricated. Input rejects owner,
clock, deadline, seed, score and key fields. Flags and selections must be unique, belong
to issued questions and match their response kind. Written evidence is stored exactly.
The existing 64 KiB request limit remains; large response sets can be patched in batches.

## Timing, retries and concurrency

A private random seed determines question/option order. Public question/rubric versions,
private reviewed objective keys and policy are copied at issuance. Source edits/new versions
or even unavailable publication records cannot rewrite an issued attempt. Exact creation
UUID replay returns 200 without rebuilding, restarting the clock or consuming quota;
first issuance returns 201. Changed creation settings under the same UUID conflict 409.

The backend sets startedAt/deadlineAt. A reload never resets them. At or after deadline,
valid reads/history and mutations materialize submission using only previously accepted
answers; submittedAt remains the deadline even if read much later. Late save returns 409
AFTER deadline finalization commits. Late manual submit cannot add answers or extend time.
Manual submission may atomically save final edits if the revision/deadline still permits.

Expiry is logically server-authoritative and materialized on interaction. No background
scheduler or paid resource was activated; an offline untouched record is not proactively
rewritten. It cannot accept late answers when accessed again. The future countdown UI can
use serverTime/deadline and request the attempt at zero. No client-clock claim is trusted.

Mutations bind UUID to action/content and use optimistic revisions. Replay returns current
state without rewinding newer responses. Separate processes use database transactions,
not a process mutex, to converge manual/expiry races to one immutable result/event. A lost
creation lookup followed by observing the winner's active pointer is handled as a replay.
No result/key is released until that transaction commits authoritative submitted status.

## Results and storage boundaries

Objective marks are computed on the API with integer ten-thousandths of a mark. Generic
negative scores remain signed; no undocumented score floor/pass mark is invented. Results
include correct/incorrect/unanswered totals, course/topic aggregates, elapsed server time,
and post-submit keys/explanations. Subjective marks remain null/pending. Overall pass is
null and masteryAwarded is false. No M03 trusted evidence, unlock or Part B result is created.

| Owner-scoped storage below users/{uid} | Role |
|---|---|
| assessmentAttempts/{id} | Public-to-owner paper/state and private integrity/create hashes; server mutations only |
| assessmentAttemptKeys/{id} | Separate seed and published or generated key snapshot; never directly returned |
| assessmentAttemptResults/{id} | Immutable backend result and submission binding; owner review DTO only after submission |
| assessmentAttempts/{id}/operations/{uuid} | Action/content replay binding; no response text |
| assessmentAttempts/{id}/events/{revision} | Lifecycle action/revision/logical time only; no answers/prompts/keys |
| private/practiceRotation | At most 5,000 normalized problem digests across fresh attempts, bound to owner and quota. The array is exempted from indexing in source. |
| private/assessmentAttemptQuota | At most one active attempt and 100 saved attempts, including completed history |

A maximum 1000 saved changes bounds each attempt; final submission remains available.
Issue public paper is capped 450000 UTF-8 JSON bytes, private snapshot 300000, saved state
800000 and result 500000. Oversize operations fail without partial writes/quota consumption.
All direct Firestore access is denied, even to owners/publishers. Private digests, seed,
reviewer identities and replay bindings never enter API DTOs. No student content is logged.
Source index exemptions are not deployed cloud indexes. Snapshot/quota/integrity corruption
fails closed. No version deletion, score setter, impersonation or code execution API exists.

Tests and exact limitations: test-reports/M05_ATTEMPT_CHECKS.md. Remaining full scope:
M05_IMPLEMENTATION_PLAN.md. API keys/live model tests remain deferred under owner ADR-010.

Fresh attempts enter through /practice-sets. Their source, priorities and
selection are immutable with the issued paper. All fresh modes share one
transactional reservation history. Reviewed bank replays are separate.
See FRESH_PRACTICE.md for boundaries and duration.

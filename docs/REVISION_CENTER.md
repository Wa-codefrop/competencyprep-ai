# Revision center — first M06 implementation checkpoint

Scope: brief §13 manual revision materials and §18 opt-in in-app revision reminders.
M06 remains In Progress: generated cards/summaries, trusted assessment-mistake imports,
reattempts, weak-topic recommendations, rapid-fire practice, placement and personal
analytics remain in M06_IMPLEMENTATION_PLAN. ADR-011 authorizes M06 while M04/M05 live
and genuine human calibration/release closure stay deferred. No deployment or tag.

## Actual behavior

/revision provides a daily queue, material editor/library and revision reminders. Owners
can create their own flashcards, study notes and personal misconception/mistake entries;
organize by subject/folder strings; bookmark, search, edit, export plain text and delete.
All entries are labelled student-authored. A personal mistake is an annotation, not a
backend assessment grade or an imported incorrect-answer record. No generated item is
fabricated. Plain text preserves code indentation; React renders it without raw HTML.

Only flashcards have a schedule. A new card is due on its creation civil date in the
owner's revision timezone (default UTC). After revealing the answer, the owner reports
Again/Hard/Good/Easy. This never grants a grade, changes M03 evidence, counts as a trusted
revision assessment or unlocks mastery. Relevant API modules are revision/policy,
repository, service, routes and openapi; shared contracts are contracts/src/revision.ts.

## Versioned self-review policy

self-review-v1 has the suggested intervals1,3,7,14,30 days. completedSteps begins0.
Good uses the interval at completedSteps (capped at index4), then advances one step.
Easy uses the next index (capped4), then advances. Hard moves back one index (floor0)
and retains that step. Again resets step0 and schedules one day later. A run of Good
therefore gives1,3,7,14,30,30 days. A first Easy schedules3 days, not a different score.

Dates use the server clock converted to the owner's timezone, followed by civil-day
addition. They are not elapsed24-hour increments; leap/DST/year boundaries preserve the
intended local date. Overdue cards schedule from the actual review day without awarding
skipped completions. Early reviews and a second review on the same local date fail409;
time rollback cannot duplicate a completion. Changing timezone reinterprets due dates
but does not rewrite stored dates, prior ratings or the timezone recorded in history.
Supported scheduling dates:2000-01-01 through2100-11-30, allowing the30-day horizon.

## Storage, ownership and concurrency

All application reads/writes go through the revocation-checked protected API. Owner uid
comes from verified identity. Collections below users/{encodedUid}:

| Path | Actual contents and bound |
|---|---|
| studyMaterials/{UUID} | Current private text, kind, subject/folder/bookmark, origin, revision/timestamps and optional schedule;300 active entries |
| private/revisionWorkspace | Atomic count, operation count, settings revision/timezone/consent, last reminder timestamp and30 retained reminder IDs |
| revisionOperations/{UUID} | Input digest and content-free immutable acknowledgement/settings/review metadata;20,000 retained successful operations/account |
| revisionHistory/{UUID} | Immutable self-reported rating/date/timezone/policy/due-date/material revision; max1,000 reviews/card; no note/card text |
| revisionNotifications/{UUID} | Due-date/count/timezone/read timestamp; latest30 retained; no study text |

Requests reject unknown fields, forged owner/origin/schedule/score/mastery, invalid
identifiers and unsupported timezones. Each title≤200, body≤8,000 UTF-16 units and
subject/folder≤120. The normal64KiB JSON body limit applies. IDs are normalized UUIDs
for these new resources; existing M03 identifiers/hashes are unchanged. Canonical
map-order digests bind operation type/resource/revision/content; request UUID reuse
with different content fails409. Global per-owner rate limits still apply.

Create/update/delete/review/settings writes use transactions, owner-wide control and
UUID receipts. Stale edits/reviews fail409; retrying the same successful UUID returns
the original acknowledgement without duplicate mutation/history/quota. Material
mutations return id/revision, not a private text snapshot. Read the current record via
GET after an acknowledgement. Retrying an old creation after deletion acknowledges
that old operation but cannot resurrect the deleted record. Kinds cannot be changed by
editing. Edits preserve schedule/history; delete removes current text and releases the
active-entry slot, while content-free history/receipts remain. Text is never copied into
receipts or logs. Account-wide erasure/cloud retention remains a later lifecycle gate.

List/search reads at most301 documents to enforce the300 bound, then applies supported
owner filters and30-item UUID cursor pages. This deliberate small-workspace ceiling
avoids an unbounded collection scan or external search dependency. Queue reports the
full bounded due count and earliest50 cards; UI reveals one at a time. History exposes
30-entry UUID cursor pages in record-ID order, not chronology. Deleting a card does not
rewrite previous review records. Capacity/operation exhaustion fails explicitly429;
do not delete history to pretend a quota reset occurred. Larger-scale migration needs
separate measured design and evidence; this is not a realistic-volume performance claim.

## In-app reminders

Consent defaults off and is independent of marketing. PUT /me/revision-settings uses
an expected revision/UUID and validated timezone. POST /revision-reminders with an empty
object checks due cards on demand; the UI has a Check due reminders button. No worker,
email, push, background delivery or other reminder category is enabled by this step.

Inside one transaction, the service reads settings, original reminder state and bounded
cards. A deterministic civil-date identifier prevents duplicate reminders under races.
At least20 elapsed hours must also pass since the last reminder, including travel or
timezone changes. Disabled/no-due/already-created/frequency-limited checks write nothing.
The newest30 notifications are retained; an owner-only PATCH with read:true marks a
notification read idempotently. Read state/creation timestamps are server controlled.
Reminders describe the count when created; reviewing cards does not rewrite that snapshot.

## Runtime API

Runtime /api/v1/openapi.json contains these routes. Material/settings/review mutations
require UUID Idempotency-Key; all resource mutations require expectedRevision except
notification read (idempotent) and on-demand reminder creation (deterministic dedup).

| Route | Purpose |
|---|---|
| GET/POST /study-materials | List/filter/page or create own materials |
| GET/PATCH/DELETE /study-materials/{id} | Own current content, fenced replace/delete |
| GET /revision | Due-date queue using server clock and owner timezone |
| POST /revision/{id}/review | Due flashcard self-report; content-free acknowledgement + review |
| GET /revision-history | Own immutable practice records, optional UUID cursor |
| GET/PUT /me/revision-settings | Own timezone and reminder consent |
| POST /revision-reminders | Empty body; on-demand bounded reminder materialization |
| GET /notifications | Latest30 own revision reminders |
| PATCH /notifications/{id} | Body read:true; immutable first read timestamp |

Evidence belongs in M06_REVISION_CHECKS and the M06 milestone report. Synthetic backend/
browser tests never become live model, human calibration, screen-reader, cloud or
performance evidence. New M06 functionality does not close M04/M05 gates.


M06 generated-material update (2026-12-19): GENERATED_REVISION_MATERIALS.md describes the implemented saved-source card/summary workflow,
selected-provider consent/quotas/Part B fence, strict bounded output, private retained
drafts and atomic owner review into new AI-assisted materials. Source revisions, origin
and server provider/model/prompt provenance are preserved; no scores or M03 evidence
are written. Deleting a material does not erase retained drafts/job output. Direct
curriculum/assessment/mentor/file generation sources and full lifecycle erasure remain
pending. This supersedes earlier statements that all generation is unimplemented.


REVISION_SOURCE_INTEGRATION describes saved written feedback notes, formative imports and exam rapid-fire.

The Reminders tab also offers optional study and exam schedules.
See STUDY_REMINDERS for the separate preferences, limits and retention.

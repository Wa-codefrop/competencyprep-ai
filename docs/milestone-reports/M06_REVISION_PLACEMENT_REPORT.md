# M06 revision, placement and personal analytics

## Development integration

The objective is to turn saved learning evidence into private revision, interview
practice and an understandable account of progress. The branch is
milestone/06-revision-placement in [CompetencyPrep AI](https://github.com/Wa-codefrop/competencyprep-ai).
[PR18](https://github.com/Wa-codefrop/competencyprep-ai/pull/18) targets develop.
The individual sections below are historical checkpoints.

| Delivered workflow | Code and storage | Evidence |
| --- | --- | --- |
| Recall, notes, folders, adaptive reviews and due-card reminders | apps/api/src/revision, private materials, review history and revisionWorkspace | M06_REVISION_CHECKS |
| Objective and formative notebook imports, saved retries, rubric notes and rapid-fire | revision source adapters and assessments, immutable original evidence | M06_MISTAKE_NOTEBOOK_CHECKS and M06_REVISION_SOURCE_CHECKS |
| Reviewed generated cards and summaries | revision generation service, drafts and accepted copies | M06_GENERATION_CHECKS |
| Placement portal, text interviews and structured feedback | apps/api/src/placement, private sessions and shared AI job policy | M06_PLACEMENT_CHECKS |
| Study, progress, readiness and assessment history | apps/api/src/analytics, read-only GET /personal-performance | M06_ANALYTICS_CHECKS |
| Category preferences, scheduled events, deduplicated notices and active plan checks | apps/api/src/reminders, private studyReminders and /study-reminders routes | M06_REMINDER_CHECKS |

Each report lives in docs/test-reports. Shared schemas live in packages/contracts/src.
Corresponding browser pages live in apps/web/src/pages. The integration modifies
the API registry, Firebase dependencies, OpenAPI, navigation and routing, test
configuration, security and schema docs, requirements register and project state.
The PR Files changed view lists individual additions and edits.

The personal analytics checkpoint da912d1 on PR18 matches remote tree
895e787edf007c7c8d90dd7c84514643d08fd9a0. Push CI 50877176418 and PR CI
50877183487 passed at that commit. The PR job ran 730 backend cases and 22
Chromium journeys plus 17 offline calibration tests. The 437 unit tests are
also part of the backend run.

The dashboard fixes include local-midnight study dates, keyboard access to scrollable
tables and scoped evaluation reads. Schedule checks resolve the requesting owner and
plan in a transaction. Explicit preferences and daily limits apply. Study logs,
practice feedback and analytics cannot grant assessed mastery. Read STUDY_REMINDERS
and PERSONAL_PERFORMANCE for exact policies, retention and remaining limitations.

The latest verified release is M03. No M06 completion tag exists. M04/M05 external
provider verification and genuine human calibration remain deferred. M06 AI content
has synthetic verification only. No paid resource was activated. Future costs include
Firestore transactions and bounded history reads, plus optional selected-provider
usage. No background delivery, push or email is active. Storage quota warnings
depend on actual usage in M07. ADR-013 authorizes development from verified develop
after protected integration. M07 is the private digital library.

M06 local regression covered 733 passing backend tests and 23 passing Chromium
journeys (756 distinct application cases across the full and focused runs). The separate offline calibration suite passed 17 cases.
The new study check verifies opt-in, event creation, persistence across reload,
duplicate prevention, acknowledgment and removal. Mobile dark-mode layout and axe
passed. The new analytics journey also passed after the date and keyboard fixes.

Local development verification passed. The final reminder commit needs exact new-head CI and protected integration.

## Historical milestone evidence

# M06 revision, placement and personal analytics — first checkpoint

Date:2026-12-10. Status: In Progress. ADR-011 permits M06 development while M04/M05
live/human calibration and release closure remain deferred. Main/tags remain M03.

REVISION_CENTER describes actual private student-authored flashcard/note/personal-mistake
CRUD/organization/search/export, daily queue, versioned self-reported scheduling/history
and opt-in on-demand in-app reminders. No self-rating awards assessed mastery. Material
operations use strict owner/revision/UUID/quota transactions and content-free receipts.

M06_REVISION_CHECKS records687 unique passing app cases:669 backend and18 browser
journeys (including both final M06 reruns). Global lines98.97%/branches96.42%; revision
policy100%, repository98.14%, service95% branches. Build/type/lint/format/strict test
typing/foundation/guards/artifacts/secrets and high-severity audit pass.17 existing
offline calibration-tool cases also pass.14 moderate tooling advisories and known
bundle/compiler warnings remain; no dependency change. The note dropdown test locator
was corrected; final persistence/export/edit/delete/isolation and recall/reminder/
keyboard/mobile/dark/axe journeys pass. No app/package edits during Chromium QA.
No completed milestone, live-model quality, cloud or performance claim is made.

M06_IMPLEMENTATION_PLAN preserves generated materials, trusted incorrect-answer history/
reattempts, weak-topic/rapid-fire/summary work, placement bank/mock feedback and personal
analytics. Other reminder kinds/background/email/push remain pending integrations.
New current head/required CI/protected PR integration must be verified externally.
No dependency change, key request, live provider call, paid activation, student execution,
public deployment, main promotion, completion tag or M07 progression.


Second checkpoint locally accepted: MISTAKE_NOTEBOOK and M06_MISTAKE_NOTEBOOK_CHECKS
map owned objective imports, immutable source provenance, personal notes and separate
saved/cancellable retries/priorities.710 app cases pass (691 backend+19 browser);17
offline calibration cases remain separate. Global lines99%/branches96.56%; new business/
source/public contract modules100% branches, repository98.59%. Build/type/lint/format/
strict test typing/foundation/guards/secrets/high audit pass, with14 existing moderate
tooling advisories and no dependencies. Final browser rerun verifies the textarea-role
fix and stale draft safety; no app/package edits during Chromium QA. Exact current head/
required push+PR CI must be verified on existing draft PR18. Original assessment/M03
evidence stays immutable; broader generated/formative/written/placement/analytics scope
and M06 release closure remain open. No partial completion tag or deployment.


2026-12-19: saved-source generated flashcards/topic summaries are locally accepted under
M06 (GENERATED_REVISION_MATERIALS; M06_GENERATION_CHECKS). Explicit selected-provider
consent and minimized context reuse shared AI jobs/quotas/Part B egress fencing. Private
retained drafts require selected owner review into new AI-assisted materials, with source
revision/provider/model/prompt provenance and transactional duplicate/quota/stale fences.
Original sources, scores and M03 evidence are unchanged. Deletion/cache retention is
explained before consent. No direct curriculum/assessment/mentor/file generation source
selection or live quality claim.726 app cases pass (706 backend across39 files+20 browser),
plus17 separate offline-calibration cases. Global branches96.57%, new generation service/
routes/contracts100%, combined revision repository97.59%. Build/type/lint/format/strict
typing/foundation/guards/secrets/high audit pass;14 moderate tooling advisories remain.
Full new browser workflow/mobile/dark/axe/safe text/export and all regressions pass; screenshot
was visually inspected; no app/package source changed during browser QA. No dependencies.

Earlier notebook checkpoint5acb1a4 exact remotetreef6cdcf5 and CI48411120535/48411131108
are verified. Existing draft PR18 now resolves under owner-renamed Wa-codefrop/competencyprep-ai;
old origin redirects. Main36cf96c contains an external owner README-only PR19 above the
M03 code; it was preserved. Develop39da9cf remains the verified M06 base. Review/publish
this checkpoint to PR18 and verify exact new-head tree/required push+PR CI externally.
M06 remains In Progress for formative/written/rapid-fire/placement/analytics/other reminders
and release gates. M04/M05 real-provider/human calibration stay deferred under ADR-010/011;
no key request, paid/live call, deployment, main promotion, partial completion tag or M07.


The revision source checkpoint adds mentor formative imports, saved written feedback
notes and topic-focused rapid-fire. See REVISION_SOURCE_INTEGRATION and
M06_REVISION_SOURCE_CHECKS. The generation checkpoint cf7bf4c passed both push and PR CI.
ADR-012 records autonomous continuation through milestones with verification gates.
Placement interviews, personal analytics and remaining reminders stay in M06 scope.


Placement local acceptance passed 743 unique application cases. PLACEMENT_PREPARATION
describes the versioned bank, private interview drafts and submitted responses, and
consented AI coaching through the shared provider job boundary. Read M06_PLACEMENT_CHECKS
for the recorded results. Current GitHub metadata remains authoritative for publication.

## Personal analytics

Placement checkpoint 3c90139 passed push 50514005601 and PR 50514010979 on the
exact remote tree f3ac78ae690a938d72d292070c38232388f8b57f. The personal performance
dashboard now uses owner-scoped data, map-local study dates and revision-local due
counts. See PERSONAL_PERFORMANCE and M06_ANALYTICS_CHECKS. ADR-013 records the
owner's authorization to continue development across milestones. Keep M04/M05
live and independent human evidence open.

## Protected development integration

PR18 merged into protected develop at 1cb78464a81bc6c108dfe033ed150e4f744809d0.
The merge parents were 39da9cf and cd6acb0. The published head and merge match
tree d37e62260d9c5cac4f82c6d7f33138e721ec81f4. Push CI 50879069765, required
PR CI 50879079038 and develop CI 50880593696 passed. The PR verified 733 backend
cases, 23 Chromium journeys and 17 separate offline calibration cases in one run.
The implementation is integrated. M04 live evaluation, M05 human and live calibration
and release closure through M06 remain open. No release or completion tag was issued.
ADR-013 allows M07 development from this verified integration.

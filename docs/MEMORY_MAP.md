# Development memory map

Legend: DOC = implemented planning artifact only; PENDING = no runtime implementation;
BLOCKED = mandatory external proof unavailable. LOCAL = implemented and tested locally; future cloud gates remain.

```mermaid
flowchart TB
  Brief[DOC: preserved brief + 207 requirement mappings] --> M0[COMPLETE M00: architecture and contracts]
  M0 --> FE[COMPLETE M01: React UI / Auth / route guard]
  FE --> Auth[LOCAL M01: Firebase identity verification]
  Auth --> Policy[LOCAL M01: API ownership + capabilities]
  Policy --> Data[LOCAL profiles, curriculum, preferences and trusted evidence]
  Policy --> Roadmap[COMPLETE M02: source curricula / preferences / roadmaps]
  Roadmap --> Graph[COMPLETE M03: evidence memory / graph / accessible list]
  Data --> Context[IN PROGRESS M04: private context / consent / quota / mentor]
  Context --> Gemini[LOCAL connections, roadmap advice, mentor/private cache; PENDING real-model evaluation]
  Graph --> Grade[IN PROGRESS M05: LOCAL implementation merged / full CI passed / offline calibration tool; actual pilot pending]
  Grade --> Fresh[LOCAL fresh Part A mocks / ten-question drills / optional AI planning / worked review]
  Grade --> Revision[IN PROGRESS M06: LOCAL private revision accepted / LOCAL objective mistakes and generated materials accepted / LOCAL placement and analytics / LOCAL study reminders; ADR-013]
  Policy --> Files[IN PROGRESS M07: private uploads, bounded playback, consented OCR and timed speech drafts]
  Files --> Worker[PENDING M08: queue / supervisor / restricted converter]
  Policy --> Events[PENDING M09: consented traffic / daily aggregates]
  Events --> Leads[PENDING: scoped lead management + consent]
  M0 --> Cloud[PENDING M11: Hosting / Cloud Run / Secrets / monitoring]
  M0 --> Source[DOC: legacy 149 topics preserved; active NSCT framework + full course import]
  M0 --> RepoPolicy[DOC: protected branches and required CI verified]
  M0 --> Remote[DOC: foundation published; CI passed; M00 tag and protected merges verified]
  Worker --> Risk[OPEN RISK: egress, native licenses and quality]
  Data --> Restore[PENDING: retention / backup / restoration proof]
```

Implemented local modules: M01 auth/account and M02 source curricula, optional preferences,
provider/model connections and persisted deterministic/manual/AI/hybrid/template roadmaps.
ROADMAP_ENGINE.md and M02_ROADMAP_ENGINE_CHECKS.md map actual behavior and current gates.
M00/M01 exact-head CI/protected merges/remote tags are verified in machine evidence.
M02 local acceptance passes 193 cases; exact main CI/protected merges/remote tag verified.
M03 passed 230 functional cases and protected release/tag gates; read MEMORY_MAP_ENGINE,
M03_MEMORY_CHECKS and .project/verified-milestones.json.

ADR-008/SRC-10 is the active NSCT pattern; all 40 courses/163 CLOs/778 segments are
imported. Historical 149-topic/53-day data remains separately selectable. Checklist study
completion does not award mastery. M03 evidence graph is complete; M04 live mentor
verification remains deferred. M05 diagnostic/exam/grading implementation has passed
local and remote CI; live semantic/human calibration and later cloud proof remain pending.
No deployment claim.


2026-12-07: remaining local M05 workflows accepted across665 unique cases. See
ASSESSMENT_EVALUATION, NSCT_PROMPT_EXAMS and M05_FINAL_ENGINE_CHECKS. No M05 completion
tag or M06 start while required source/live closure proof remains unexecuted.

Offline calibration preparation: ASSESSMENT_CALIBRATION and M05_CALIBRATION_TOOL_CHECKS
map the anonymous score calculator and17 synthetic regressions. PR16/develop48c2bf7 and
CI47881634695 are verified; current GitHub refs/checks describe the later tool integration.
Arithmetic reports never authenticate human scorers, live requests or release readiness.


2026-12-10 owner-approved ADR-011 starts M06 from verified PR17/develop39da9cf and
CI47898177760. REVISION_CENTER maps actual manual materials/civil-date practice/reminder
modules; M06_REVISION_CHECKS maps acceptance. The earlier no-M06-start notes are historical
and superseded only by ADR-011. M04/M05 external sign-off and release tags stay open.

First M06 revision local acceptance:687 app cases (669 backend+18 browser);17 separate
offline calibration cases retained. Source/endpoint/coverage evidence:M06_REVISION_CHECKS.
Current GitHub refs/checks are authoritative for this checkpoint publication.

Objective-mistake source adapters/notebook/retries/priorities passed710 app cases on
PR18. MISTAKE_NOTEBOOK/M06_MISTAKE_NOTEBOOK_CHECKS map actual scope and results; original
assessment/M03 evidence is unchanged. Formative/written/generated/later M06 modules remain.

Current M06 source acceptance:691 backend/19 browser, global branches96.56%; notebook
policy/sources/service/routes/contracts100% branches, repository98.59%. Exact remote
publication/CI for the new head stays external in draft PR18; full M06 remains In Progress.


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

## M07 local private library

The verified M06 merge 1cb7846 is the base. DIGITAL_LIBRARY describes text upload,
inspection, retention, per-student usage and one-time study requests. See
M07_TEXT_LIBRARY_CHECKS for the test scope and the version-aware pagination fix.
IMAGE_INSPECTION documents the isolated local static image worker.
See M07_IMAGE_CHECKS for the verified theme repair and M07_TRANSFER_CHECKS
for resumable TXT, transfer failure tests and inventory evidence.
M07_RESUMABLE_IMAGE_CHECKS covers the opt-in image extension. See M07_DOCUMENT_CHECKS and M07_AUDIO_CHECKS. Longer clips and production lifecycle verification remain open.

Read FRESH_PRACTICE and test-reports/FRESH_PRACTICE_CHECKS for the assessment extension after short audio.

## M07 local clips

MEDIA_INSPECTION covers format limits, the native plug-in, verified ranges and
browser playback. M07_MEDIA_CHECKS records automated and native evidence.

LOCAL_RECOGNITION and M07_RECOGNITION_CHECKS cover the optional worker,
student consent, recognition errors, pages, speech offsets and private study.

M07_PROFILE_CHECKS maps every local profile to private transfer, cleanup,
worker and consent evidence. Use PR20 and develop CI to verify integration.

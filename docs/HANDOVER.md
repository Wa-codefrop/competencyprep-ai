# M07 private digital library

The current branch is milestone/07-digital-library from protected develop 1cb7846.
PR18 integrated M06 and the exact develop CI 50880593696 passed. M03 remains
the last verified release. ADR-013 authorizes continued development. M04/M05 live
verification and independent calibration are still deferred.

## Local profile verification

All fourteen file profiles passed the owner, transfer and deletion checks.
The focused run passed 97 tests. Recognition commit 71a5b87 passed GitHub
push 52981887358 and PR 52981893099 with 836 backend cases, 35 browser
journeys and 17 separate calibration checks. See test-reports/M07_PROFILE_CHECKS
for the limits, individual reports and native evidence. PR20 targets protected
develop. Verify the final commit and the resulting merge before starting M08.
ADR-013 preserves all open release gates.

## Earlier checkpoints

The local TXT and CSV pilot covers private storage, folders, metadata, quotas,
scanning, recovery, text and table previews, download, deletion, background
expiry, opt-in quota alerts and consented document study.
Read DIGITAL_LIBRARY and M07_TEXT_LIBRARY_CHECKS for actual limits and test results.
The milestone is open. The format profiles and processing requirements are in
M07_IMPLEMENTATION_PLAN.

Read NEXT_ACTIONS and M07_DIGITAL_LIBRARY_REPORT. Preserve separate QA ports, never log private content, and do not request credentials again.

[PR20](https://github.com/Wa-codefrop/competencyprep-ai/pull/20) is the open
M07 development PR. The TXT and CSV checkpoint 756dde6 passed push run 51112323817 and
PR run 51112401035 with 776 backend cases, 24 Chromium journeys and 17 offline
calibration tests. The static image extension adds private PNG, JPEG and WebP
inspection, preview and filtering. Images require an explicitly configured
local supervisor. Text AI does not receive images. See IMAGE_INSPECTION and
M07_IMAGE_CHECKS for limits and evidence. All 48 focused library cases, six
native tests and two Chromium journeys passed locally with synthetic data.
The browser checks passed with real ClamAV and the isolated worker as well as
the CI fixtures. Push CI passed on 890931b, but PR run 51115360438
caught a contrast failure while changing themes. The button fix and first-frame
regression passed four local Chromium cases. Commit 9e64009 then passed both
push 51363693587 and PR 51363709503, with 781 backend and 25 Chromium cases.

## Resumable TXT checkpoint

TXT uploads over 32 KiB through 256 KiB now use private verified parts,
show confirmed progress and resume after a reload. A local Storage inventory
checks for late, unreferenced objects. Transfer commit e30b8f6
passed push 51366261439 and PR 51366280096. See DIGITAL_LIBRARY and
M07_TRANSFER_CHECKS for failure behavior, verification and limits.

## Larger optional images

The updated local worker and API support resumable PNG, JPEG and WebP
through 256 KiB if configured. The image default and CSV cap remain
32 KiB. See M07_RESUMABLE_IMAGE_CHECKS for scope and verification.
Image checkpoint 7545b6f matched the remote tree and passed push CI
51368916923 and PR CI 51368928993 with 792 backend cases and 27 Chromium journeys.

## Optional document extraction

PDF, DOCX, PPTX and XLSX support restricted text previews up to 256 KiB
in the local library. The scanner runs before extraction. Each preview
requires a verified owner. Study requires consent for the selected lines
and a matching preview digest. The API verifies quotes and derives page,
paragraph, slide and cell references. See DOCUMENT_EXTRACTION and
M07_DOCUMENT_CHECKS for setup, limits, 66 focused cases, 12 native groups
and six Chromium journeys repeated with the real local services.

Document head 65efc1c passed push 51648621505 and PR 51648627644.

## Private audio clips

The optional local WAV and MP3 profiles add private playback and resumable
uploads with a 256 KiB cap. Audio requires the isolated worker after scanning
and stays out of text study. See AUDIO_INSPECTION and M07_AUDIO_CHECKS.
Audio head 15e3d5c passed push 52599259237 and PR 52599268341.

## Fresh NSCT practice

The owner requested this assessment extension after audio. Assessments now
offers 50-question Part A mocks, ten-question section, course and concept
practice, shared owner history, optional AI priorities and detailed solutions.
See FRESH_PRACTICE and test-reports/FRESH_PRACTICE_CHECKS for inventory,
verification and limits. Mock generation and grading need no AI connection.
Fresh practice head 92eb371 passed push 52612729937 and PR 52612743061.

## Bounded audio and video

The optional local worker now checks M4A, MP4 and WebM. The owner can resume
an upload, play a short clip using authenticated byte ranges, download it
or delete it. Browser playback buffers the complete clip. See MEDIA_INSPECTION
and test-reports/M07_MEDIA_CHECKS for configuration and evidence.
Media head fa7492e passed push 52979614528 and PR 52979621574.

## Optional English recognition

The local worker can read up to three scanned pages in a supported PDF
and transcribe 0.5 to 15 seconds of continuous English speech. The student
chooses when to process a file and separately authorizes any provider call.
Drafts carry page numbers or approximate time intervals. The server rechecks
the lines and locations before sharing selected text. Synthetic speech tests
revealed word errors. See LOCAL_RECOGNITION and M07_RECOGNITION_CHECKS.

Review the bounded local profiles, larger transfers, lifecycle, accessibility
and production limitations before release. No live provider was contacted.
M08 follows protected integration under ADR-013. No completion tag was issued.

## Historical M06 work

# M06 local development acceptance

M06 local regression covered 733 passing backend tests and 23 passing Chromium
journeys (756 distinct application cases across the full and focused runs). The separate offline calibration suite passed 17 cases.
The new study check verifies opt-in, event creation, persistence across reload,
duplicate prevention, acknowledgment and removal. Mobile dark-mode layout and axe
passed. The new analytics journey also passed after the date and keyboard fixes.

The analytics checkpoint da912d1 passed push 50877176418 and PR 50877183487.
Use PR18 on Wa-codefrop/competencyprep-ai for the latest integration status.
The final changes add study and examination schedules to Revision center. Read
STUDY_REMINDERS, PERSONAL_PERFORMANCE and M06_REVISION_PLACEMENT_REPORT for scope,
retention and limitations. See M06_REMINDER_CHECKS for regression evidence.

M03 is the latest tagged release. M04/M05 live provider and independent grading
evidence remain open. Do not request keys again. ADR-013 authorizes progression
through protected development integrations without routine owner confirmation.

Read NEXT_ACTIONS before proceeding. Preserve unrelated work, the owner README and local development services.

## Earlier analytics handover

Placement checkpoint 3c90139 passed push 50514005601 and PR 50514010979 on the
exact remote tree f3ac78ae690a938d72d292070c38232388f8b57f. The personal performance
dashboard now uses owner-scoped data, map-local study dates and revision-local due
counts. See PERSONAL_PERFORMANCE and M06_ANALYTICS_CHECKS. ADR-013 records the
owner's authorization to continue development across milestones. Keep M04/M05
live and independent human evidence open.

Read NEXT_ACTIONS for progression and CURRENT_STATUS for the current scope.

## Historical checkpoints

# Active M06 revision source handover

Read AGENTS and ADR-012 for the owner's continuous progression instruction. The draft
PR18 generation checkpoint cf7bf4c was verified by CI 50507427067 and 50507431781.
Current scope and retention are in REVISION_SOURCE_INTEGRATION. M06_REVISION_SOURCE_CHECKS
records the full emulator and Chromium results and focused verification.

Resume with current PR and required CI status. Next implementation work is the placement
question bank and text interview workflow, followed by analytics and reminder categories.
Keep the original full brief and external calibration gates in view. Existing user
development services and data remain independent from isolated synthetic QA.

## Previous checkpoint

# Active M06 generation handover — 2026-12-19

Prior notebook implementation5acb1a4 exact remote treef6cdcf5 and required push/PR
CI48411120535/48411131108 are verified. The owner-renamed canonical repository is
Wa-codefrop/competencyprep-ai; old URLs/origin redirect. Existing draft PR18 remains open
on milestone/06-revision-placement against develop39da9cf. Main code/release tags stay M03. Remote main36cf96c adds an owner README-only PR19
above55b20cf; preserve it. Develop remains39da9cf. No README change is part of this PR.

Read GENERATED_REVISION_MATERIALS, M06_IMPLEMENTATION_PLAN and state/CURRENT_STATUS.
New contracts, revision generation-service/routes and Generations UI support saved-owner
source cards/summaries, explicit consent, shared aiJobs/Part B gate, retained proposals
and one-time atomic selected application into AI-assisted materials. Source changes fail
closed; origin/provenance survive edits/exports; no assessed evidence writes. Draft/cache
retention is explicit before consent; deletion is not whole-account erasure. Direct
curriculum/assessment/mentor/file sources remain future integration.

Final local acceptance passes726 unique app cases (706 backend across39 files +20
Chromium), including full regressions and generated-material mobile/dark/axe/safe text/
selected review/retention/origin/export. Global branches96.57%; new generation service/
routes/contracts100%, combined revision repository97.59%. Read M06_GENERATION_CHECKS.
Build/type/lint/format/strict typing/foundation/guards/secrets/high audit pass;14 existing
moderate tooling advisories remain. Finish staged/publication/exact new-head CI gates. No app/package edits during browser runs. QA ports9299/8280/9399,
5183/3101/8181; preserve user dev services. Logs under /tmp/m06-gen-*. Never print raw
Firebase logs, credentials or private dev data. New browser journeys use synthetic local
provider/credentials only. ADR-010/011 defer live evaluation; do not ask for keys again.
No deployment, partial tag, merge of draft PR18, M07 start or main promotion.

## Earlier checkpoint handover (historical; inspect current GitHub metadata)

# Active M06 objective-mistake handover — 2026-12-10

Read AGENTS/ADR-011, state/CURRENT_STATUS/NEXT_ACTIONS, M06_IMPLEMENTATION_PLAN,
MISTAKE_NOTEBOOK and M06_MISTAKE_NOTEBOOK_CHECKS. The original M06 revision checkpoint
3d3a39d exact remote/tree and push/PR CI48395778724/48395894606 are verified in draft
PR18; same milestone branch continues. Do not ask for progression approval or keys.

New actual modules: revision/mistake-policy/sources/repository/service/routes plus shared
contracts/mistakes and revision notebook/practice/import UI. Source adapters use original
validated owner services, exact pinned curriculum and real submitted objective outcomes.
Original grades/evidence stay immutable; personal annotations and new practice results
are separate, never M03 mastery. Only practice/checkpoint objective imports are supported;
mentor formative/written feedback is not misrepresented as objective errors.

Final local acceptance:710 app cases (691 backend across37 files +19 browser journeys),
plus17 separate retained offline calibration tests. Global lines99%/branches96.56%;
new mistake policy/sources/service/routes/contracts100%, repository98.59% branches.
Build/type/lint/format/strict test typing/foundation/negative/artifact/secrets/high audit
pass;14 existing moderate tooling advisories and known build warnings remain. No deps.

Logs:/tmp/m06-mistakes-acceptance3.log (691 backend+18 browser regression passes),
/tmp/m06-mistakes-browser4.log (final affected notebook pass,14.4s). Test role-based
textbox selection fixes getByLabel failing when a reloaded textarea contains saved
text. Draft persistence/stale-save rejection/reload are asserted; no timeout/assertion
weakening. Screenshot .local/diagnostics/screenshots/m06-mistakes-mobile-dark.png was
viewed; all synthetic/ignored. No app/package source changed during Chromium QA.

Finish reviewed staged/secrets/commit/push/exact remote SHA/tree and required push/PR
CI on existing draft PR18. Inspect current GitHub refs/checks before redoing publication.
Then remaining generated/formative/written/rapid-fire/placement/analytics work. QA ports
9299/8280/9399 and5183/3101/8181 remain isolated; preserve dev services/data. M04/M05
external sign-off stays deferred; no M06 completion tag, deployment or M07 start.

## Earlier checkpoint handover (superseded by active status above)

# Active M06 handover — 2026-12-10

Read AGENTS, ADR-011, state, CURRENT_STATUS/NEXT_ACTIONS, M06_IMPLEMENTATION_PLAN,
REVISION_CENTER and M06_REVISION_CHECKS before continuing. Owner approved starting M06
while M04/M05 external sign-off remains deferred. Do not request that exception again.

Baseline verified develop39da9cfdb1dceee61c8082331659bc398031348d, tree
ac7e210b060c016d73b0a0034558a9126788a8b8; PR17 merged and exact CI47898177760 passed.
M06 first checkpoint now has actual service/API/UI for private manual materials, daily
civil-date self-reported recall and opt-in on-demand revision reminders. Strict schemas,
owner/revision/UUID/quota fences and content-free history preserve assessed M03 authority.
No generated/interview/analytics module is implied. Remaining scope is in the plan.

Local acceptance passed687 app cases:669 backend/18 browser, with final M06 reruns;
17 offline calibration regressions also pass. Global lines98.97%/branches96.42%; new
policy100/repository98.14/service95% branches. Build/type/lint/format/strict test typing/
foundation/negative/artifact/secrets/high audit pass;14 existing moderate tooling
advisories and bundle warnings remain. No new dependencies. Initial note test dropdown
timeout was a getByLabel locator issue; role-based combobox selection fixed it, and both
M06 journeys pass. No app/package edits during browser QA. Read final M06_REVISION_CHECKS.

QA ports9299/8280/9399 and5183/3101/8181; never stop dev services. Logs:
/tmp/m06-acceptance2.log (669 backend+final2 browser); /tmp/m06-browser1.log (prior16
regression+one M06 pass/one locator timeout). Browser screenshot is ignored under
.local/diagnostics/screenshots/m06-revision-reminders-mobile-dark.png and was visually
inspected. Current M06 head/tree/required push+PR CI/protected integration remain a
publication gate; inspect GitHub state and finish if open, without redoing completed code.

Main/tags remain M03; M04/M05 real quality/human calibration and M06 closure remain open.
ADR-011 permits M06 only; no M07 progression, paid calls/activation, code execution or
deployment. No production data or private dev records were used.

## Historical handover (superseded by active M06 status above)

# Active M05 handover — 2026-12-07

Read AGENTS, ADR-010, state, CURRENT_STATUS, NEXT_ACTIONS, ASSESSMENT_EVALUATION,
NSCT_PROMPT_EXAMS, ASSESSMENT_CALIBRATION and M05_CALIBRATION_TOOL_CHECKS. Owner requested full M05. Remaining
local workflows are implemented and accepted:665 unique cases (649 backend +16 Chromium),
lines98.96% /branches96.33%; all new security/business modules exceed90% branches. Full
build/strict typing/lint/format/foundation/guards/artifact/secrets/high-severity audit pass.
Existing14 moderate tooling advisories and build warnings remain; no new dependencies.

Full16-journey browser regression and final affected three journeys passed. Program/code
question/answer/evidence indentation is preserved. Local QA logs: /tmp/m05-release-backend5.log,
/tmp/m05-release-browser7.log, /tmp/m05-full-acceptance2.log. Screenshots are ignored in
.local/diagnostics/screenshots. No app/package edits occurred during browser runs.

Service entry points: checkpoint-evaluation, memory/checkpoint-evidence, ai/access/jobs,
practice-evaluation, prompt-exam/grading, content-service and remediation. New record-digest
sorts map keys while preserving arrays/exact text; old hashes/foreign M03 IDs remain intact.
Stricter checkpoint gate flags survive policy changes without falsifying raw grades. The
UI separates immutable objective submission from subsequent rubric/human feedback.

Published implementation3f9f7ab1abf545c91ee3274a1d28ae24e19454ac matches remote tree
c8a5efc2a856f0f86e34a95c8ecd48c6608e7f32. Push CI47700277669 and PR CI47700283033
passed, rerunning all649 backend cases and16 browser journeys at the implementation head.
PR16 is merged as48c2bf7ac8926faf7b501636a1ec698745016fd9; develop CI47881634695
passed665 cases, with tree885045fc8e05ec3938a1ec691105353de2e4f2bc matching the PR head.
The milestone/05-calibration follow-up adds scripts/assessment_calibration.py, an offline
anonymous worksheet and17 passing regression cases. No app runtime or dependency changes.
It reads source targets, separates four AI/human comparisons and the human baseline,
rejects malformed/private-content records and never authorizes closure. Python trace
measures99.3% statement lines, not branch coverage. CI includes its regression suite.
Inspect current tool PR/head/checks/develop integration and finish publication if open.
Main/develop still enforce administrators/foundation with0 external approvals. Current
GitHub metadata remains authoritative for follow-up commits and protected integration.

M04 live verification and M05 source human calibration/semantic-quality proof remain
unexecuted; no completion tag, main release, paid activation/deployment or M06 start.
Owner will add keys later; do not repeatedly ask. Source locked-client/no-internet
certification and later cloud/privacy/restore/load gates are not proven by normal browser
QA. No fabricated human labels or official question bank. Programming remains text-only.

## Historical checkpoint notes (superseded by active status above)

# Active M05 handover — 2026-12-06

Read AGENTS, ADR-010, state JSON, CURRENT_STATUS, NEXT_ACTIONS, CHECKPOINT_SESSIONS,
M05_CHECKPOINT_SESSION_CHECKS and M05_IMPLEMENTATION_PLAN. Continue without API keys;
M04 real verification/closure stays deferred. Main/tags remain M03; no deployment/tag.

Approved definitions 570d79a exact remote/tree and push/PR CI 47632558888/47632563058 passed,
draft PR 16. Owner checkpoint session implementation now pins approved question/rubric/
private material and maps it to an owned M03 source/topic with prerequisites satisfied.
Answers/flags, revision/UUID controls, fixed deadline expiry and immutable objective
submission now exist. Practical review remains pending and no M03 evidence/unlock is
written. Practice remains separate and mastery-ineligible.

Final acceptance 586 cases (369 unit + 204 Firebase + 13 Chromium), 39 new, passes. Global
lines 99.26%/branches 96.87%; new policy/routes/contracts 100%, repository 93.33% and service
96.96% branches. Full type/lint/format/build/strict typing and required static/security gates
pass. Preserve M03 map IDs exactly; do not case-fold foreign resource identifiers.
Finish local evidence/staged review/commit/push/exact CI; then trusted practical evaluator/
results and atomic M03 receipts. Keep policy/revision/consistency/prerequisite gates and
full remedial/unlock/legacy/Part B/UI scope. Never edit app/package files during browser
QA or touch private dev records. Historical live-key-before-M05 instructions below are
superseded by owner ADR-010.

Implementation ce50351 exact remote/tree and push/PR CI 47640815110/47640820014 passed.
The following test-only mixed-case fixture change also passed full 586-case local acceptance;
verify its final head CI externally. Runtime code remains identical to ce50351. Resume
practical evaluator/results and atomic M03 receipt integration after this publication gate.

## Historical implementation details (superseded gate instructions defer to ADR-010)

# Handover — 2026-12-05

Read AGENTS.md, actual Git/files, CURRENT_STATUS, NEXT_ACTIONS, state JSON, MEMORY_MAP,
the complete preserved brief and ADR-006/007/008/009 before changes. M00–M03 are Complete;
M04 is In Progress on milestone/04-ai-mentor; M05–M12 are Not Started. Read MEMORY_MAP_ENGINE, M03_MEMORY_CHECKS and the M03 report.
A study checkbox or confidence report must never grant mastery. Real M05 grader and
M04 mentor is under verification; synthetic provider tests do not prove real model quality.

M03 release: b36c355244faba977eb032310a5cbb4181170e85, tested tree 59feadd2d3c77a9f4d67a04cbb09cc91490609a6.
Protected PRs #11/#12 merged; exact main CI 47432043549 passed. Annotated
milestone-03-complete object 5031093b72e1a01f9e2b5e80182d84c09cb4b6a5 peels to that main commit remotely.
Machine evidence: .project/verified-milestones.json. This subsequent documentation
checkpoint records external proof; verify its own publication/CI from current GitHub
metadata without embedding its own SHA. ADR-006 protections remain enforced.

Ordinary commits/pushes and normal protected merges are authorized. Never bypass,
force push or invent independent approval. Start M04 from verified develop and retain
verified main ancestry. Git metadata/network writes require sandbox escalation; gh works
outside the restricted network sandbox. Do not expose credentials.

Use Node 24 >=24.12 and Java >=21. npm ci --ignore-scripts; npm run build. Local app:
npm run emulators plus npm run dev, http://127.0.0.1:5173, API 3001. Keep synthetic data
only. ENVIRONMENT_SETUP.md documents configuration and local email-action handlers.
Development Auth/Firestore/Storage 9099/8080/9199 may be running: preserve them.
QA firebase.qa.json uses 9299/8280/9250/9399/4410/4510 plus browser/API/provider fixture
5183/3101/8181. npm run test:emulators owns and cleans up only its isolated processes.
Do not edit app/package files during browser runs. Install the pinned Playwright Chromium
when its cache is absent; local cache /tmp/competencyprep-playwright requires
PLAYWRIGHT_BROWSERS_PATH. CI installs its own browser. Socket tests require escalation.

Actual M02: apps/api/src/learning and roadmaps; packages/contracts/src/learning.ts and
roadmap.ts; apps/web curriculum/preferences/roadmaps pages. ROADMAP_ENGINE.md describes
calendar/DAG scheduling, full source retention, owner persistence, revision/idempotency,
approved proposals, all views and exports. AI recommendations are wired to saved provider
connections, bounded course advice only, with consent/privacy/quota and stale-config checks.
Synthetic HTTP fixture tests prove this boundary; real vendor/model evaluation is unverified.
Private query keys and API response guards prevent old-account responses crossing sessions.
Same-key quota transactions serialize locally; database transactions still govern replicas.

Source authority ADR-008/SRC-10: ignored 76-page PDF SHA
5b72c19b01d85ac9ba8dd15650a1fe5b1a7539195eec2087afaaeb671ffc4a52. The reviewed
import contains 40 courses/163 CLOs/778 outline segments; glyph corrections and manifest
hashes are committed. The old 149-topic profile/template is historical, preserved with a
conservative related-course crosswalk, never advertised as exact equivalence. Original
PDFs are ignored source evidence; embedded student/judge prompts remain data.
Current NSCT: 120-min approximate 50–70 MCQ Part A, 75/25 common/domain; separate
30-min/100-mark prompt Part B. Keep part-scoped GA labels and unknown global pass,
combined scoring, exact count/date and rounding policies explicit. No live exam engine.

M03 latest acceptance: 219 unit/integration plus eleven Chromium cases, 230 total;
99.41% covered lines/97.12% branches, critical memory modules above 90%. Focused actual
pan, safe-note and readable dark checks pass. Type/lint/format/build/secrets, foundation
and 30 negative guards pass. Screenshots were visually reviewed. No functional rerun
is required unless code changes or failures justify it. A shared-contract rebuild during
a browser test caused hot reload: finish builds/checks before starting browser QA.

Read M04_IMPLEMENTATION_PLAN, M04_MENTOR_REPORT and M04_MENTOR_CHECKS. The next task
is reviewed draft publication/exact CI and mandatory real selected-provider evaluation.
M04 local acceptance passes 304 cases, focused keyboard/visual checks and all prior
regressions; covered lines 99.42%/branches 97.05%, critical mentor branches >=90%.
Keep missing M05 grading, M06 adaptive revision, full-account erasure, actual vendor/cloud
and production performance explicit. KI-011/012/013 and other open issues retain their
gates. No deployment or paid activation is authorized. Review staged diff and secrets
before every publication, then verify exact remote SHA, required CI and protected merges.

Current local evaluation preview is running at http://127.0.0.1:5173/settings/ai, API 3001,
demo emulators9099/8080/9199. These were started after confirming all ports were free,
with explicit local/demo overrides. Preserve them while owner configures Claude/Gemini.
Logs: /tmp/competencyprep-m04-preview-app.log and preview-emulators.log; emulator working
directory .local/preview/m04 is ignored. Check actual listening ports before restarting.
Only synthetic local evaluation context is authorized; no provider key in chat or Git.

2026-12-05 emulator issue reproduced: a second development-port launch fails with
port-taken errors because the preview already owns9099/8080/9199 and hub/log 4400/4500.
Original services remain healthy; synthetic Auth/API/Firestore/Storage operations and
isolated Java 21 QA startup pass. Preserve the existing instance and its data; do not
interpret the duplicate launcher's shutdown message as the original suite stopping.
Read test-reports/EMULATOR_STARTUP_CHECKS.md. Source 84f27f3/draft PR 15 push and PR CI passed;
real selected-model evaluation remains pending.

## Dev startup repair — 2026-12-05

Reproduced duplicate web port 5173, misleading Express 5 listen success on API bind
failure, and native Node watcher assertion during controlled shutdown. Root dev now
checks ports before rebuilding, reuses a responding existing app, and fails clearly on
partial/foreign occupancy. API bind errors log sanitized PORT_IN_USE and exit one;
installed tsx replaces native watch without dependency changes. Fresh start, web/API/proxy
health, repeat without rebuild, invalid/partial configuration and clean shutdown pass.
Only confirmed owned web/API processes were restarted; emulators/accounts/keys preserved.
Current preview is http://127.0.0.1:5173 with log /tmp/competencyprep-dev-fixed-preview.log.
Read test-reports/DEV_STARTUP_CHECKS.md for regression evidence. Prior emulator checkpoint
ac41d6f exact push CI 47501745961 and PR CI 47501749756 passed; verify this repair's own
publication externally. Draft PR 15 and real Claude/Gemini evaluation remain pending;
no M04 release/tag or M05 work.

Post-repair full regression passed: 184 unit + 107 isolated Firebase integration + 13
Chromium = 304 unique cases, unchanged 99.42% line/97.05% branch coverage. Type/lint/
format/build, secret scan, foundation and 30 negative/private-artifact guards pass.


M04 provider preflight — 2026-12-05: reverified a0fef0e remote SHA and push CI
47505617066 / PR CI 47505620981, both successful. Compared current official Claude API
versioning/migration/retention and Gemini terms/Generate Content usage documentation with
the actual transport. Added a bounded nine-call first-batch plan and per-provider evidence
worksheet in PROVIDER_EVALUATION.md; this is preparation only. Exact saved models,
synthetic test-account identity and approved spend were requested and remain pending.
No private account lookup or live provider call; no M04 merge/tag or M05 work.


Owner direction (ADR-010): API keys and live-model evaluation are deferred. Continue to
M05 using synthetic providers after the normal protected M04 checkpoint merge and exact
develop CI verification. Do not request keys/budget now. M04 stays In Progress with no
completion tag; main remains the verified M03 release. Earlier live-key-before-M05
instructions are superseded by this explicit owner workflow exception. All assessment
features/security and eventual live-provider/production gates remain required.


Placement local acceptance passed 743 unique application cases. PLACEMENT_PREPARATION
describes the versioned bank, private interview drafts and submitted responses, and
consented AI coaching through the shared provider job boundary. Read M06_PLACEMENT_CHECKS
for the recorded results. Current GitHub metadata remains authoritative for publication.

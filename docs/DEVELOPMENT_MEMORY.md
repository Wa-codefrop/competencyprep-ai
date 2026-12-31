# Development memory

## 2026-12-02 — M00 discovery and architectural foundation

Inspected the shared workspace: initialized Git on unborn main, no application files
or commits, configured origin Wa-codefrop/Full-stack-AI-powered-website. No prior
working modules or uncommitted student code existed. Created milestone/00-architecture.
Preserved the exact supplied brief and checksum; extracted every listed topic (149,
ten areas, weights 100%) into independently stored draft curriculum JSON. No official
claim is attached to this extraction. Original 53-day allocation and unknown exam
duration/pass/negative-marking values are preserved.

Drafted generic curriculum, API-mediated Firestore, deterministic schedule/grade and
immutable evidence architecture; planned graph, five-stage mentor/context, private file
quarantine/worker boundary, analytics/lead consent and separate environments. Added
five ADRs, 207 source/feature/quality requirement rows, 41 entity definitions, 80 endpoint
policy contracts, current official pricing references and arithmetic scenarios. No npm
or native dependencies, application routes, deployed database/rules or cloud resources.

GitHub connector initially identified user but returned 404 repository and 403 writes;
owner first made repository public then configured app access. Contents write succeeded:
bootstrap .gitignore commit 59b98d0ce89c38a650e475ff00b6bb5fa1c9a162. Public Git fetch verified
the commit. CLI gh is not authenticated; connector is the available write mechanism.
Do not request repository access again absent a new failure.

Official HEC PDF and AreasOfCompetencies page discovered. Official-domain indexed HTML
lists the ten areas/149 topics, including original punctuation/name variations. Direct
web fetch timed out; direct download failed DNS even outside sandbox. Missing attachment
and source archive/comparison remain explicit M00 acceptance blockers. No previous-year
exam rules were silently applied to 2027. Current official pricing reviewed, including
Gemini January 2027 rate change; final region/budget remain undecided.

Local static checker/CI definition and reports are being finalized. Runtime tests,
emulators, type/lint/build/coverage, actual provider integration, isolation and deployment
checks are not applicable/executable yet because application modules do not exist.
No test success, push/CI or milestone completion should be inferred from this entry.
Update test reports and state with actual results before the next engineering commit.

## Local foundation verification

Executed static checker: initial 1,721 checks passed with zero failures. Seven negative
guard tests passed, proving omitted topics, invented exam rules, missing mappings/policies,
broken links, changed source and false completion are rejected. Reviewed API/Admin boundary,
answer key isolation, consent/cache/quota plans, isolated file design and deletion safeguards.
Verified current official checkout v6.1.0 SHA and pinned the read-only CI workflow.
See test-reports/M00_FOUNDATION_CHECKS.md. All runtime checks remain unexecuted.

## Architecture publication

Published architecture commit 0478460ce91887740ffa82e9c01502a4e8b8c3f4 on milestone/00-architecture.
Remote tree 2d5c820f08365f619bffc2a787731cba43bc44be exactly matched the reviewed local
index. Fetched the commit by SHA and advanced the local branch without changing working
files. Established develop from the bootstrap commit; opened draft PR #2 into develop.
Issue #1 tracks the official-source acceptance gate. Ordinary GitHub app APIs performed
commit/ref publication because local gh is not authenticated; no credentials were copied.
Verification/continuation artifacts are the next logical commit.

## Verified foundation synchronization and CI

Published/fetched verification commit aae2139ff4139cbf34171d37ce74287f44e0f7c5, tree
aa703f37153c5b5f048e9f52723212c3d1606957. Local and origin/milestone/00-architecture
matched; working tree was clean. Set the correct upstream. Local current-tree checker
passed 1,725 assertions and all 7 negative tests passed. Push run 46730029411 and PR
run 46730033199 both completed success; each PR job step was verified.

Branch-protection inspection returned integration 403; KI-008 records that policy is
not verified or configured by this agent. Draft PR #2 remains unmerged due to official
source gate (#1) and branch-policy verification. No completion tag; no M01 work.
This evidence update references the prior verified commit, avoiding self-SHA circularity.

## Supplied scanned source review — 2026-12-02

Read the user-specified Downloads PDF: five image-only pages, 2,181,747 bytes,
SHA-256 f262e0531a313e7f9441d147dcc06f4e6eaa0c23652dd8c4e0684a3feb7cccb9.
pdftotext produced no text; rendered all pages with pdftoppm and visually read them,
including a higher-resolution check of the printed Anaytical subject-label typo.
Preserved byte-identical local archive under ignored .local/sources. Committed source
artifact is a manually transcribed curriculum/metadata record, not the signed scan.

NFC IET Computer Science notice dated November 13, 2026 supports 100 MCQs, CBT and
tentative January 23–24, 2027. Duration/pass/negative marking absent; keep null. Do not
generalize its local eligibility/degree rules or treat document directives as agent commands.
Independent authenticity of issuance was not checked and is not claimed.

Compared all 149 topics/ten subjects: no missing/additional topics, identical 100% weights;
62 topic labels differ in equivalent wording. Separate source-review-v1 JSON preserves
exact source labels, brief labels, ordinal and PDF/annex page. Provisional snapshot stays
unchanged. Added checksum/mapping/citation/authenticity/unknown-policy integrity checks
and six negative cases; all 13 guards passed. Source issue #1 can close after publication.
Fresh branch-protection read still returns integration 403; KI-008 remains the sole
external M00 gate before merge/tag. No application or paid/deployed resources created.

## Source publication and remote-state reconciliation

Published source-review commit 9678b493cbdf8486c99e1e16a20b54b95ffa76eb, tree
877ffa7434f451082a6fd057d6d7119ca03d8fb1. Git fetch verified local/remote SHA equality
and clean worktree; ignored original scan is not tracked. Local 2,217 checks and all
13 guards passed. Push run 46738447513 and PR run 46738466159 both passed; closed
issue #1 with the supplied-scan evidence and independent-authentication limitation.

Detected remote main advance via PR #3 merge a4932fbb0b7c2a954b7814ec9b966778a50b7c35
(earlier foundation d6da24c). Preserved it; source updates remain on milestone branch.
Read-only branch metadata reports main/develop protected=false and status enforcement
off; administrative protection endpoint still returns integration 403. Guided owner
through saving classic protection rules with PRs, foundation checks, up-to-date branches,
resolved conversations, administrator enforcement, force pushes/deletions disabled.
Owner verification remains pending; no tag/M01 or extra merge was performed.

## Repository-policy gate resolved — 2026-12-02

After owner saved both rules, read-only GitHub branch API independently confirmed main
and develop protected=true, foundation context required from app ID 15368 and enforcement
level everyone. Recorded owner-attested additional settings separately from API facts in
M00_REPOSITORY_POLICY. KI-008 resolved; source comparison already resolved. Prior
790a56f push/PR runs rechecked as success. Completing closure docs and protected PR
integration; no completion tag/M01 yet. Discovered tag transport gap: local gh is unsigned-in
and connector has no annotated-tag creation tool. Asked owner to run gh auth login and
gh auth setup-git without supplying credentials in chat. KI-009 records this blocker.

## Protected merge gate exercised

Published closure commit 5230cc4. Used git merge-tree to verify incorporating existing
main a4932fb into milestone produced the identical reviewed tree ced839b; created normal
two-parent merge 7b708be, preserving all remote history. Its push/PR CI runs
46741123215/46741135120 succeeded. Marked PR #2 ready and attempted standard expected-
head merge into develop; GitHub returned 405 requiring one write-access approving
review. No merge happened. KI-010 / M00-PR-REVIEW require independent collaborator
approval; no policy bypass/self-approval attempted. Local gh sign-in remains pending
for annotated-tag publication (KI-009). No tag/M01 work; asked owner to arrange review.

## Approved solo-maintainer policy — 2026-12-02

Owner explicitly authorized required approving reviews 1→0 on main/develop. Snapshotted
complete settings; narrow PATCH/readback comparisons proved only that count changed.
ADR-006 and repository-policy.json record authorization/evidence. Required PR/CI/provider,
admin enforcement, force/deletion blocks and strictness retained. No independent review
fabricated. gh works outside network sandbox; prior sandbox invalid-token output was
not a valid credential diagnosis. KI-009/KI-010 resolved. Completing protected PR/CI/tag
workflow; no M01 before verified tag.

## M00 complete; M01 started — 2026-12-02

PR #2 merged to develop (14f85f3) after CI; PR #4 promoted to main (4595098) after
its own CI. Main push CI 46745254883 succeeded; main tree cc4bd6a matched tested
contents. Created/pushed annotated milestone-00-complete; remote tag object
893dbccace5838b85cb05199c0c5e1bbf9f0403b peels to main commit
45950981b846ae6bdbb74bf611878b16db900a83. Verified both via remote ls-remote; tag type
confirmed annotated. M00 Complete. Started milestone/01-authentication from stable tag
so both main/develop verified ancestry is retained. No M01 runtime feature yet; package
metadata and emulator prerequisites under review. Node 24.21.0/Java 25 available.

## M01 local implementation and verification — 2026-12-02

Reviewed official npm metadata/engines/peers/licenses before installing exact workspace
pins. Kept TypeScript 6.0.3 for typescript-eslint compatibility, Node 24 types, disabled
install scripts. Added React/Vite/Tailwind/shadcn-style Button, Router/Query, Express/Zod,
Firebase web/Admin/CLI and actual tests. Patched SDK gRPC and CLI tar advisories; no
high/critical audit findings, 14 moderate development CLI findings remain. tar 8 breaks
node-gyp's streamed extraction; native compilation stays disabled and is tracked KI-012.

Implemented demo-only local Auth lifecycle, real owner-scoped Firestore profile API,
protected UI, verified-email/capability/recent-auth policies, revocation checks on every
protected request, atomic rate windows, safe metadata logs and deny-all browser rules.
Baseline 16 unit + seven real emulator + three browser tests passed; type/lint/format/
build/Secretlint passed. Initial watched-server E2E restart and default-origin mismatch
were fixed; password reset captures form data before awaiting. Real OAuth/email/IAM/
deployment/native tools are unverified, not claimed. Expanded coverage/security cases
are being checked before commit/remote CI. M01 remains In Progress; M02 not started.

Final expanded local run passed: 27 policy/schema unit + nine real Firebase integration +
three browser journeys. V8 app/config/Firebase/contracts coverage is 100% statements/lines/
functions and 97.26% branches (Firebase 90%, other covered modules 100%). Original 90%
gates retained. Added expired tokens, log privacy, strict input/cloud guards, quota failures,
missing-name initialization, dark theme, global logout and same-browser account switch.
Next gate is ordinary reviewed publication and exact-head CI, then protected PR integration.

Published implementation 87406a04ea9118c83c6f88ec45a57e29926edc88, tree
9a3b6e4b72183074d8635b6aeba64d55a98bbeba. Exact remote branch SHA matched. Draft PR #5
targets protected develop. Push CI 46861692916 and PR CI 46861726102 both succeeded,
including fresh install/Java 21/browser tests and coverage. Runtime-only npm audit reports
zero findings; 14 moderate findings are development tooling. No servers left running.
Recording evidence before final protected merges/promotion/tag; M01 stays In Progress.

## M01 complete; M02 continuation — 2026-12-02

Evidence checkpoint 210f6eb push 46862500926 and PR 46862516296 passed. Protected
PR #5 merged develop e7d44b9 (CI 46863596625); promotion PR #6 passed 46863652716
and merged main 028b59548d40378aaa7091088bbce0ed9afc73a2. Main run 46864098612
succeeded. Exact main tree a9a5b3a matched tested checkpoint. Created annotated
milestone-01-complete; remote object 0b03bf0c53a853dee3b86ccba581d9f073be2b1c
peels to that main commit. M01 Complete. Both branches retain required PR/foundation CI,
admin enforcement, force/deletion blocks and zero external approvals; main strict=true,
develop strict=false match saved policy. Created M02 branch from verified develop then
fast-forwarded to stable tag. M02 full scope planning begins, no runtime claims yet.

Adding the second completion record exposed a continuation-validator defect: only the
latest milestone record was checked, so existing tampered-M00 guard tests failed. Fixed
validation to require consecutive unique history and validate every prior tag/CI record;
retained the failing tests and added missing/duplicate-history guards. Now 2,346 static
checks and all 17 guards pass. M01 runtime/tag evidence remains unchanged.

## Owner-directed provider-neutral AI option — 2026-12-02

User requested moving to M02, then explicitly replaced the Gemini-only integration ask
with an option to integrate other models. Added ADR-007; retained every M02 requirement.
Built authenticated /settings/ai with selectable provider/model, password input, consent,
encrypted save/reuse/delete, status and fixed-prompt connection tests. Adapters: OpenAI
Responses, Gemini Generate Content, Anthropic Messages (2026-10-21), compatible Chat
Completions; presets also include OpenRouter/Groq. Models are user-entered, not hardcoded.
Additional compatible endpoints are operator configuration, never browser-supplied URLs.
No new dependencies or live keys requested/printed. No actual vendor/paid requests.

AES-GCM credentials bind uid/provider/endpoint with fresh IVs; .local/credentials key is
0600 and ignored, production lacks connections without explicit backend key. Firestore
private rules/owner API scope are tested. Atomic probes cap 1/30sec and 20/day; config UUID
prevents stale test success after edits/delete/reconnect. Sanitized bounded network adapter,
no redirects/private prompt data and no credentials in API responses, logs or browser cache.
Provider changes clear unsaved keys and consent. Complete local suite: 47 unit + 11 real
Firebase integration + four Chromium journeys passed; 100% lines/functions, 94.3% branches.
Initial QA preserved occupied dev ports by isolating QA, used Vite’s second-instance option,
fixed select role locator and disabled SDK metadata discovery only in emulator mode.
No original assertions, timeout increases, ignored coverage or gate reductions.

M02 remains In Progress; curricula/onboarding/roadmaps not implemented by this checkpoint.
Next publish/review exact-head CI, then resume full M02 scope. No partial completion tag.

## Supplied NSCT 2027 framework and pattern update — 2026-12-02

User provided /home/frop/Downloads/NSCT 2027 -  Framework, Design and Specification.pdf
and instructed us to follow it for the test pattern. Read relevant pattern/rubric/operating
procedure pp4–26 and all ten programme summary tables; visually verified pp6/8/9/10/19.
76 pages, 2,421,152 bytes, SHA256 5b72c19b01d85ac9ba8dd15650a1fe5b1a7539195eec2087afaaeb671ffc4a52.
Archive is ignored, not publicly republished. New versioned source manifest/data records
review scope and unknown issuance authenticity. No embedded judge/student prompt executed.

ADR-008 applies A 120 minutes, ~50–70 MCQs (not fixed100), 75/25 core/domain, no negative
marking and B 30-minute prompt writing, separately scored100. All ten programme three-course
lists, cognitive/GA matrix, rubric weights/levels/validation/moderation recorded. Preserve
A GA2–5 vs B GA1–4, exact rational domain 25/3 share, soft guidance of 300–600 words, and null overall
pass/combined weighting/exact count/dates. Old brief/supplied149-topic snapshots unchanged.
Source course lists are not a complete CLO/topic import; legacy crosswalk remains pending.

Built actual authenticated /exam-pattern reference with programme selector and /api/v1/
exam-frameworks/active, strict schemas and source-safe file pointer. Not an exam/grader.
65 unit + 11 real Firebase integration + five Chromium cases passed; 100% lines/functions,
95.02% branches. Existing17 guards retained plus7 NSCT guards pass (24 total), initial
2438 static checks pass. No paid calls/deploy. Prior 8df0834 AI checkpoint's push/PR CI
46870357492/46870551267 succeeded. Draft PR #7 open; final framework publication pending.

Published framework/reference application commit 04413380e697cbe6992fab05d28401cefac6ed7a,
tree 8fc8a4727b33888e7952b2d643f6a220e0b4580c. Remote branch SHA exactly matched.
Push 46873821586 and PR 46873827667 both succeeded, repeating quality/audit/secrets,
all 81 functional cases, coverage and 24 guards on clean CI. Updated PR #7 title/body
around both actual changes (AI connections and active NSCT pattern). No merge/tag for
partial M02. Recording prior verified results in this subsequent evidence checkpoint;
check its own exact-head CI before treating the current head as verified.

## Curriculum and preferences checkpoint — 2026-12-02

Implemented immutable source-backed curriculum browser/API (40 courses, 163 CLOs,
778 outline segments), preserved legacy snapshots and a conservative 149-ID crosswalk.
Optional preferences now persist per owner with transactional revisions, skip/edit/remove,
and dashboard next action. Generic curriculum publication requires a verified signed
capability, immutable version and atomic audit; no source authenticity is invented.
All 113 unit/integration cases and six Chromium journeys pass, including desktop/mobile
axe; covered API/contracts have 100% lines/functions and 96.09% branches. Twenty-eight
negative guards pass. See CURRICULUM_AND_PREFERENCES and the M02_CURRICULUM_PREFERENCES
test report for actual scope/limits. Full roadmap modes/scheduler/persistence/views/exports
and approved rescheduling remain required. Diagnostics depend on M05. No M02 tag/M03.
Prior e2d3333 push/PR CI 46874413282/46874424935 verified; this checkpoint requires
its own exact-head publication/CI. No deployment, real vendor request or paid activation.

## M02 roadmap continuation — 2026-12-03

Curriculum/preferences commit 87800d3ad1c94ca4d1b39d1435bcfbb8eb4a73f4 is published;
exact remote branch SHA matched and push 47125410233/PR 47125426171 passed. Draft PR #7
remains unmerged. New uncommitted work adds deterministic scheduling, the historical
149-topic/53-day adapter, owner-persisted roadmaps and approved revisioned proposals.
Backend checks pass; new planner/views/exports are undergoing browser verification.
Read ROADMAP_ENGINE and M02_ROADMAP_ENGINE_CHECKS for current scope and unresolved gates.
No real AI roadmap adapter is connected yet; synthetic adapter tests do not establish
provider integration. No M02 completion tag or M03 progression.

Development Firebase emulators on 9099/8080/9199 were found running and preserved.
QA now uses firebase.qa.json (Auth 9299, Firestore 8280/WebSocket 9250, Storage 9399,
hub 4410, logging 4510) plus web/API/fixture 5183/3101/8181. Browser configuration is
explicitly synthetic/test-only. Chromium cache was missing after the session resumed;
installed the pinned Playwright Chromium 1255 into /tmp/competencyprep-playwright.
Do not stop unrelated development services or run QA against their database.

## 2026-12-04 — Full local M02 roadmap implementation and acceptance

Implemented source/legacy compiler, bounded civil-date/DAG scheduling, explicit feasibility,
owner-persisted modes/customizations, approval/revision/idempotency/history, all requested
study views and PDF/SVG export. Selected-provider AI advice is wired behind plan consent,
minimized context, strict output and atomic reservation quotas; actual HTTP QA uses a local
synthetic provider. Backend final suite passes 184 cases; 99.89% lines/97.52% branches.
Browser findings corrected pending-completion feedback, touch targets, proposal caching
and per-owner quota contention. Local serialization retains distributed Firestore quota
enforcement and now has true two-service concurrency coverage. Temporary Chromium cache
was missing after resume; restored pinned v1255 and final browser regression is underway.

Preserve running development emulators and logs; QA has its own firebase.qa.json ports.
Added private/generated Git-index guards (two cases) while keeping 28 integrity guards.
Fresh audit: no runtime/high/critical findings; 14 moderate dev-tool findings remain.
Updated implementation docs, all M02 traceability and M05 dependency assignments without
claiming actual diagnostics/gradebook/mentor/cloud readiness. Latest published checkpoint
remains 87800d3 with successful exact-head CI; new full roadmap work requires its own
commit/CI/protected integration/tag. No M02 completion tag or M03 implementation yet.

Final restored-browser run passed all nine Chromium journeys with the actual fixes,
193 total functional cases. No timeouts/assertions/coverage gates were relaxed. Desktop
task cards and synthetic PDF full-task content were inspected; capturing the actual
mobile prerequisite graph region completes visual review. Type/lint/format/build/secrets
passed; fresh full/runtime audits retain 14 moderate dev-only / zero runtime findings.
Normal protected publication/CI/integration/tag gates remain.

Visual review completed: desktop task cards, full synthetic PDF task text and mobile
prerequisite graph. The graph has an internal scrollable viewport and accessible subject
controls; mobile axe/overflow still pass. A focused source-roadmap rerun passes after
fixing the screenshot capture region. Local acceptance is ready for staged review/publication.

## Verified M02 release — 2026-12-04

Protected PR #7 integrated develop at 5d840a0ba2191cd4c2189ee14fbd0717eead3a1a;
PR #8 promoted main at 59dda292325d5c49c67078a352439d4fe0d59ca6. Feature push/PR CI
47365656637/47365668539 and develop push/promotion PR CI 47366452641/47366505688
passed. [Exact main CI 47367205582](https://github.com/Wa-codefrop/Full-stack-AI-powered-website/actions/runs/47367205582) passed. The main tree
1e8c8e3e0113e2a17f1a00d12f519d30ccdaa99e matches the tested e63fce2 source exactly.

Annotated milestone-02-complete object 3c4c2f4e0e01470390788fa23a74ec11e952103e was pushed and
remotely verified; its peeled target is that exact main commit. No completion tag was
created before these gates passed. .project/verified-milestones.json records full evidence.
Branch protections were reread: main/develop foundation check app 15368, PRs, zero
external approvals, admin enforcement and force/deletion blocks retained (ADR-006).
This post-tag documentation checkpoint records prior external evidence, not its own SHA.
M03–M12 remain Not Started; real vendor/cloud/diagnostic/assessment dependencies remain
explicit. No deployment, paid activation or production readiness is claimed.

Post-tag documentation checkpoint 6612f92 was pushed before its negative-guard failure
was inspected. The guard only set milestoneStatus=Complete, which is now valid for M02,
so it did not corrupt the fixture. Corrected it to advance to an unverified milestone and
claim Complete; the validator still rejects that unsupported state. No guard/assertion
was removed, source tag rewritten or failing checkpoint merged. Retest before integration.

## 2026-12-04 — M03 local implementation

Verified M02 main 7bfbb84/CI47370099807 and remote annotated tag, then created
milestone/03-memory-map from verified develop and fast-forwarded verified main. Read
full §8 and preserved all requested memory scope. Added owner versioned memory, trusted
graded/advice adapters, transparent policy/approval, strict personal correction/deletion,
DAG/source preservation, six states, graph/list/details and JSON/SVG exports. No public
score setter; no real M04 mentor/M05 grader or paid call. Graph dependency exact version/
peer/license review completed; runtime licenses are MIT/ISC/BSD-3-Clause and lockfile changes limited
to new graph packages. First 214 backend cases passed; current title/namespace/all-state
browser acceptance remains active. Initial browser locator was overly exact for a sentence
that already displayed insufficient evidence; corrected without relaxing assertions.

Preserve development emulators/logs and avoid app/package edits while browser QA runs.
Use isolated ports and pinned Chromium. No M03 tag/M04 work until all protected gates.

M03 final full suite passed 219 backend cases plus eleven Chromium journeys (230 total).
Memory module branches: projection/schema/routes 100%, repository93.58/service96.29/
topology94.59; covered global lines99.41/branches97.12. All source topics remain; title
correction and generated-node namespaces are tested. Dashboard now uses real owner memory
counts and a deep-linked evidence next action. Legacy large roadmap Kanban gained
explicit 50-card paging after its unchanged a11y journey exceeded the existing timeout;
all tasks/exports remain available, with More/Fewer behavior tested.

A focused run overlapped a shared-contract rebuild and hot reloaded the browser; static
builds/checks are now fully awaited before QA. No thresholds/assertions/timeouts were
relaxed. Current focused pan/safe-text assertions and readable dark capture are finishing
on unchanged product source. Full dependency review retains all20 MIT/ISC/BSD-3-Clause
notices in the public build. No paid provider call/deployment or M04 implementation.

Final focused M03 follow-up passed both browser journeys, including actual pan-transform
change, graph readiness after reload, safe notes and dark evidence capture. Earlier
export-stalled follow-up remained unverified until this clean rerun; no timeout/assertion
was relaxed. One test-launch approval review timed out and the allowed single retry
succeeded. Full230 plus focused checks pass; visual review completed. Ready for staged
review/publication and protected CI/integration/tag gates.

## Verified M03 release — 2026-12-05

M03 release: b36c355244faba977eb032310a5cbb4181170e85, tested tree 59feadd2d3c77a9f4d67a04cbb09cc91490609a6.
Protected PRs #11/#12 merged; exact main CI 47432043549 passed. Annotated
milestone-03-complete object 5031093b72e1a01f9e2b5e80182d84c09cb4b6a5 peels to that main commit remotely.
Machine evidence: .project/verified-milestones.json. This subsequent documentation
checkpoint records external proof; verify its own publication/CI from current GitHub
metadata without embedding its own SHA. ADR-006 protections remain enforced.

230 unique functional cases and focused graph checks pass. All critical memory modules
meet the 90% branch target. No deployment, paid call or M04 implementation. The post-tag
checkpoint corrects FR-025 traceability to the implemented/tested graph UI and preserves
all 207 requirements and remaining live mentor/grading/cloud dependencies.

## M04 implementation under verification — 2026-12-05

Verified final M03 main 55b20cf/CI 47434301870 and annotated remote tag before creating
milestone/04-ai-mentor from verified develop with main ancestry. Read full §§9–10,
architecture/security/retention/test requirements and ADR-007. Added the complete M04
contract, strict sessions/stages/context/quotas and safe UI; source/tests are uncommitted.
No dependency installation or real provider request. Formative practice never grants mastery.

178 unit/HTTP cases pass with socket permission. Focused emulator fixture base64 corrected;
39/40 then passed, with one invalid cyclic-prerequisite test corrected to be acyclic. Full
corrected emulator/coverage/browser/visual/security/source and real-provider gates remain.
No assertions/timeouts/thresholds relaxed. QA logs are separated from development logs.

M04 final full local acceptance passed 291 backend (184 unit +107 real Firebase integration)
and thirteen Chromium journeys, 304 total. Focused explicit keyboard/visual follow-up
passed both mentor journeys without counting them twice. Lines99.42/branches97.05;
context/policy/routes/contracts100, repository96.24, service95.45 branches. The first full
browser run caught an actual dark-mode inline-link underline problem in memory details;
fixed and old assertions pass. Checkbox/radio visual layout corrected. Normalized fresh
checkpoint scenarios, 24-hour request cache expiry, guided application outline-order gates
and trusted evidence/advice graph revision fencing are verified. No new dependencies.

Fresh audit: zero runtime/high/critical, fourteen known moderate dev-tool findings. Real
selected-model quality/terms/usage remains pending; owner was asked provider/exact model
and secure local configuration, never a key in chat. Prepare reviewed draft publication,
exact remote CI and external PR evidence. No M04 completion tag, merge or M05 work.

Owner selected Claude (Anthropic) and Gemini for real evaluation. Exact model IDs and
secure local connection setup remain unknown; asked which is configured first without
requesting a key in chat. Existing settings use one selected connection at a time; each
provider/model gets separate evaluation evidence. No automatic provider routing was implied.

A final optional full unit rerun was not launched because automatic permission review
timed out. The changed pure renderer suite was run without socket permission instead:
21/21 passed; the previous full 291-backend/13-browser run and final focused browser checks
remain green. No approval bypass or reduced assertion. Local development services were
stopped when checked; started owned demo-only emulators 9099/8080/9199 and web/API
5173/3001 with explicit local overrides for the owner's secure provider setup. Health
checks return 200. Logs live under /tmp/competencyprep-m04-preview-* and the ignored
.local/preview/m04 directory; preserve them and the running services during evaluation.

## Emulator startup diagnosis — 2026-12-05

Owner supplied screenshot and requested an actual startup reproduction. Reproduced the
second launch exit 1: Auth 9099/Firestore 8080/Storage 9199 already occupied; hub/log fallback
4401/4501, then "Could not start Authentication Emulator, port taken." Identified owners
as the existing preview processes. Confirmed functional Auth/API/Firestore/Storage with
a fresh synthetic fixture and cleaned only its records. Fresh Java 21 QA startup on
9299/8280/9399 succeeded and shut down only its own services; original preview remains.
Java 25 Unsafe warnings are separate from the fatal port collision. No process killing,
student/provider-record inspection, rules override, data reset or dependency installation.

M04 source 84f27f361ab7d2bcc55e883c6ea778f5fbcc556a and exact push/PR CI verified;
draft PR 15 remains pending real Claude/Gemini evaluation. Updated resume state from
publication to provider evaluation. Detailed diagnosis: EMULATOR_STARTUP_CHECKS.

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


## M05 initial assessment core — 2026-12-05

Owner explicitly deferred keys and instructed moving on. ADR-010 records the progression
exception without declaring M04 complete. Protected PR15 merge6ad3c84/develop CI47523261139
passed with matching tested tree; created milestone/05-assessments from it. Main and tags
unchanged. Added tested public contracts/private reviewed bank validation, deterministic
objective grading, explicit practice NSCT rounding and max-flow paper selection.50 new
cases and234 total unit cases pass; focused lines99.29/branches97.22. Initial programme
export collision/negative-zero issues fixed; residual-reassignment fixture strengthened.
Full regression and publication evidence live in M05_ASSESSMENT_CHECKS. No routes/bank
persistence/attempts/mastery/Part B/UI are implied; next immutable publication with audit.


## M05 persistent bank/rubric publication — 2026-12-05

Verified core57c5946 exact remote, push CI47524229847 / PR CI47524300271 and draft PR 16.
Added protected publication/metadata APIs, immutable version/replay/audit transactions,
normalized-stem claims, exact curriculum/topic/rubric checks and separate objective keys.
All ten formats now have reviewed persistent definitions. Private keys/material never
appear in responses, including for publishers. Direct rules deny all new collections.
Source index exemptions are not cloud deployment. QA fixtures use actual emulator claims.

398 unique cases passed:254 unit +131 Firebase +13 existing Chromium. First run passed
396, but direct contract branches84.21% exposed missing boundary checks. Added direct
selection/count cases and stronger replay/replica assertions; final contracts 100%, new
repository95.91%, overall97.12% branches. No thresholds/timeouts/functional assertions
weakened. Strict fixture ref objects and test typing issues corrected. No package or
provider call. See M05_PUBLICATION_CHECKS for exact scope; next trusted owner attempts.


## M05 timed practice attempts — 2026-12-05

Verified publishing ee1406b exact remote and CI 47541810222/47541815042, existing draft PR 16.
Added version-pinned owner practice attempts, fixed NSCT Part A-only/generic policies,
separate key/result snapshots, saved answer/flag revision/UUID control, server deadlines,
transactional finalization/quotas/events, safe post-submit review and own history/cursors.
Practice never awards mastery; subjective work stays pending. No proactive expiry worker,
exam UI, Part B or trusted checkpoint grade is implied. No provider key/call or dependency.

First full run passed 431 backend/13 Chromium. Service coverage gaps prompted controlled
real-database create-interleaving/source-corruption cases and a same-version curriculum
topic integrity guard. Final backend acceptance passes 433 cases; accompanying browser
traces exposed ERR_NETWORK_CHANGED during bootstrap for two journeys. Fresh full browser
rerun passed all 13 journeys: 446 unique cases overall, lines 99.21%/branches 96.69%.
M05_ATTEMPT_CHECKS records the interruption and successful rerun. Strict grading outcome types, test Identity import and
Vitest each-table shape were corrected; assertions/timeouts/thresholds retained. Next full
trusted checkpoint/mastery, legacy/Part B/UI work remains in the M05 implementation plan.


## M05 checkpoint grading core — 2026-12-06

Verified timed practice 3fcd0ed remote/tree and push CI 47614611503 / PR CI 47614614369;
updated draft PR 16. Started the next required checkpoint work with strict bounded versioned
definitions, verified curriculum-publisher configuration checks and exact reviewed material
binding. Deterministic objective gates default to 80%; practical integer-weighted levels
require every criterion and every question to pass. Human/AI attribution, exact untrimmed
UTF-16 quote spans, entire-response hashes and unique evaluation bindings are validated.
Calculation returns correction/pending/pass but never writes memory or grants mastery.

351 unit checks (77 new) pass. An unprivileged run exposed existing HTTP listener EPERM;
socket-enabled regression passed without changing assertions. Type/lint/format/build and
strict extra test typing pass. The cleared temporary QA config/cache required reconstruction
and restoring the pinned Chromium build. Final acceptance passes 523 cases (351 unit + 159 Firebase + 13 Chromium), with core/
contracts 100% coverage and overall lines 99.24%/branches 96.88%; full browser 1.6 minutes.
M05_CHECKPOINT_CORE_CHECKS records setup findings, all remaining gates and the fact that
development preview/emulators were already stopped when health was checked.
No new dependency/provider call, student code execution or database mutation is introduced.
Next persist approved definitions/owner checkpoint issuance and durable grading/evidence
receipts; real subjective quality, remediation/unlocks and full M05 scope stay explicit.


## M05 approved checkpoint definitions — 2026-12-06

Verified core e3ee2b0 remote and CI 47624244737/47624249196, draft PR 16. Added actual
immutable definition publication/inspection and safe shared metadata/list operations.
Verified curriculum capability is checked in service/repository; source banks/keys/rubrics
are validated but never serialized. Canonical references/defaults and lowercase actor-
scoped UUIDs bind immutable content. Version/request/approval audit are transactional;
exact retry preserves original approval, including across replicas or lost source records.
Corrupt definition/metadata/binding/approval and orphan audit/request state fail closed.

Type/lint/format/build and strict extra test typing pass. Tests needed explicit string UUID
and JSON-body helper types to express tampering. Automatic review timed out before QA
launch; one allowed retry started isolated acceptance. Full results belong in the new
M05_CHECKPOINT_PUBLICATION_CHECKS. No provider key/call, code execution, paid activation or
cloud index deployment. Next trusted owner issuance/evaluator/result/evidence integration;
practice/mastery and complete milestone scope remain unchanged.

Publication final acceptance: 353 unit + 181 Firebase + 13 Chromium = 547 unique cases,
24 new. Critical publication modules100% coverage; global lines99.27%/branches97%.
The first run's wrong-kind fixture also duplicated an ID across objective/practical lists;
using disjoint references reached the intended422 rejection. Expectations were retained;
the full rerun passed on unchanged app code. Foundation3903/30 negative-private guards,
secrets and high-severity audit passed. Known 14 moderate tooling findings/build warnings
remain. No source/app/package edit during browser QA; exact current CI remains external.


## M05 owner checkpoint sessions — 2026-12-06

Verified approved definitions 570d79a exact remote and CI 47632558888/47632563058. Added
separate owner session contracts/store/APIs with actual approved source and owned-memory
map/prerequisite checks, pinned questions/rubrics/keys, UUID/revision response saves,
fixed server timing and transactional immutable objective submission. Practical review
stays pending and no M03 receipt/mastery/unlock is emitted. Source validation is shared
without impersonating a curriculum admin. Common response/immutable-paper helpers now
accept the two explicit domain state types; practice's public flags/policy stay unchanged.

369 unit cases pass; first actual backend572 cases pass (203 Firebase),38 new. Type/lint/
format/build/extra test typing pass after Supertest helper types were narrowed to object.
Browser/final review is running, including existing memory-map identifier semantics.
Exact results/findings belong in M05_CHECKPOINT_SESSION_CHECKS. Private fixtures only,
no provider key/call, new dependency, deployment or code execution. Next trusted practical
evaluator/results and atomic M03 receipts; all remaining M05 scope stays explicit.

Final owner-session acceptance passes 586 unique cases (369 unit + 204 Firebase +13
Chromium), 39 new. Source/policy/routes/contracts 100%; service 96.96% branches/100% lines;
repository 93.33% branches/97.36% lines; global 99.26% lines/96.87% branches. Review caught
lowercasing of M03 map IDs; preserving the existing opaque ID fixed compatibility. A real
uppercase-map issue/read/retry/rebinding regression passes. Individually valid large
questions exercise aggregate paper bounds. First full 585 passed before the fix; final
full 586 passed afterward. All static/secret/dependency gates passed. No app/package edit
during browser QA, private record access, dependency/provider call or deployment. New
exact remote/CI evidence must remain external to its own commit; PR 16 stays draft.

Implementation ce50351 exact remote/tree and push/PR CI 47640815110/47640820014 passed.
Made the mixed-case fixture deterministic with a valid leading hex A, avoiding reliance
on random UUID letters. No runtime code changed; full 586 local cases reran successfully
(573 backend, 13 browser; 131.85 seconds/2.0 minutes). Test-only follow-up needs final exact
head CI proof externally. Resume practical evaluator/results and atomic M03 receipts.


## 2026-12-07 — complete local M05 workflows; final publication pending

Owner explicitly requested full M05 completion. Implemented practical/human evaluations
and atomic objective/practical/repeat-revision receipts, stricter checkpoint gate provenance
in memory projection, corrective mentor/approval-based roadmap links, separate historical100
and diagnostic modes, written-practice evaluation, Part B task/writing/AI lock/double evaluation/
private moderation sampling/assessor queue, question proposals/reports and exam/history UI.
The full intermediate635-backend/16-browser run passed. Dark inline links, navigation response
handling and test locator races were fixed and tested. New recursive map-order digests keep
Firestore ordering from invalidating new records; legacy hashes/foreign map IDs stay intact.
Final post-review suite log is /tmp/m05-final-acceptance3.log. Record measured final coverage
and publish only after all required local gates pass. M04 real provider proof remains owner-
deferred; source human calibration/locked-client/cloud proof remains unexecuted. No fabricated
ratings/official questions, no paid call/deployment, no M04/M05 completion tag or M06 start.


Final local M05 acceptance:649 backend cases and16 prior/full browser journeys passed;
final affected M05 journeys passed again with rubric evidence and code indentation.
Unique total665, global lines98.96%/branches96.33%; critical new module branches92.30–100%.
Legacy100 persistence/penalty/expiry, stricter memory gates, canonical map-order hashing,
AI locks/budgets/races and audited distinct human moderation are real tested code. Final
source build/strict typing/lint/format/static/security gates pass. Publishing/exact CI/
protected PR16 integration remains next; no external calibration/tag/production claim.

Staged review additionally corrected lastSuccessfulAt/revision scheduling: a numerical
score that failed its explicit checkpoint gate no longer resets a successful revision date.
The final full backend run passed649 cases (33 files), global branches96.33%; the final
three affected browser journeys passed, with665 unique cases including the full prior16
browser regression. Source/private-artifact/secrets review is complete; publish next.


## M05 implementation publication — 2026-12-07

Implementation3f9f7ab1abf545c91ee3274a1d28ae24e19454ac was committed/pushed after
staged whitespace/private-artifact/secrets review. GitHub confirms matching tree
c8a5efc2a856f0f86e34a95c8ecd48c6608e7f32. Push CI47700277669 and PR CI47700283033
passed; the complete run reran649 backend cases and16 Chromium journeys (665 unique).
PR16 was rewritten around the complete local implementation and marked ready. Current
PR refs/checks, protected merge and develop CI are authoritative for this documentation
follow-up. Main/tags remain M03; M04 live proof and M05 source human/semantic calibration
remain unexecuted. Do not repeat completed modules or request keys before owner readiness.


## M05 offline calibration preparation — 2026-12-07

Rechecked protected PR16 merge48c2bf7ac8926faf7b501636a1ec698745016fd9 and exact
develop CI47881634695 (649 backend+16 browser); tree885045fc8e05ec3938a1ec691105353de2e4f2bc
matches the tested PR. Started milestone/05-calibration from this verified develop.
Source PDF page21 was reread as specification data. Added the anonymous offline pilot
level calculator, operator worksheet and17 synthetic regression cases to CI. It compares
four separate AI/human pairs and the human baseline against source70%/95% targets, rejects
duplicate/private/malformed/configuration-mixed inputs, binds observations/framework by
digest and never authenticates labels or authorizes closure. Standard-library trace shows
99.3% statement lines; branch coverage is not measured for Python. CLI works outside the
repo with an empty environment. No app runtime, dependency, provider call, real human
labels or deployment changed. Tool publication/exact CI/protected integration must be
verified through current GitHub refs; M04/M05 external closure and release tags stay open.


## M06 revision checkpoint implementation — 2026-12-10

Owner replied “ok continue” to the explicit M06-with-M04/M05-sign-off-deferred question;
ADR-011/AGENTS record that scoped progression authorization. Verified PR17/develop39da9cf
and exact CI47898177760/treeac7e210b060c016d73b0a0034558a9126788a8b8, then created
milestone/06-revision-placement from that develop. No completion gate was waived.

Implemented private manual material CRUD/search/folders/subjects/bookmarks/export, daily
flashcard queue, versioned self-reported civil-date adaptation, immutable content-free
review metadata and opt-in on-demand in-app reminders with transactional dedup/frequency
fences. No M03 grade/evidence adapter exists for self-ratings. Added strict contracts,
protected runtime OpenAPI and app wiring, React route/nav and synthetic unit/Firebase/
browser journeys. Initial667 backend pass, branches96.39%; final added review-race/rules
checks and affected browser rerun are underway. Initial18-browser run17 passed/one material
selector timeout; role-based locator fixes it without product/security/assertion weakening.
Build/type/lint pass; explicit test-helper typing was corrected. No dependency install,
real provider, student execution, paid activation/deployment or private dev record access.
Full M06 remainder stays in M06_IMPLEMENTATION_PLAN; source/live closure stays deferred.


Final first M06 local acceptance:669 backend cases across35 files and both affected
M06 browser journeys pass; with the earlier16 browser regressions this is687 unique
app cases.17 existing offline-calibration tests remain separate. Global lines98.97%/
branches96.42%; new policy100/repository98.14/service95% branches. Added a real competing
review-key race and direct client read/write denials. Exact note-flow combobox locator
fix passed persistence/export/edit/delete/account-isolation checks; no timeouts/assertions
were weakened. Mobile/dark/keyboard/axe and reminder consent/dedup/read persistence pass.
Screenshot was visually inspected. Build/type/lint/format/strict test typing/static/
secret gates pass. High audit passed after sandbox DNS failure/network retry;14 moderate
tooling advisories remain, no packages changed. App/package source stayed unchanged
during browser QA; subsequent route/test edits are formatting only. Publish current
checkpoint via normal reviewed commit/push/exact CI/protected PR, then remaining M06
modules. No completion tag/main promotion/M07 progression or external closure claim.


## M06 assessment-recorded mistakes — 2026-12-10

Rechecked clean branch/remote and first M06 head3d3a39d8b5c23fc103bb5949187079f97a9d0866
with tree6984cbe872f02d097b2a7960b43f42bd4153e27c and passing push/PR
CI48395778724/48395894606. Continue the same draft PR18/milestone branch, no new exception.
Implemented objective source adapters/import dedup, immutable source/answer snapshots,
private notes/bookmarks/search, separate retry start/resume/cancel/backend grading/history
and recorded-miss topic priorities. Wrong/unanswered objective items only; pending written
feedback and mentor formative questions remain explicit later integrations. Exact source
IDs survive case; pinned curriculum membership/names/version are checked. Annotation
drafts retain their base revision over background practice changes. No original evidence
or mastery setter, key/provider call, dependency install, code execution or deployment.

Initial688 backend run687 passed; import validation threw synchronously while a test
expected promise rejection. Import is now consistently asynchronous. Added exact source
curriculum-version regression and reran full backend; final acceptance/coverage/browser
evidence must be recorded, not inferred. Unit-only first run also hit sandbox EPERM on
existing Supertest sockets; loopback-permitted/full emulator regression is authoritative.


Final M06 objective-mistake local acceptance:691 backend/37 files and19 unique browser
journeys pass (710 app cases;17 offline-calibration tool regressions separate). Global
lines99%/branches96.56%; new policy/sources/service/routes/contracts100% branches and
repository98.59%. Real source/counter corruption, foreign owners, key omission, dedup/
quota/UUID/revision/races, immutable original results and version-separated priorities
are verified. The notebook journey also checks reload/resume, exact new grading without
changing source result, private search/account switches, mobile/dark/keyboard/axe and
unsaved-draft persistence/stale-save rejection. A role-based textbox locator corrects
getByLabel failing after reload despite the saved value being present; no assertions/
timeouts were relaxed. No app/package edits during browser QA. Screenshot was viewed.
Build/type/lint/format/strict test typing/static/guards/artifact/secrets/high audit pass;
14 moderate tooling advisories remain, no dependencies changed. Publish current accepted
checkpoint on existing draft PR18 with exact remote/required CI, then remaining M06
modules. No live provider/human calibration, paid activation, deployment or completion tag.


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

## Study schedules and reminders

Revision center now supports opt-in study reminders alongside due-card reminders.
Students can schedule exams, assessments and mock exams and include an active roadmap
in an on-demand check. The server uses private source dates, category preferences,
a daily delivery limit and a transaction to avoid duplicate notices. Storage warnings
require the M07 quota ledger. Background, email and push delivery are disabled.

The personal analytics checkpoint da912d1 on PR18 matches remote tree
895e787edf007c7c8d90dd7c84514643d08fd9a0. Push CI 50877176418 and PR CI
50877183487 passed at that commit. The PR job ran 730 backend cases and 22
Chromium journeys plus 17 offline calibration tests. The 437 unit tests are
also part of the backend run.

M06 local regression covered 733 passing backend tests and 23 passing Chromium
journeys (756 distinct application cases across the full and focused runs). The separate offline calibration suite passed 17 cases.
The new study check verifies opt-in, event creation, persistence across reload,
duplicate prevention, acknowledgment and removal. Mobile dark-mode layout and axe
passed. The new analytics journey also passed after the date and keyboard fixes.

## M06 integration and M07 development base

PR18 merged into protected develop at 1cb78464a81bc6c108dfe033ed150e4f744809d0.
The merge parents were 39da9cf and cd6acb0. The published head and merge match
tree d37e62260d9c5cac4f82c6d7f33138e721ec81f4. Push CI 50879069765, required
PR CI 50879079038 and develop CI 50880593696 passed. The PR verified 733 backend
cases, 23 Chromium journeys and 17 separate offline calibration cases in one run.
The implementation is integrated. M04 live evaluation, M05 human and live calibration
and release closure through M06 remain open. No release or completion tag was issued.
ADR-013 allows M07 development from this verified integration.

## M07 local private library

The verified M06 merge 1cb7846 is the base. DIGITAL_LIBRARY describes text upload,
inspection, retention, per-student usage and one-time study requests. See
M07_TEXT_LIBRARY_CHECKS for the test scope and the version-aware pagination fix.
Binary uploads, complex file workers and full lifecycle verification remain open.

The initial full regression passed 760 backend cases and 24 Chromium journeys.
After CSV and automatic cleanup, 43 focused library cases passed. The updated
mixed upload journey passed with local ClamAV. The offline calibration suite
passed 17 cases. Verify the complete combined regression against the exact
branch commit on GitHub.

## M07 static image support

[PR20](https://github.com/Wa-codefrop/competencyprep-ai/pull/20) is the open
M07 draft. The TXT and CSV checkpoint 756dde6 passed push run 51112323817 and
PR run 51112401035 with 776 backend cases, 24 Chromium journeys and 17 offline
calibration tests. The static image extension adds private PNG, JPEG and WebP
inspection, preview and filtering. Images require an explicitly configured
local supervisor. Text AI does not receive images. See IMAGE_INSPECTION and
M07_IMAGE_CHECKS for limits and evidence. All 48 focused library cases, six
native tests and two Chromium journeys passed locally with synthetic data.
The browser checks passed with real ClamAV and the isolated worker as well as
the CI fixtures. Check GitHub for the latest image branch commit and CI.
The working folder was recovered after an interrupted test. The original local
Git metadata and branches are preserved. All 446 tracked and pending source
files matched the recovery checkout when development resumed. A failed trace
write during the interruption was rerun successfully. Keep ordinary test runs
isolated from development services.

## 2026-12-23 — M07 theme change regression

The image branch 890931b passed push CI but failed PR20 run 51115360438. A
150 ms background transition temporarily reduced text contrast. Keep the
primary hover effect and change the theme-dependent palette atomically. The
new regression and unchanged axe checks passed twice. See M07_IMAGE_CHECKS.
The next transfer work uses separate private objects for verified parts.

## 2026-12-23 — M07 verified image repair and resumable TXT

The 9e64009 repair matched remote tree 5a8314f and passed both GitHub runs.
PR20 is still a draft. The transfer implementation uses unique private 32 KiB
parts and owner transactions after the native emulator experiment described
in M07_IMPLEMENTATION_PLAN. It resumes TXT up to 256 KiB and handles orphaned
late writes by checking the inventory against private receipts and metadata.
Larger reads use bounded generation-specific ranges after observing SDK stream
warnings. M07_TRANSFER_CHECKS records checks and limitations. Other formats,
large media and release gates remain open.

## 2026-12-23 — M07 verified transfer and optional image extension

Both CI runs on e30b8f6 passed 790 backend and 26 Chromium cases. The
published tree and links are in M07_TRANSFER_CHECKS. Reuse the tested part
protocol for PNG, JPEG and WebP only with a configured matching inspector.
The 32 KiB image default, four-megapixel and side limits, scan and decode
order, owner check and AI exclusion still apply. See M07_RESUMABLE_IMAGE_CHECKS.

Separate synthetic Office feasibility trials passed 25 DOCX and 12 XLSX
checks on the local host. The experiments in .local/diagnostics/m07-office-trials-e30b8f6
are optional, untracked and separate from the app. See draft PR20 for
their limits. Neither format is enabled. Continue with a reviewed worker
and broader writer compatibility tests before exposing either format.

## 2026-12-24 — M07 local document profiles

Verified the prior image checkpoint 7545b6f against the remote tree and both
CI runs. Added opt-in PDF, DOCX, PPTX and XLSX text previews. A shared private
socket supervisor gives every job a new restricted process. The API checks
original bytes, validates worker output and recomputes the source digest before
sharing selected lines. Only the API attaches location labels. See
DOCUMENT_EXTRACTION and M07_DOCUMENT_CHECKS. Use the committed synthetic samples
and native suites in workers/files for repeatable tests. The earlier isolated
experiments are superseded. No new packages, production deployment or live AI
calls. Keep M07 open for the remaining scope in NEXT_ACTIONS.

## 2026-12-30 — M07 short audio

Verified both document runs and resumed the interrupted opt-in WAV and MP3
work in the Desktop checkout. The original scratch directory did not survive
the interruption. Use the tracked worker and tests in AUDIO_INSPECTION.
The owner prioritizes fresh mocks and section practice after this change.

## 2026-12-30 — Fresh assessment extension

Audio commit 15e3d5cc1075488f9609a977c99f53b8244f74c6 matched remote tree
e09918dc33072c72990380ea95b229b8c57567d2 on draft PR20. Push run 52599259237
and PR run 52599268341 passed. The latter recorded 803 backend cases including
450 unit cases, 30 Chromium journeys and 17 calibration-tool checks.

The owner requested independent MCQ generation next. The new path on
/assessments shares a private reservation history across fresh papers.
Its optional planner can recommend concepts. It has no control over questions,
weights, keys or scores. Read FRESH_PRACTICE before expanding the inventory.
The qualitative cases are finite and the ten-question drills use a 15-minute
practice timer. Reviewed fixed-bank retakes keep their earlier semantics.
Continue M07 under ADR-013. There has been no live provider call or deployment.

## 2026-12-31

Fresh practice head 92eb371 passed push 52612729937 and PR 52612743061.

## Bounded audio and video

The optional local worker now checks M4A, MP4 and WebM. The owner can resume
an upload, play a short clip using authenticated byte ranges, download it
or delete it. Browser playback buffers the complete clip. See MEDIA_INSPECTION
and test-reports/M07_MEDIA_CHECKS for configuration and evidence.
M07 remains open for OCR, transcription, accessibility, longer transfers
and lifecycle verification.

Reinstall from the patched lockfile with scripts disabled. The high audit gate passes. One low and eight moderate findings remain.

## 2026-12-31 — Recognition and lifecycle checks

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

Run browser journeys separately from workspace builds. Concurrent compilation triggered a Vite reload in the first combined run. Four repeated speech trials passed with the revised worker CPU limit. Cleanup drained twelve expired reservations and preserved one active reservation.

## 2026-12-31 — Local M07 verification


All fourteen file profiles passed the owner, transfer and deletion checks.
The focused run passed 97 tests. Recognition commit 71a5b87 passed GitHub
push 52981887358 and PR 52981893099 with 836 backend cases, 35 browser
journeys and 17 separate calibration checks. See test-reports/M07_PROFILE_CHECKS
for the limits, individual reports and native evidence. PR20 targets protected
develop. Verify the final commit and the resulting merge before starting M08.
ADR-013 preserves all open release gates.

# M06 first revision checkpoint checks — 2026-12-10

Scope: shared revision contracts, revision policy/repository/service/routes, app wiring,
React material/queue/reminder interface and ADR-011 progression record. Full M06 remains
In Progress; missing modules are explicit in M06_IMPLEMENTATION_PLAN/REVISION_CENTER.

Final full backend:669 cases across35 files passed; global lines98.97%, branches96.42%,
statements98.70%, functions98.38%. Revision policy100% branches, repository98.14%,
service95%, route/contracts100%. Existing90% thresholds remain unchanged. Expanded
review-race and direct Firestore client-denial cases pass, including concurrent distinct
keys producing exactly one review history entry. Final log:/tmp/m06-acceptance2.log.

All18 unique browser journeys have passed: prior16 regressions passed the full run, and
both final M06 journeys pass in22.7 seconds. The first18-browser run passed17; the note
flow timed out on getByLabel for a native select. Its accessible combobox was visible
in the failure snapshot. Role-based selection fixed that test without changing product
functionality, assertions or timeouts. Final M06 browser log:/tmp/m06-acceptance2.log;
prior regression log:/tmp/m06-browser1.log. Later changes to routes/tests are formatting
only; exact remote CI must rerun the full suite on the final source.687 app cases are
unique; repeated runs and the410 policy cases included in669 are not added again.

Existing checks cover leap/year/DST and date-line civil dates, overdue/early/repeat/
rollback review handling,1/3/7/14/30 adaptation, UUID conflicts, stale edits/deletes/
reviews/settings, two-user material/history/reminder isolation, consent/frequency/
dedup/retention, bounded page traversal and capacity/operation overflow. Deletion
removes current text; content-free receipts cannot resurrect it. Direct self-ratings
never write M03 evidence. Browser checks include reload/export/edit/delete/account
switches, recall/reminders and keyboard/mobile/dark/axe.

Build/typecheck/lint pass; strict supplemental test typing was corrected and rechecked.
The final app build preceded Chromium; no app/package edits during browser runs.
Known bundle/compiler warnings remain, no dependency/lockfile change. Logs stay private
under /tmp; synthetic screenshots stay ignored under .local/diagnostics/screenshots.
Foundation4165/4165,28 negative integrity+2 private-artifact guards and17 separate
offline-calibration regressions pass. Format/lint, strict supplemental test typing,
source builds and whitespace pass. Secret scan passes. First sandbox audit failed DNS
(EAI_AGAIN); the authorized read-only network retry passed the high-severity gate, with
14 existing moderate tooling advisories. No installation/lockfile/force-fix occurred.
Logs:/tmp/m06-format-final2.log,/tmp/m06-lint-final.log,/tmp/m06-testtypes-final.log,
/tmp/m06-typecheck-final.log,/tmp/m06-build2.log,/tmp/m06-audit-final2.log.

Ignored synthetic mobile/dark screenshot was viewed at
.local/diagnostics/screenshots/m06-revision-reminders-mobile-dark.png. Axe found zero
violations across queue/material/reminder sections; keyboard answer reveal and390px
no-horizontal-overflow checks passed. This does not prove every assistive technology.
Exact remote head/tree/required push+PR CI/protected integration remains a gate for
this checkpoint; inspect current GitHub metadata rather than self-embedding its SHA.

Not executed: live AI quality, human calibration, all assistive-technology review, cloud/
IAM/backup restore, production retention, realistic-volume performance or deployment.
No paid provider call/activation, production data, student code execution or completion
tag. Baseline PR17/develop39da9cf exact CI47898177760 and tree were reverified.

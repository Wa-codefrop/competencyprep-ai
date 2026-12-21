# M06 assessment-recorded mistake checkpoint checks — 2026-12-10

Scope: objective source adapters/imports, immutable notebook source snapshots, personal
annotations/search, separate practice lifecycle/history and recorded-miss priorities.
MISTAKE_NOTEBOOK describes actual boundaries and remaining M06 scope.

Baseline3d3a39d exact remote/tree and push/PR CI48395778724/48395894606 passed687 app
cases and17 separate offline calibration regressions; draft PR18 remains the milestone PR.

Final local backend:691 passing cases across37 files. Global lines99%, branches96.56%,
statements98.76%, functions98.41%. New mistake policy/sources/service/routes/contracts
are100% branch coverage; repository98.59% branches/99.18% lines. Existing90% thresholds
were retained. These are not live semantic/human calibration measurements.

All19 unique browser journeys have passed:18 existing regression journeys in the full
run, followed by the final affected notebook pass (14.4 seconds,20 seconds including
startup). Total710 unique app cases; repeated runs and the419 policy cases included in
691 are not counted again.17 offline-calibration tool cases are separate. Logs:
/tmp/m06-mistakes-acceptance3.log and /tmp/m06-mistakes-browser4.log.

Earlier688-case run687 passed; a validation test expected Promise rejection but import
validation threw synchronously. The repository now rejects consistently asynchronously.
The exact pinned-curriculum guard, multi-version priority ordering/cap and public retry
lifecycle validation were also tested. Initial standalone unit tests hit sandbox EPERM
for existing Supertest sockets; loopback-permitted emulator regression is authoritative.
The full browser run initially passed18/19; getByLabel could not match the reloaded
textarea despite the correct saved value in the snapshot. Accessible textbox-role
selection fixes that test. Assertions/timeouts were not weakened; the final journey
also proves unsaved drafts survive practice updates and stale saves fail until reload.

Tests exercise actual saved practice/checkpoint results (including wrong/unanswered and
case-preserved IDs), no import before submission/deadline, foreign owner/forged fields,
immutable source bytes, UUID/dedup/races, annotation fences/privacy, strict selection
grading, pre-submit key omission, retry/cancel history and counters, quota/pagination/
overflow, malformed source/result/snapshot/counter corruption and denied direct clients.
UI journey covers submitted import/reimport, note/bookmark, reload/resume/key omission,
new correct result vs unchanged original, private search, mobile/dark/keyboard/axe and
account switching. The final journey passes all these checks.

No live AI call, human calibration, production data, student execution, paid activation,
deployment, cloud/restore/retention proof, screen-reader certification or realistic-volume
performance claim. No partial M06 tag, main promotion or M07 progression.


Build/type/lint/format/strict supplemental test typing and whitespace pass. Foundation
4229/4229,28 integrity+2 private-artifact guards,17 offline calibration cases, secret
scan and high-severity audit pass.14 existing moderate tooling advisories and existing
bundle/compiler warnings remain. No dependency/lockfile modification occurred. Logs:
/tmp/m06-mistakes-build3.log,/tmp/m06-mistakes-types5.log,/tmp/m06-mistakes-lint6.log,
/tmp/m06-mistakes-testtypes5.log,/tmp/m06-mistakes-format-check3.log,
/tmp/m06-mistakes-audit1.log.

App/package source stayed unchanged during browser QA. An ignored synthetic390px/dark
screenshot was visually viewed at .local/diagnostics/screenshots/m06-mistakes-mobile-dark.png.
Keyboard submission, no-horizontal-overflow and zero axe violations pass; this is not
manual screen-reader certification. Current exact remote head/tree/required push+PR CI
remains a publication gate; inspect GitHub metadata, never self-embed a commit SHA.

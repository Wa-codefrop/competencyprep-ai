# Testing strategy and measurable gates

M00: dependency-free static checks verify required documents, local links, source hash,
full section assignment, requirement IDs/evidence slots, exact user-brief topic coverage,
weight sum, unknown official settings, JSON state, database entity coverage, endpoint
policy inventory and cost arithmetic. Review architecture/security boundaries manually.
These checks validate the supplied-scan transcription/hash and mappings; they do not
automatically read scanned pixels, authenticate issuance or verify runtime code.

M01 onward: Vitest/Testing Library for UI/domain; Supertest for API; Firebase Emulator
Suite for Auth/Firestore/Storage integration; Playwright for full journeys and axe;
typecheck, ESLint, formatting, frontend/backend builds, dependency and secret scanners.
Pin compatible versions and commit lockfiles before reproducible CI. Never connect CI
to production. Use two synthetic accounts plus anonymous and capability-scoped admins.

Business/security coverage target: >=90% branches for scheduling/date, grading,
mastery, authorization, validation and quota modules; >=80% for other business logic.
These are planned thresholds once code exists, not measured coverage. Do not game
coverage with pass-through tests. Every critical abuse scenario gets an explicit test
even when coverage meets its number. Do not disable legitimate failures.

| Milestone | Functional/boundary proof | Security/regression proof |
|---|---|---|
| 1 | Register/login/Google/logout/verify/reset, protected routes, env failures/builds | Invalid/expired/revoked tokens, roles, two-user access, denied rules, log redaction |
| 2 | All topics/weights, leap days/DST/date ranges, rest/commitments, impossible deadlines, manual/hybrid edits | Owner checks, optimistic races, completed-task/history preservation, official exclusion warning |
| 3 | Evidence/mastery/confidence distinction, DAG cycles, graph/list states, deletion/history | No client score changes, two-user memory access, accessibility |
| 4 | Five stages, bad JSON, timeouts, outage saved-data access, token/quota races | Injection, cross-user retrieval/cache, no answer/key leakage, provider secrets |
| 5 | Versioned NSCT 120-min approximate 50–70 MCQs/75–25 core-domain/joint cognitive-GA allocation, separate 30-min prompt rubric, deterministic grading and timer races | Pre-submit key protection, immutable attempts, gated unlocks, unauthorized scores |
| 6 | Revision 1/3/7/14/30/adaptation, timezone, dedup reminders, analytics fixtures, interview feedback | Note isolation, label estimates/AI, regression through previous journeys |
| 7 | Every enabled format, upload resume/quota reservation, extraction/OCR/transcription consent, delete | Signature/MIME/size mismatch, two-user downloads, quarantine, document injection |
| 8 | Format/visual accuracy corpus, target-size honesty, retry/output validation/expiry | Egress/metadata denial, filesystem/process/CPU/memory limits, bombs/traversal/command injection |
| 9 | Dedup events, consent withdrawal, funnel zero denominator/cohort fixture, leads/unsubscribe/export | Capability escalation, sensitive metadata rejection, spam/rate limits, audited exports |
| 10 | Full authorized local/staging security regression and backup restoration | Threat-model/rules/IAM/dependency/secret review; resolve exploitable high/critical |
| 11 | Student/admin E2E, responsive/browser/keyboard/screen reader, measured load, rollback/restore | No auto-production deployment, approved identity/environment, cost safeguards |
| 12 | Requirements/evidence/tag/remote audit and clean-agent resume drill | Release gates/limitations agree with actual artifacts |

Manual evidence records browser/device/profile, test data, steps and observed outcome.
Screenshots are useful evidence but not proof of functionality by themselves. Authorized
ZAP/load scans target only local or explicitly approved staging services with bounded
rates. Never test another system because it is reachable.

Production gates additionally require deployed configuration/IAM/rules checks, backup
restoration, rollback drill, privacy/terms review, monitoring/alert verification and explicit
deployment approval. Not-run checks remain Unverified with reasons in milestone reports.

ADR-008 source guards preserve the historical 149-topic/100-MCQ snapshots but reject
that fixed count as the active NSCT default. New pattern checks cover all ten programme
course lists, rational 25/3 domain shares, part-scoped GA numbering, separate score
reporting and no invented overall pass mark. Read-only pattern reference tests are not
M05 exam assembly/grading/security completion evidence. Unknown final paper count,
rounding/combined scoring arrangements remain explicit until supported.

The dependency-free offline M05 calibration calculator has its own synthetic regression
suite: python3 scripts/test_assessment_calibration.py. CI runs it with the foundation
guards. It tests exact threshold arithmetic, fixed denominators, private-content and
malformed-input rejection, stable configuration identity and explicit non-certification.
Its cases are separate from the existing649 backend/16 browser journeys. Actual30–50
script/two-human/live-judge quality evidence remains unexecuted; see ASSESSMENT_CALIBRATION.


M06 revision checkpoint tests cover civil-date/leap/DST adaptation, overdue/early/repeat
reviews, exact self-report/mastery separation, transactional UUID/revision/quota races,
owner isolation and direct-rule denial, bounded pagination and reminder dedup/consent/
frequency/retention. Chromium journeys cover persistence, plain-text export, edit/delete,
sign-out isolation, keyboard recall, opt-in reminders, mobile/dark layout and axe. Exact
executed status belongs in M06_REVISION_CHECKS, not in a claim that all M06 is complete.


M06 assessment-recorded mistake checks cover real saved practice/checkpoint sources,
submission/deadline/owner integrity, dedup and quota transactions, immutable originals,
private annotation search, exact multi-option grading, distinct-key races/cancellation,
public retry-state invariants, version-separated priority denominators/ordering/caps and
client-rule denials. Browser acceptance exercises import/reimport, note/bookmark/search,
resume/new result versus unchanged original, keyboard/mobile/dark/axe/account isolation.
M06_MISTAKE_NOTEBOOK_CHECKS records executed results and real remaining limitations.

M06 schedule checks cover simultaneous requests, repeated creates and deletes,
separate owners, empty and paused plans, changes of timezone, event capacity,
read acknowledgments, stale preferences and retained source IDs. Browser coverage
includes mobile, reload, cancellation and keyboard-accessible regions. Analytics
checks include real graded sources, moderation, separate civil days and 40,000
logged sessions. See M06_REMINDER_CHECKS and M06_ANALYTICS_CHECKS for results.

M07 uses synthetic owner accounts and content, isolated Storage and Firestore, real local ClamAV for an opt-in browser run, fixed document and image test sockets in CI, and a synthetic model for citation, consent and Part B checks. Keep real provider quality, scanner freshness and cloud security unverified until separately tested.

For M07 document changes run both native suites from DOCUMENT_EXTRACTION.
Repeat library.spec.ts with the fixed sockets and with ClamAV and the private
supervisor. Test blank source positions, slide relationship order, sparse cells,
malformed containers, size and expansion limits, worker errors, deletion during
extraction, disabled formats, stale consent, unselected text and invented quotes.
Record native and CI evidence separately in M07_DOCUMENT_CHECKS.

## Fresh practice regression

Exercise all programmes and concepts, independent arithmetic checks,
mixed mock and drill rotation, replay, concurrent creation, corruption,
owner isolation and AI-free fallback. Use synthetic plans for provider
checks and verify mobile review filters and retries. See
test-reports/FRESH_PRACTICE_CHECKS.md for the executed scope.

## Short clips

Run the library integration and browser suites with deterministic scanner
fixtures. Independently run the real local decoder suite and repeat playback
with the real scanner and supervisor. Keep CI and native results separate.
See [media checks](test-reports/M07_MEDIA_CHECKS.md).

## Recognition

Use synthetic scanned pages, silent clips and fixed locally synthesized
numbers. Check one-use consent, fresh preview digests, malformed speech
times, quota charging, UI reset and exact source anchoring. Include the
native speech journey on a host with reviewed assets. See M07_RECOGNITION_CHECKS.

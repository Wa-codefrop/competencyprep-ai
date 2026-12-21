# Milestones and acceptance gates

M00–M03 are Complete (verified remote completion tags); M04 live verification/closure is deferred; M05 release closure is In Progress; M06 is In Progress under ADR-011; M07–M12 are Not Started. Source §30 defines full scope; summaries below never waive those requirements. Every milestone normally depends on previous verified completion. ADR-010 permits
M05 after a verified M04 development checkpoint while live-provider verification and
M04 release closure stay deferred. ADR-011 also authorizes M06 while M04/M05 external calibration/sign-off remains open.

Shared completion gate: applicable functional/integration/E2E/security/regression checks, builds/type/lint/format/scans where code exists; docs/memory/state/matrix/report; reviewed Git commit; verified non-force GitHub push; required CI and PR/merge; annotated remote tag. Unavailable checks stay unverified; ADR-010 through ADR-013 record the owner instructions on deferred evidence and progression after protected integration.

| Milestone | Scope and acceptance | Status |
|---|---|---|
| M00: Discovery, architecture and planning | All required artifacts exist; every source section is assigned; schema/API/security/cost feasibility reviewed; official syllabus read and compared; GitHub identity/permissions and remote content verified. | Complete |
| M01: Project foundation and authentication | Auth lifecycle, verified-email gates, roles, two-user isolation, denied Firestore/Storage rules, environment guards, structured errors/logs and responsive accessible foundation pass emulator/API/UI/build/CI checks. | Complete |
| M02: Curriculum and personalized roadmap engine | Active framework course/CLO/topic import and legacy-topic preservation validated; manual/hybrid/template roadmaps persist; calendar/timeline/all requested views/exports, rest days, timezone, impossible schedules, prerequisites and approved rescheduling preserve evidence. | Complete |
| M03: Student memory map and learning progress | Graph and accessible list expose evidence-driven mastery/status/history; DAG/filter/export/deletion and two-user isolation tests pass; no client score setter. | Complete |
| M04: AI mentor integration | Five-stage mentor, bounded owner context/private cache, model/prompt schemas, quota reservations, injection tests, outage fallback and provider usage accounting pass with authorized provider evaluation. | In Progress |
| M05: Assessments and mock examination engine | Versioned question/rubric bank; >=80% objective checkpoint plus rubric gates; deterministic grading, immutable submission, server timer/race handling and versioned NSCT Part A approximate-count/core-domain/cognitive-GA mocks and separately assessed Part B prompt tasks pass (ADR-008). Local engine/UI/evidence integration accepted;649 backend +16 browser cases pass. Protected PR16/17 implementation merges and exact develop CI are verified; live semantic/human calibration and release closure remain unverified. | In Progress |
| M06: Revision, placement and student analytics | Spaced repetition, flashcards, notes, mistakes, placement coaching, personal analytics and timezone-safe deduplicated in-app reminders pass meaningful fixtures and privacy tests. Private revision, generated materials, objective and formative imports, coaching, analytics and in-app reminders are implemented. See M06_REVISION_PLACEMENT_REPORT for verification and release gates. | In Progress |
| M07: Student digital library | Each enabled document/image/audio/video format passes signature/MIME/size/quota/resume/private download/delete tests; consented extraction/OCR/transcription/grounding cites real source anchors. | Not Started |
| M08: File conversion and compression toolkit | Requested file operations are implemented or explicitly unresolved (never silently waived); accuracy and license review pass; sandbox egress/metadata/filesystem/process/time/memory limits and cleanup proven. | Not Started |
| M09: Traffic analytics, leads and administration | Consented allowlisted traffic events, idempotent aggregates/funnels, lead consent/unsubscribe, scoped admin/export/audit/usage controls pass negative and fixture tests. | Not Started |
| M10: Comprehensive security hardening | Threat model, Auth/API/rules/storage/AI/workers/cloud/CI/privacy/supply chain reviewed; authorized security tests and backup restore executed; exploitable critical/high issues resolved. | Not Started |
| M11: Performance, deployment and production readiness | Measured performance, responsive/accessibility/browser journeys, monitoring/cost controls, immutable authorized staging deploy, backup restore and rollback verified; production requires explicit approval. | Not Started |
| M12: Final verification and handover | Full traceability audit, source/docs consistency, all milestone evidence/CI/commits/tags, handover and replacement-agent resume drill verified; release limitations and cost plan are accurate. | Not Started |

## M00 specific verification

Required architecture covers UI, operational database, API policies, ownership, private storage, processing isolation, AI context, learning graph, analytics/lead privacy, environment separation and recovery. Documentation must support a clean agent handover. Cost assumptions use current official references and distinguish calculated estimates from unknown regional costs. Preserve all user topics. The supplied five-page institutional scan has now been visually read and compared, with checksum/local archive and 149-topic transcription evidence. Source comparison is verified for that supplied artifact; independent issuance authentication is not claimed. Branch policy, merge and remote completion tag remain required gates.

## Practical release sequence

Educational MVP is M01–M05. Review authorized staging readiness at that point; enable later modules only when their actual capability and security tests pass. M06–M09 extend the platform. M10–M11 establish production release evidence; M12 performs complete handover. Actual production deployment and paid activation remain separate approvals. A successful push has no deployment side effect.

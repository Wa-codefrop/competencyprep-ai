# Assessment engine — initial internal core

Implemented: packages/contracts/src/assessment.ts and apps/api/src/assessments/
questions.ts, blueprint.ts, assembler.ts. Tests: assessment-core.test.ts and
assessment-assembly.test.ts. M05_IMPLEMENTATION_PLAN retains all remaining scope.

Public question contracts carry stable question/version/course/topic/option IDs, kind,
marks, Part A cognitive/GA tags and practice provenance. Unknown fields, duplicate IDs/
normalized option text and invalid true/false sets fail validation. Public answers accept
only unique selected option IDs. Rubrics require distinct weighted criteria totaling 100,
five level descriptions and minimum levels; no subjective grader is implied by a schema.

Private bank validation checks referenced unique keys, exactly one correct option for
single-answer formats, publication review metadata, normalized duplicate prompts and
bounded manifests. Actual capability-gated immutable publication and metadata access
now exist; see ASSESSMENT_PUBLICATION.md. Public DTO construction validates and clones only
the nested public question; keys/explanations/reviewer metadata remain in API-only types.
The publication repository enforces immutable versions and atomic role-bound audit.

Objective grading uses exact option-ID sets, all-or-nothing multi-select credit and integer
ten-thousandths of a mark. Unanswered is zero, a wrong answer uses configured 0–10000
basis-point penalty, and correct answers receive full marks. Zero penalty returns positive
zero. It never runs question text, submitted code, AI or network actions. This is a pure
backend calculator, not an authorized score mutation or mastery/attempt endpoint.

NSCT blueprint policy and source rational shares are detailed in M05_IMPLEMENTATION_PLAN.
All50–70 counts and ten programmes preserve thirteen courses and six supported joint
cells, with derived actual margins. Paper assembly filters to reviewed four-option,
single-answer, one-mark items and uses max flow to satisfy both quota axes. It fails
closed when capacity cannot satisfy them, even if the total bank size is sufficient.
Private-seed hashing randomizes candidate/question/option order deterministically for
retries. Keys, reviewer metadata and seed never enter publicPaper. The backend return
also contains privateQuestions: NEVER serialize that entire internal result to a client.

Publication APIs and persisted versions/manifests are implemented. Not implemented:
trusted assessed memory receipts, Part B evaluation/
AI lock, user question reports and exam UI/history. The shipped bank has no fabricated
official questions; all current assessment examples are synthetic test fixtures. Existing
Firestore client deny rules remain. No private student/provider data, live model call,
new dependency, isolated code executor or deployment was used.


Timed mixed-format practice and NSCT Part A-only practice attempts now persist issued
snapshots, saved answers/flags, server deadlines and immutable objective results. They
remain practiceOnly/mastery-ineligible; subjective results are pending. See
ASSESSMENT_ATTEMPTS.md and M05_ATTEMPT_CHECKS.md for actual APIs, races and limitations.
Exam UI and full trusted checkpoint/Part B/legacy exam policies remain future work.


Checkpoint configuration/material validation and objective/practical arithmetic now have
an internal core: CHECKPOINT_GRADING.md. It verifies response/quote/version bindings and
never writes scores or mastery. Student checkpoint issuance, approved policy persistence,
evaluation orchestration, trusted M03 receipts and remediation/unlocks remain integration
work; the existing practice result is not promoted to a trusted checkpoint.

## Owner-requested fresh practice extension

See [Fresh practice](FRESH_PRACTICE.md) for locally generated NSCT Part A
mocks and drills. The generator uses the current blueprint and independent
formula keys. Generated keys require a matching practice source. Published
bank checks, diagnostic and checkpoint requirements remain in force.

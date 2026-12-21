# Assessment-recorded mistake notebook — M06 checkpoint

The notebook complements the student-authored notes in REVISION_CENTER. It imports
incorrect and unanswered objective questions from an owned, authoritative submitted
practice/mock/diagnostic paper or approved topic checkpoint. The original paper, result,
keys, evaluation and M03 evidence are never changed. Source snapshot/answer provenance
is immutable; personal correction notes/bookmarks and later practice statistics are separate.

The source is the supplied brief §13, implemented under ADR-011. This is partial M06,
not live-model/human calibration or release closure. No generated content, provider call,
student execution, paid activation or deployment is involved. Written rubric feedback
and mentor formative questions are not silently represented as objectively graded errors;
their integration and other remaining modules stay in M06_IMPLEMENTATION_PLAN.

## Import and source boundaries

POST /mistake-imports accepts only source.kind (practice/checkpoint) and source.id, plus
a UUID Idempotency-Key. The actor uid comes from the existing revocation-checked API
identity. Static adapters call the existing owner-scoped attempt/checkpoint services,
which validate stored submission/snapshot/result integrity. Before the original deadline,
an active source fails409 without key disclosure. Existing server access may materialize
an elapsed deadline, after which the backend result is authoritative. No client-supplied
question, key, grade, owner, source snapshot or AI-selected query is accepted.

The adapter pins the exact source curriculum version, resolves human-readable course/topic
names, and verifies that each imported question belongs to that version. Correct objective
and pending written questions are excluded. Each original answer selection must agree
with the saved incorrect/unanswered outcome and valid reviewed options. Corrupt/mismatched
source data fails closed. Foreign/absent resources return404. Foreign source IDs are
preserved exactly as returned by their original repository; new notebook UUIDs normalize
case without changing historical resource identity.

A deterministic occurrence ID binds source kind, authoritative attempt ID, question ID
and question version. Reimporting the same occurrence cannot duplicate it; the same
question in a different original attempt remains a separate learning-history occurrence.
Imports read all existing occurrence records before writing and atomically commit all
new entries/counts/receipt or none. A changed pinned snapshot fails503 instead of rewriting
history. Empty imports are legitimate when there were no objective misses.

## Private storage and bounded queries

All collections below users/{encodedUid} remain inaccessible through browser Firestore
rules, including to their owner. Current server-side collections:

| Path | Contents and limits |
|---|---|
| assessmentMistakes/{UUID} | Immutable source/question/original answer/explanation and source digest; separate personal annotation/revision and backend retry statistics;1,000 occurrences/account |
| mistakePractice/{UUID} | Separate issued question and pinned source digest; active/submitted/cancelled status; immutable result only after submission;5,000 retained retries/account |
| mistakeOperations/{UUID} | Request digest and content-free import/annotation/start/submit/cancel acknowledgement;20,000 successful operations/account |
| private/mistakeWorkspace | Transactional occurrence/retry/operation counts and one active retry ID |

Imported snapshots retain original question text and result explanation as private learning
history; they are not copied to operation receipts/logs. Annotation notes are student-authored
and capped2,000 UTF-16 units. Their text is not copied to receipts. This checkpoint adds no
source-result deletion, notebook-history deletion, account erasure or cloud retention worker;
original evidence cannot be rewritten by deleting or resolving an annotation.

The list reads at most1,001 documents, rejects overflow, and applies owner filters with
30-item UUID-cursor pages. Filters:q (prompt/explanation/personal note), courseId, topicId,
sourceKind, bookmarked and practiceStatus. This is deliberately bounded local-workspace
search, not a measured large-scale search service. Other student-authored mistake notes
remain searchable under /study-materials. No full-collection cross-owner query exists.

## Retry lifecycle

POST /mistake-practice accepts only mistakeId and a UUID key. The transaction loads its
owned imported source, checks retained quota and the single active slot, then issues a
new retry ID and the pinned public question. Correct IDs/explanation are absent from the
active retry view. An owner may already know the original answer from source review;
this is recall practice, not a certified unseen/locked examination.

GET /mistake-practice/active resumes the same issued question after reload. Unsaved option
choices are local until submission; no answer autosave is claimed. POST submit accepts
expectedRevision and selectedOptionIds. Backend exact-set matching handles every supported
objective format, including multiple-answer questions; duplicate/foreign options and
multiple selections on a single-answer question fail400. Empty selection is unanswered.
Clients cannot supply an outcome, key, mark, mastery or submission time.

Submission atomically closes the new retry, releases its active slot and increments the
separate notebook statistics once. The immutable new result reports selection/correct
IDs/explanation/outcome, practiceOnly:true and masteryAwarded:false. It creates no M03
receipts and does not count as a trusted checkpoint or scored revision. Distinct concurrent
submit keys converge to one accepted result and one history/statistics change; reuse of
the accepted key safely replays its content-free acknowledgement. Changed-key content
fails409. Cancellation closes an active retry without result or performance increment,
releases the slot and retains cancellation metadata. Old retries never become active again.

History exposes30 metadata records/page in UUID order and a separate owned detail route
for each result. GET detail verifies the pinned question/source digest and recomputes
the saved outcome; corrupted stored results fail closed. Counters bound every mutation;
quota exhaustion is explicit429, not silent history pruning or falsified completion.

## Interface and priorities

Submitted assessment pages offer Add missed questions to notebook and a notebook link.
The revision center's Mistake notebook section also pages through owned source history
for imports. It supports correction notes/bookmarks/search/status filtering, retry resume,
cancellation/result/history, source-result links and topic priorities. Text is rendered
without raw HTML. Correction drafts survive background retry updates; a stale base revision
must be reconciled explicitly using Reload saved correction before replacement.

Practice priorities aggregate recorded occurrences by exact curriculum/version/course/topic.
Sort by the number whose latest retry is not correct, then total recorded misses, then
stable source identity. Report at most20 topics and disclose the basis. A topic can have
several original occurrences; a correct retry changes only that occurrence's retry status.
These counts exclude non-imported questions, so they are neither all-question accuracy,
full weak-topic diagnosis, M03 mastery nor an examination-readiness prediction.

## Actual protected API

Runtime OpenAPI is authoritative. All mutations need a UUID Idempotency-Key; annotation,
submit and cancel also require expectedRevision. Errors are content-free API envelopes.

| Route | Purpose |
|---|---|
| POST /mistake-imports | Import saved source objective misses, atomically/deduplicated |
| GET /mistakes | Own filtered30-item page within1,000 bound |
| GET/PATCH /mistakes/{id} | Read own source/annotation/statistics; edit note/bookmark only |
| GET /mistake-priorities | Top20 recorded-miss topic priorities, explicitly limited basis |
| POST /mistake-practice | Issue separate owned question retry |
| GET /mistake-practice/active | Current owner retry or null |
| GET /mistake-practice/history | Saved retry metadata/cursor page |
| GET /mistake-practice/{id} | Owned active/public question or closed immutable result |
| POST /mistake-practice/{id}/submit | Backend selection grading and atomic new result |
| POST /mistake-practice/{id}/cancel | Close active retry without a grade |

M06_MISTAKE_NOTEBOOK_CHECKS records actual execution. New code does not waive M04/M05
external calibration or the remaining M06 functional/security/performance/release gates.


The mentor and rapid-fire extension is documented in REVISION_SOURCE_INTEGRATION. The notebook can also import submitted formative misses. An imported mentor question uses formative provenance without assigned examination attributes.

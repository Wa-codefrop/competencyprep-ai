# Generated revision materials — M06 checkpoint

The revision center can generate one topic summary or1–5 question/answer flashcards
from one saved owner study material. This source may be a note, flashcard or personal
correction, including an earlier labelled AI-assisted material. This is bounded assistance,
not a claim that a whole curriculum/library was retrieved or that source content is correct.
Direct curriculum/assessment/mentor/document source selection remains later integration.

The owner chooses a saved source, sees its current text, selects format/count and explicitly
consents to send its title/body/subject to the selected saved provider/model. No email,
account ID, folder, bookmark, prior assessment, other note or file is sent. No API key is
required for manual revision. Missing credentials are an actionable error linking to AI
connections. Generation has no fabricated fallback. Synthetic acceptance does not establish
live model quality; ADR-010/011 still defer those external evaluations.

## Authority and review

`generation-service` retrieves the source under the authenticated owner, validates its
revision and obtains output through existing `ai/jobs` and its shared owner Part B egress
fence. The prompt treats source text as untrusted data, exposes no tools or query control,
requests JSON only and preserves text/code indentation. Exactly the requested bounded
number of distinct titles with strict title/body schemas is required. The backend supplies
provider/model, source ID/revision, prompt version `revision-generation-v1` and timestamps.
No provider-supplied ownership, grade, provenance or schedule is accepted.

Valid output remains a private draft. The owner checks items and explicitly saves selected
indices once. One transaction checks the unchanged source and unreviewed draft, validates
selection and active-material quota, creates new notes/cards and marks the proposal applied.
Unselected items are not created. Applying never overwrites the source. UUID content-bound
receipts make retries/concurrency duplicate-safe; they store only IDs/revisions, not text.
The transaction rechecks limits after generation; a concurrently changed source/limit can
reject saving even after a provider call was charged. The job cache permits retrying an
unchanged completed generation without another call. Changed source revisions fail closed.

New cards use the existing self-review-v1 civil-date schedule; summaries are notes with no
schedule. Generated entries retain `origin: ai-assisted` and source/provider/model/prompt
provenance after editing, bookmarking and export. The browser renders text without HTML.
The AI cannot write assessed evidence, scores, mastery, unlocks or database selectors.

## Persistence, limits and privacy

All records are under `users/{encodedUid}`; authenticated API ownership applies even
though the Admin SDK bypasses rules. Direct client Firestore access stays denied.

| Path | Actual content and limit |
| --- | --- |
| revisionGenerations/{UUID} | Source ID/revision/title/organization, bounded draft output, provenance, review state and selected saved IDs;100 retained requests/account,30/page in UUID order |
| private/revisionWorkspace | Existing strict counters/settings plus additive `generations` counter (older records default0); generation and material application consume the shared20,000-operation budget |
| studyMaterials/{UUID} | Existing300-active-entry cap; generated entries add immutable server provenance and AI origin; each remains editable/exportable/deletable |
| revisionOperations/{UUID} | Content-free idempotency acknowledgement plus canonical request hash; no copied source/draft text |
| assessmentAiJobs/{digest(namespace,UUID)} | Existing owner-private job status/input digest and validated output cache, namespace revision-generation-v1; source body is not separately copied here, but generated output and source title are retained |

Existing shared quotas apply:10 jobs/owner/day,100 global/day,200,000 owner/2,000,000 global
reserved tokens/day;45s per provider call,6,000 output tokens, three attempts/job and20min
job lease. This feature makes one call/job. Failures retain reservations. Preflight retained
capacity avoids new calls when known full; transaction checks remain authoritative.

Drafts/cache are retained, with no draft deletion/expiration API in this checkpoint.
Deleting a saved source/card removes that current material only; it does not erase draft
output, AI cache, other saved derivatives or content-free operation/review history. Consent
states this before sending. This is not full-account erasure or provider-side deletion.
Later account lifecycle/retention work remains required; no production readiness is claimed.

## Runtime API and UI

| Route under /api/v1 | Behavior |
| --- | --- |
| GET /revision-generations | Own retained drafts,30/page; optional UUID cursor |
| POST /revision-generations | Strict sourceId/expectedRevision/format/count/aiConsent:true and UUID Idempotency-Key; verified email and shared AI access required |
| GET /revision-generations/{id} | Own draft/provenance/review status; foreign/absent404 |
| POST /revision-generations/{id}/apply | UUID Idempotency-Key, expectedRevision:0, unique selected0–4 indices; atomic one-time owner review |

The Generate materials section persists via the revision URL parameter. Source and draft
lists have independent page controls. Draft review survives reload, while unsaved checkbox
choices are local. Owner query keys and session cache clearing reuse existing account
isolation. See runtime OpenAPI, tests/integration/revision-generation.test.ts,
tests/unit/revision-generation.test.ts and tests/e2e/revision-generation.spec.ts.

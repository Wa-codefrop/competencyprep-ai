# Data retention and deletion — proposed, requires policy review

| Class | Proposed retention | Deletion and recovery behavior |
|---|---|---|
| Profile/preferences/learning/notes | Account lifetime; deletion target <=30 days | Immediately disable account, queue recursive deletion, revoke sessions |
| Uploaded originals | Until owner deletion/account deletion | Tombstone then remove all generations, previews, chunks and provider copies where supported |
| Temporary outputs/input staging | <=24 h | Lifecycle plus sweeper; monitor failure; do not promise immediate provider TTL |
| Quarantine rejected objects | <=24 h absent investigation authorization | Restricted access; no AI or previews |
| Tutor private conversations/cache | Default 90 days / cache 24 h | User clear/delete; deletion invalidates summaries and derived indexes |
| Raw traffic/session identifiers | 30 days | TTL and consent-based purge; aggregate only non-identifying summaries |
| Aggregated business metrics | 13 months | Suppress small sensitive cohorts; document anonymization limitations |
| Unconverted leads | 180 days after last authorized contact | Purge or renew consent; minimal unsubscribe suppression record |
| AI usage/idempotency | 90 days / 24 h idempotency window | No content; reconcile reservations before purge |
| Audit/security events | 180 days | Restricted append-only store/export; no private content |
| Operational logs | 30 days | Redaction and restricted access; explicit extension approval |
| Daily backups | 30 days rolling | Expire backups; reapply deletion ledger before restored environment serves users |

Server timestamps are UTC; schedule dates retain IANA timezone and local calendar date.
Firestore TTL is asynchronous. Application queries exclude expired/tombstoned data;
sweepers report actual deletion completion. Retention is configurable by environment
and policy version, not hardcoded legal compliance. Student minors, residency and
provider terms require owner/legal review before launch.

Deletion job enumerates subcollections (Firestore parent deletion is not recursive),
storage versions, jobs, cached responses, chunks/embeddings, consent links and external
provider resources. Stop in-flight publication using deletion epoch/tombstone. Maintain
minimal deletion ledger sufficient to avoid resurrection during restoration. Export
requires recent authentication, owner-bound asynchronous job, expiring download and
redaction of other users/internal secrets. No legal hold is invented without a basis.

## M03 local optional-memory correction

Owners can replace or clear notes, confidence, study/revision sessions, personal mistakes,
subtopics and relationships; deletion also clears saved AI advice. Map titles can be
corrected. Action history retains only content-free metadata and never old note/advice
copies. Graded receipts remain immutable for the published evidence/history boundary.
No full-account deletion, deployed backups/TTL, provider erasure or legal retention
certification is claimed. Those broader gates retain their original milestone assignments.

## M04 local mentor content lifecycle

Owner sessions retain saved responses, generated conversation summary, separate private
checkpoint keys, formative submissions/prior practice and bounded private error reports.
Consent changes clear this content. Included personal-memory/preferences correction clears
derived conversation on retrieval; fenced in-flight publication cannot restore deleted
content. Owner lesson deletion replaces the entire content document with a minimal inactive
tombstone, rather than pretending parent deletion erases subcollections. Private response
reuse expires in 24 hours; saved lessons remain readable without a provider.

Content-free request/usage metadata records a 90-day expiry timestamp. No deployed TTL/
sweeper, backup/provider erasure or full-account deletion is claimed. Preserve the broader
account/file/analytics/privacy gates of later milestones. Use synthetic local fixtures only.

Study reminders keep at most 30 recent notices. Canceling an event removes the
schedule and its notices, retaining an opaque retired UUID for replay protection.
Roadmap-based notices are snapshots of the title and planned time. They remain
until superseded in the 30-notice history or account erasure. Full lifecycle erasure
remains a separate gate.

The M07 local text library expires unused reservations after 24 hours on access or in the next local cleanup batch.
Private document and image parts are removed before publication, on cancellation, on rejection
or when the reservation expires. Interrupted writes have two-minute leases.
A local inventory checks for unreferenced, receipt-backed objects at least
24 hours old. Processing can lag while the API is offline or storage is
unavailable. Storage deletion leaves an inaccessible record until removal succeeds. Metadata
then disappears except for create-request digest receipts and bounded usage times.
Read DIGITAL_LIBRARY for original file retention and background cleanup limitations.

Library study jobs keep usage and request digests without caching answer text. Provider retention applies independently to the consented passage and question.

The local PDF and Office worker processes one input in memory. Each preview
and study operation derives fresh text from the private original. Extracted
lines and their location labels are transient and do not enter a search index,
database or persistent preview cache. Original downloads can retain metadata.
See DOCUMENT_EXTRACTION for processing and consent limits.

## Local fresh assessment history

Keep users/{uid}/private/practiceRotation with the attempt quota and saved
history. It contains only problem fingerprints. Deleting it independently
invalidates the rotation binding. No automatic reset or expiry is configured.
The optional planner saves its validated response in the existing owner
assessmentAiJobs records for replay. Removing a suggested plan in the UI
clears the pending selection. It does not erase job records. Include these
records in account-level deletion and retention review before production.

# Private storage and isolated file processing

M07 enables small UTF-8 TXT and CSV files in the local workspace. See DIGITAL_LIBRARY for the implemented checks. IMAGE_INSPECTION describes optional local PNG, JPEG and WebP validation. DOCUMENT_EXTRACTION describes the opt-in PDF and Office text profiles. MEDIA_INSPECTION and LOCAL_RECOGNITION describe short clips, OCR and speech drafts. Broader compatibility, conversion and cloud processing remain pending. Original files use opaque keys
users/{uid}/originals/{fileId}/{objectId}; raw student filenames are metadata only.
Separate quarantine, originals and temporary outputs in distinct buckets/prefixes with
least-privilege identities. Deny public ACLs; short-lived download URLs (proposed 60 s)
are bearer capabilities and must never appear in analytics/logs. Revocation may take
until expiry; authenticated streaming is an option for stronger immediate revocation.

Upload flow: owner authorization → allowlist/size check → atomic quota reservation →
scoped resumable upload → object generation/actual-size verification → quarantine and
scan → safe extraction worker → available metadata. Reject mismatch, zip bombs, macros,
unsupported signatures and dangerous active content; fail closed when scanning fails.
Simultaneous uploads cannot overspend quota; reconcile orphaned reservations/objects.
Provide accessible progress, retry and quota warnings. Formats in brief §15.1 are tracked;
each format is enabled only after the allowlist, scan and preview tests pass.

Lightweight operations such as image resize or PDF page rearrangement may run locally
in bounded browser workers after library review. Heavy parsing/conversion never runs
in the main API. A trusted supervisor stages one authorized job input; a disposable
converter process/container receives only that job's files and no cloud credentials.
Supervisor transfers output after validation. A broad Storage service account must not
be inherited by a compromised converter. Test metadata-server access as well as Internet.

Cloud Run is a candidate for supervisors/jobs, not proof of a secure sandbox. Before
activation, prove egress deny (including SSRF/metadata), read-only root, unprivileged uid,
no host mounts, no app secrets, process/CPU/memory/wall-time/expanded-size limits, isolated
temporary directory and process-tree destruction. If Cloud Run cannot enforce the
required converter boundary, document and seek approval for the alternative architecture
before enabling the feature. Live student code execution is a separate disabled feature.

Job states: queued → running → succeeded/failed/cancelled → expired. A transactional
outbox avoids orphan jobs between database commit and queue delivery. Delivery is at
least once; generation-number leases, idempotent output writes and atomic completion
prevent double billing/publication. Bound retries, exponential backoff and dead-letter
inspection. A deletion tombstone checked before every publication defeats late workers.

Initial planning limits (configurable, not purchased entitlements): 25 MiB documents,
10 MiB images, 100 MiB audio/video, 500 MiB total per pilot student; 2 concurrent jobs,
120 s conversion ceiling and 24 h temporary output expiry. Validate feasibility using
synthetic fixtures. Lifecycle rules plus application sweeper and startup/finally cleanup
cover crashes. A retention sweep is observed/tested; TTL alone is not immediate deletion.

Tool review at M08: pdf-lib (MIT), qpdf (Apache-2.0 current releases), LibreOffice
(MPL/LGPL components), Sharp (Apache-2.0 plus native components), Ghostscript (AGPL or
commercial) and FFmpeg (LGPL/GPL depending build). These are preliminary license notes,
not approvals; verify exact binaries, transitive licenses, vulnerabilities and redistribution
terms. Do not silently select Ghostscript for proprietary distribution. PDF-to-DOCX
requires a separate accuracy/license decision; scanned pages may need OCR. No tool
guarantees every conversion. Keep originals, warn about layout loss and label unsupported
formats. Additional audio/video/spreadsheet operations remain planned and cost gated.

## M07 local transport

DIGITAL_LIBRARY documents the implemented TXT profile up to 256 KiB, the
32 KiB CSV limit, optional images up to 256 KiB and generation-checked
private quarantine.
Parts use distinct object names with a Firestore lease before writing.
The API assembles bounded plain text and image bytes. Image decoding
runs only in the isolated worker. The larger planning limits above
still require streaming, isolated extraction and separate deployment testing.
Inventory uses metadata only and leaves unverified ownership untouched.

## Optional local clip inspection

Worker codes 10 through 12 select M4A, MP4 and WebM. The supervisor mounts
the private native plug-in for these jobs only. The API accepts a complete
OK verdict after scanning. See [media inspection](MEDIA_INSPECTION.md) for
codec, decode budget and private delivery constraints.

## Recognition profiles

Code 13 validates the restricted scanned PDF profile. Code 14 preserves page
order and runs OCR only for image pages lacking embedded text. Codes 15–19
request speech from WAV, MP3, M4A, MP4 and WebM. The single-use sandbox
preloads English resources before the syscall filter denies filesystem and
socket access. OCR uses 384 MiB and two CPU seconds. Speech uses 512 MiB
and four CPU seconds. The supervisor keeps the five-second wall limit.
The output limit is 65,536 bytes. See LOCAL_RECOGNITION for setup.

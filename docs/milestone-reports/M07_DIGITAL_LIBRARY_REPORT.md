# M07 student digital library

## Objective and status

Provide a private academic library with reliable file handling, useful organization,
owner-controlled document assistance and trustworthy source references. Development
is in progress on milestone/07-digital-library. The base is protected develop
1cb78464a81bc6c108dfe033ed150e4f744809d0 from [PR18](https://github.com/Wa-codefrop/competencyprep-ai/pull/18).
The verified merge tree is d37e62260d9c5cac4f82c6d7f33138e721ec81f4 and develop CI
50880593696 passed. ADR-013 preserves outstanding release checks.

## Local TXT and CSV checkpoint

Students can organize folders, upload multiple small text files, retry interrupted
transfers with the original content, bookmark, edit metadata, associate a roadmap,
filter, sort, search, preview, download and remove files. Storage warnings count
active reservations and stored content. The revision inbox now supports a private
opt-in quota alert. See DIGITAL_LIBRARY for operator defaults and policy details.

The local server validates verified email, ownership, quotas, content type, size,
UTF-8 and integrity before allowing access. A separate local ClamAV daemon must
accept the bytes. Unavailable scanning blocks publication. Only the authenticated
API reads private object generations. No signed download or unrestricted storage
access is issued. Firestore keeps bounded metadata and usage, including create
receipts, expiry and deletion state. A failed deletion retains the charge and
blocks access while cleanup is retried. Local development schedules bounded
cleanup of expired reservations, interrupted transfers and pending removals.
New reservations and repeat scans have independent rolling allowances.

The CSV parser checks row widths, field sizes, quoting and formula-like prefixes.
Escaped cells and the original text have separate views. Citations follow physical
source lines. The format allowlist controls both upload steps. Metadata edits
cannot change the extension into another file type.

The student can request assistance on an explicitly selected range of lines.
The backend checks consent, the exact revision and citations, and applies the
shared provider limits and Part B lock. A one-time request retains usage and
digest information without storing the model response. Checked quotations can
still accompany an inaccurate explanation. Live quality remains unverified.

## Files and interfaces

| Area | Delivered changes |
| --- | --- |
| API | apps/api/src/library contains handlers, storage adapter, policy, repository, inspection, study and lifecycle services. app, config, firebase, server and openapi wire local routes, cleanup and limits. |
| Contracts | packages/contracts/src/library.ts, library-csv.ts and library-study.ts define bounded inputs and output types. study-reminders.ts adds the storage category. |
| Browser | apps/web/src/pages/library.tsx, library-study.tsx and library.css provide the private workspace. main, workspace and the reminder preferences expose controls. |
| Storage | The private owner document tracks files and folders. Storage holds original bytes under opaque IDs. Client rules remain closed. The AI job and study reminder services handle one-time responses and quota warnings. |
| Endpoints | /api/v1/files, /files/upload-intents, /files/{id}, /complete, /download, /questions and /library/folders operations are detailed in API_DOCUMENTATION. |
| Tests | Library unit, integration, scan, study and Chromium tests plus a constrained test socket. The checkpoint pagination regression verifies ID and version in cursor order. |

## Verification and limitations

See [text library checks](../test-reports/M07_TEXT_LIBRARY_CHECKS.md) for executed
checks, bugs and fixes. The test data and browser screenshots are local synthetic
fixtures. No private documents or emulator exports belong in the repository.

The M07_IMPLEMENTATION_PLAN retains all remaining file types, isolated extraction,
OCR, transcription, media handling, chunked resumable uploads and independent cleanup
verification. Conversion remains M08. No M07 completion tag, production deployment,
paid storage or external provider testing is claimed. The local pilot incurs no
cloud usage. Future costs depend on retained bytes, authenticated downloads,
Firestore operations, worker scans and optional provider usage. M08 follows M07
development integration under the documented workflow.

The initial full regression passed 760 backend cases and 24 Chromium journeys.
After CSV and automatic cleanup, 43 focused library cases passed. The updated
mixed upload journey passed with local ClamAV. The offline calibration suite
passed 17 cases. Verify the complete combined regression against the exact
branch commit on GitHub.

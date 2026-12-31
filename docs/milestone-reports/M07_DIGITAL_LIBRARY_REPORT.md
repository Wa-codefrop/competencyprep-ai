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
| Browser | apps/web/src/pages/library.tsx, library-preview.tsx, library-study.tsx and library.css provide the private workspace. main, workspace and the reminder preferences expose controls. |
| Storage | The private owner document tracks files and folders. Storage holds original bytes under opaque IDs. Client rules remain closed. The AI job and study reminder services handle one-time responses and quota warnings. |
| Endpoints | /api/v1/files, /files/upload-intents, /files/{id}, /complete, /parts, /finish, /download, /preview, /media, /recognize, /questions and /library/folders operations are detailed in API_DOCUMENTATION. |
| Tests | Library unit, integration, scan, study and Chromium tests plus a constrained test socket. The checkpoint pagination regression verifies ID and version in cursor order. |

## Verification and limitations

See [text library checks](../test-reports/M07_TEXT_LIBRARY_CHECKS.md) for executed
checks, bugs and fixes. The test data and browser screenshots are local synthetic
fixtures. No private documents or emulator exports belong in the repository.

The later checkpoints below extend the local pilot across the requested file types.
The M07_IMPLEMENTATION_PLAN retains larger transfers, broader format compatibility
and production cleanup verification. Conversion remains M08. No M07 completion tag, production deployment,
paid storage or external provider testing is claimed. The local pilot incurs no
cloud usage. Future costs depend on retained bytes, authenticated downloads,
Firestore operations, worker scans and optional provider usage. M08 follows M07
development integration under the documented workflow.

[PR20](https://github.com/Wa-codefrop/competencyprep-ai/pull/20) is the open
M07 development PR. The TXT and CSV checkpoint 756dde6 passed push run 51112323817 and
PR run 51112401035 with 776 backend cases, 24 Chromium journeys and 17 offline
calibration tests. The static image extension adds private PNG, JPEG and WebP
inspection, preview and filtering. Images require an explicitly configured
local supervisor. Text AI does not receive images. See IMAGE_INSPECTION and
M07_IMAGE_CHECKS for limits and evidence. All 48 focused library cases, six
native tests and two Chromium journeys passed locally with synthetic data.
The browser checks passed with real ClamAV and the isolated worker as well as
the CI fixtures. Push CI passed on 890931b, but PR run 51115360438
caught a contrast failure while changing themes. The button fix and first-frame
regression passed four local Chromium cases. Commit 9e64009 then passed both
push 51363693587 and PR 51363709503, with 781 backend and 25 Chromium cases.

## Resumable TXT checkpoint

TXT uploads over 32 KiB through 256 KiB now use private verified parts,
show confirmed progress and resume after a reload. A local Storage inventory
checks for late, unreferenced objects. Transfer commit e30b8f6
passed push 51366261439 and PR 51366280096. See DIGITAL_LIBRARY and
M07_TRANSFER_CHECKS for failure behavior, verification and limits.

## Larger optional images

The updated local worker and API support resumable PNG, JPEG and WebP
through 256 KiB if configured. The image default and CSV cap remain
32 KiB. See M07_RESUMABLE_IMAGE_CHECKS for scope and verification.
Image checkpoint 7545b6f matched the remote tree and passed push CI
51368916923 and PR CI 51368928993 with 792 backend cases and 27 Chromium journeys.

## Optional document extraction

PDF, DOCX, PPTX and XLSX support restricted text previews up to 256 KiB
in the local library. The scanner runs before extraction. Each preview
requires a verified owner. Study requires consent for the selected lines
and a matching preview digest. The API verifies quotes and derives page,
paragraph, slide and cell references. See DOCUMENT_EXTRACTION and
M07_DOCUMENT_CHECKS for setup, limits, 66 focused cases, 12 native groups
and six Chromium journeys repeated with the real local services.

Document head 65efc1c passed push 51648621505 and PR 51648627644.

## Private audio clips

The optional local WAV and MP3 profiles add private playback and resumable
uploads with a 256 KiB cap. Audio requires the isolated worker after scanning
and stays out of text study. See AUDIO_INSPECTION and M07_AUDIO_CHECKS.
Audio head 15e3d5c passed push 52599259237 and PR 52599268341.

## Fresh NSCT practice

The owner requested this assessment extension after audio. Assessments now
offers 50-question Part A mocks, ten-question section, course and concept
practice, shared owner history, optional AI priorities and detailed solutions.
See FRESH_PRACTICE and test-reports/FRESH_PRACTICE_CHECKS for inventory,
verification and limits. Mock generation and grading need no AI connection.
Fresh practice head 92eb371 passed push 52612729937 and PR 52612743061.

## Bounded audio and video

The optional local worker now checks M4A, MP4 and WebM. The owner can resume
an upload, play a short clip using authenticated byte ranges, download it
or delete it. Browser playback buffers the complete clip. See MEDIA_INSPECTION
and test-reports/M07_MEDIA_CHECKS for configuration and evidence.
Media head fa7492e passed push 52979614528 and PR 52979621574.

## Optional English recognition

The local worker can read up to three scanned pages in a supported PDF
and transcribe 0.5 to 15 seconds of continuous English speech. The student
chooses when to process a file and separately authorizes any provider call.
Drafts carry page numbers or approximate time intervals. The server rechecks
the lines and locations before sharing selected text. Synthetic speech tests
revealed word errors. See LOCAL_RECOGNITION and M07_RECOGNITION_CHECKS.

Review the bounded local profiles, larger transfers, lifecycle, accessibility
and production limitations before release. No live provider was contacted.
M08 follows protected integration under ADR-013. No completion tag was issued.

## Optional image inspection

The new workers/files supervisor creates a fresh restricted Linux process for
each accepted request. The API checks the private socket, matching signature,
size and scan decision. The web library filters by type, shows owner-only
previews and preserves original bytes. No new cloud service or paid usage is
enabled. Native dependency maintenance, codec and OS updates, large transfers,
orphan recovery and deployment isolation remain separate checks. The Python
worker tests run on the reviewed local host. CI exercises a fixed socket fixture.

## Local profile verification

All fourteen file profiles passed the owner, transfer and deletion checks.
The focused run passed 97 tests. Recognition commit 71a5b87 passed GitHub
push 52981887358 and PR 52981893099 with 836 backend cases, 35 browser
journeys and 17 separate calibration checks. See test-reports/M07_PROFILE_CHECKS
for the limits, individual reports and native evidence. PR20 targets protected
develop. Verify the final commit and the resulting merge before starting M08.
ADR-013 preserves all open release gates.
